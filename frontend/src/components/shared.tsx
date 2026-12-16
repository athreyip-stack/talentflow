import { ArrowRight, ExternalLink, Lock, MoreHorizontal, Plus, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRole } from '../hooks/useRole';
import { api } from '../services/api';
import type { Application, AppRole, Role, TransitionOption } from '../types';
import { useToast } from './Toast';
import { Avatar, Button, Modal, Select, StatusBadge, Tag, candidateInitials, cx, titleCase } from './ui';

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill={light ? '#164B36' : '#10233F'} />
        <path d="M9.5 10.5h13M16 10.5v12" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
        <circle cx="22.5" cy="21.5" r="3.2" fill={light ? '#FFFFFF' : '#164B36'} stroke={light ? '#164B36' : '#FFFFFF'} strokeWidth="1.6" />
      </svg>
      {!compact && (
        <span className={cx('text-[19px] font-extrabold tracking-[-0.03em]', light ? 'text-white' : 'text-navy')}>
          Talent<span className={light ? 'text-white/60' : 'text-forest'}>Flow</span>
        </span>
      )}
    </span>
  );
}

export const ROLE_OPTIONS: { value: Role; label: string; group: string }[] = [
  { value: 'owner', label: 'Owner', group: 'Application roles' },
  { value: 'agent', label: 'Agent', group: 'Application roles' },
  { value: 'requester', label: 'Requester', group: 'Application roles' },
  { value: 'recruiter', label: 'Recruiter', group: 'Reviewer roles' },
  { value: 'viewer', label: 'Viewer', group: 'Reviewer roles' },
];
export const STATUS_OPTIONS = ['pending', 'open', 'closed'].map((v) => ({ value: v, label: titleCase(v) }));
export const APP_ROLE_OPTIONS = ['owner', 'agent', 'requester'].map((v) => ({ value: v, label: titleCase(v) }));
export const REVIEWER_OPTIONS = ['recruiter', 'viewer'].map((v) => ({ value: v, label: titleCase(v) }));

/** Confirmation dialog for one workflow transition. The server decides; this only collects a note. */
export function TransitionDialog({ app, option, onClose, onDone }:
  { app: Application; option: TransitionOption | null; onClose: () => void; onDone: (a: Application) => void }) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (option) setNote(''); }, [option]);

  const run = async () => {
    if (!option) return;
    setBusy(true);
    try {
      const r = await api.transition(app.application_id, { action: option.action, note: note || undefined });
      toast.push('success', option.label, r.message);
      onDone(r.application);
    } catch (e) {
      toast.fromError(e);
    } finally { setBusy(false); onClose(); }
  };

  return (
    <Modal open={!!option} onClose={onClose} title={option?.label || ''} description="Workflow transition · checked by the server before it is saved"
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={run} loading={busy}>{option?.allowed ? 'Confirm transition' : 'Send request anyway'}</Button>
      </>}>
      {option && (
        <div className="space-y-4" onClick={(e) => e.stopPropagation()}>
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-navy/[0.03] p-4">
            <span className="tf-mono font-bold">{app.application_id}</span>
            <span className="ml-auto flex items-center gap-2"><StatusBadge status={option.from_status} /><ArrowRight className="h-4 w-4 text-forest" /><StatusBadge status={option.to_status} /></span>
          </div>
          {!option.allowed && (
            <div className="flex gap-2.5 rounded-xl border border-navy/15 p-3.5 text-[13px] text-navy/75">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>The interface expects this to be refused: {option.reason} The request will still be sent so you can see the server enforce the rule.</span>
            </div>
          )}
          <label className="block">
            <span className="tf-label">Note (optional, saved in status history)</span>
            <textarea className="tf-input h-20 py-2.5" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="Reason for this change" />
          </label>
        </div>
      )}
    </Modal>
  );
}

/** Inline workflow buttons, as computed by the backend for the acting role. */
export function TransitionActions({ app, onDone, showRestricted = false, size = 'sm' }:
  { app: Application; onDone: (a: Application) => void; showRestricted?: boolean; size?: 'sm' | 'md' }) {
  const [pending, setPending] = useState<TransitionOption | null>(null);
  const opts = (app.available_transitions || []).filter((o) => o.allowed || showRestricted);
  return (
    <>
      {!opts.length ? (
        <span className="text-[12px] text-navy/40">{app.status === 'closed' && !showRestricted ? 'No actions available' : 'No actions for your role'}</span>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {opts.map((o) => (
            <Button key={o.action} size={size} variant={o.allowed ? (o.to_status === 'closed' ? 'secondary' : 'primary') : 'ghost'}
              className={cx(!o.allowed && 'border border-dashed border-navy/25 text-navy/55')}
              title={o.allowed ? `${o.from_status} → ${o.to_status}` : o.reason}
              icon={!o.allowed ? <Lock className="h-3.5 w-3.5" /> : undefined}
              onClick={(e) => { e.stopPropagation(); setPending(o); }}>{o.label}</Button>
          ))}
        </div>
      )}
      <TransitionDialog app={app} option={pending} onClose={() => setPending(null)} onDone={onDone} />
    </>
  );
}

/** "⋯" row menu: navigation plus every workflow action from this state (restricted ones locked, with reason). */
export function RowActions({ app, onDone }: { app: Application; onDone: (a: Application) => void }) {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<TransitionOption | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open]);
  const opts = app.available_transitions || [];
  const item = 'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] font-medium';

  return (
    <div className="relative inline-block" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={`Actions for ${app.application_id}`}
        className={cx('flex h-8 w-8 items-center justify-center rounded-lg text-navy/50 transition-colors hover:bg-navy/[0.06] hover:text-navy', open && 'bg-navy/[0.06] text-navy')}>
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open && (
        <div role="menu" className="tf-pop absolute right-0 top-9 z-40 w-64 rounded-xl border border-navy/[0.08] bg-white p-1.5 shadow-[var(--shadow-pop)]">
          <button role="menuitem" className={cx(item, 'hover:bg-navy/[0.04]')} onClick={() => nav(`/applications/${app.application_id}`)}><ExternalLink className="h-4 w-4 text-navy/50" />View application</button>
          {app.candidate && <button role="menuitem" className={cx(item, 'hover:bg-navy/[0.04]')} onClick={() => nav(`/candidates/${app.candidate!.candidate_ref}`)}><UserRound className="h-4 w-4 text-navy/50" />View candidate</button>}
          <div className="my-1.5 border-t border-navy/[0.07]" />
          <p className="px-2.5 pb-1 pt-0.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-navy/35">Workflow</p>
          {opts.length === 0 && <p className="px-2.5 py-1.5 text-[12.5px] text-navy/40">No transitions from “{app.status}”</p>}
          {opts.map((o) => (
            <button key={o.action} role="menuitem" title={o.reason}
              className={cx(item, o.allowed ? 'text-navy hover:bg-forest/[0.07]' : 'text-navy/40 hover:bg-navy/[0.03]')}
              onClick={() => { setOpen(false); setPending(o); }}>
              {o.allowed ? <ArrowRight className="h-4 w-4 text-forest" /> : <Lock className="h-4 w-4" />}
              <span className="flex-1">{o.label}</span>
              <span className="text-[10.5px] font-semibold text-navy/35">→ {o.to_status}</span>
            </button>
          ))}
        </div>
      )}
      <TransitionDialog app={app} option={pending} onClose={() => setPending(null)} onDone={onDone} />
    </div>
  );
}

export function NewApplicationButton({ onCreated, label = 'New application', candidateFocus = false, size = 'md' }:
  { onCreated?: (a: Application) => void; label?: string; candidateFocus?: boolean; size?: 'sm' | 'md' }) {
  const { role, can } = useRole();
  const toast = useToast();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const locked = role === 'agent' || role === 'requester';
  const empty = () => ({ application_id: '', role: (locked ? role : 'owner') as AppRole, reviewer_role: 'recruiter',
    submitted_date: new Date().toISOString().slice(0, 10), candidate_display_name: '', candidate_notes: '' });
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!can('create_application')) return null;
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    setErr(null);
    if (form.application_id && !/^APPLICATION-\d{4,}$/.test(form.application_id.trim())) {
      setErr('Application ID must look like APPLICATION-0025, or be left empty to auto-generate.'); return;
    }
    if (!form.submitted_date) { setErr('Submitted date is required.'); return; }
    setBusy(true);
    try {
      const a = await api.createApplication({ ...form, role: locked ? role : form.role });
      toast.push('success', 'Application created', `${a.application_id} was created in pending.`);
      setOpen(false); setForm(empty());
      if (onCreated) onCreated(a); else nav(`/applications/${a.application_id}`);
    } catch (e) {
      toast.fromError(e, 'Could not create application');
    } finally { setBusy(false); }
  };

  return (
    <>
      <Button size={size} icon={<Plus className="h-4 w-4" />} onClick={() => { setForm(empty()); setErr(null); setOpen(true); }}>{label}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={candidateFocus ? 'Add candidate' : 'New application'}
        description="Starts as pending, with a synthetic candidate profile"
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={submit} loading={busy}>Create</Button></>}>
        <div className="space-y-4">
          <label className="block"><span className="tf-label">Application ID</span>
            <input className="tf-input tf-mono" placeholder="Auto-generated (next APPLICATION-xxxx)" value={form.application_id} onChange={(e) => set('application_id', e.target.value)} /></label>
          <div className="grid grid-cols-2 gap-3">
            <Select label="Application role" value={locked ? role : form.role} onChange={(v) => set('role', v)} options={locked ? APP_ROLE_OPTIONS.filter((o) => o.value === role) : APP_ROLE_OPTIONS} />
            <Select label="Reviewer role" value={form.reviewer_role} onChange={(v) => set('reviewer_role', v)} options={REVIEWER_OPTIONS} />
          </div>
          <label className="block"><span className="tf-label">Submitted date (ISO 8601)</span>
            <input type="date" className="tf-input" value={form.submitted_date} onChange={(e) => set('submitted_date', e.target.value)} /></label>
          <div className="rounded-xl bg-navy/[0.025] p-4">
            <p className="mb-3 flex items-center gap-2 text-[12px] font-bold text-navy/70">Candidate profile <Tag>Synthetic · optional</Tag></p>
            <label className="block"><span className="tf-label">Display name</span>
              <input className="tf-input" maxLength={120} placeholder="Optional label, not a real identity" value={form.candidate_display_name} onChange={(e) => set('candidate_display_name', e.target.value)} /></label>
            <label className="mt-3 block"><span className="tf-label">Notes</span>
              <textarea className="tf-input h-16 py-2.5" maxLength={2000} value={form.candidate_notes} onChange={(e) => set('candidate_notes', e.target.value)} /></label>
          </div>
          {err && <p className="text-sm font-semibold text-navy">{err}</p>}
        </div>
      </Modal>
    </>
  );
}

export function CandidateCell({ app }: { app: Application }) {
  if (!app.candidate) return <span className="text-navy/40">—</span>;
  const c = app.candidate;
  return (
    <Link to={`/candidates/${c.candidate_ref}`} onClick={(e) => e.stopPropagation()} className="group flex items-center gap-2.5 whitespace-nowrap">
      <Avatar text={candidateInitials(c.display_name, c.candidate_ref)} tone={c.display_name ? 'navy' : 'muted'} size="sm" />
      <span className="leading-tight">
        <span className="block text-[13px] font-semibold text-navy group-hover:text-forest">{c.display_name || c.candidate_ref}</span>
        {c.display_name ? <span className="tf-mono text-[11px] text-navy/45">{c.candidate_ref}</span> : <span className="text-[11px] text-navy/40">Synthetic profile</span>}
      </span>
    </Link>
  );
}

export function SubmittedDate({ app }: { app: Pick<Application, 'submitted_date' | 'submitted_date_is_iso'> }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span>{app.submitted_date}</span>
      {!app.submitted_date_is_iso && <span title="Kept as supplied. The data dictionary says ISO date/time, but this value is placeholder text." className="cursor-help rounded px-1 py-px text-[9.5px] font-bold tracking-wide text-navy/45 ring-1 ring-inset ring-navy/15">TEXT</span>}
    </span>
  );
}
