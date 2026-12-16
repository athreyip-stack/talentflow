import { ArrowUpRight, FileText, Info, LayoutGrid, List, Search, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { APP_ROLE_OPTIONS, NewApplicationButton, REVIEWER_OPTIONS } from '../components/shared';
import {
  Avatar, EmptyState, ErrorState, FilterChip, LoadingRows, Notice, PageHeader, Pagination, Segmented, Select, StageTrack, StatusBadge, Table, Tabs, Tag,
  candidateInitials, cx, titleCase,
} from '../components/ui';
import { useApi, useDebounced } from '../hooks/useApi';
import { api } from '../services/api';
import type { Candidate } from '../types';

type View = 'cards' | 'table';
type StateTab = '' | 'pending' | 'open' | 'closed';

function CandidateCard({ c }: { c: Candidate }) {
  return (
    <div className="tf-card group flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:border-navy/15 hover:shadow-[var(--shadow-pop)]">
      <div className="flex items-start gap-3">
        <Avatar text={candidateInitials(c.display_name, c.candidate_ref)} tone={c.display_name ? 'navy' : 'muted'} size="md" />
        <div className="min-w-0 flex-1">
          <Link to={`/candidates/${c.candidate_ref}`} className="block truncate text-[14.5px] font-bold text-navy hover:text-forest">{c.display_name || c.candidate_ref}</Link>
          <p className="mt-1 flex items-center gap-1.5 text-[12px] text-navy/45">{c.display_name && <span className="tf-mono">{c.candidate_ref}</span>}{c.is_synthetic && <Tag>Synthetic profile</Tag>}</p>
        </div>
        <StatusBadge status={c.status} label={c.candidate_state} size="sm" />
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-[12.5px]">
        <div><dt className="text-navy/40">Application</dt><dd className="tf-mono mt-0.5 font-medium text-navy">{c.application_id}</dd></div>
        <div><dt className="text-navy/40">Applied as</dt><dd className="mt-0.5 font-semibold">{titleCase(c.application_role)}</dd></div>
        <div><dt className="text-navy/40">Reviewer</dt><dd className="mt-0.5 font-semibold">{titleCase(c.reviewer_role)}</dd></div>
        <div><dt className="text-navy/40">Stage</dt><dd className="mt-1"><StageTrack status={c.status} withLabel={false} /></dd></div>
      </dl>
      <div className="mt-5 flex gap-2 border-t border-navy/[0.06] pt-4">
        <Link to={`/candidates/${c.candidate_ref}`} className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-forest/[0.08] text-[12.5px] font-bold text-forest transition-colors hover:bg-forest/[0.14]"><UserRound className="h-3.5 w-3.5" />Profile</Link>
        <Link to={`/applications/${c.application_id}`} className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-navy/[0.12] text-[12.5px] font-bold text-navy transition-colors hover:border-navy/25"><FileText className="h-3.5 w-3.5" />Application</Link>
      </div>
    </div>
  );
}

export default function Candidates() {
  const nav = useNavigate();
  const [view, setView] = useState<View>(() => (localStorage.getItem('talentflow.candidateView') as View) || 'cards');
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [state, setState] = useState<StateTab>('');
  const [role, setRole] = useState('');
  const [reviewer, setReviewer] = useState('');
  const [offset, setOffset] = useState(0);
  const limit = view === 'cards' ? 12 : 15;
  const { data, loading, error, reload } = useApi(() => api.candidates({ q: dq, state, role, limit: reviewer ? 500 : limit, offset: reviewer ? 0 : offset }), [dq, state, role, reviewer, offset, limit]);
  const counts = useApi(() => api.dashboard({ role }), [role]);
  const t = counts.data?.totals;
  const items = (data?.items || []).filter((c) => !reviewer || c.reviewer_role === reviewer);
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { setOffset(0); fn(v); };
  const switchView = (v: View) => { setView(v); setOffset(0); localStorage.setItem('talentflow.candidateView', v); };
  const filtered = !!(dq || role || reviewer);

  return (
    <>
      <PageHeader eyebrow="Talent pool" title="Candidates" description="Every candidate profile and where it stands in the workflow."
        actions={<NewApplicationButton label="Add candidate" candidateFocus onCreated={(a) => nav(`/candidates/${a.candidate?.candidate_ref}`)} />} />

      <div className="mb-6"><Notice icon={<Info className="h-4 w-4" />}>
        The supplied dataset contains no candidate identities (no names, emails or contact details), so each application has a <b className="text-navy">synthetic</b> candidate reference (CAND-xxxx). Display names and notes are optional and entered in TalentFlow. They never come from the source data.
      </Notice></div>

      <div className="tf-card">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-navy/[0.06] px-6 pt-4">
          <Tabs<StateTab> value={state} onChange={reset(setState)} items={[
            { value: '', label: 'All candidates', count: t?.candidates },
            { value: 'pending', label: 'Submitted', count: t?.pending },
            { value: 'open', label: 'Under review', count: t?.open },
            { value: 'closed', label: 'Closed', count: t?.closed },
          ]} />
          <div className="pb-3"><Segmented<View> value={view} onChange={switchView} items={[{ value: 'cards', label: 'Cards', icon: <LayoutGrid className="h-3.5 w-3.5" /> }, { value: 'table', label: 'Table', icon: <List className="h-3.5 w-3.5" /> }]} /></div>
        </div>
        <div className="flex flex-wrap items-center gap-3 px-6 py-4">
          <label className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy/40" />
            <input className="tf-input pl-10" placeholder="Search by candidate ref, display name or application ID" value={q} onChange={(e) => { setOffset(0); setQ(e.target.value); }} aria-label="Search candidates" />
          </label>
          <Select value={role} onChange={reset(setRole)} options={APP_ROLE_OPTIONS} placeholder="All application roles" className="w-52" />
          <Select value={reviewer} onChange={reset(setReviewer)} options={REVIEWER_OPTIONS} placeholder="All reviewer roles" className="w-48" />
        </div>
        {filtered && (
          <div className="flex flex-wrap items-center gap-2 px-6 pb-4">
            <span className="text-[12px] font-semibold text-navy/45">Filters:</span>
            {dq && <FilterChip label={`“${dq}”`} onRemove={() => setQ('')} />}
            {role && <FilterChip label={`Role: ${titleCase(role)}`} onRemove={() => setRole('')} />}
            {reviewer && <FilterChip label={`Reviewer: ${titleCase(reviewer)}`} onRemove={() => setReviewer('')} />}
            <button className="text-[12px] font-bold text-navy/50 hover:text-navy" onClick={() => { setQ(''); setRole(''); setReviewer(''); }}>Clear all</button>
          </div>
        )}

        {error ? <ErrorState message={error} onRetry={reload} /> : !data ? <LoadingRows /> : items.length === 0 ? (
          <EmptyState title="No candidates found" message="Adjust the search or filters to see more candidates." />
        ) : view === 'cards' ? (
          <div className={cx('grid gap-4 border-t border-navy/[0.06] bg-navy/[0.015] p-6 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4', loading && 'opacity-60')}>
            {items.map((c) => <CandidateCard key={c.candidate_ref} c={c} />)}
          </div>
        ) : (
          <Table className={cx(loading && 'opacity-60')} minWidth={900} head={<>{['Candidate', 'Application', 'Applied as', 'Stage', 'Candidate state', 'Reviewer', ''].map((h) => <th key={h} className="tf-th">{h}</th>)}</>}>
            {items.map((c) => (
              <tr key={c.candidate_ref} className="tf-row cursor-pointer" onClick={() => nav(`/candidates/${c.candidate_ref}`)}>
                <td className="tf-td">
                  <span className="flex items-center gap-3 whitespace-nowrap">
                    <Avatar text={candidateInitials(c.display_name, c.candidate_ref)} tone={c.display_name ? 'navy' : 'muted'} size="sm" />
                    <span className="leading-tight"><span className="block font-semibold text-navy">{c.display_name || c.candidate_ref}</span>
                      <span className="text-[11px] text-navy/40">{c.display_name ? c.candidate_ref : 'Synthetic profile'}</span></span>
                  </span>
                </td>
                <td className="tf-td tf-mono whitespace-nowrap font-semibold">{c.application_id}</td>
                <td className="tf-td">{titleCase(c.application_role)}</td>
                <td className="tf-td"><StageTrack status={c.status} /></td>
                <td className="tf-td"><StatusBadge status={c.status} label={c.candidate_state} /></td>
                <td className="tf-td">{titleCase(c.reviewer_role)}</td>
                <td className="tf-td w-12 text-right"><span className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-navy/40 group-hover:text-forest"><ArrowUpRight className="h-4 w-4" /></span></td>
              </tr>
            ))}
          </Table>
        )}
        {data && !reviewer && <Pagination total={data.total} limit={limit} offset={offset} onChange={setOffset} noun="candidates" />}
        {data && reviewer && <p className="border-t border-navy/[0.06] px-6 py-3.5 text-[12.5px] text-navy/55">Showing <b className="text-navy">{items.length}</b> candidates assigned to the {reviewer} reviewer role</p>}
      </div>
    </>
  );
}
