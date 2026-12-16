import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  APP_ROLE_OPTIONS, CandidateCell, REVIEWER_OPTIONS, RowActions, SubmittedDate, TransitionDialog,
} from '../components/shared';
import {
  Button, EmptyState, ErrorState, FilterChip, LoadingRows, PageHeader, Pagination, Select, StageTrack, StatusBadge, Tabs, Tag, cx, titleCase,
} from '../components/ui';
import { useApi, useDebounced } from '../hooks/useApi';
import { api } from '../services/api';
import type { Application, TransitionOption } from '../types';

const LIMIT = 12;
const COLS: { key: string | null; label: string }[] = [
  { key: 'application_id', label: 'Application ID' },
  { key: null, label: 'Candidate' },
  { key: 'role', label: 'Role' },
  { key: 'status', label: 'Status' },
  { key: 'submitted_date', label: 'Submitted date' },
  { key: 'reviewer_role', label: 'Reviewer role' },
  { key: null, label: 'Actions' },
];
const ORIGINS = [{ value: 'seed', label: 'Supplied dataset' }, { value: 'import', label: 'Imported' }, { value: 'manual', label: 'Created in app' }];

/** Shows the first action the acting role may run, so the most common step is one click away. */
function QuickAction({ app, onDone }: { app: Application; onDone: () => void }) {
  const [pending, setPending] = useState<TransitionOption | null>(null);
  const first = (app.available_transitions || []).find((o) => o.allowed);
  if (!first) return null;
  return (
    <>
      <Button size="sm" variant={first.to_status === 'closed' ? 'secondary' : 'subtle'} onClick={(e) => { e.stopPropagation(); setPending(first); }}>{first.label}</Button>
      <TransitionDialog app={app} option={pending} onClose={() => setPending(null)} onDone={onDone} />
    </>
  );
}

export default function Applications() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const [q, setQ] = useState(params.get('q') || '');
  const dq = useDebounced(q);
  const status = params.get('status') || '';
  const role = params.get('role') || '';
  const reviewer = params.get('reviewer_role') || '';
  const origin = params.get('origin') || '';
  const sort = params.get('sort') || 'application_id';
  const order = params.get('order') || 'asc';
  const offset = Number(params.get('offset') || 0);

  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v); else p.delete(k);
    if (k !== 'offset') p.delete('offset');
    setParams(p, { replace: true });
  };
  useEffect(() => { setQ(params.get('q') || ''); }, [params.get('q')]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if ((params.get('q') || '') !== dq) setParam('q', dq); }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data, loading, error, reload } = useApi(
    () => api.applications({ q: params.get('q'), status, role, reviewer_role: reviewer, origin, sort, order, limit: LIMIT, offset }),
    [params.toString()],
  );
  const counts = useApi(() => api.dashboard({ role, reviewer_role: reviewer }), [role, reviewer, data]);
  const t = counts.data?.totals;
  const filtered = !!(params.get('q') || role || reviewer || origin);

  const toggleSort = (key: string) => {
    const p = new URLSearchParams(params);
    p.set('sort', key); p.set('order', sort === key && order === 'asc' ? 'desc' : 'asc');
    setParams(p, { replace: true });
  };

  return (
    <>
      <PageHeader eyebrow="Pipeline records" title="Applications" description="Every application with its original source values. Status changes only through the recruitment workflow. Use New application in the top bar to add one." />

      <div className="tf-card">
        <div className="border-b border-navy/[0.06] px-6 pt-4">
          <Tabs value={status} onChange={(v) => setParam('status', v)} items={[
            { value: '', label: 'All applications', count: t?.applications },
            { value: 'pending', label: 'Pending', count: t?.pending },
            { value: 'open', label: 'Open', count: t?.open },
            { value: 'closed', label: 'Closed', count: t?.closed },
          ]} />
        </div>
        <div className="flex flex-wrap items-center gap-3 px-6 py-4">
          <label className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy/40" />
            <input className="tf-input pl-10" placeholder="Search application ID, candidate or submitted date" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search applications" />
          </label>
          <Select value={role} onChange={(v) => setParam('role', v)} options={APP_ROLE_OPTIONS} placeholder="All roles" className="w-40" />
          <Select value={reviewer} onChange={(v) => setParam('reviewer_role', v)} options={REVIEWER_OPTIONS} placeholder="All reviewers" className="w-40" />
          <Select value={origin} onChange={(v) => setParam('origin', v)} options={ORIGINS} placeholder="All origins" className="w-44" />
        </div>
        {filtered && (
          <div className="flex flex-wrap items-center gap-2 px-6 pb-4">
            <span className="text-[12px] font-semibold text-navy/45">Filters:</span>
            {params.get('q') && <FilterChip label={`“${params.get('q')}”`} onRemove={() => { setQ(''); setParam('q', ''); }} />}
            {role && <FilterChip label={`Role: ${titleCase(role)}`} onRemove={() => setParam('role', '')} />}
            {reviewer && <FilterChip label={`Reviewer: ${titleCase(reviewer)}`} onRemove={() => setParam('reviewer_role', '')} />}
            {origin && <FilterChip label={`Origin: ${ORIGINS.find((o) => o.value === origin)?.label}`} onRemove={() => setParam('origin', '')} />}
            <button className="text-[12px] font-bold text-navy/50 hover:text-navy" onClick={() => { setQ(''); setParams(status ? { status } : {}, { replace: true }); }}>Clear all</button>
          </div>
        )}

        {error ? <ErrorState message={error} onRetry={reload} /> : !data && loading ? <LoadingRows /> : data && data.items.length === 0 ? (
          <EmptyState title={filtered || status ? 'No applications match these filters' : 'No applications yet'} message={filtered || status ? 'Try another tab, or clear a filter.' : 'Import a CSV or create an application to get started.'} />
        ) : data && (
          <div className={cx('overflow-x-auto transition-opacity', loading && 'opacity-60')}>
            <table className="w-full min-w-[980px]">
              <thead className="border-y border-navy/[0.06] bg-navy/[0.02]">
                <tr>{COLS.map((c) => (
                  <th key={c.label} className={cx('tf-th', c.label === 'Actions' && 'text-right')}>
                    {c.key ? (
                      <button onClick={() => toggleSort(c.key!)} className={cx('inline-flex items-center gap-1 uppercase hover:text-navy', sort === c.key && 'text-forest')}>
                        {c.label}{sort === c.key ? (order === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 opacity-40" />}
                      </button>
                    ) : c.label}
                  </th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-navy/[0.05]">
                {data.items.map((a) => (
                  <tr key={a.application_id} className="tf-row cursor-pointer" onClick={() => nav(`/applications/${a.application_id}`)}>
                    <td className="tf-td whitespace-nowrap"><span className="tf-mono block font-semibold text-navy">{a.application_id}</span><span className="text-[11px] text-navy/40">{a.origin === 'seed' ? 'Supplied dataset' : a.origin === 'import' ? `Import batch #${a.import_batch_id}` : 'Created in TalentFlow'}</span></td>
                    <td className="tf-td"><CandidateCell app={a} /></td>
                    <td className="tf-td font-medium">{titleCase(a.role)}</td>
                    <td className="tf-td"><div className="flex flex-col gap-1.5"><StatusBadge status={a.status} size="sm" /><StageTrack status={a.status} withLabel={false} /></div></td>
                    <td className="tf-td text-navy/60"><SubmittedDate app={a} /></td>
                    <td className="tf-td"><Tag tone={a.reviewer_role === 'recruiter' ? 'green' : 'neutral'}>{titleCase(a.reviewer_role)}</Tag></td>
                    <td className="tf-td" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5"><QuickAction app={a} onDone={reload} /><RowActions app={a} onDone={reload} /></div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination total={data.total} limit={LIMIT} offset={offset} onChange={(o) => setParam('offset', String(o))} noun="applications" />}
      </div>
    </>
  );
}
