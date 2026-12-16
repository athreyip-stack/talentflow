import { BookOpen, Check, Database, Download, KeyRound, Minus, RotateCcw, Server, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../components/Toast';
import { Button, Card, ErrorState, LoadingRows, Modal, PageHeader, Table, Tag, cx, titleCase } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { useRole } from '../hooks/useRole';
import { API_BASE, api } from '../services/api';
import type { Role } from '../types';

const ROLES: Role[] = ['owner', 'agent', 'requester', 'recruiter', 'viewer'];
const Yes = () => <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-forest text-white"><Check className="h-3.5 w-3.5" /></span>;
const No = () => <Minus className="mx-auto h-4 w-4 text-navy/20" />;

export default function SettingsPage() {
  const { role, me, can } = useRole();
  const toast = useToast();
  const perms = useApi(() => api.permissions(), []);
  const dict = useApi(() => api.dictionary(), []);
  const info = useApi(() => api.systemInfo(), []);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const reset = async () => {
    setBusy(true);
    try { const r = await api.reset(); toast.push('success', 'Demo data reset', r.message); info.reload(); }
    catch (e) { toast.fromError(e); } finally { setBusy(false); setConfirm(false); }
  };
  const exportCsv = async () => {
    try { await api.exportCsv(); toast.push('success', 'Export ready', 'talentflow-applications.csv downloaded.'); }
    catch (e) { toast.fromError(e, 'Export failed'); }
  };
  const counts = (info.data?.counts || {}) as Record<string, number>;

  return (
    <>
      <PageHeader eyebrow="Workspace" title="Settings" description="Your demo role, the permission matrix, the data dictionary and system controls." />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="tf-card overflow-hidden">
          <div className="bg-navy p-6 text-white">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-[16px] font-extrabold uppercase text-navy">{role.slice(0, 2)}</span>
              <div><p className="text-[11px] font-bold uppercase tracking-[0.12em] text-white/50">Acting as</p><p className="text-[20px] font-extrabold tracking-tight">{titleCase(role)}</p>
                {me && <span className="mt-1 inline-block rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-bold">{me.kind} role</span>}</div>
            </div>
            {me && <p className="mt-4 text-[12.5px] leading-relaxed text-white/65">{me.summary}</p>}
          </div>
          <div className="p-6">
            {me ? (
              <>
                <p className="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-navy/40">Granted permissions · {me.permissions.length}</p>
                <div className="flex flex-wrap gap-1.5">{me.permissions.map((p) => <Tag key={p} tone="green"><Check className="h-3 w-3" />{titleCase(p)}</Tag>)}</div>
                <p className="mb-2.5 mt-5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-navy/40">Workflow actions</p>
                <div className="flex flex-wrap gap-1.5">{me.workflow_actions.length ? me.workflow_actions.map((a) => <Tag key={a}>{titleCase(a)}</Tag>) : <span className="text-[13px] text-navy/50">None</span>}</div>
                <p className="mt-5 text-[12px] text-navy/45">Change role with the “Acting as” switcher in the top bar.</p>
              </>
            ) : <LoadingRows rows={3} />}
          </div>
        </div>

        <Card icon={<Server />} title="System" subtitle="Live information from the API">
          {info.error ? <ErrorState message={info.error} onRetry={info.reload} /> : !info.data ? <LoadingRows rows={4} /> : (
            <>
              <dl className="divide-y divide-navy/[0.06] text-[13px]">
                {[['Version', String(info.data.version)], ['Python', String(info.data.python)], ['Database', String(info.data.dialect)], ['Seed file', String(info.data.seed_file)], ['API URL', API_BASE]].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-navy/50">{k}</dt><dd className="tf-mono truncate font-semibold">{v}</dd></div>
                ))}
                <div className="flex justify-between gap-4 py-2.5"><dt className="text-navy/50">API documentation</dt><dd><a className="font-bold text-forest hover:underline" href={`${API_BASE}/docs`} target="_blank" rel="noreferrer">Open /docs ↗</a></dd></div>
              </dl>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {Object.entries(counts).map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-navy/[0.03] px-3 py-2.5"><p className="text-[18px] font-extrabold tabular-nums">{v}</p><p className="text-[11px] leading-tight text-navy/50">{titleCase(k)}</p></div>
                ))}
              </div>
            </>
          )}
        </Card>

        <Card icon={<Database />} title="Data management">
          <div className="space-y-4">
            <div className="rounded-xl border border-navy/[0.08] p-4">
              <p className="text-[13.5px] font-bold">Export applications</p>
              <p className="mt-1 text-[12.5px] leading-snug text-navy/55">Download every application as CSV in the original five-column layout.</p>
              <Button className="mt-3" variant="secondary" icon={<Download className="h-4 w-4" />} disabled={!can('export_data')} onClick={exportCsv}>Export CSV</Button>
              {!can('export_data') && <p className="mt-1.5 text-[11.5px] text-navy/45">Owner or recruiter only.</p>}
            </div>
            <div className="rounded-xl border border-navy/[0.08] p-4">
              <p className="text-[13.5px] font-bold">Reset demo data</p>
              <p className="mt-1 text-[12.5px] leading-snug text-navy/55">Clear all changes, imports, validation runs and activity, then reload the 24 records from practice-data.csv.</p>
              <Button className="mt-3" variant="navy" icon={<RotateCcw className="h-4 w-4" />} disabled={!can('reset_data')} onClick={() => setConfirm(true)}>Reset demo data</Button>
              {!can('reset_data') && <p className="mt-1.5 text-[11.5px] text-navy/45">Owner only.</p>}
            </div>
          </div>
        </Card>
      </div>

      <Card className="mt-6" icon={<ShieldCheck />} title="Role permission matrix" subtitle="Enforced by the server on every request. The interface only hides what your role cannot do." padded={false}>
        {perms.error ? <ErrorState message={perms.error} onRetry={perms.reload} /> : !perms.data ? <LoadingRows /> : (
          <Table minWidth={820} head={<>
            <th className="tf-th">Capability</th>
            {ROLES.map((r) => <th key={r} className={cx('tf-th text-center', r === role && 'bg-forest/[0.06] text-forest')}>{r}<span className="block text-[9.5px] font-semibold normal-case tracking-normal text-navy/35">{['recruiter', 'viewer'].includes(r) ? 'reviewer role' : 'application role'}</span></th>)}
          </>}>
            {perms.data.actions.map((a) => (
              <tr key={a.action} className="tf-row">
                <td className="tf-td"><p className="font-bold">{titleCase(a.action)}</p><p className="text-[12px] text-navy/50">{a.description}</p></td>
                {ROLES.map((r) => <td key={r} className={cx('tf-td text-center', r === role && 'bg-forest/[0.04]')}>{a.roles[r] ? <Yes /> : <No />}</td>)}
              </tr>
            ))}
            <tr><td colSpan={6} className="bg-navy/[0.03] px-6 py-2.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-navy/50"><KeyRound className="mr-1.5 inline h-3.5 w-3.5" />Workflow transitions</td></tr>
            {perms.data.transitions.map((t) => (
              <tr key={t.action} className="tf-row">
                <td className="tf-td"><p className="font-bold">{t.label}</p><p className="text-[12px] text-navy/50">{t.from_status} → {t.to_status}{t.scope === 'assigned_reviewer' ? ' · recruiter must be the assigned reviewer role' : t.scope === 'submitter' ? ' · agents and requesters only on their own applications' : ''}</p></td>
                {ROLES.map((r) => <td key={r} className={cx('tf-td text-center', r === role && 'bg-forest/[0.04]')}>{t.roles[r] ? <Yes /> : <No />}</td>)}
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card className="mt-6" icon={<BookOpen />} title="Data dictionary" subtitle="data-dictionary.csv as supplied, plus the rule TalentFlow applies to each field" padded={false}>
        {dict.error ? <ErrorState message={dict.error} onRetry={dict.reload} /> : !dict.data ? <LoadingRows rows={5} /> : (
          <Table minWidth={900} head={<>{['Field', 'Example', 'Meaning / unit (supplied)', 'Permitted values', 'TalentFlow rule'].map((h) => <th key={h} className="tf-th">{h}</th>)}</>}>
            {dict.data.map((d) => (
              <tr key={String(d.field)} className="tf-row align-top">
                <td className="tf-td tf-mono font-semibold text-forest">{String(d.field)}</td>
                <td className="tf-td tf-mono whitespace-nowrap">{String(d.example)}</td>
                <td className="tf-td">{String(d.meaning_or_unit)}</td>
                <td className="tf-td">{Array.isArray(d.permitted_values) ? <div className="flex flex-wrap gap-1">{(d.permitted_values as string[]).map((v) => <Tag key={v}>{v}</Tag>)}</div> : <span className="text-navy/40">Free text</span>}</td>
                <td className="tf-td text-[12.5px] leading-snug text-navy/65">{String(d.platform_rule)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Reset demo data?" description="This cannot be undone"
        footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button><Button variant="navy" loading={busy} onClick={reset}>Reset everything</Button></>}>
        <p className="text-[13.5px] leading-relaxed text-navy/70">This permanently deletes all workflow changes, created applications, imports, validation runs and activity history, then reloads the supplied 24-record dataset. Uploaded file copies in data/imports/ are kept.</p>
      </Modal>
    </>
  );
}
