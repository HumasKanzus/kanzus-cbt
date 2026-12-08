import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Brand } from '@/components/auth-layout';
import { useAuth } from '@/hooks/use-auth';

export function LoginPage() {
  const auth = useAuth(); const [username, setUsername] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  if (auth.state?.user) return <Navigate to={auth.state.user.mustChangePassword ? '/settings' : !auth.state.selectedUnitId && auth.state.units.length > 1 ? '/units' : '/dashboard'} replace />;
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true);
    try { auth.accept(await auth.request('/api/auth/login', 'POST', { username, password })); setPassword(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Login gagal. Periksa koneksi.'); }
    finally { setBusy(false); }
  }
  return <div className="login-shell"><header className="header"><Brand /><Link to="/">Status sistem</Link></header><main className="login-main"><section className="login-intro"><p className="eyebrow">PENDIDIKAN KANZUS SHOLAWAT</p><h1>Satu akun.<br /><span>Asesmen yang lebih bermakna.</span></h1><p>Persiapkan ujian, dampingi prosesnya, dan lihat hasil belajar dalam satu ruang akademik yang terhubung.</p><div className="login-seal"><span aria-hidden="true">✦</span><div><strong>KANZUS SHOLAWAT</strong><small>SMP & MA · Platform asesmen akademik</small></div></div></section><section className="form-panel login-panel"><p className="eyebrow">AKSES AKUN</p><h2>Masuk ke KANZUS CBT</h2><p className="muted">Gunakan akun yang diberikan administrator.</p><form onSubmit={event => { void submit(event); }}><label>Username<input autoComplete="username" required maxLength={64} value={username} onChange={e => setUsername(e.target.value)} /></label><label>Password<input type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={e => setPassword(e.target.value)} /></label>{(error || auth.error) && <p className="form-error" role="alert">{error || auth.error}</p>}<Button type="submit" disabled={busy || auth.loading || !auth.state}>{busy ? 'Memeriksa akun…' : 'Masuk'}</Button>{auth.error && <Button variant="outline" type="button" onClick={() => { void auth.refresh(); }}>Periksa koneksi akun</Button>}</form><p className="help-text">Lupa password? Hubungi administrator unit Anda untuk mendapatkan password sementara.</p></section></main></div>;
}
