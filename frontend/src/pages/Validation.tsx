import { CheckCircle2, ChevronDown, ClipboardCheck, Download, History, Play, Terminal, Timer, XCircle } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useToast } from '../components/Toast';
import {
  Button, Card, Donut, EmptyState, ErrorState, IconChip, LoadingRows, PageHeader, Segmented, Skeleton, Tabs, cx, fmtDateTime, pct,
} from '../components/ui';
import { useApi } from '../hooks/useApi';
import { useRole } from '../hooks/useRole';
import { api } from '../services/api';
import type { ValidationResult } from '../types';

type ResultTab = 'all' | 'passed' | 'failed';

function ResultPill({ passed }: { passed: boolean }) {
  return passed
    ? <span className="inline-flex items-center gap-1 rounded-full bg-forest px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-white"><CheckCircle2 className="h-3.5 w-3.5" />PASSED</span>
    : <span className="inline-flex items-center gap-1 rounded-full bg-navy px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-white"><XCircle className="h-3.5 w-3.5" />FAILED</span>;
}

function Stat({ label, value, icon, strong }: { label: string; value: string | number; icon: React.ReactNode; strong?: boolean }) {
  return (
    <div className={cx('rounded-xl p-4', strong ? 'bg-forest text-white' : 'bg-navy/[0.03]')}>
      <div className="flex items-center gap-1.5 whitespace-nowrap"><span className={cx('[&_svg]:h-4 [&_svg]:w-4', strong ? 'text-white/70' : 'text-navy/40')}>{icon}</span><p className={cx('text-[12px] font-semibold', strong ? 'text-white/75' : 'text-navy/50')}>{label}</p></div>
      <p className="mt-2 whitespace-nowrap text-[24px] font-extrabold leading-none tracking-tight tabular-nums">{value}</p>
    </div>
  );
}

export default function Validation() {
  const { can } = useRole();
  const toast = useToast();
  const runs = useApi(() => api.validationRuns(), []);
  const [selected, setSelected] = useState<number | null>(null);
  const run = useApi(() => (selected ? api.validationRun(selected) : Promise.resolve(null)), [selected]);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<ResultTab>('all');
  const [cat, setCat] = useState('all');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => { if (selected === null && runs.data?.length) setSelected(runs.data[0].id); }, [runs.data, selected]);

  const execute = async () => {
    setBusy(true);
    try {
      const r = await api.runValidation();
      toast.push(r.failed ? 'error' : 'success', `Validation run #${r.id}`, `${r.passed} of ${r.total} tests passed in ${r.duration_ms} ms.`);
      setSelected(r.id); runs.reload();
    } catch (e) { toast.fromError(e, 'Validation failed to run'); } finally { setBusy(false); }
  };

  const r = run.data;
  const results = r?.results || [];
  const cats = useMemo(() => Array.from(new Set(results.map((x) => x.category))), [results]);
  const byCat = cats.map((c) => ({ c, total: results.filter((x) => x.category === c).length, passed: results.filter((x) => x.category === c && x.passed).length }));
  const shown = results.filter((x: ValidationResult) => (tab === 'all' || (tab === 'passed') === x.passed) && (cat === 'all' || x.category === cat));
  const rate = r ? pct(r.passed, r.total) : 0;

  return (
    <>
      <PageHeader eyebrow="Quality assurance" title="Validation" description="Runs the real import, workflow and permission code against an isolated copy of the supplied dataset and records what actually happened. No result is hard-coded."
        actions={<>
          {r && <a href={api.validationReportUrl(r.id)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-navy/[0.14] bg-white px-4 text-[13.5px] font-semibold transition-colors hover:border-navy/30"><Download className="h-4 w-4" />Report CSV</a>}
          {can('run_validation') ? <Button icon={<Play className="h-4 w-4" />} loading={busy} onClick={execute}>Run validation suite</Button>
            : <span className="rounded-lg bg-navy/[0.04] px-3 py-2 text-[12.5px] text-navy/55">Your role can view results. Owner or recruiter can run the suite.</span>}
        </>} />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2" icon={<ClipboardCheck />} title={r ? `Run #${r.id} summary` : 'Run summary'} subtitle={r ? `${fmtDateTime(r.created_at)} · executed by ${r.actor_role}` : 'Select or run a validation'}>
          {runs.error ? <ErrorState message={runs.error} onRetry={runs.reload} /> : !runs.data ? <Skeleton className="h-52 w-full" /> : !selected ? (
            <EmptyState title="No validation runs yet" message={can('run_validation') ? 'Run the suite to produce test evidence.' : 'Switch to owner or recruiter to run it.'}
              action={can('run_validation') ? <Button icon={<Play className="h-4 w-4" />} loading={busy} onClick={execute}>Run validation suite</Button> : undefined} />
          ) : run.error ? <ErrorState message={run.error} onRetry={run.reload} /> : !r ? <Skeleton className="h-52 w-full" /> : (
            <div className="flex flex-col gap-8 md:flex-row md:items-center">
              <div className="flex justify-center">
                <Donut size={176} thickness={20} center={`${rate}%`} sub="passed"
                  segments={[{ label: 'Passed', value: r.passed, color: '#164B36' }, { label: 'Failed', value: r.failed, color: '#10233F' }]} />
              </div>
              <div className="flex-1">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <Stat label="Passed" value={r.passed} icon={<CheckCircle2 />} strong />
                  <Stat label="Failed" value={r.failed} icon={<XCircle />} />
                  <Stat label="Total" value={r.total} icon={<ClipboardCheck />} />
                  <Stat label="Duration" value={r.duration_ms < 1000 ? `${r.duration_ms}ms` : `${(r.duration_ms / 1000).toFixed(1)}s`} icon={<Timer />} />
                </div>
                <div className="mt-5 space-y-3">
                  {byCat.map((b) => (
                    <div key={b.c}>
                      <div className="mb-1.5 flex justify-between text-[12.5px]"><span className="font-bold">{b.c}</span><span className="tabular-nums text-navy/55"><b className="text-forest">{b.passed}</b> / {b.total} passed</span></div>
                      <div className="flex h-2 overflow-hidden rounded-full bg-navy/[0.06]">
                        <div className="tf-grow h-full bg-forest" style={{ width: `${pct(b.passed, b.total)}%` }} />
                        <div className="h-full bg-navy" style={{ width: `${pct(b.total - b.passed, b.total)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Card>

        <Card icon={<History />} title="Run history" subtitle="Last 20 runs, newest first" padded={false}>
          {runs.error ? <ErrorState message={runs.error} /> : !runs.data ? <LoadingRows rows={3} /> : runs.data.length === 0 ? <EmptyState title="No runs yet" /> : (
            <ul className="max-h-[300px] space-y-1 overflow-y-auto px-3 pb-3">
              {runs.data.map((x) => (
                <li key={x.id}>
                  <button onClick={() => { setSelected(x.id); setOpen(null); }} className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors', selected === x.id ? 'bg-forest/[0.07] ring-1 ring-inset ring-forest/20' : 'hover:bg-navy/[0.03]')}>
                    <IconChip icon={x.failed ? <XCircle /> : <CheckCircle2 />} tone={x.failed ? 'navy' : 'green'} size="sm" />
                    <div className="min-w-0 flex-1"><p className="text-[13px] font-bold">Run #{x.id}</p><p className="text-[11.5px] text-navy/45">{fmtDateTime(x.created_at)} · {x.actor_role}</p></div>
                    <span className={cx('text-[13px] font-extrabold tabular-nums', x.failed ? 'text-navy' : 'text-forest')}>{x.passed}/{x.total}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {r && (
        <div className="tf-card mt-6">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-navy/[0.06] px-6 pt-5">
            <div className="pb-3"><h2 className="text-[15px] font-bold">Test cases</h2><p className="mt-0.5 text-[12.5px] text-navy/50">Expected versus actual output for every executed case. Select a row for input and evidence.</p></div>
            <div className="flex flex-wrap items-end gap-4">
              {cats.length > 1 && <div className="pb-3"><Segmented value={cat} onChange={setCat} items={[{ value: 'all', label: 'All categories' }, ...cats.map((c) => ({ value: c, label: c }))]} /></div>}
              <Tabs<ResultTab> value={tab} onChange={setTab} items={[{ value: 'all', label: 'All', count: r.total }, { value: 'passed', label: 'Passed', count: r.passed }, { value: 'failed', label: 'Failed', count: r.failed }]} />
            </div>
          </div>
          {shown.length === 0 ? <EmptyState title={tab === 'failed' ? 'No failed tests' : 'No tests match'} message={tab === 'failed' ? 'Every case in this run passed.' : undefined} icon={<CheckCircle2 className="h-5 w-5" />} /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px]">
                <thead className="border-b border-navy/[0.06] bg-navy/[0.02]"><tr>
                  <th className="tf-th w-20">ID</th><th className="tf-th w-64">Test case</th><th className="tf-th">Expected</th><th className="tf-th">Actual output</th><th className="tf-th w-32">Result</th><th className="tf-th w-10" /></tr></thead>
                <tbody className="divide-y divide-navy/[0.05]">
                  {shown.map((x) => {
                    const isOpen = open === x.test_id;
                    return (
                      <Fragment key={x.test_id}>
                        <tr className={cx('tf-row cursor-pointer align-top', isOpen && 'bg-forest/[0.025]')} onClick={() => setOpen(isOpen ? null : x.test_id)} aria-expanded={isOpen}>
                          <td className="tf-td tf-mono font-semibold text-forest">{x.test_id}</td>
                          <td className="tf-td"><p className="font-bold">{x.test_case}</p><p className="mt-0.5 text-[11.5px] text-navy/45">{x.category}</p></td>
                          <td className="tf-td text-[13px] leading-snug">{x.expected}</td>
                          <td className="tf-td text-[13px] leading-snug text-navy/70">{x.observed}</td>
                          <td className="tf-td"><ResultPill passed={x.passed} /></td>
                          <td className="tf-td"><ChevronDown className={cx('h-4 w-4 text-navy/40 transition-transform', isOpen && 'rotate-180')} /></td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-forest/[0.025]">
                            <td />
                            <td colSpan={5} className="px-4 pb-5 pr-6">
                              <div className="grid gap-3 md:grid-cols-2">
                                <div className="rounded-xl border border-navy/[0.08] bg-white p-4"><p className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-navy/40"><Terminal className="h-3.5 w-3.5" />Input</p><p className="text-[13px] leading-relaxed">{x.input}</p></div>
                                <div className="rounded-xl border border-navy/[0.08] bg-white p-4"><p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-navy/40">Evidence</p><p className="text-[13px] leading-relaxed text-navy/75">{x.evidence}</p>
                                  {x.error_details && <p className="mt-2 rounded-lg bg-navy/[0.05] p-2.5 text-[12.5px] font-semibold">{x.error_details}</p>}</div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="border-t border-navy/[0.06] px-6 py-3.5 text-[12px] text-navy/45">The automated backend tests (pytest) check the same rules over HTTP. Run them with <span className="tf-mono text-navy/70">cd backend && pytest</span>. Their output is recorded in docs/TESTING_EVIDENCE.md.</p>
        </div>
      )}
    </>
  );
}
