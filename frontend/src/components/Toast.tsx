import { CheckCircle2, Info, Lock, X } from 'lucide-react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { toApiError } from '../services/api';
import { cx } from './ui';

type Kind = 'success' | 'error' | 'denied' | 'info';
interface Toast { id: number; kind: Kind; title: string; message?: string }

interface ToastCtx {
  push: (kind: Kind, title: string, message?: string) => void;
  fromError: (e: unknown, fallbackTitle?: string) => void;
}
const Ctx = createContext<ToastCtx | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const remove = (id: number) => setItems((x) => x.filter((t) => t.id !== id));

  const push = useCallback((kind: Kind, title: string, message?: string) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x.slice(-3), { id, kind, title, message }]);
    setTimeout(() => remove(id), kind === 'success' || kind === 'info' ? 4000 : 7000);
  }, []);

  const fromError = useCallback((e: unknown, fallbackTitle = 'Request failed') => {
    const err = toApiError(e);
    if (err.status === 403) push('denied', 'Permission denied', err.message.replace(/^Permission denied:\s*/, ''));
    else if (err.status === 409) push('error', 'Transition not allowed', err.message);
    else if (err.status === 422) push('error', 'Validation error', err.message);
    else push('error', fallbackTitle, err.message);
  }, [push]);

  return (
    <Ctx.Provider value={{ push, fromError }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[380px] max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={cx('tf-fade pointer-events-auto flex items-start gap-3 rounded-2xl border bg-white p-4 shadow-[var(--shadow-pop)]',
            t.kind === 'success' ? 'border-forest/30' : 'border-navy/20')}>
            <span className={cx('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
              t.kind === 'success' ? 'bg-forest text-white' : t.kind === 'denied' ? 'bg-navy text-white' : 'bg-navy/10 text-navy')}>
              {t.kind === 'success' ? <CheckCircle2 className="h-3.5 w-3.5" /> : t.kind === 'denied' ? <Lock className="h-3.5 w-3.5" /> : <Info className="h-3.5 w-3.5" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-navy">{t.title}</p>
              {t.message && <p className="mt-0.5 text-[13px] leading-snug text-navy/70">{t.message}</p>}
            </div>
            <button onClick={() => remove(t.id)} className="text-navy/40 hover:text-navy" aria-label="Dismiss"><X className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useToast must be used inside ToastProvider');
  return c;
}
