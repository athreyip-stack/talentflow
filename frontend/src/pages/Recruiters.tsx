import { ArrowRight, Check, Eye, Info, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SubmittedDate } from '../components/shared';
import { useToast } from '../components/Toast';
import {
  Card, Donut, EmptyState, ErrorState, LoadingRows, Notice, PageHeader, STATUS_HEX, Skeleton, StageTrack, StatusBadge, Table, Tabs, Tag, cx, titleCase,
} from '../components/ui';
import { useApi } from '../hooks/useApi';
import { useRole } from '../hooks/useRole';
import { api } from '../services/api';
import type { ReviewerRole, Status } from '../types';

const STATUSES: Status[] = ['pending', 'open', 'closed'];

export default function Recruiters() {
  const { can } = useRole();
  const toast = useToast();
  const summary = useApi(() => api.recruiters(), []);
  const [tab, setTab] = useState<ReviewerRole>('recruiter');
  const queue = useApi(() => api.applications({ reviewer_role: tab, limit: 500, sort: 'status' }), [tab]);
  const [busy, setBusy] = useState<string | null>(null);
  const canReassign = can('reassign_reviewer');

  const reassign = async (id: string, to: ReviewerRole) => {
    setBusy(id);
    try {
      await api.updateApplication(id, { reviewer_role: to });
      toast.push('success', 'Reviewer reassigned', `${id} is now assigned to the ${to} role.`);
      summary.reload(); queue.reload();
    } catch (e) { toast.fromError(e); } finally { setBusy(null); }
  };

  return (
    <>
      <PageHeader eyebrow="Review team" title="Recruiters" description="Reviewer roles from the supplied data, their workload and what each one may do." />
      <div className="mb-6"><Notice icon={<Info className="h-4 w-4" />}>
        The dataset names reviewer <b className="text-navy">roles</b> (recruiter, viewer), not individual recruiters, so workload is grouped by role. No recruiter names have been made up.
      </Notice></div>

      <div className="grid gap-6 lg:grid-cols-2">
        {summary.error && <div className="tf-card"><ErrorState message={summary.error} onRetry={summary.reload} /></div>}
        {!summary.data && !summary.error && [0, 1].map((i) => <Skeleton key={i} className="h-80 rounded-xl" />)}
        {summary.data?.map((r) => (
          <div key={r.reviewer_role} className="tf-card overflow-hidden">
            <div className={cx('flex items-start gap-4 p-6', r.read_only ? 'bg-navy/[0.025]' : 'bg-forest/[0.04]')}>
              <span className={cx('flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white', r.read_only ? 'bg-navy' : 'bg-forest')}>{r.read_only ? <Eye className="h-6 w-6" /> : <UserCheck className="h-6 w-6" />}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><h2 className="text-[19px] font-extrabold tracking-tight">{r.label}</h2>
                  {r.read_only ? <Tag tone="outline"><Lock className="h-3 w-3" />Read-only</Tag> : <Tag tone="solid"><ShieldCheck className="h-3 w-3" />Can review</Tag>}</div>
                <p className="mt-1 text-[13px] leading-snug text-navy/55">{r.summary}</p>
              </div>
            </div>
            <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center">
              <Donut size={136} thickness={15} sub="assigned" segments={STATUSES.map((s) => ({ label: titleCase(s), value: r.by_status[s], color: STATUS_HEX[s] }))} />
              <div className="flex-1 space-y-2.5">
                {STATUSES.map((s) => (
                  <Link key={s} to={`/applications?reviewer_role=${r.reviewer_role}&status=${s}`} className="flex items-center gap-3 rounded-lg px-2 py-1 hover:bg-navy/[0.03]">
                    <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: STATUS_HEX[s] }} />
                    <span className="flex-1 text-[13px] text-navy/70">{titleCase(s)}</span>
                    <span className="text-[14px] font-extrabold tabular-nums">{r.by_status[s]}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-navy/30" />
                  </Link>
                ))}
              </div>
            </div>
            <div className="grid gap-5 border-t border-navy/[0.06] p-6 sm:grid-cols-2">
              <div>
                <p className="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-navy/40">Workflow actions</p>
                {r.workflow_actions.length ? <div className="flex flex-wrap gap-1.5">{r.workflow_actions.map((a) => <Tag key={a} tone="green"><Check className="h-3 w-3" />{a}</Tag>)}</div>
                  : <p className="text-[13px] text-navy/50">None. This role cannot change status.</p>}
              </div>
              <div>
                <p className="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-navy/40">Other permissions</p>
                <div className="flex flex-wrap gap-1.5">{r.permissions.map((p) => <Tag key={p}>{titleCase(p)}</Tag>)}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Card className="mt-6" padded={false} title="Review queue" subtitle={canReassign ? 'As owner you can reassign the reviewer role inline. Recruiters can then act on it.' : 'Only owners can reassign reviewer roles.'}>
        <div className="border-b border-navy/[0.06] px-6 pt-2">
          <Tabs<ReviewerRole> value={tab} onChange={setTab} items={(['recruiter', 'viewer'] as ReviewerRole[]).map((t) => ({ value: t, label: `${titleCase(t)} queue`, count: summary.data?.find((x) => x.reviewer_role === t)?.total }))} />
        </div>
        {queue.error ? <ErrorState message={queue.error} onRetry={queue.reload} /> : !queue.data ? <LoadingRows /> : queue.data.items.length === 0 ? <EmptyState title="No applications assigned" /> : (
          <Table minWidth={760} head={<>{['Application', 'Role', 'Stage', 'Recruiter state', 'Submitted', 'Reviewer role'].map((h) => <th key={h} className="tf-th">{h}</th>)}</>}>
            {queue.data.items.map((a) => (
              <tr key={a.application_id} className="tf-row">
                <td className="tf-td"><Link className="tf-mono font-semibold hover:text-forest" to={`/applications/${a.application_id}`}>{a.application_id}</Link></td>
                <td className="tf-td">{titleCase(a.role)}</td>
                <td className="tf-td"><StageTrack status={a.status} withLabel={false} /></td>
                <td className="tf-td"><StatusBadge status={a.status} label={a.recruiter_state} /></td>
                <td className="tf-td text-navy/60"><SubmittedDate app={a} /></td>
                <td className="tf-td">
                  {canReassign ? (
                    <select className="tf-input tf-select h-9 w-36" value={a.reviewer_role} disabled={busy === a.application_id}
                      onChange={(e) => reassign(a.application_id, e.target.value as ReviewerRole)} aria-label={`Reviewer role for ${a.application_id}`}>
                      <option value="recruiter">Recruiter</option><option value="viewer">Viewer</option>
                    </select>
                  ) : <Tag tone={a.reviewer_role === 'recruiter' ? 'green' : 'neutral'}>{titleCase(a.reviewer_role)}</Tag>}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
