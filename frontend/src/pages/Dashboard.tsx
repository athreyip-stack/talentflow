import { ArrowRight, BarChart3, CheckCircle2, Clock3, FileText, GitBranch, Info, PieChart, RefreshCw, Users, Zap } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { APP_ROLE_OPTIONS, CandidateCell, REVIEWER_OPTIONS } from '../components/shared';
import {
  Avatar, Card, Donut, EmptyState, ErrorState, KpiCard, Legend, Notice, OutcomeBadge, STATUS_HEX, Select, Skeleton,
  StageTrack, Table, Tag, cx, fmtRelative, pct, titleCase,
} from '../components/ui';
import { useApi } from '../hooks/useApi';
import { useRole } from '../hooks/useRole';
import { api } from '../services/api';
import type { Status } from '../types';

const STATUSES: Status[] = ['pending', 'open', 'closed'];
const STAGE_LINKS = ['Start review', 'Close application'];

function HeroRing({ label, hint, value }: { label: string; hint: string; value?: number }) {
  const r = 34; const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center rounded-2xl bg-white/[0.06] px-3 py-4 text-center ring-1 ring-inset ring-white/10 sm:px-5">
      <div className="relative h-[84px] w-[84px]">
        <svg viewBox="0 0 84 84" className="-rotate-90" aria-hidden="true">
          <circle cx="42" cy="42" r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="8" />
          <circle cx="42" cy="42" r={r} fill="none" stroke="#FFFFFF" strokeWidth="8" strokeLinecap="round"
            strokeDasharray={`${((value ?? 0) / 100) * c} ${c}`} className="transition-[stroke-dasharray] duration-700" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[18px] font-extrabold tabular-nums">{value === undefined ? '–' : `${value}%`}</span>
      </div>
      <p className="mt-2.5 text-[12.5px] font-bold">{label}</p>
      <p className="text-[11px] text-white/50">{hint}</p>
    </div>
  );
}

export default function Dashboard() {
  const [role, setRole] = useState('');
  const [reviewer, setReviewer] = useState('');
  const nav = useNavigate();
  const { role: actor } = useRole();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const { data, loading, error, reload } = useApi(() => api.dashboard({ role, reviewer_role: reviewer }), [role, reviewer]);
  const t = data?.totals;
  const qs = (extra: string) => `/applications?${[extra, role && `role=${role}`, reviewer && `reviewer_role=${reviewer}`].filter(Boolean).join('&')}`;
  const rawMax = data ? Math.max(1, ...Object.values(data.role_status_matrix).map((r) => STATUSES.reduce((a, s) => a + (r[s] || 0), 0))) : 1;
  const step = Math.max(1, Math.ceil(rawMax / 4));
  const roleMax = step * 4;
  const ticks = [4, 3, 2, 1, 0].map((i) => i * step);

  return (
    <>
      <section className="relative mb-6 overflow-hidden rounded-2xl bg-navy px-6 py-7 text-white shadow-[0_18px_40px_-20px_rgba(16,35,63,0.8)] sm:px-8">
        <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]" aria-hidden="true">
          <defs><pattern id="tf-grid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="#FFFFFF" strokeWidth="1" /></pattern></defs>
          <rect width="100%" height="100%" fill="url(#tf-grid)" />
        </svg>
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-forest/60 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col gap-7 xl:flex-row xl:items-center xl:justify-between">
          <div className="max-w-xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">Recruitment overview · {today}</p>
            <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.02em]">{greeting}, {titleCase(actor)}</h1>
            <p className="mt-2 text-[14px] leading-relaxed text-white/70">
              {t ? <>Your pipeline holds <b className="text-white">{t.applications} applications</b>. {t.open} are under review and {t.pending} are waiting to be picked up.</> : 'Loading your pipeline…'}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Select value={role} onChange={setRole} options={APP_ROLE_OPTIONS} placeholder="All application roles" className="w-48" />
              <Select value={reviewer} onChange={setReviewer} options={REVIEWER_OPTIONS} placeholder="All reviewer roles" className="w-44" />
              <button onClick={reload} className="inline-flex h-10 items-center gap-2 rounded-lg bg-white/10 px-4 text-[13.5px] font-semibold text-white ring-1 ring-inset ring-white/20 transition-colors hover:bg-white/15">
                <RefreshCw className={cx('h-4 w-4', loading && 'animate-spin')} />Refresh
              </button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 sm:gap-5">
            {[
              { label: 'Review coverage', hint: 'opened or closed', value: t ? pct(t.open + t.closed, t.applications) : undefined },
              { label: 'Closure rate', hint: 'reached final state', value: t ? pct(t.closed, t.applications) : undefined },
              { label: 'Recruiter-assigned', hint: 'reviewable now', value: t && data ? pct(data.by_reviewer_role.find((r) => r.reviewer_role === 'recruiter')?.count || 0, t.applications) : undefined },
            ].map((m) => <HeroRing key={m.label} {...m} />)}
          </div>
        </div>
      </section>

      {error && <div className="tf-card mb-6"><ErrorState message={error} onRetry={reload} /></div>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard highlight label="Total applications" value={t?.applications} icon={<FileText />} caption="All records in the database" to={qs('')} />
        <KpiCard label="Total candidates" value={t?.candidates} icon={<Users />} tone="navy" caption="Synthetic profiles, one per application" to="/candidates" />
        <KpiCard label="Pending" value={t?.pending} icon={<Clock3 />} tone="muted" share={t ? pct(t.pending, t.applications) : undefined} caption={t ? `${pct(t.pending, t.applications)}% awaiting review` : undefined} to={qs('status=pending')} />
        <KpiCard label="Open · under review" value={t?.open} icon={<Zap />} share={t ? pct(t.open, t.applications) : undefined} caption={t ? `${pct(t.open, t.applications)}% in review by recruiters` : undefined} to={qs('status=open')} />
        <KpiCard label="Closed" value={t?.closed} icon={<CheckCircle2 />} tone="navy" share={t ? pct(t.closed, t.applications) : undefined} caption={t ? `${pct(t.closed, t.applications)}% reached the final state` : undefined} to={qs('status=closed')} />
      </div>

      {!!t?.non_iso_dates && (
        <div className="mt-5"><Notice icon={<Info className="h-4 w-4" />}>
          <b className="text-navy">{t.non_iso_dates} of {t.applications}</b> submitted dates are placeholder text (for example “Submitted Date 1”) rather than ISO dates. They are kept exactly as supplied, so the dashboard does not draw date-based trends.
        </Notice></div>
      )}

      <div className="mt-6">
        <Card icon={<GitBranch />} title="Recruitment pipeline" subtitle="Where every application sits in the workflow. Select a stage to open it."
          actions={<Link to="/workflow" className="inline-flex items-center gap-1 text-[12.5px] font-bold text-forest hover:underline">Workflow rules <ArrowRight className="h-3.5 w-3.5" /></Link>}>
          {!data ? <Skeleton className="h-44 w-full" /> : (
            <div className="flex flex-col items-stretch gap-3 md:flex-row md:items-center">
              {data.by_status.map((s, i) => (
                <div key={s.status} className="contents">
                  <button onClick={() => nav(qs(`status=${s.status}`))}
                    className={cx('group flex-1 rounded-xl border p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-pop)]',
                      s.status === 'open' ? 'border-forest/30 bg-forest/[0.04]' : 'border-navy/[0.08] bg-white')}>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-navy/40">Stage {i + 1}</span>
                      <StageTrack status={s.status} withLabel={false} />
                    </div>
                    <p className="mt-3 text-[17px] font-extrabold tracking-tight">{titleCase(s.status)}</p>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-[34px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{s.count}</span>
                      <span className="text-[12px] font-semibold text-navy/45">{pct(s.count, t!.applications)}%</span>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-navy/[0.07] pt-3 text-[12px]">
                      <div><dt className="text-navy/45">Candidate sees</dt><dd className="mt-0.5 font-bold">{s.candidate_state}</dd></div>
                      <div><dt className="text-navy/45">Recruiter sees</dt><dd className="mt-0.5 font-bold">{s.recruiter_state}</dd></div>
                    </dl>
                  </button>
                  {i < 2 && (
                    <div className="flex shrink-0 items-center justify-center md:w-32 md:flex-col">
                      <span className="hidden text-center text-[10.5px] font-bold uppercase leading-tight tracking-wide text-forest md:block">{STAGE_LINKS[i]}</span>
                      <span className="flex items-center md:mt-1.5">
                        <span className="hidden h-[2px] w-10 bg-forest/40 md:block" />
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-forest text-white shadow-sm"><ArrowRight className="h-4 w-4 rotate-90 md:rotate-0" /></span>
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card icon={<PieChart />} title="Status distribution" subtitle={t ? `${t.applications} applications` : undefined}>
          {!data ? <Skeleton className="h-44 w-full" /> : t!.applications === 0 ? <EmptyState title="No applications" /> : (
            <div className="flex flex-col items-center gap-6 sm:flex-row xl:flex-col 2xl:flex-row">
              <Donut segments={data.by_status.map((s) => ({ label: titleCase(s.status), value: s.count, color: STATUS_HEX[s.status] }))} sub="applications" />
              <div className="w-full flex-1">
                <Legend items={data.by_status.map((s) => ({ label: titleCase(s.status), value: s.count, color: STATUS_HEX[s.status], meta: `${pct(s.count, t!.applications)}%` }))} />
                <div className="mt-4 border-t border-navy/[0.07] pt-4">
                  <p className="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-navy/40">Reviewer assignment</p>
                  {data.by_reviewer_role.map((r) => (
                    <div key={r.reviewer_role} className="mb-2.5 last:mb-0">
                      <div className="mb-1 flex justify-between text-[12.5px]"><span className="font-semibold">{titleCase(r.reviewer_role)}</span><span className="tabular-nums text-navy/55">{r.count}</span></div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-navy/[0.06]"><div className={cx('tf-grow h-full rounded-full', r.reviewer_role === 'recruiter' ? 'bg-forest' : 'bg-navy/35')} style={{ width: `${pct(r.count, t!.applications)}%` }} /></div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Card>
        <Card className="xl:col-span-2" icon={<BarChart3 />} title="Applications by role" subtitle="Submitting party, split by workflow state"
          actions={<div className="flex gap-4">{STATUSES.map((s) => <span key={s} className="flex items-center gap-1.5 text-[12px] font-semibold text-navy/60"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: STATUS_HEX[s] }} />{titleCase(s)}</span>)}</div>}>
          {!data ? <Skeleton className="h-64 w-full" /> : (
            <div className="flex gap-3">
              <div className="relative h-64 w-6 text-right text-[10.5px] tabular-nums text-navy/35">{ticks.map((v, i) => <span key={i} className="absolute right-0 -translate-y-1/2" style={{ top: `${i * 25}%` }}>{v}</span>)}</div>
              <div className="relative flex-1">
                <div className="pointer-events-none absolute inset-x-0 top-0 flex h-64 flex-col justify-between">{ticks.map((_, i) => <span key={i} className="border-t border-dashed border-navy/[0.08]" />)}</div>
                <div className="relative flex h-64 items-end justify-around gap-6 px-4">
                  {Object.entries(data.role_status_matrix).map(([r, row]) => {
                    const total = STATUSES.reduce((a, s) => a + (row[s] || 0), 0);
                    return (
                      <Link key={r} to={qs(`role=${r}`)} className="group flex h-full w-full max-w-[120px] flex-col items-center justify-end" title={`${titleCase(r)}: ${total}`}>
                        <span className="mb-1.5 text-[13px] font-extrabold tabular-nums">{total}</span>
                        <div className="tf-rise flex w-full max-w-[64px] flex-col-reverse overflow-hidden rounded-t-lg transition-opacity group-hover:opacity-85" style={{ height: `${(total / roleMax) * 100}%` }}>
                          {STATUSES.map((s) => row[s] ? <div key={s} style={{ height: `${(row[s] / Math.max(1, total)) * 100}%`, background: STATUS_HEX[s] }} className="border-t border-white/60 first:border-t-0" title={`${titleCase(s)}: ${row[s]}`} /> : null)}
                        </div>
                      </Link>
                    );
                  })}
                </div>
                <div className="mt-2 flex justify-around gap-6 border-t border-navy/10 px-4 pt-2.5">
                  {Object.entries(data.role_status_matrix).map(([r, row]) => (
                    <div key={r} className="w-full max-w-[120px] text-center">
                      <p className="text-[13px] font-bold">{titleCase(r)}</p>
                      <p className="text-[11px] tabular-nums text-navy/45">{row.pending || 0} · {row.open || 0} · {row.closed || 0}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Card>

      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3 xl:items-start">
        <Card className="xl:col-span-2" title="Recent applications" subtitle="Most recently created or updated" padded={false}
          actions={<Link to="/applications" className="inline-flex items-center gap-1 text-[12.5px] font-bold text-forest hover:underline">View all applications <ArrowRight className="h-3.5 w-3.5" /></Link>}>
          {!data ? <div className="p-6"><Skeleton className="h-48 w-full" /></div> : data.recent_applications.length === 0 ? <EmptyState title="No applications yet" /> : (
            <Table minWidth={600} head={<>{['Application', 'Candidate', 'Role', 'Stage', 'Reviewer'].map((h) => <th key={h} className="tf-th">{h}</th>)}</>}>
              {data.recent_applications.map((a) => (
                <tr key={a.application_id} className="tf-row cursor-pointer" onClick={() => nav(`/applications/${a.application_id}`)}>
                  <td className="tf-td tf-mono whitespace-nowrap font-semibold text-navy">{a.application_id}</td>
                  <td className="tf-td"><CandidateCell app={a} /></td>
                  <td className="tf-td">{titleCase(a.role)}</td>
                  <td className="tf-td"><StageTrack status={a.status} /></td>
                    <td className="tf-td"><Tag tone={a.reviewer_role === 'recruiter' ? 'green' : 'neutral'}>{titleCase(a.reviewer_role)}</Tag></td>
                  </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card title="Recent activity" subtitle="Latest actions across the platform" padded={false}
          actions={<Link to="/activity" className="text-[12.5px] font-bold text-forest hover:underline">View all</Link>}>
          {!data ? <div className="p-6"><Skeleton className="h-64 w-full" /></div> : data.recent_activity.length === 0 ? <EmptyState title="No activity yet" /> : (
            <ul className="px-3 pb-3">
              {data.recent_activity.slice(0, 7).map((e) => (
                <li key={e.id} className="flex items-start gap-3 rounded-lg px-3 py-2.5 hover:bg-navy/[0.02]">
                  <Avatar text={e.actor_role.slice(0, 2)} tone={e.outcome === 'denied' ? 'navy' : e.actor_role === 'system' ? 'muted' : 'green'} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[12.5px] leading-snug text-navy/80">{e.description}</p>
                    <p className="mt-1 text-[11px] text-navy/40">{titleCase(e.actor_role)} · {fmtRelative(e.created_at)}</p>
                  </div>
                  {e.outcome !== 'success' && <OutcomeBadge outcome={e.outcome} />}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
