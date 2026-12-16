import {
  Activity, Bell, ChevronDown, ChevronsLeft, ChevronsRight, ClipboardCheck, FileText, GitBranch, LayoutDashboard, Lock, Menu,
  Search, Settings, Upload, UserCheck, Users, X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Logo, NewApplicationButton, ROLE_OPTIONS } from '../components/shared';
import { cx, fmtRelative, titleCase } from '../components/ui';
import { useRole } from '../hooks/useRole';
import { api } from '../services/api';
import type { Activity as ActivityItem, Role } from '../types';

const NAV = [
  { section: 'Overview', items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard }] },
  { section: 'Recruitment', items: [
    { to: '/candidates', label: 'Candidates', icon: Users },
    { to: '/applications', label: 'Applications', icon: FileText },
    { to: '/workflow', label: 'Recruitment Workflow', icon: GitBranch },
    { to: '/recruiters', label: 'Recruiters', icon: UserCheck },
  ] },
  { section: 'Data & quality', items: [
    { to: '/import', label: 'Data Import', icon: Upload },
    { to: '/validation', label: 'Validation', icon: ClipboardCheck },
    { to: '/activity', label: 'Activity History', icon: Activity },
  ] },
  { section: 'System', items: [{ to: '/settings', label: 'Settings', icon: Settings }] },
];
const FLAT = NAV.flatMap((s) => s.items);
const SEEN_KEY = 'talentflow.lastSeenActivity';

function titleFor(path: string) {
  if (path.startsWith('/applications/')) return 'Application details';
  if (path.startsWith('/candidates/')) return 'Candidate profile';
  return FLAT.find((n) => (n.to === '/' ? path === '/' : path.startsWith(n.to)))?.label || 'TalentFlow';
}

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open, close]);
  return ref;
}

/** Bell: latest entries from the persisted activity log; unread = newer than the last one you opened. */
function Notifications() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [seen, setSeen] = useState(() => Number(localStorage.getItem(SEEN_KEY) || 0));
  const loc = useLocation();
  const ref = useOutside(open, () => setOpen(false));
  useEffect(() => {
    const load = () => api.activity({ limit: 6 }).then((p) => setItems(p.items)).catch(() => undefined);
    load(); const id = setInterval(load, 10000); return () => clearInterval(id);
  }, [loc.pathname]);
  const unread = items.filter((i) => i.id > seen).length;
  const toggle = () => {
    setOpen((o) => !o);
    if (!open && items[0]) { localStorage.setItem(SEEN_KEY, String(items[0].id)); setSeen(items[0].id); }
  };
  return (
    <div className="relative" ref={ref}>
      <button onClick={toggle} aria-label={`Notifications${unread ? `, ${unread} new` : ''}`} aria-expanded={open}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-navy/60 transition-colors hover:bg-navy/[0.05] hover:text-navy">
        <Bell className="h-[19px] w-[19px]" />
        {unread > 0 && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-forest px-1 text-[9.5px] font-bold text-white ring-2 ring-white">{unread}</span>}
      </button>
      {open && (
        <div className="tf-pop absolute right-0 top-12 z-50 w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-navy/[0.08] bg-white shadow-[var(--shadow-pop)]">
          <div className="flex items-center justify-between px-4 py-3"><p className="text-[14px] font-bold">Recent activity</p><Link to="/activity" onClick={() => setOpen(false)} className="text-[12px] font-semibold text-forest hover:underline">View all</Link></div>
          <ul className="max-h-[360px] divide-y divide-navy/[0.05] overflow-y-auto border-t border-navy/[0.06]">
            {items.length === 0 && <li className="px-4 py-6 text-center text-[13px] text-navy/45">No activity yet</li>}
            {items.map((e) => (
              <li key={e.id} className="flex gap-3 px-4 py-3">
                <span className={cx('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full', e.outcome === 'denied' ? 'bg-navy text-white' : e.outcome === 'success' ? 'bg-forest/10 text-forest' : 'bg-navy/[0.07] text-navy')}>
                  {e.outcome === 'denied' ? <Lock className="h-3.5 w-3.5" /> : <Activity className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0"><p className="text-[12.5px] leading-snug text-navy/80">{e.description}</p><p className="mt-0.5 text-[11px] text-navy/40">{titleCase(e.category)} · {e.actor_role} · {fmtRelative(e.created_at)}</p></div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function RoleSwitcher() {
  const { role, setRole, me } = useRole();
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      <button id="role-switcher" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}
        className="flex h-10 items-center gap-2.5 rounded-full border border-navy/[0.1] bg-white py-1 pl-1 pr-3 transition-colors hover:border-navy/25">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy text-[11px] font-bold uppercase text-white">{role.slice(0, 2)}</span>
        <span className="hidden text-left leading-tight sm:block">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/40">Acting as</span>
          <span className="block text-[13px] font-bold text-navy">{titleCase(role)}</span>
        </span>
        <ChevronDown className="h-4 w-4 text-navy/40" />
      </button>
      {open && (
        <div role="listbox" className="tf-pop absolute right-0 top-12 z-50 w-72 rounded-2xl border border-navy/[0.08] bg-white p-2 shadow-[var(--shadow-pop)]">
          {['Application roles', 'Reviewer roles'].map((g) => (
            <div key={g} className="mb-1 last:mb-0">
              <p className="px-2.5 pb-1 pt-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-navy/35">{g}</p>
              {ROLE_OPTIONS.filter((o) => o.group === g).map((o) => (
                <button key={o.value} role="option" aria-selected={o.value === role} data-role={o.value}
                  onClick={() => { setRole(o.value as Role); setOpen(false); }}
                  className={cx('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-semibold', o.value === role ? 'bg-forest/[0.08] text-forest' : 'text-navy hover:bg-navy/[0.04]')}>
                  <span className={cx('flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold uppercase', o.value === role ? 'bg-forest text-white' : 'bg-navy/[0.07] text-navy')}>{o.value.slice(0, 2)}</span>
                  {o.label}
                  {o.value === role && <span className="ml-auto text-[10.5px] font-bold uppercase">Active</span>}
                </button>
              ))}
            </div>
          ))}
          {me && <p className="mx-2.5 mt-1 border-t border-navy/[0.06] pt-2 text-[11.5px] leading-snug text-navy/50">{me.summary}</p>}
        </div>
      )}
    </div>
  );
}

export default function AppLayout() {
  const { role, me } = useRole();
  const loc = useLocation();
  const nav = useNavigate();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('talentflow.sidebar') === 'collapsed');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [q, setQ] = useState('');
  const [online, setOnline] = useState<boolean | null>(null);
  const title = titleFor(loc.pathname);

  useEffect(() => { document.title = `${title} · TalentFlow`; setMobileOpen(false); }, [title, loc.pathname]);
  useEffect(() => { localStorage.setItem('talentflow.sidebar', collapsed ? 'collapsed' : 'expanded'); }, [collapsed]);
  useEffect(() => {
    const check = () => api.health().then(() => setOnline(true)).catch(() => setOnline(false));
    check(); const id = setInterval(check, 15000); return () => clearInterval(id);
  }, []);

  const search = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    nav(term ? `/applications?q=${encodeURIComponent(term)}` : '/applications');
  };

  const sidebar = (mobile: boolean) => {
    const c = collapsed && !mobile;
    return (
      <aside className={cx('flex h-full flex-col bg-navy text-white transition-[width] duration-200', c ? 'w-[76px]' : 'w-[260px]')}>
        <div className={cx('flex h-[72px] shrink-0 items-center', c ? 'justify-center' : 'px-6')}>
          <Logo light compact={c} />
          {mobile && <button className="ml-auto rounded-lg p-1.5 text-white/70 hover:bg-white/10" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>}
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Main navigation">
          {NAV.map((s) => (
            <div key={s.section} className="mt-4 first:mt-1">
              {!c ? <p className="mb-1.5 px-3 text-[10.5px] font-bold uppercase tracking-[0.12em] text-white/35">{s.section}</p> : <div className="mx-auto mb-2 h-px w-6 bg-white/10" />}
              <div className="space-y-0.5">
                {s.items.map(({ to, label, icon: Icon }) => (
                  <NavLink key={to} to={to} end={to === '/'} title={c ? label : undefined}
                    className={({ isActive }) => cx('flex h-10 items-center gap-3 rounded-lg text-[13.5px] font-semibold transition-all',
                      isActive ? 'bg-forest text-white shadow-[0_6px_16px_-6px_rgba(22,75,54,0.9)]' : 'text-white/65 hover:bg-white/[0.06] hover:text-white',
                      c ? 'justify-center' : 'px-3')}>
                    <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} />
                    {!c && <span>{label}</span>}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className={cx('shrink-0 border-t border-white/[0.08] p-3')}>
          {!c && (
            <div className="mb-2 rounded-xl bg-white/[0.06] p-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[11px] font-bold uppercase text-navy">{role.slice(0, 2)}</span>
                <div className="min-w-0 leading-tight">
                  <p className="text-[13px] font-bold">{titleCase(role)}</p>
                  <p className="text-[11px] text-white/50">{me?.kind === 'reviewer' ? 'Reviewer role' : 'Application role'} · {me?.permissions.length ?? '…'} permissions</p>
                </div>
              </div>
              <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-white/50">
                <span className={cx('h-1.5 w-1.5 rounded-full', online ? 'bg-white' : 'bg-white/25')} />
                {online === null ? 'Connecting to API…' : online ? 'API connected' : 'API unreachable'}
              </p>
              <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-white/30">TalentFlow · UI 2.0</p>
            </div>
          )}
          {!mobile && (
            <button onClick={() => setCollapsed((v) => !v)} className="flex h-9 w-full items-center justify-center gap-2 rounded-lg text-[12px] font-semibold text-white/55 hover:bg-white/[0.06] hover:text-white" aria-label={c ? 'Expand sidebar' : 'Collapse sidebar'}>
              {c ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" />Collapse</>}
            </button>
          )}
        </div>
      </aside>
    );
  };

  return (
    <div className="flex h-full">
      <div className="hidden h-full shrink-0 lg:block">{sidebar(false)}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy/45" onClick={() => setMobileOpen(false)} />
          <div className="relative h-full w-fit">{sidebar(true)}</div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col bg-navy/[0.025]">
        <header className="sticky top-0 z-30 flex h-[72px] shrink-0 items-center gap-3 border-b border-navy/[0.06] bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <button className="rounded-lg p-2 text-navy/70 hover:bg-navy/5 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <span className="lg:hidden"><Logo compact /></span>
          <form onSubmit={search} className="hidden max-w-xl flex-1 md:block" role="search">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-navy/40" />
              <input className="h-11 w-full rounded-full border border-transparent bg-navy/[0.045] pl-11 pr-4 text-[13.5px] text-navy placeholder:text-navy/40 transition-all focus:border-forest/40 focus:bg-white focus:outline-none focus:ring-4 focus:ring-forest/10"
                placeholder="Search applications, candidates…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Global search" />
            </div>
          </form>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <Notifications />
            <span className="hidden sm:block"><NewApplicationButton label="New application" /></span>
            <RoleSwitcher />
          </div>
        </header>
        <main className="flex-1 overflow-y-auto">
          <div key={loc.pathname} className="tf-fade mx-auto w-full max-w-[1440px] px-4 py-7 sm:px-6 lg:px-10 lg:py-9"><Outlet /></div>
        </main>
      </div>
    </div>
  );
}
