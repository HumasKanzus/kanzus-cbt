import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchSystemStatus, type SystemStatus } from '@/lib/system-api';

export function useSystemStatus() {
  const [status, setStatus] = useState<SystemStatus>({ api: null, database: null });
  const [loading, setLoading] = useState(true);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const controller = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const timeout = window.setTimeout(() => current.abort(), 6000);
    setLoading(true);
    try {
      const next = await fetchSystemStatus(current.signal);
      if (controller.current === current) { setStatus(next); setCheckedAt(new Date()); }
    } finally {
      window.clearTimeout(timeout);
      if (controller.current === current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    return () => { controller.current?.abort(); controller.current = null; };
  }, [refresh]);
  return { status, loading, checkedAt, refresh };
}
