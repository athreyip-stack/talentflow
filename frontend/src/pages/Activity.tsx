import { Activity, AlertCircle, ClipboardCheck, FileText, GitBranch, Lock, RefreshCw, Search, Settings, ShieldCheck, Upload, UserRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ROLE_OPTIONS } from '../components/shared';
import {
  Avatar, Button, EmptyState, ErrorState, IconChip, LoadingRows, OutcomeBadge, PageHeader, Pagination, Select, Tabs, cx, fmtDateTime, fmtRelative, titleCase,
} from '../components/ui';
import { useApi, useDebounced } from '../hooks/useApi';
import { api } from '../services/api';

const LIMIT = 20;
const CATEGORIES = ['application', 'workflow', 'candidate', 'import', 'validation', 'security', 'system'];
const CAT_ICON: Record<string, ReactNode> = {
  application: <FileText />, workflow: <GitBranch />, candidate: <UserRound />, import: <Upload />,
  validation: <ClipboardCheck />, security: <ShieldCheck />, system: <Settings />,
};

function Tile({ label, value, icon, tone, active, onClick }: { label: string; value?: number; icon: ReactNode; tone: 'green' | 'navy' | 'muted' | 'solid'; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-pressed={active}
      className={cx('tf-card flex items-center gap-4 p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-pop)]', active && 'border-forest ring-2 ring-forest/15')}>
      <IconChip icon={icon} tone={tone} size="lg" />
      <div><p className="text-[12.5px] font-semibold text-navy/55">{label}</p><p className="text-[26px] font-extrabold leading-tight tracking-tight tabular-nums">{value ?? '–'}</p></div>
    </button>
  );
}

export default function ActivityPage() {
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [category, setCategory] = useState('');
  const [outcome, setOutcome] = useState('');
  const [actor, setActor] = useState('');
  const [offset, setOffset] = useState(0);
  const { data, loading, error, reload } = useApi(() => api.activity({ q: dq, category, outcome, actor_role: actor, limit: LIMIT, offset }), [dq, category, outcome, actor, offset]);
  const totals = useApi(async () => {
    const [all, ok, denied, err] = await Promise.all(['', 'success', 'denied', 'error'].map((o) => api.activity({ outcome: o, limit: 1 })));
    return { all: all.total, ok: ok.total, denied: denied.total, err: err.total };
  }, [data]);
  const f = <T,>(fn: (v: T) => void) => (v: T) => { setOffset(0); fn(v); };
  const t = totals.data;

  return (
    <>
      <PageHeader eyebrow="Audit trail" title="Activity History" description="A permanent, database-backed record of every creation, update, workflow transition, import, validation run and refused attempt."
        actions={<Button variant="secondary" icon={<RefreshCw className={cx('h-4 w-4', loading && 'animate-spin')} />} onClick={reload}>Refresh</Button>} />

      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Tile label="All events" value={t?.all} icon={<Activity />} tone="navy" active={outcome === ''} onClick={() => f(setOutcome)('')} />
        <Tile label="Successful" value={t?.ok} icon={<ShieldCheck />} tone="green" active={outcome === 'success'} onClick={() => f(setOutcome)('success')} />
        <Tile label="Permission denied" value={t?.denied} icon={<Lock />} tone="solid" active={outcome === 'denied'} onClick={() => f(setOutcome)('denied')} />
        <Tile label="Errors and rejections" value={t?.err} icon={<AlertCircle />} tone="muted" active={outcome === 'error'} onClick={() => f(setOutcome)('error')} />
      </div>

      <div className="tf-card">
        <div className="border-b border-navy/[0.06] px-6 pt-4">
          <Tabs value={category} onChange={f(setCategory)} items={[{ value: '', label: 'All categories' }, ...CATEGORIES.map((c) => ({ value: c, label: titleCase(c) }))]} />
        </div>
        <div className="flex flex-wrap items-center gap-3 px-6 py-4">
          <label className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy/40" />
            <input className="tf-input pl-10" placeholder="Search descriptions or references" value={q} onChange={(e) => { setOffset(0); setQ(e.target.value); }} aria-label="Search activity" />
          </label>
          <Select value={actor} onChange={f(setActor)} options={[...ROLE_OPTIONS.map((r) => ({ value: r.value, label: r.label })), { value: 'system', label: 'System' }]} placeholder="All actors" className="w-40" />
        </div>
        {error ? <ErrorState message={error} onRetry={reload} /> : !data ? <LoadingRows /> : data.items.length === 0 ? <EmptyState title="No matching activity" message="Try another category or clear the filters." /> : (
          <div className={cx('overflow-x-auto', loading && 'opacity-60')}>
            <table className="w-full min-w-[920px]">
              <thead className="border-y border-navy/[0.06] bg-navy/[0.02]"><tr>{['Event', 'Actor', 'Reference', 'Outcome', 'When'].map((h) => <th key={h} className="tf-th">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-navy/[0.05]">
                {data.items.map((e) => (
                  <tr key={e.id} className="tf-row align-top">
                    <td className="tf-td">
                      <div className="flex gap-3">
                        <IconChip icon={CAT_ICON[e.category] || <Activity />} tone={e.outcome === 'denied' ? 'navy' : e.outcome === 'success' ? 'green' : 'muted'} size="sm" />
                        <div className="min-w-0 max-w-[560px]"><p className="text-[13px] leading-snug text-navy/85">{e.description}</p>
                          <p className="mt-0.5 text-[11.5px] text-navy/40">{titleCase(e.category)} · {e.action}</p></div>
                      </div>
                    </td>
                    <td className="tf-td"><span className="flex items-center gap-2 whitespace-nowrap"><Avatar text={e.actor_role.slice(0, 2)} tone={e.actor_role === 'system' ? 'muted' : 'navy'} size="sm" />{titleCase(e.actor_role)}</span></td>
                    <td className="tf-td tf-mono whitespace-nowrap text-navy/60">{e.entity_ref || '—'}</td>
                    <td className="tf-td"><OutcomeBadge outcome={e.outcome} /></td>
                    <td className="tf-td whitespace-nowrap"><p className="text-[13px] font-semibold">{fmtRelative(e.created_at)}</p><p className="text-[11.5px] text-navy/40">{fmtDateTime(e.created_at)}</p></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination total={data.total} limit={LIMIT} offset={offset} onChange={setOffset} noun="events" />}
      </div>
    </>
  );
}
