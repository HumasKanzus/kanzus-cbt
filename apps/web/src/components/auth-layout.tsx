import { academicLabels } from '@/pages/academic-page';
import { BookOpen, LogOut } from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useState, type ReactNode } from 'react';
import type { Role } from '@kanzus/shared';
import { useAuth } from '@/hooks/use-auth';
import { Button } from './ui/button';

export const roleLabels: Record<Role, string> = { SUPER_ADMIN: 'Super Admin', ADMIN_UNIT: 'Admin Unit', TEACHER: 'Guru', STUDENT: 'Siswa' };
export function Brand() { return <Link to="/" className="brand"><span className="brand-mark"><BookOpen size={23} /></span><span>KANZUS <b>CBT</b><small>COMPUTER BASED TEST</small></span></Link>; }
export function AuthGate({ roles, children }: { roles?: Role[]; children?: ReactNode }) {
  const auth = useAuth(); const location = useLocation();
  if (auth.loading && !auth.state) return <main className="auth-loading" role="status">Memeriksa sesi…</main>;
  if (auth.error) return <main className="auth-loading"><p role="alert">{auth.error}</p><Button onClick={() => { void auth.refresh(); }}>Coba lagi</Button></main>;
  const user = auth.state?.user;
  if (!user) return <Navigate to="/login" replace />;
  if (user.mustChangePassword && location.pathname !== '/settings') return <Navigate to="/settings" replace />;
  if (roles && !roles.includes(user.role)) return <main className="auth-loading"><h1>Akses tidak diizinkan</h1><Link to="/dashboard">Kembali ke dashboard</Link></main>;
  return children ?? <Outlet />;
}
export function AccountLayout() {
  const auth = useAuth(); const user = auth.state!.user!; const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function logout() { if (!window.dispatchEvent(new Event('kanzus:before-signout', { cancelable: true }))) return; setBusy(true); try { await auth.request('/api/auth/logout', 'POST', {}); await auth.refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'Logout gagal.'); } finally { setBusy(false); } }
  return <div className="account-shell"><header className="header"><Brand /><div className="account-identity"><span>{user.displayName}<small>{roleLabels[user.role]}</small></span><Button variant="outline" disabled={busy} onClick={() => { void logout(); }}><LogOut />Keluar</Button></div></header><div className="account-body"><nav className="account-nav" aria-label="Navigasi akun"><NavLink to="/dashboard">Beranda akun</NavLink>{!user.mustChangePassword && <><NavLink to="/units">Unit pendidikan</NavLink><NavLink to="/profile">Profil</NavLink>{user.role!=='STUDENT'&&<><NavLink to="/question-banks">Bank Soal</NavLink><NavLink to="/exams">Ujian</NavLink><NavLink to="/monitoring">Pengawasan Ujian</NavLink><NavLink to="/grading">Penilaian / Hasil Ujian</NavLink></>}{user.role==='TEACHER'&&<><NavLink to="/academic/assignments">Penugasan Mengajar</NavLink><NavLink to="/academic/classes">Kelas saya</NavLink><NavLink to="/academic/students">Siswa kelas saya</NavLink></>}{['SUPER_ADMIN', 'ADMIN_UNIT'].includes(user.role) && <>{['years','semesters','classes','students','teachers','subjects','assignments','import'].map(page=><NavLink key={page} to={`/academic/${page}`}>{academicLabels[page]}</NavLink>)}<NavLink to="/accounts">Manajemen akun</NavLink><NavLink to="/audit">Audit aktivitas</NavLink></>}</>}<NavLink to="/settings">Pengaturan akun</NavLink><Link to="/">Status sistem</Link></nav><main className="account-main">{error && <p className="form-error" role="alert">{error}</p>}<Outlet /></main></div></div>;
}
