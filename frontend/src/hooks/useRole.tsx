import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, getRole, setRole as persistRole } from '../services/api';
import type { Me, Role } from '../types';

interface RoleCtx {
  role: Role;
  me: Me | null;
  setRole: (r: Role) => void;
  can: (permission: string) => boolean;
}

const Ctx = createContext<RoleCtx | null>(null);

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<Role>(getRole());
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    let alive = true;
    api.me().then((m) => alive && setMe(m)).catch(() => alive && setMe(null));
    return () => { alive = false; };
  }, [role]);

  const setRole = useCallback((r: Role) => { persistRole(r); setRoleState(r); }, []);
  // UI convenience only; every action is re-checked by the backend.
  const can = useCallback((p: string) => !!me?.permissions.includes(p), [me]);

  return <Ctx.Provider value={{ role, me, setRole, can }}>{children}</Ctx.Provider>;
}

export function useRole() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useRole must be used inside RoleProvider');
  return c;
}
