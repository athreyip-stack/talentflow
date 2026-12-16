import { ArrowLeft, ArrowUpRight, FileText, History, Save, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SubmittedDate, TransitionActions } from '../components/shared';
import { useToast } from '../components/Toast';
import {
  Avatar, Button, Card, ErrorState, KeyValue, LoadingRows, StatusBadge, StatusTrack, Tag, candidateInitials, fmtDateTime, titleCase,
} from '../components/ui';
import { useApi } from '../hooks/useApi';
import { useRole } from '../hooks/useRole';
import { api } from '../services/api';
import { HistoryTimeline } from './ApplicationDetail';

export default function CandidateDetail() {
  const { ref = '' } = useParams();
  const { can } = useRole();
  const toast = useToast();
  const { data: c, error, reload } = useApi(() => api.candidate(ref), [ref]);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (c) { setName(c.display_name || ''); setNotes(c.notes || ''); } }, [c]);

  if (error) return <div className="tf-card"><ErrorState message={error} onRetry={reload} /></div>;
  if (!c) return <div className="tf-card"><LoadingRows /></div>;
  const editable = can('edit_candidate');
  const dirty = name !== (c.display_name || '') || notes !== (c.notes || '');

  const save = async () => {
    setSaving(true);
    try {
      await api.updateCandidate(c.candidate_ref, { display_name: name, notes });
      toast.push('success', 'Profile saved', `${c.candidate_ref} updated.`);
      reload();
    } catch (e) { toast.fromError(e, 'Could not save'); } finally { setSaving(false); }
  };

  return (
    <>
      <Link to="/candidates" className="mb-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-navy/55 hover:text-navy"><ArrowLeft className="h-4 w-4" />Back to candidates</Link>

      <div className="tf-card mb-6 overflow-hidden">
        <div className="flex flex-col gap-5 p-6 md:flex-row md:items-center">
          <Avatar text={candidateInitials(c.display_name, c.candidate_ref)} tone={c.display_name ? 'navy' : 'muted'} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[24px] font-extrabold tracking-tight">{c.display_name || c.candidate_ref}</h1>
              <StatusBadge status={c.status} label={c.candidate_state} />
              {c.is_synthetic && <Tag>Synthetic profile</Tag>}
            </div>
            <p className="mt-1 text-[13px] text-navy/55"><span className="tf-mono">{c.candidate_ref}</span> · applied as <b className="text-navy">{c.application_role}</b> · reviewer role <b className="text-navy">{c.reviewer_role}</b></p>
          </div>
          <Link to={`/applications/${c.application_id}`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-navy/[0.14] px-4 text-[13.5px] font-semibold hover:border-navy/30">Open application<ArrowUpRight className="h-4 w-4" /></Link>
        </div>
        <div className="border-t border-navy/[0.06] bg-navy/[0.015] px-6 py-5"><StatusTrack status={c.status} /></div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card icon={<FileText />} title="Application" subtitle={c.application_id}>
            <dl className="grid gap-6 sm:grid-cols-3">
              <KeyValue label="Application ID"><span className="tf-mono">{c.application_id}</span></KeyValue>
              <KeyValue label="Application role">{titleCase(c.application_role)}</KeyValue>
              <KeyValue label="Reviewer role">{titleCase(c.reviewer_role)}</KeyValue>
              <KeyValue label="Submitted date"><SubmittedDate app={c.application} /></KeyValue>
              <KeyValue label="Candidate state">{c.candidate_state}</KeyValue>
              <KeyValue label="Recruiter state">{c.application.recruiter_state}</KeyValue>
            </dl>
            <div className="mt-6 border-t border-navy/[0.06] pt-5">
              <p className="mb-3 text-[10.5px] font-bold uppercase tracking-[0.1em] text-navy/40">Workflow actions for your role</p>
              <TransitionActions app={c.application} onDone={reload} size="md" />
            </div>
          </Card>
          <Card icon={<History />} title="Application history"><HistoryTimeline history={c.history} /></Card>
        </div>
        <Card icon={<UserRound />} title="Profile" subtitle={editable ? 'Optional synthetic fields' : 'Read-only for your role'}>
          <div className="space-y-4">
            <label className="block"><span className="tf-label">Display name</span>
              <input className="tf-input" disabled={!editable} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Not provided" /></label>
            <label className="block"><span className="tf-label">Notes</span>
              <textarea className="tf-input h-32 py-2.5" disabled={!editable} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="No notes" /></label>
            {editable && <div className="flex justify-end"><Button icon={<Save className="h-4 w-4" />} disabled={!dirty} loading={saving} onClick={save}>Save profile</Button></div>}
            <dl className="grid grid-cols-2 gap-4 border-t border-navy/[0.06] pt-4">
              <KeyValue label="Created">{fmtDateTime(c.created_at)}</KeyValue>
              <KeyValue label="Updated">{fmtDateTime(c.updated_at)}</KeyValue>
            </dl>
            <p className="rounded-xl bg-navy/[0.03] p-3 text-[12px] leading-relaxed text-navy/50">The supplied data has no candidate identity. Anything entered here is a label added in TalentFlow, not source data.</p>
          </div>
        </Card>
      </div>
    </>
  );
}
