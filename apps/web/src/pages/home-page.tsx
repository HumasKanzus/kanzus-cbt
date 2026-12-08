import { BookOpen, Check, CircleAlert, Database, Network, RefreshCw, Server, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSystemStatus } from '@/hooks/use-system-status';
import { Link } from 'react-router-dom';

export function HomePage() {
  const { status, loading, checkedAt, refresh } = useSystemStatus();
  const databaseReady = status.database?.database === 'connected';
  const systemReady = !!status.api && databaseReady;
  return <div className="app-shell">
    <header className="header"><a href="/" className="brand" aria-label="KANZUS CBT, beranda"><span className="brand-mark"><BookOpen size={23} strokeWidth={1.8} /></span><span>KANZUS <b>CBT</b><small>COMPUTER BASED TEST</small></span></a><div className="action-row"><span className="environment"><Network size={15} /> Jaringan lokal</span><Button asChild><Link to="/login">Masuk ke akun</Link></Button></div></header>
    <main id="main-content">
      <section className="intro" aria-labelledby="page-title"><p className="eyebrow">PENDIDIKAN KANZUS SHOLAWAT</p><h1 id="page-title">Ruang ujian yang tertata.<br /><span>Langkah belajar yang bermakna.</span></h1><p className="intro-copy">Platform ujian digital terpadu untuk seluruh unit pendidikan.<br className="desktop-break" /> Satu lingkungan untuk persiapan, pelaksanaan dan hasil ujian.</p><div className="phase-label"><span /> KANZUS CBT <span className="phase-divider">/</span> Status koneksi</div></section>
      <section className="system-panel" aria-labelledby="system-title"><div className="panel-header"><div><p className="eyebrow">KONEKTIVITAS</p><h2 id="system-title">Status sistem</h2></div><Button variant="outline" disabled={loading} onClick={() => { void refresh(); }}><RefreshCw className={loading ? 'animate-spin' : ''} />{loading ? 'Memeriksa…' : 'Periksa ulang'}</Button></div>
        <div className="system-summary" role="status" aria-live="polite"><span className={`summary-icon ${systemReady ? 'good' : ''}`}>{loading ? <RefreshCw className="animate-spin" size={21} /> : systemReady ? <ShieldCheck size={23} /> : <CircleAlert size={23} />}</span><div><h3>{loading ? 'Memeriksa koneksi sistem' : systemReady ? 'Koneksi sistem siap' : 'Sistem membutuhkan perhatian'}</h3><p>{loading ? 'Menghubungi layanan aplikasi dan database.' : systemReady ? 'Layanan aplikasi dan database berhasil terhubung.' : 'Lihat status setiap layanan di bawah untuk melanjutkan penyiapan.'}</p></div></div>
        <div className="service-row"><span className="service-icon"><Server size={20} /></span><div className="service-description"><h3>Layanan aplikasi</h3><p>Komunikasi dengan server KANZUS CBT</p></div><StatusBadge loading={loading} connected={!!status.api} /></div>
        <div className="service-row"><span className="service-icon"><Database size={20} /></span><div className="service-description"><h3>Database terpusat</h3><p>Penyimpanan data seluruh unit pendidikan</p></div><StatusBadge loading={loading} connected={databaseReady} /></div>
        <div className="panel-footer"><span>Pemeriksaan dilakukan saat halaman dibuka atau diperbarui.</span><time dateTime={checkedAt?.toISOString()}>{checkedAt ? `Terakhir diperiksa ${checkedAt.toLocaleTimeString('id-ID')}` : 'Belum diperiksa'}</time></div>
      </section>
      <aside className="foundation-note"><span className="note-icon"><BookOpen size={20} /></span><div><h2>Siap mendukung kegiatan asesmen.</h2><p>Halaman ini digunakan untuk memeriksa kesiapan sistem. Akses akun dan kewenangan unit tersedia melalui halaman masuk. Pengelolaan akademik, soal, ujian dan hasil tersedia sesuai kewenangan akun.</p></div><span className="note-tag">LAYANAN AKADEMIK</span></aside>
    </main><footer className="footer"><span>© {new Date().getFullYear()} Kanzus Sholawat</span><span>KANZUS CBT <span className="footer-divider">·</span> Computer Based Test</span></footer>
  </div>;
}
function StatusBadge({ loading, connected }: { loading: boolean; connected: boolean }) {
  return <span className={`status-badge ${loading ? 'pending' : connected ? 'connected' : 'unavailable'}`}>{loading ? <RefreshCw size={13} className="animate-spin" /> : connected ? <Check size={14} /> : <CircleAlert size={14} />}{loading ? 'Memeriksa' : connected ? 'Terhubung' : 'Belum terhubung'}</span>;
}
