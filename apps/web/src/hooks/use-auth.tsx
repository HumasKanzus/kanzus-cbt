import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { sessionSchema, type SessionState } from '@kanzus/shared';

type Auth = {
  state: SessionState | null; loading: boolean; error: string;
  refresh: () => Promise<void>;
  request: <T>(path: string, method?: string, body?: unknown, timeoutMs?: number) => Promise<T>;
  accept: (value: unknown) => void;
};
const AuthContext = createContext<Auth | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const inFlight = useRef<Promise<void> | null>(null);
  const scope=useRef(''),generation=useRef(0),controllers=useRef(new Set<AbortController>());
  const accept = useCallback((value: unknown) => {
    const next=sessionSchema.parse(value),key=`${next.user?.id??''}/${next.csrfToken}/${next.selectedUnitId??''}`;
    if(scope.current!==key){scope.current=key;generation.current++;for(const c of controllers.current)c.abort();controllers.current.clear();}
    setState(next);
  }, []);
  const refresh = useCallback((): Promise<void> => {
    if (inFlight.current) return inFlight.current;
    const pending = (async () => {
      const expected=generation.current;setLoading(true); setError('');
      try {
        const response = await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error('Layanan akun belum tersedia. Periksa koneksi server.');
        const data=await response.json();if(expected===generation.current)accept(data);
      } catch { if(expected===generation.current)setError('Layanan akun belum tersedia. Periksa koneksi server lalu coba lagi.'); }
      finally { setLoading(false); }
    })();
    inFlight.current = pending;
    void pending.finally(() => { if (inFlight.current === pending) inFlight.current = null; });
    return pending;
  }, [accept]);
  useEffect(() => { void refresh(); }, [refresh]);
  const request = useCallback(async <T,>(path: string, method = 'GET', body?: unknown, timeoutMs = 20000): Promise<T> => {
    const gen=generation.current,controller=new AbortController();controllers.current.add(controller);
    try {
    let response: Response;
    for(let retry=0;;retry++){
    response = await fetch(path, {
      method, credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.any([controller.signal,AbortSignal.timeout(timeoutMs)]),
      headers: { 'Content-Type': 'application/json', ...(state ? { 'X-CSRF-Token': state.csrfToken } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if(response.status===503&&path==='/api/auth/login'&&retry<3){await response.arrayBuffer();await new Promise(resolve=>setTimeout(resolve,2000+crypto.getRandomValues(new Uint16Array(1))[0]!%1000));continue;}break;
    }
    if(gen!==generation.current)throw new DOMException('Scope changed','AbortError');
    if (!response.ok) {
      if (response.status === 401) void refresh();
      const data = await response.json() as { error?: { message?: string } };
      throw new Error(data.error?.message ?? 'Permintaan tidak berhasil.');
    }
    const result=(response.status === 204 ? undefined : await response.json()) as T;
    if(gen!==generation.current)throw new DOMException('Scope changed','AbortError');
    return result;
    } finally {controllers.current.delete(controller);}
  }, [state, refresh]);
  return <AuthContext.Provider value={{ state, loading, error, refresh, request, accept }}>{children}</AuthContext.Provider>;
}
export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error('AuthProvider diperlukan.'); return value; }
