import { AlertTriangle, Check, CheckCircle2, Copy, FileJson, FileSpreadsheet, FileUp, History, ListChecks, Upload, XCircle } from 'lucide-react';
import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useToast } from '../components/Toast';
import {
  Button, Card, EmptyState, ErrorState, IconChip, LoadingRows, Modal, Notice, OutcomeBadge, PageHeader, Select, Table, cx, fmtDateTime,
} from '../components/ui';
import { useApi } from '../hooks/useApi';
import { useRole } from '../hooks/useRole';
import { api } from '../services/api';
import type { ImportBatch, ImportPreview, ImportRow } from '../types';

function Metric({ label, value, icon, tone = 'muted' }: { label: string; value: number; icon: ReactNode; tone?: 'green' | 'navy' | 'muted' | 'solid' }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-navy/[0.07] bg-white p-4">
      <IconChip icon={icon} tone={tone} size="sm" />
      <div><p className="text-[11.5px] font-semibold text-navy/50">{label}</p><p className="text-[22px] font-extrabold leading-tight tabular-nums">{value}</p></div>
    </div>
  );
}

function Stepper({ step }: { step: 1 | 2 | 3 }) {
  const steps = ['Choose file', 'Preview & validate', 'Import valid rows'];
  return (
    <ol className="flex items-center gap-2">
      {steps.map((s, i) => {
        const n = i + 1; const done = n < step; const on = n === step;
        return (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold', done ? 'bg-navy text-white' : on ? 'bg-forest text-white ring-4 ring-forest/15' : 'bg-white text-navy/35 ring-1 ring-navy/15')}>{done ? <Check className="h-3.5 w-3.5" /> : n}</span>
            <span className={cx('whitespace-nowrap text-[12.5px] font-bold', on ? 'text-forest' : done ? 'text-navy' : 'text-navy/40')}>{s}</span>
            {i < steps.length - 1 && <span className={cx('h-[2px] flex-1 rounded-full', done ? 'bg-navy' : 'bg-navy/10')} />}
          </li>
        );
      })}
    </ol>
  );
}

function RowsTable({ rows }: { rows: ImportRow[] }) {
  const [filter, setFilter] = useState('');
  const shown = rows.filter((r) => !filter || r.outcome === filter || (filter === 'warnings' && r.warnings.length));
  return (
    <>
      <div className="flex items-center justify-between gap-3 px-6 py-3">
        <p className="text-[12.5px] text-navy/55"><b className="text-navy">{shown.length}</b> of {rows.length} rows</p>
        <Select value={filter} onChange={setFilter} placeholder="All outcomes" className="w-48"
          options={[{ value: 'valid', label: 'Valid' }, { value: 'imported', label: 'Imported' }, { value: 'rejected', label: 'Rejected' }, { value: 'duplicate', label: 'Duplicate' }, { value: 'warnings', label: 'With warnings' }]} />
      </div>
      <div className="max-h-[520px] overflow-auto border-t border-navy/[0.06]">
        <table className="w-full min-w-[900px]">
          <thead className="sticky top-0 z-10 border-b border-navy/[0.06] bg-white"><tr><th className="tf-th w-16">Row</th><th className="tf-th">Application ID</th><th className="tf-th">Outcome</th><th className="tf-th">Errors and warnings</th><th className="tf-th">Original values</th></tr></thead>
          <tbody className="divide-y divide-navy/[0.05]">
            {shown.map((r) => (
              <tr key={r.row_number} className="tf-row align-top">
                <td className="tf-td tabular-nums text-navy/45">{r.row_number}</td>
                <td className="tf-td tf-mono whitespace-nowrap font-semibold">{r.application_id || '—'}</td>
                <td className="tf-td"><OutcomeBadge outcome={r.outcome} /></td>
                <td className="tf-td text-[12.5px] leading-snug">
                  {r.errors.map((e) => <p key={e} className="flex gap-1.5 font-semibold text-navy"><XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{e}</p>)}
                  {r.warnings.map((w) => <p key={w} className="flex gap-1.5 text-navy/55"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{w}</p>)}
                  {!r.errors.length && !r.warnings.length && <span className="flex items-center gap-1.5 text-forest"><CheckCircle2 className="h-3.5 w-3.5" />Clean</span>}
                </td>
                <td className="tf-td tf-mono max-w-[340px] break-all text-[11.5px] text-navy/55">{JSON.stringify(r.raw)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function DataImport() {
  const { can } = useRole();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportBatch | null>(null);
  const [busy, setBusy] = useState<'preview' | 'import' | null>(null);
  const [drag, setDrag] = useState(false);
  const [openBatch, setOpenBatch] = useState<number | null>(null);
  const history = useApi(() => api.imports(), []);
  const batch = useApi(() => (openBatch ? api.importBatch(openBatch) : Promise.resolve(null)), [openBatch]);
  const step: 1 | 2 | 3 = result ? 3 : preview ? (preview.file_errors.length ? 2 : 3) : file ? 2 : 1;

  const choose = (f: File | null) => {
    setPreview(null); setResult(null);
    if (f && !/\.(csv|json)$/i.test(f.name)) { toast.push('error', 'Unsupported file', 'Choose a .csv or .json file.'); return; }
    setFile(f);
  };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files?.[0] || null); };

  const runPreview = async () => {
    if (!file) return;
    setBusy('preview'); setResult(null);
    try { setPreview(await api.previewImport(file)); } catch (e) { toast.fromError(e, 'Preview failed'); } finally { setBusy(null); }
  };
  const runImport = async () => {
    if (!file) return;
    setBusy('import');
    try {
      const b = await api.commitImport(file);
      setResult(b); setPreview(null);
      toast.push(b.status === 'completed' ? 'success' : 'error', b.status === 'completed' ? 'Import complete' : 'Import failed',
        `${b.imported_count} imported, ${b.rejected_count} rejected, ${b.duplicate_count} duplicates.`);
      history.reload();
    } catch (e) { toast.fromError(e, 'Import failed'); } finally { setBusy(null); }
  };

  return (
    <>
      <PageHeader eyebrow="Data pipeline" title="Data Import" description="Upload CSV or JSON records, validate them before anything is saved, then import only the valid rows. Rejected rows are listed with reasons, never dropped silently." />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2" icon={<FileUp />} title="Upload records" subtitle="CSV with a header row, or JSON (an array of objects, like mock-input.json). Max 2 MB.">
          <div className="mb-5"><Stepper step={step} /></div>
          <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
            onClick={() => input.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && input.current?.click()}
            className={cx('flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-11 text-center transition-all',
              drag ? 'border-forest bg-forest/[0.05]' : file ? 'border-forest/40 bg-forest/[0.025]' : 'border-navy/15 bg-navy/[0.015] hover:border-forest/40 hover:bg-forest/[0.02]')}>
            <span className={cx('flex h-14 w-14 items-center justify-center rounded-2xl', file ? 'bg-forest text-white' : 'bg-white text-forest shadow-[var(--shadow-card)]')}>
              {file ? (/\.json$/i.test(file.name) ? <FileJson className="h-6 w-6" /> : <FileSpreadsheet className="h-6 w-6" />) : <Upload className="h-6 w-6" />}
            </span>
            {file ? <><p className="mt-4 text-[15px] font-bold">{file.name}</p><p className="text-[12.5px] text-navy/50">{(file.size / 1024).toFixed(1)} KB · click to choose another file</p></>
              : <><p className="mt-4 text-[15px] font-bold">Drop a file here, or <span className="text-forest underline underline-offset-2">browse</span></p><p className="mt-0.5 text-[12.5px] text-navy/50">For example data/practice-data.csv or data/mock-input.json</p></>}
            <input ref={input} type="file" accept=".csv,.json,text/csv,application/json" className="hidden" onChange={(e) => { choose(e.target.files?.[0] || null); e.target.value = ''; }} />
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            {file && <Button variant="ghost" onClick={() => choose(null)}>Clear</Button>}
            <Button variant="secondary" icon={<ListChecks className="h-4 w-4" />} disabled={!file || !can('preview_import')} loading={busy === 'preview'} onClick={runPreview}>Preview and validate</Button>
            {can('import_data')
              ? <Button icon={<Upload className="h-4 w-4" />} disabled={!file || !preview || !!preview.file_errors.length} loading={busy === 'import'} onClick={runImport}>Import valid records</Button>
              : <span className="rounded-lg bg-navy/[0.04] px-3 py-2 text-[12px] text-navy/55">Only owners can import. Your role {can('preview_import') ? 'can preview' : 'cannot preview or import'}.</span>}
          </div>
        </Card>

        <Card title="Expected columns" subtitle="From the supplied data dictionary">
          <ul className="space-y-3.5">
            {[['application_id', 'Text, unique'], ['role', 'owner · agent · requester'], ['status', 'pending · open · closed'], ['submitted_date', 'ISO date/time; other text kept with a warning'], ['reviewer_role', 'recruiter · viewer']].map(([k, v], i) => (
              <li key={k} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-forest/[0.09] text-[11px] font-bold text-forest">{i + 1}</span>
                <div><p className="tf-mono font-semibold">{k}</p><p className="text-[12px] text-navy/50">{v}</p></div></li>
            ))}
          </ul>
          <p className="mt-5 rounded-xl bg-navy/[0.03] p-3 text-[12px] leading-relaxed text-navy/55">Each uploaded file is saved as a new timestamped copy in <span className="tf-mono">data/imports/</span>. Existing records are never overwritten.</p>
        </Card>
      </div>

      {preview && (
        <div className="tf-card mt-6">
          <div className="px-6 pb-4 pt-5"><h2 className="text-[15px] font-bold">Preview: {preview.filename}</h2><p className="mt-0.5 text-[12.5px] text-navy/50">Validation results. Nothing has been saved yet.</p></div>
          <div className="grid grid-cols-2 gap-3 px-6 md:grid-cols-5">
            <Metric label="Source records" value={preview.total_rows} icon={<ListChecks />} tone="navy" />
            <Metric label="Valid" value={preview.valid_count} icon={<CheckCircle2 />} tone="solid" />
            <Metric label="Rejected" value={preview.rejected_count} icon={<XCircle />} />
            <Metric label="Duplicates" value={preview.duplicate_count} icon={<Copy />} />
            <Metric label="With warnings" value={preview.warning_count} icon={<AlertTriangle />} />
          </div>
          <div className="space-y-2 px-6 py-4">
            {preview.file_errors.map((e) => <Notice key={e} icon={<AlertTriangle className="h-4 w-4" />}><b className="text-navy">File rejected:</b> {e}</Notice>)}
            {preview.file_warnings.map((w) => <Notice key={w} icon={<AlertTriangle className="h-4 w-4" />}>{w}</Notice>)}
            {!preview.file_errors.length && <p className="text-[12px] text-navy/50">Detected columns: <span className="tf-mono text-navy/70">{preview.columns.join(', ')}</span></p>}
          </div>
          {preview.rows.length > 0 && <RowsTable rows={preview.rows} />}
        </div>
      )}

      {result && (
        <div className="tf-card mt-6">
          <div className="flex items-start gap-3 px-6 pb-4 pt-5">
            <IconChip icon={result.status === 'completed' ? <CheckCircle2 /> : <XCircle />} tone={result.status === 'completed' ? 'solid' : 'navy'} />
            <div><h2 className="text-[15px] font-bold">Import summary: batch #{result.id}</h2><p className="mt-0.5 text-[12.5px] text-navy/50">{result.filename} · {result.status}</p></div>
          </div>
          <div className="grid grid-cols-2 gap-3 px-6 pb-4 md:grid-cols-5">
            <Metric label="Source records" value={result.total_rows} icon={<ListChecks />} tone="navy" />
            <Metric label="Imported" value={result.imported_count} icon={<CheckCircle2 />} tone="solid" />
            <Metric label="Rejected" value={result.rejected_count} icon={<XCircle />} />
            <Metric label="Duplicates" value={result.duplicate_count} icon={<Copy />} />
            <Metric label="With warnings" value={result.warning_count} icon={<AlertTriangle />} />
          </div>
          {result.file_errors.map((e) => <div key={e} className="px-6 pb-3"><Notice icon={<AlertTriangle className="h-4 w-4" />}>{e}</Notice></div>)}
          {result.rows && result.rows.length > 0 && <RowsTable rows={result.rows} />}
        </div>
      )}

      <Card className="mt-6" icon={<History />} title="Import history" subtitle="Every batch, including the initial seed and failed uploads. Select one for row-level results." padded={false}>
        {history.error ? <ErrorState message={history.error} onRetry={history.reload} /> : !history.data ? <LoadingRows rows={3} /> : history.data.length === 0 ? <EmptyState title="No imports yet" /> : (
          <Table minWidth={880} head={<>{['Batch', 'File', 'When', 'By', 'Status', 'Total', 'Imported', 'Rejected', 'Duplicates', 'Warnings'].map((h, i) => <th key={h} className={cx('tf-th', i >= 5 && 'text-right')}>{h}</th>)}</>}>
            {history.data.map((b) => (
              <tr key={b.id} className="tf-row cursor-pointer" onClick={() => setOpenBatch(b.id)}>
                <td className="tf-td tf-mono font-semibold">#{b.id}</td>
                <td className="tf-td"><span className="flex items-center gap-2 font-semibold">{b.file_format === 'json' ? <FileJson className="h-4 w-4 text-navy/40" /> : <FileSpreadsheet className="h-4 w-4 text-navy/40" />}{b.filename}</span>{b.mode === 'seed' && <span className="text-[11.5px] text-navy/40">Initial dataset</span>}</td>
                <td className="tf-td whitespace-nowrap text-navy/60">{fmtDateTime(b.created_at)}</td>
                <td className="tf-td">{b.actor_role}</td>
                <td className="tf-td"><OutcomeBadge outcome={b.status} /></td>
                {[b.total_rows, b.imported_count, b.rejected_count, b.duplicate_count, b.warning_count].map((n, i) => <td key={i} className={cx('tf-td text-right tabular-nums', i === 1 && 'font-bold text-forest')}>{n}</td>)}
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Modal wide open={openBatch !== null} onClose={() => setOpenBatch(null)} title={`Import batch #${openBatch}`} description="Row-level results recorded at import time">
        {batch.error ? <ErrorState message={batch.error} /> : !batch.data ? <LoadingRows rows={4} /> : (
          <div className="-mx-6 -my-4">
            <div className="space-y-2 px-6 py-4 text-[13px]">
              <p><b>File:</b> {batch.data.filename} · <b>Format:</b> {batch.data.file_format.toUpperCase()} · <b>Stored copy:</b> <span className="tf-mono text-xs">{batch.data.stored_path?.split('/').slice(-2).join('/')}</span></p>
              {batch.data.file_errors.map((e) => <Notice key={e}>{e}</Notice>)}
              {batch.data.file_warnings.map((e) => <Notice key={e}>{e}</Notice>)}
            </div>
            {batch.data.rows && batch.data.rows.length > 0 && <RowsTable rows={batch.data.rows} />}
          </div>
        )}
      </Modal>
    </>
  );
}
