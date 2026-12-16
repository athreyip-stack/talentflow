import { ArrowLeft, ArrowRight, Ban, Check, CheckCircle2, Clock3, Eye, EyeOff, FlaskConical, Lock, Search, ShieldCheck, X, Zap } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { REVIEWER_OPTIONS, RowActions, STATUS_OPTIONS, TransitionActions } from '../components/shared';
import {
  Button, Card, EmptyState, ErrorState, IconChip, LoadingRows, PageHeader, Select, Skeleton, StageTrack, StatusBadge, Tag, cx, titleCase,
} from '../components/ui';
import { useApi, useDebounced } from '../hooks/useApi';
import { useRole } from '../hooks/useRole';
import { api, toApiError } from '../services/api';
import type { Role, Status, WorkflowDef } from '../types';

const ROLES: Role[] = ['owner', 'agent', 'requester', 'recruiter', 'viewer'];
const SCOPE: Record<string, string> = {
  assigned_reviewer: 'Recruiters only on applications whose reviewer role is “recruiter”.',
  submitter: 'Agents and requesters only on applications they submitted (role matches).',
  owner_only: 'Owner only.',
};
const STAGE_ICON: Record<Status, ReactNode> = { pending: <Clock3 />, open: <Zap />, closed: <CheckCircle2 /> };

function Arrow({ dir, label, roles, solid }: { dir: 'right' | 'left'; label: string; roles: string; solid?: boolean }) {
  return (
    <div className="flex flex-col items-center">
      <span className={cx('text-center text-[11px] font-bold leading-tight', solid ? 'text-forest' : 'text-navy/70')}>{label}</span>
      <div className="my-1.5 flex w-full items-center">
        {dir === 'left' && <ArrowLeft className={cx('-mr-1.5 h-4 w-4 shrink-0', solid ? 'text-forest' : 'text-navy/45')} />}
        <span className={cx('h-0 flex-1 border-t-2', solid ? 'border-forest' : 'border-dashed border-navy/35')} />
        {dir === 'right' && <ArrowRight className={cx('-ml-1.5 h-4 w-4 shrink-0', solid ? 'text-forest' : 'text-navy/45')} />}
      </div>
      <span className="text-center text-[10px] font-semibold uppercase tracking-wide text-navy/35">{roles}</span>
    </div>
  );
}

function StageCard({ s, index }: { s: WorkflowDef['states'][number]; index: number }) {
  const active = s.status === 'open';
  return (
    <Link to={`/applications?status=${s.status}`}
      className={cx('group relative flex h-full flex-col rounded-2xl border p-5 transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-pop)]',
        active ? 'border-forest bg-forest text-white shadow-[0_10px_28px_-12px_rgba(22,75,54,0.7)]' : s.status === 'closed' ? 'border-navy bg-navy text-white' : 'border-navy/[0.1] bg-white')}>
      <div className="flex items-center justify-between">
        <span className={cx('flex h-10 w-10 items-center justify-center rounded-xl [&_svg]:h-[18px] [&_svg]:w-[18px]', s.status === 'pending' ? 'bg-navy/[0.06] text-navy' : 'bg-white/15 text-white')}>{STAGE_ICON[s.status]}</span>
        <span className={cx('text-[10.5px] font-bold uppercase tracking-[0.12em]', s.status === 'pending' ? 'text-navy/40' : 'text-white/55')}>Stage {index + 1}{s.terminal && ' · Final'}</span>
      </div>
      <p className="mt-4 text-[18px] font-extrabold tracking-tight">{titleCase(s.status)}</p>
      <p className={cx('mt-1 text-[12.5px] leading-snug', s.status === 'pending' ? 'text-navy/55' : 'text-white/70')}>{s.description}</p>
      <div className="mt-auto pt-4">
        <p className="text-[32px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{s.count}<span className={cx('ml-1.5 text-[12px] font-semibold tracking-normal', s.status === 'pending' ? 'text-navy/40' : 'text-white/55')}>applications</span></p>
        <div className={cx('mt-4 grid grid-cols-2 gap-2 border-t pt-3 text-[11.5px]', s.status === 'pending' ? 'border-navy/[0.08]' : 'border-white/15')}>
          <div><p className={s.status === 'pending' ? 'text-navy/45' : 'text-white/55'}>Candidate sees</p><p className="font-bold">{s.candidate_state}</p></div>
          <div><p className={s.status === 'pending' ? 'text-navy/45' : 'text-white/55'}>Recruiter sees</p><p className="font-bold">{s.recruiter_state}</p></div>
        </div>
      </div>
    </Link>
  );
}

function WorkflowMap({ wf }: { wf: WorkflowDef }) {
  const st = (s: Status) => wf.states.find((x) => x.status === s)!;
  return (
    <>
      {/* desktop: connected map */}
      <div className="hidden lg:block">
        <div className="grid grid-cols-[3fr_2fr_3fr_2fr_3fr] items-stretch">
          <StageCard s={st('pending')} index={0} />
          <div className="flex flex-col justify-center gap-8 px-3">
            <Arrow dir="right" label="Start review" roles="Recruiter* · Owner" solid />
            <Arrow dir="left" label="Return to queue" roles="Recruiter* · Owner" />
          </div>
          <StageCard s={st('open')} index={1} />
          <div className="flex flex-col justify-center gap-8 px-3">
            <Arrow dir="right" label="Close application" roles="Recruiter* · Owner" solid />
            <Arrow dir="left" label="Reopen" roles="Owner only" />
          </div>
          <StageCard s={st('closed')} index={2} />
        </div>
        <div className="relative mx-[11.5%] h-12 rounded-b-2xl border-x-2 border-b-2 border-dashed border-navy/30">
          <span className="absolute -right-[9px] -top-1 h-0 w-0 border-x-[8px] border-b-[10px] border-x-transparent border-b-navy/45" />
          <span className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-navy/15 bg-white px-3.5 py-1 text-[11.5px] font-bold text-navy shadow-sm">
            Withdraw: pending → closed <span className="font-semibold text-navy/45">· submitter or owner</span>
          </span>
        </div>
        <p className="mt-7 text-center text-[11.5px] text-navy/45">* Recruiters may act only when the application’s reviewer role is “recruiter”. Solid arrows are the main path; dashed arrows are restricted paths.</p>
      </div>
      {/* mobile / tablet: stacked */}
      <div className="space-y-3 lg:hidden">
        {(['pending', 'open', 'closed'] as Status[]).map((s, i) => (
          <div key={s}>
            <StageCard s={st(s)} index={i} />
            {i < 2 && <p className="py-2 text-center text-[12px] font-bold text-forest">↓ {i === 0 ? 'Start review' : 'Close application'}</p>}
          </div>
        ))}
        <p className="text-center text-[12px] text-navy/55">Also: Return to queue (open → pending), Reopen (closed → open, owner), Withdraw (pending → closed).</p>
      </div>
    </>
  );
}

function Tester({ onDone }: { onDone: () => void }) {
  const { data } = useApi(() => api.applications({ limit: 500 }), []);
  const [id, setId] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; status: number; text: string } | null>(null);
  const current = data?.items.find((a) => a.application_id === id);

  const send = async () => {
    setBusy(true); setResult(null);
    try {
      const r = await api.transition(id, { to_status: to });
      setResult({ ok: true, status: 200, text: r.message }); onDone();
    } catch (e) {
      const err = toApiError(e);
      setResult({ ok: false, status: err.status, text: err.message });
    } finally { setBusy(false); }
  };

  return (
    <Card icon={<FlaskConical />} title="Transition tester" subtitle="Send any from → to request straight to the API, including ones the workflow forbids, and read the server’s answer">
      <div className="flex flex-wrap items-end gap-3">
        <Select label="Application" value={id} onChange={(v) => { setId(v); setResult(null); }} placeholder="Choose an application…" className="w-64"
          options={(data?.items || []).map((a) => ({ value: a.application_id, label: `${a.application_id} · ${a.status}` }))} />
        <Select label="Target status" value={to} onChange={(v) => { setTo(v); setResult(null); }} options={STATUS_OPTIONS} placeholder="Choose…" className="w-40" />
        <Button onClick={send} disabled={!id || !to} loading={busy} icon={<ArrowRight className="h-4 w-4" />}>Send request</Button>
        {current && <div className="flex items-center gap-2 pb-2.5 text-[12.5px] text-navy/55">Current <StatusBadge status={current.status} size="sm" /> · role {current.role} · reviewer {current.reviewer_role}</div>}
      </div>
      {result && (
        <div className={cx('mt-4 flex items-start gap-3 rounded-xl p-4 text-[13px]', result.ok ? 'bg-forest text-white' : 'bg-navy/[0.04] text-navy ring-1 ring-inset ring-navy/10')}>
          <span className={cx('tf-mono shrink-0 rounded-md px-2 py-0.5 font-bold', result.ok ? 'bg-white/20' : result.status === 403 ? 'bg-navy text-white' : 'bg-navy/10')}>HTTP {result.status || '—'}</span>
          <span className="pt-0.5">{result.text}</span>
        </div>
      )}
    </Card>
  );
}

export default function Workflow() {
  const { role } = useRole();
  const wf = useApi(() => api.workflow(), []);
  const apps = useApi(() => api.applications({ limit: 500 }), []);
  const [showRestricted, setShowRestricted] = useState(false);
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [reviewer, setReviewer] = useState('');
  const reloadAll = () => { wf.reload(); apps.reload(); };
  const mine = wf.data?.transitions.filter((t) => t.roles[role]).length ?? 0;

  const columns = useMemo(() => {
    const items = (apps.data?.items || []).filter((a) =>
      (!dq || a.application_id.toLowerCase().includes(dq.toLowerCase())) && (!reviewer || a.reviewer_role === reviewer));
    return (['pending', 'open', 'closed'] as Status[]).map((s) => ({ s, items: items.filter((a) => a.status === s) }));
  }, [apps.data, dq, reviewer]);

  return (
    <>
      <PageHeader eyebrow="State machine" title="Recruitment Workflow" description="How applications move between stages, which role may move them, and a live board to run each transition. The API enforces every rule shown here." />

      <Card title="Workflow map" subtitle="Three stages from the supplied data, joined by five permission-controlled transitions">
        {wf.error ? <ErrorState message={wf.error} onRetry={wf.reload} /> : wf.data ? <WorkflowMap wf={wf.data} /> : <Skeleton className="h-72 w-full" />}
      </Card>

      {wf.data && (
        <>
          <div className="mb-4 mt-9 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-extrabold tracking-tight">Transition permissions</h2>
              <p className="mt-0.5 text-[13px] text-navy/55">Acting as <b className="text-navy">{titleCase(role)}</b>: you may run <b className="text-forest">{mine} of {wf.data.transitions.length}</b> transitions (subject to the scope rule).</p>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {wf.data.transitions.map((t) => {
              const can = t.roles[role];
              return (
                <div key={t.action} className={cx('tf-card flex flex-col p-5', can && 'border-forest/35 bg-forest/[0.015]')}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[14.5px] font-extrabold tracking-tight">{t.label}</p>
                    {can ? <Tag tone="solid"><Check className="h-3 w-3" />You</Tag> : <Tag tone="outline"><Lock className="h-3 w-3" />Locked</Tag>}
                  </div>
                  <div className="mt-3 flex items-center gap-1.5"><StatusBadge status={t.from_status} size="sm" /><ArrowRight className="h-3.5 w-3.5 text-forest" /><StatusBadge status={t.to_status} size="sm" /></div>
                  <p className="mt-3 text-[12.5px] leading-snug text-navy/60">{t.description}</p>
                  <p className="mt-2 text-[11.5px] leading-snug text-navy/45">{SCOPE[t.scope]}</p>
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                    {ROLES.map((r) => (
                      <span key={r} className={cx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-bold',
                        t.roles[r] ? 'bg-forest/[0.09] text-forest' : 'text-navy/30 line-through decoration-navy/25', r === role && 'ring-1 ring-navy/30')}>
                        {t.roles[r] ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}{titleCase(r)}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-5">
            <Card className="xl:col-span-3" title="Candidate and recruiter states" subtitle="One application status shown from two perspectives" padded={false}>
              <table className="w-full">
                <thead className="border-y border-navy/[0.06] bg-navy/[0.02]"><tr><th className="tf-th">Status</th><th className="tf-th">Stage</th><th className="tf-th">Candidate sees</th><th className="tf-th">Recruiter sees</th><th className="tf-th text-right">Now</th></tr></thead>
                <tbody className="divide-y divide-navy/[0.05]">
                  {wf.data.states.map((s) => (
                    <tr key={s.status}>
                      <td className="tf-td"><StatusBadge status={s.status} /></td>
                      <td className="tf-td"><StageTrack status={s.status} withLabel={false} /></td>
                      <td className="tf-td font-semibold">{s.candidate_state}</td>
                      <td className="tf-td font-semibold">{s.recruiter_state}</td>
                      <td className="tf-td text-right font-bold tabular-nums">{s.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card className="xl:col-span-2" icon={<ShieldCheck />} title="Always rejected" subtitle="Enforced by the API, not the interface">
              <ul className="space-y-3">
                {wf.data.invalid_examples.map((x) => (
                  <li key={x.from_status + x.to_status} className="flex gap-3">
                    <IconChip icon={<Ban />} tone="navy" size="sm" />
                    <div><p className="text-[13px] font-bold">{x.from_status} → {x.to_status}</p><p className="text-[12.5px] text-navy/55">{x.reason}</p></div>
                  </li>
                ))}
                <li className="flex gap-3"><IconChip icon={<Ban />} tone="navy" size="sm" /><div><p className="text-[13px] font-bold">Any unlisted transition</p><p className="text-[12.5px] text-navy/55">Rejected with HTTP 409 and logged as an error.</p></div></li>
                <li className="flex gap-3"><IconChip icon={<Lock />} tone="navy" size="sm" /><div><p className="text-[13px] font-bold">Role or scope not allowed</p><p className="text-[12.5px] text-navy/55">Rejected with HTTP 403 and recorded in Activity History.</p></div></li>
              </ul>
            </Card>
          </div>
        </>
      )}

      <div className="mt-6"><Tester onDone={reloadAll} /></div>

      <Card className="mt-6" title="Workflow board" subtitle="Run transitions directly on each application. Buttons reflect your current role."
        actions={<>
          <label className="relative w-56"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy/40" />
            <input className="tf-input h-9 pl-9" placeholder="Filter by application ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter board" /></label>
          <Select value={reviewer} onChange={setReviewer} options={REVIEWER_OPTIONS} placeholder="All reviewer roles" className="w-44" />
          <Button size="sm" variant="secondary" icon={showRestricted ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} onClick={() => setShowRestricted((s) => !s)}>{showRestricted ? 'Hide' : 'Show'} restricted</Button>
        </>}>
        {apps.error ? <ErrorState message={apps.error} onRetry={apps.reload} /> : !apps.data ? <LoadingRows /> : (
          <div className="grid gap-4 lg:grid-cols-3">
            {columns.map(({ s, items }) => (
              <div key={s} className="rounded-2xl bg-navy/[0.03] p-3">
                <div className="mb-3 flex items-center justify-between px-2 pt-1">
                  <span className="flex items-center gap-2 text-[13px] font-extrabold">{titleCase(s)}<span className="rounded-full bg-white px-2 py-px text-[11px] font-bold tabular-nums text-navy/55 shadow-sm">{items.length}</span></span>
                  <StageTrack status={s} withLabel={false} />
                </div>
                <div className="max-h-[600px] space-y-2.5 overflow-y-auto p-0.5">
                  {items.length === 0 ? <EmptyState title="Nothing in this stage" /> : items.map((a) => (
                    <div key={a.application_id} className="rounded-xl border border-navy/[0.07] bg-white p-3.5 shadow-[var(--shadow-card)]">
                      <div className="flex items-center justify-between gap-2">
                        <Link to={`/applications/${a.application_id}`} className="tf-mono font-semibold hover:text-forest">{a.application_id}</Link>
                        <RowActions app={a} onDone={reloadAll} />
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-navy/50">
                        <span className="font-semibold text-navy/70">{titleCase(a.role)}</span>·<span>{a.submitted_date}</span>
                        <Tag tone={a.reviewer_role === 'recruiter' ? 'green' : 'neutral'} className="ml-auto">{a.reviewer_role}</Tag>
                      </div>
                      <div className="mt-3 border-t border-navy/[0.06] pt-3"><TransitionActions app={a} onDone={reloadAll} showRestricted={showRestricted} /></div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
