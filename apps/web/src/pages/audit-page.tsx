import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';

type Entry = { id: string; actorId: string | null; targetUserId: string | null; unitId: string | null; event: string; outcome: string; sourceIp: string; createdAt: string };
export function AuditPage() {
  const auth = useAuth(); const request = auth.request; const [entries, setEntries] = useState<Entry[]>([]); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function load() { setBusy(true); setError(''); try { setEntries((await request<{ entries: Entry[] }>('/api/audit')).entries); } catch (e) { setError(e instanceof Error ? e.message : 'Audit gagal dimuat.'); } finally { setBusy(false); } }
  useEffect(() => { let live = true; void request<{ entries: Entry[] }>('/api/audit').then(data => { if (live) setEntries(data.entries); }).catch(e => { if (live) setError(e instanceof Error ? e.message : 'Audit gagal dimuat.'); }); return () => { live = false; }; }, [request]);
  return <><p className="eyebrow">JEJAK AKTIVITAS</p><h1>Audit aktivitas</h1><p className="muted">100 kejadian terbaru sesuai lingkup kewenangan. Password dan token sesi tidak dicatat.</p>{error && <p role="alert" className="form-error">{error}</p>}<section className="form-panel"><div className="panel-title"><h2>Aktivitas akun</h2><Button variant="outline" disabled={busy} onClick={() => { void load(); }}>Perbarui audit</Button></div><div className="table-scroll"><table><thead><tr><th>Waktu</th><th>Kejadian</th><th>Pelaku / target ID</th><th>Unit</th><th>Hasil</th></tr></thead><tbody>{entries.map(entry => <tr key={entry.id}><td>{new Date(entry.createdAt).toLocaleString('id-ID')}</td><td>{entry.event}<small>{entry.sourceIp}</small></td><td title={`${entry.actorId ?? '-'} / ${entry.targetUserId ?? '-'}`}>{entry.actorId?.slice(0, 8) ?? 'Anonim'} / {entry.targetUserId?.slice(0, 8) ?? '-'}</td><td>{auth.state!.units.find(u => u.id === entry.unitId)?.code ?? 'Sistem'}</td><td>{entry.outcome}</td></tr>)}</tbody></table></div>{entries.length === 0 && <p className="muted">Belum ada aktivitas dalam lingkup ini.</p>}</section></>;
}
