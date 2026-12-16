import { ArrowLeft, ArrowRight, Database, Eye, EyeOff, FileText, GitBranch, History, PenLine, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { REVIEWER_OPTIONS, RowActions, SubmittedDate, TransitionActions } from '../components/shared';
import { useToast } from '../components/Toast';
import {
  Avatar, Button, Card, EmptyState, ErrorState, KeyValue, LoadingRows, Select, StatusBadge, StatusTrack, Tag, candidateInitials, fmtDateTime, fmtRelative, titleCase,
} from '../components/ui';
import { useApi } from '../hooks/useApi';
import { useRole } from '../hooks/useRole';
import { api } from '../services/api';
import type { HistoryEntry } from '../types';

export function HistoryTimeline({ history }: { history: HistoryEntry[] }) {
  if (!history.length) return <EmptyState title="No history yet" />;
  return (
    <ol className="relative">
      {[...history].reverse().map((h, i, arr) => (
        <li key={h.id} className="relative flex gap-4 pb-5 last:pb-0">
          {i < arr.length - 1 && <span className="absolute left-[15px] top-8 h-[calc(100%-24px)] w-[2px] bg-navy/[0.08]" />}
          <span className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${i === 0 ? 'bg-forest text-white' : 'bg-navy/[0.06] text-navy/60'}`}>
            {h.from_status ? <GitBranch className="h-3.5 w-3.5" /> : <Database className="h-3.5 w-3.5" />}
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-[13.5px] font-bold">{titleCase(h.action)}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {h.from_status && <><StatusBadge status={h.from_status} size="sm" /><ArrowRight className="h-3.5 w-3.5 text-forest" /></>}
              <StatusBadge status={h.to_status} size="sm" />
            </div>
            <p className="mt-1.5 text-[11.5px] text-navy/45">{titleCase(h.actor_role)} · {fmtRelative(h.created_at)} · {fmtDateTime(h.created_at)}</p>
            {h.note && <p className="mt-2 rounded-lg bg-navy/[0.035] px-3 py-2 text-[12.5px] text-navy/75">{h.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function ApplicationDetail() {
  const { id = '' } = useParams();
  const { can } = useRole();
  const toast = useToast();
  const { data: a, loading, error, reload } = useApi(() => api.application(id), [id]);
  const [showRestricted, setShowRestricted] = useState(false);
  const [reviewer, setReviewer] = useState('');
  const [date, setDate] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (a) { setReviewer(a.reviewer_role); setDate(a.submitted_date); } }, [a]);

  if (error) return <div className="tf-card"><ErrorState message={error} onRetry={reload} /></div>;
  if (!a) return <div className="tf-card"><LoadingRows /></div>;

  const canEdit = can('reassign_reviewer') || can('edit_application');
  const dirty = reviewer !== a.reviewer_role || date !== a.submitted_date;
  const restricted = a.available_transitions?.filter((t) => !t.allowed).length || 0;
  const save = async () => {
    setSaving(true);
    try {
      const body: Record<string, string> = {};
      if (reviewer !== a.reviewer_role) body.reviewer_role = reviewer;
      if (date !== a.submitted_date) body.submitted_date = date;
      await api.updateApplication(a.application_id, body);
      toast.push('success', 'Application updated', `${a.application_id} saved.`);
      reload();
    } catch (e) { toast.fromError(e, 'Could not save'); } finally { setSaving(false); }
  };

  return (
    <>
      <Link to="/applications" className="mb-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-navy/55 hover:text-navy"><ArrowLeft className="h-4 w-4" />Back to applications</Link>

      <div className="tf-card mb-6 overflow-hidden">
        <div className="flex flex-col gap-5 p-6 md:flex-row md:items-center">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-navy text-white"><FileText className="h-6 w-6" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="tf-mono text-[22px] font-bold tracking-tight">{a.application_id}</h1>
              <StatusBadge status={a.status} />
              <Tag>{a.origin === 'seed' ? 'Supplied dataset' : a.origin === 'import' ? `Import batch #${a.import_batch_id}` : 'Created in TalentFlow'}</Tag>
              {loading && <span className="text-[11.5px] text-navy/40">Refreshing…</span>}
            </div>
            <p className="mt-1 text-[13px] text-navy/55">Applied as <b className="text-navy">{titleCase(a.role)}</b> · reviewed by the <b className="text-navy">{a.reviewer_role}</b> role · submitted <SubmittedDate app={a} /></p>
          </div>
          <RowActions app={a} onDone={reload} />
        </div>
        <div className="border-t border-navy/[0.06] bg-navy/[0.015] px-6 py-5"><StatusTrack status={a.status} /></div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card icon={<GitBranch />} title="Workflow actions" subtitle="Calculated by the server for your current role"
            actions={<Button size="sm" variant="secondary" icon={showRestricted ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} onClick={() => setShowRestricted((s) => !s)}>{showRestricted ? 'Hide' : 'Show'} restricted</Button>}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-navy/[0.03] p-4"><p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-navy/40">Candidate sees</p><p className="mt-1 text-[15px] font-extrabold">{a.candidate_state}</p></div>
              <div className="rounded-xl bg-forest/[0.06] p-4"><p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-forest/70">Recruiter sees</p><p className="mt-1 text-[15px] font-extrabold text-forest">{a.recruiter_state}</p></div>
            </div>
            <div className="mt-5"><TransitionActions app={a} onDone={reload} showRestricted={showRestricted} size="md" /></div>
            {restricted > 0 && !showRestricted && <p className="mt-3 text-[12px] text-navy/45">{restricted} more action(s) from this state are restricted for your role. Show them to test the server’s refusal.</p>}
          </Card>

          <Card icon={<FileText />} title="Application details">
            <dl className="grid gap-6 sm:grid-cols-3">
              <KeyValue label="Application ID"><span className="tf-mono">{a.application_id}</span></KeyValue>
              <KeyValue label="Application role">{titleCase(a.role)}</KeyValue>
              <KeyValue label="Status">{titleCase(a.status)}</KeyValue>
              <KeyValue label="Submitted date"><SubmittedDate app={a} /></KeyValue>
              <KeyValue label="Reviewer role">{titleCase(a.reviewer_role)}</KeyValue>
              <KeyValue label="Candidate">{a.candidate ? (
                <Link className="inline-flex items-center gap-2 text-forest hover:underline" to={`/candidates/${a.candidate.candidate_ref}`}>
                  <Avatar text={candidateInitials(a.candidate.display_name, a.candidate.candidate_ref)} tone="muted" size="sm" />{a.candidate.display_name || a.candidate.candidate_ref}
                </Link>) : '—'}</KeyValue>
              <KeyValue label="Created">{fmtDateTime(a.created_at)}</KeyValue>
              <KeyValue label="Last updated">{fmtDateTime(a.updated_at)}</KeyValue>
            </dl>
          </Card>

          {canEdit && (
            <Card icon={<PenLine />} title="Edit application" subtitle="Owner only. Status cannot be edited here; use a workflow action.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Reviewer role" value={reviewer} onChange={setReviewer} options={REVIEWER_OPTIONS} />
                <label className="block"><span className="tf-label">Submitted date (ISO 8601 when changed)</span>
                  <input className="tf-input" value={date} onChange={(e) => setDate(e.target.value)} placeholder="2026-12-12" /></label>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <Button variant="secondary" disabled={!dirty} onClick={() => { setReviewer(a.reviewer_role); setDate(a.submitted_date); }}>Discard</Button>
                <Button icon={<Save className="h-4 w-4" />} disabled={!dirty} loading={saving} onClick={save}>Save changes</Button>
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card icon={<History />} title="Status history" subtitle={`${a.history.length} recorded event${a.history.length === 1 ? '' : 's'}`}><HistoryTimeline history={a.history} /></Card>
          <Card icon={<Database />} title="Original source record" subtitle={a.source_row ? 'Exactly as read from the source file' : 'Created in TalentFlow, no source file'} padded={false}>
            {a.source_row ? (
              <dl className="divide-y divide-navy/[0.05] border-t border-navy/[0.06]">
                {Object.entries(a.source_row).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-4 px-6 py-2.5"><dt className="tf-mono text-[11.5px] text-navy/45">{k}</dt><dd className="tf-mono text-right text-[12px] font-semibold">{JSON.stringify(v)}</dd></div>
                ))}
              </dl>
            ) : <p className="px-6 pb-6 text-[13px] text-navy/55">This application was created in the TalentFlow interface.</p>}
          </Card>
        </div>
      </div>
    </>
  );
}
