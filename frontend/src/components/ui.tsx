import { AlertCircle, ChevronLeft, ChevronRight, Inbox, Loader2, Lock, RefreshCw, X } from 'lucide-react';
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Status } from '../types';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/** Backend timestamps are naive UTC; mark them as UTC before formatting. */
export function toDate(v: string) { return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(v) ? v : `${v}Z`); }
export function fmtDateTime(v?: string | null) {
  if (!v) return '—';
  const d = toDate(v);
  return isNaN(d.getTime()) ? v : d.toLocaleString(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export function fmtRelative(v?: string | null) {
  if (!v) return '—';
  const d = toDate(v); const s = (Date.now() - d.getTime()) / 1000;
  if (isNaN(s)) return v;
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
}
export const titleCase = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
export const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

/* ---------- buttons ---------- */
type Variant = 'primary' | 'secondary' | 'ghost' | 'navy' | 'subtle';
export function Button({ variant = 'primary', size = 'md', loading, icon, children, className, disabled, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; loading?: boolean; icon?: ReactNode }) {
  const styles: Record<Variant, string> = {
    primary: 'bg-forest text-white hover:bg-forest/90 shadow-[0_1px_2px_rgba(22,75,54,0.25)]',
    navy: 'bg-navy text-white hover:bg-navy/90 shadow-sm',
    secondary: 'bg-white text-navy border border-navy/[0.14] hover:border-navy/30 hover:bg-navy/[0.02]',
    subtle: 'bg-forest/[0.08] text-forest hover:bg-forest/[0.14]',
    ghost: 'text-navy/65 hover:text-navy hover:bg-navy/[0.05]',
  };
  return (
    <button {...rest} disabled={disabled || loading}
      className={cx('inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-all active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap',
        size === 'sm' ? 'h-8 px-3 text-[12.5px]' : 'h-10 px-4 text-[13.5px]', styles[variant], className)}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

/* ---------- surfaces ---------- */
export function Card({ children, className, title, subtitle, actions, padded = true, icon }:
  { children: ReactNode; className?: string; title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; padded?: boolean; icon?: ReactNode }) {
  return (
    <section className={cx('tf-card', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 px-6 pb-1 pt-5">
          <div className="flex min-w-0 items-start gap-3">
            {icon && <IconChip icon={icon} size="sm" />}
            <div className="min-w-0">
              {title && <h2 className="text-[15px] font-bold tracking-tight text-navy">{title}</h2>}
              {subtitle && <p className="mt-0.5 text-[12.5px] text-navy/50">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={padded ? 'p-6 pt-4' : title || actions ? 'pt-3' : ''}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-7 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        {eyebrow && <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-forest">{eyebrow}</p>}
        <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-navy">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-navy/55">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function IconChip({ icon, tone = 'green', size = 'md' }: { icon: ReactNode; tone?: 'green' | 'navy' | 'solid' | 'muted'; size?: 'sm' | 'md' | 'lg' }) {
  const t = { green: 'bg-forest/[0.09] text-forest', navy: 'bg-navy/[0.07] text-navy', solid: 'bg-forest text-white', muted: 'bg-navy/[0.04] text-navy/55' }[tone];
  const s = { sm: 'h-8 w-8 rounded-lg [&_svg]:h-4 [&_svg]:w-4', md: 'h-10 w-10 rounded-xl [&_svg]:h-[18px] [&_svg]:w-[18px]', lg: 'h-12 w-12 rounded-xl [&_svg]:h-5 [&_svg]:w-5' }[size];
  return <span className={cx('flex shrink-0 items-center justify-center', t, s)}>{icon}</span>;
}

export function KpiCard({ label, value, icon, caption, tone = 'green', to, share, highlight }:
  { label: string; value?: number | string; icon: ReactNode; caption?: string; tone?: 'green' | 'navy' | 'muted'; to?: string; share?: number; highlight?: boolean }) {
  const body = (
    <div className={cx('group relative h-full overflow-hidden rounded-xl border p-5 transition-all',
      highlight ? 'border-forest bg-forest text-white shadow-[0_8px_24px_-10px_rgba(22,75,54,0.6)]' : 'tf-card hover:-translate-y-0.5 hover:border-navy/15 hover:shadow-[var(--shadow-pop)]')}>
      <div className="flex items-start justify-between">
        <p className={cx('text-[13px] font-semibold', highlight ? 'text-white/80' : 'text-navy/55')}>{label}</p>
        {highlight ? <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 [&_svg]:h-[18px] [&_svg]:w-[18px]">{icon}</span> : <IconChip icon={icon} tone={tone} />}
      </div>
      {value === undefined ? <Skeleton className="mt-3 h-9 w-20" /> :
        <p className="mt-2 text-[34px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{value}</p>}
      {share !== undefined && (
        <div className={cx('mt-4 h-1.5 overflow-hidden rounded-full', highlight ? 'bg-white/20' : 'bg-navy/[0.06]')}>
          <div className={cx('tf-grow h-full rounded-full', highlight ? 'bg-white' : tone === 'navy' ? 'bg-navy' : tone === 'muted' ? 'bg-navy/35' : 'bg-forest')} style={{ width: `${share}%` }} />
        </div>
      )}
      {caption && <p className={cx('mt-2.5 text-[12px]', highlight ? 'text-white/75' : 'text-navy/45')}>{caption}</p>}
    </div>
  );
  return to ? <Link to={to} className="block h-full focus-visible:rounded-xl">{body}</Link> : body;
}

/* ---------- status ---------- */
const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-white text-navy ring-1 ring-inset ring-navy/20',
  open: 'bg-forest/[0.1] text-forest ring-1 ring-inset ring-forest/15',
  closed: 'bg-navy/[0.08] text-navy/70 ring-1 ring-inset ring-navy/[0.06]',
};
const STATUS_DOT: Record<string, string> = { pending: 'bg-navy/45', open: 'bg-forest', closed: 'bg-navy/35' };
export const STATUS_HEX: Record<Status, string> = { pending: 'rgba(16,35,63,0.28)', open: '#164B36', closed: '#10233F' };

export function StatusBadge({ status, label, size = 'md' }: { status: Status | string; label?: string; size?: 'sm' | 'md' }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold',
      size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[11.5px]', STATUS_STYLE[status] || STATUS_STYLE.closed)}>
      <span className={cx('h-1.5 w-1.5 rounded-full', STATUS_DOT[status] || STATUS_DOT.closed)} />
      {label || titleCase(status)}
    </span>
  );
}

/** Numbered stage segments (Pending → Open → Closed), like an ATS stage tracker. */
export function StageTrack({ status, withLabel = true }: { status: Status; withLabel?: boolean }) {
  const steps: Status[] = ['pending', 'open', 'closed'];
  const idx = steps.indexOf(status);
  return (
    <div className="inline-flex flex-col gap-1">
      {withLabel && <span className="text-[12px] font-semibold text-navy">{titleCase(status)}</span>}
      <div className="flex gap-1" aria-label={`Stage ${idx + 1} of 3: ${status}`}>
        {steps.map((s, i) => (
          <span key={s} className={cx('flex h-4 w-5 items-center justify-center rounded-[4px] text-[9.5px] font-bold',
            i > idx ? 'bg-navy/[0.07] text-transparent' : status === 'closed' ? 'bg-navy text-white' : i === idx ? 'bg-forest text-white' : 'bg-forest/30 text-white')}>{i + 1}</span>
        ))}
      </div>
    </div>
  );
}

export function Tag({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'green' | 'navy' | 'outline' | 'solid'; className?: string }) {
  const t = {
    neutral: 'bg-navy/[0.05] text-navy/65',
    green: 'bg-forest/[0.09] text-forest',
    navy: 'bg-navy text-white',
    solid: 'bg-forest text-white',
    outline: 'ring-1 ring-inset ring-navy/20 text-navy/65',
  }[tone];
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold', t, className)}>{children}</span>;
}

export function OutcomeBadge({ outcome }: { outcome: string }) {
  const ok = ['success', 'imported', 'valid', 'completed', 'pass'].includes(outcome);
  if (ok) return <span className="inline-flex items-center gap-1.5 rounded-full bg-forest/[0.1] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-forest"><span className="h-1.5 w-1.5 rounded-full bg-forest" />{outcome}</span>;
  if (outcome === 'denied') return <span className="inline-flex items-center gap-1 rounded-full bg-navy px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white"><Lock className="h-3 w-3" />Denied</span>;
  if (outcome === 'duplicate') return <span className="inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-navy/70 ring-1 ring-inset ring-navy/25">Duplicate</span>;
  return <span className="inline-flex items-center gap-1 rounded-full bg-navy/[0.07] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-navy"><AlertCircle className="h-3 w-3" />{outcome}</span>;
}

export function Avatar({ text, tone = 'navy', size = 'md' }: { text: string; tone?: 'navy' | 'green' | 'muted'; size?: 'sm' | 'md' | 'lg' }) {
  const t = { navy: 'bg-navy text-white', green: 'bg-forest text-white', muted: 'bg-navy/[0.07] text-navy' }[tone];
  const s = { sm: 'h-7 w-7 text-[10px]', md: 'h-9 w-9 text-[11.5px]', lg: 'h-14 w-14 text-base' }[size];
  return <span className={cx('flex shrink-0 items-center justify-center rounded-full font-bold uppercase tracking-wide', t, s)} aria-hidden="true">{text}</span>;
}
/** Initials for a synthetic candidate: display name initials, else the last two digits of its reference. */
export function candidateInitials(name: string | null | undefined, ref: string) {
  if (name) { const p = name.trim().split(/\s+/); return ((p[0]?.[0] || '') + (p[1]?.[0] || p[0]?.[1] || '')).toUpperCase(); }
  return ref.replace(/\D/g, '').slice(-2) || 'C';
}

/* ---------- charts (pure SVG/CSS, palette only) ---------- */
export function Donut({ segments, size = 160, thickness = 18, center, sub }:
  { segments: { label: string; value: number; color: string }[]; size?: number; thickness?: number; center?: ReactNode; sub?: ReactNode }) {
  const total = segments.reduce((a, s) => a + s.value, 0);
  const r = (size - thickness) / 2; const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label={segments.map((s) => `${s.label} ${s.value}`).join(', ')}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(16,35,63,0.06)" strokeWidth={thickness} />
        {total > 0 && segments.filter((s) => s.value > 0).map((s) => {
          const len = (s.value / total) * c; const gap = segments.filter((x) => x.value > 0).length > 1 ? 2 : 0;
          const el = <circle key={s.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={thickness}
            strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-acc} strokeLinecap="butt"><title>{`${s.label}: ${s.value}`}</title></circle>;
          acc += len; return el;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[26px] font-extrabold leading-none tracking-tight tabular-nums">{center ?? total}</span>
        {sub && <span className="mt-1 text-[11px] font-semibold text-navy/45">{sub}</span>}
      </div>
    </div>
  );
}

export function Legend({ items }: { items: { label: string; value: number | string; color: string; meta?: string }[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((s) => (
        <li key={s.label} className="flex items-center justify-between gap-4 text-[13px]">
          <span className="flex items-center gap-2.5 text-navy/75"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: s.color }} />{s.label}</span>
          <span className="font-bold tabular-nums">{s.value}{s.meta && <span className="ml-1.5 font-medium text-navy/40">{s.meta}</span>}</span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- navigation helpers ---------- */
export function Tabs<T extends string>({ items, value, onChange, className }:
  { items: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cx('flex gap-1 overflow-x-auto', className)} role="tablist">
      {items.map((t) => {
        const on = t.value === value;
        return (
          <button key={t.value} role="tab" aria-selected={on} onClick={() => onChange(t.value)}
            className={cx('relative inline-flex items-center gap-2 whitespace-nowrap px-3 pb-3 pt-1 text-[13px] font-semibold transition-colors',
              on ? 'text-forest' : 'text-navy/50 hover:text-navy')}>
            {t.label}
            {t.count !== undefined && <span className={cx('rounded-full px-1.5 py-px text-[10.5px] font-bold tabular-nums', on ? 'bg-forest text-white' : 'bg-navy/[0.06] text-navy/55')}>{t.count}</span>}
            {on && <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-forest" />}
          </button>
        );
      })}
    </div>
  );
}

export function Segmented<T extends string>({ items, value, onChange }: { items: { value: T; label: string; icon?: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-lg bg-navy/[0.05] p-1">
      {items.map((t) => (
        <button key={t.value} onClick={() => onChange(t.value)} aria-pressed={t.value === value}
          className={cx('inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[12.5px] font-semibold transition-all',
            t.value === value ? 'bg-white text-navy shadow-sm' : 'text-navy/50 hover:text-navy')}>{t.icon}{t.label}</button>
      ))}
    </div>
  );
}

export function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-forest/[0.08] pl-3 pr-1.5 text-[12.5px] font-semibold text-forest">
      {label}
      <button onClick={onRemove} className="rounded p-0.5 hover:bg-forest/15" aria-label={`Remove filter ${label}`}><X className="h-3.5 w-3.5" /></button>
    </span>
  );
}

/* ---------- states ---------- */
export function Skeleton({ className }: { className?: string }) { return <div className={cx('tf-skeleton', className)} />; }

export function LoadingRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-6" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
    </div>
  );
}

export function EmptyState({ title, message, icon, action }: { title: string; message?: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-forest/[0.07] text-forest">{icon || <Inbox className="h-5 w-5" />}</div>
      <p className="text-[14px] font-bold text-navy">{title}</p>
      {message && <p className="mt-1 max-w-sm text-[13px] text-navy/50">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="m-6 flex items-start gap-3 rounded-xl border border-navy/15 bg-navy/[0.025] p-4">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-navy" />
      <div className="flex-1">
        <p className="text-sm font-bold text-navy">Something went wrong</p>
        <p className="mt-0.5 text-[13px] text-navy/60">{message}</p>
      </div>
      {onRetry && <Button size="sm" variant="secondary" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={onRetry}>Retry</Button>}
    </div>
  );
}

export function Notice({ children, icon, tone = 'neutral' }: { children: ReactNode; icon?: ReactNode; tone?: 'neutral' | 'green' }) {
  return (
    <div className={cx('flex items-start gap-3 rounded-xl border px-4 py-3 text-[13px] leading-relaxed',
      tone === 'green' ? 'border-forest/15 bg-forest/[0.04] text-forest' : 'border-navy/[0.08] bg-white text-navy/70 shadow-[var(--shadow-card)]')}>
      {icon && <span className="mt-0.5 shrink-0 text-forest">{icon}</span>}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Select({ label, value, onChange, options, className, placeholder }:
  { label?: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string; placeholder?: string }) {
  return (
    <label className={cx('block', className)}>
      {label && <span className="tf-label">{label}</span>}
      <select className="tf-input tf-select"
        value={value} onChange={(e) => onChange(e.target.value)}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Modal({ open, onClose, title, children, footer, wide, description }:
  { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean; description?: string }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-navy/45 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cx('tf-fade relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-[var(--shadow-pop)]', wide ? 'max-w-5xl' : 'max-w-lg')}>
        <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
          <div><h3 className="text-[16px] font-bold text-navy">{title}</h3>{description && <p className="mt-0.5 text-[12.5px] text-navy/50">{description}</p>}</div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-navy/45 hover:bg-navy/5 hover:text-navy" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="overflow-y-auto px-6 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-navy/[0.07] bg-navy/[0.015] px-6 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

export function Pagination({ total, limit, offset, onChange, noun = 'records' }: { total: number; limit: number; offset: number; onChange: (o: number) => void; noun?: string }) {
  if (!total) return null;
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.ceil(total / limit);
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => pages <= 7 || n === 1 || n === pages || Math.abs(n - page) <= 1);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-navy/[0.06] px-6 py-3.5 text-[12.5px] text-navy/55">
      <span>Showing <b className="text-navy">{offset + 1}–{Math.min(offset + limit, total)}</b> of <b className="text-navy">{total}</b> {noun}</span>
      {pages > 1 && (
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => onChange(offset - limit)} icon={<ChevronLeft className="h-4 w-4" />}>Previous</Button>
          {nums.map((n, i) => (
            <span key={n} className="flex items-center">
              {i > 0 && n - nums[i - 1] > 1 && <span className="px-1">…</span>}
              <button onClick={() => onChange((n - 1) * limit)} aria-current={n === page ? 'page' : undefined}
                className={cx('h-8 min-w-8 rounded-lg px-2 text-[12.5px] font-bold', n === page ? 'bg-forest text-white' : 'text-navy/60 hover:bg-navy/5')}>{n}</button>
            </span>
          ))}
          <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => onChange(offset + limit)}>Next<ChevronRight className="h-4 w-4" /></Button>
        </div>
      )}
    </div>
  );
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-navy/40">{label}</dt>
      <dd className="mt-1.5 text-[13.5px] font-medium text-navy">{children}</dd>
    </div>
  );
}

export function StatusTrack({ status }: { status: Status }) {
  const steps: { s: Status; l: string; d: string }[] = [
    { s: 'pending', l: 'Pending', d: 'Submitted' }, { s: 'open', l: 'Open', d: 'Under review' }, { s: 'closed', l: 'Closed', d: 'Final' }];
  const idx = steps.findIndex((x) => x.s === status);
  return (
    <ol className="flex items-start" aria-label={`Current status: ${status}`}>
      {steps.map((st, i) => (
        <li key={st.s} className="flex flex-1 flex-col items-start">
          <div className="flex w-full items-center">
            <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-bold transition-all',
              i === idx ? 'bg-forest text-white ring-[5px] ring-forest/15' : i < idx ? 'bg-navy text-white' : 'bg-white text-navy/35 ring-1 ring-navy/15')}>{i + 1}</span>
            {i < steps.length - 1 && <span className={cx('mx-2 h-[2px] flex-1 rounded-full', i < idx ? 'bg-navy' : 'bg-navy/10')} />}
          </div>
          <span className={cx('mt-2 text-[13px] font-bold', i === idx ? 'text-forest' : i < idx ? 'text-navy' : 'text-navy/40')}>{st.l}</span>
          <span className="text-[11.5px] text-navy/40">{st.d}</span>
        </li>
      ))}
    </ol>
  );
}

/** Table shell with consistent header style. */
export function Table({ head, children, minWidth = 860, className }: { head: ReactNode; children: ReactNode; minWidth?: number; className?: string }) {
  return (
    <div className={cx('overflow-x-auto', className)}>
      <table className="w-full" style={{ minWidth }}>
        <thead className="border-y border-navy/[0.06] bg-navy/[0.02]"><tr>{head}</tr></thead>
        <tbody className="divide-y divide-navy/[0.05]">{children}</tbody>
      </table>
    </div>
  );
}
