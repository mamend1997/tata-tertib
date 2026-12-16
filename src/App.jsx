import Dropdown from './components/Dropdown';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Bell, BookOpen, CalendarDays, CalendarRange, ChartPie, ChevronDown, ClipboardCheck, ClipboardList, CreditCard, FileText,
  HeartHandshake, LayoutDashboard, LifeBuoy, ListChecks, LogOut, Menu, NotebookPen, Scale, School,
  ScrollText, Server, Settings, ShieldAlert, ShieldCheck, Trash2, UserCheck, UserCircle, UserCog, Users, X, FolderOpen,
  Inbox, MessageSquareWarning, PanelLeftClose, PanelLeftOpen, FileSignature, Table2,
  Smartphone, Repeat, UserRoundCheck, FileSpreadsheet, UserPlus, CalendarClock, Activity, Search
} from 'lucide-react';
import { api } from './api';
import { applyTheme } from './theme';
import { setFavicon } from './branding';
import { Avatar, Modal, Spinner, StatusBadge, ToastProvider, confirmDialog, cx, useToast } from './ui';
import GuideHighlight from './components/GuideHighlight';
import HelpChatWidget from './components/HelpChatWidget';
import Portal from './pages/Portal';
import Login from './pages/Login';
import Maintenance from './pages/Maintenance';
import SuperLogin from './pages/SuperLogin';
import { onPortalPath } from './portalurl';
import Dashboard from './pages/Dashboard';
import Kejadian from './pages/Kejadian';
import Siswa from './pages/Siswa';
import Kelas from './pages/Kelas';
import Kategori from './pages/Kategori';
import Pengguna from './pages/Pengguna';
import Laporan from './pages/Laporan';
import Deteksi from './pages/Deteksi';
import Audit from './pages/Audit';
import Pengaturan, { PENGATURAN_TABS } from './pages/Pengaturan';
import Profil from './pages/Profil';
import TindakLanjut from './pages/TindakLanjut';
import Jurnal from './pages/Jurnal';
import Analitik from './pages/Analitik';
import Kalender from './pages/Kalender';
import KalenderAkademik from './pages/KalenderAkademik';
import MonitorKBM from './pages/MonitorKBM';
import NavMobile from './pages/NavMobile';
import GuruPengganti from './pages/GuruPengganti';
import RekapBulanan from './pages/RekapBulanan';
import Sampah from './pages/Sampah';
import KelolaFile from './pages/KelolaFile';
import Jadwal from './pages/Jadwal';
import DesainJadwal from './pages/DesainJadwal';
import AbsensiGuru from './pages/AbsensiGuru';
import AbsensiSiswa from './pages/AbsensiSiswa';
import RekapAbsensiGuru from './pages/RekapAbsensiGuru';
import RekapAbsensiSiswa from './pages/RekapAbsensiSiswa';
import KanalAduan from './pages/KanalAduan';
import ProgramBK from './pages/ProgramBK';
import AsesmenBK from './pages/AsesmenBK';
import AsesmenSoal from './pages/AsesmenSoal';
import AduanPublik from './pages/AduanPublik';
import AsesmenPublik from './pages/AsesmenPublik';
import PresensiSiswa from './pages/PresensiSiswa';
import JadwalPublik from './pages/JadwalPublik';
import Langganan, { Tiket, Panduan, Legal } from './pages/Langganan';
import Feedback, { FeedbackAdmin } from './pages/Feedback';
import SuperAdmin from './pages/superadmin/SuperAdmin';

const PAGES = {
  dashboard: Dashboard, kejadian: Kejadian, deteksi: Deteksi, jurnal: Jurnal, tindak_lanjut: TindakLanjut,
  analitik: Analitik, siswa: Siswa, kelas: Kelas, kategori: Kategori, pengguna: Pengguna,
  laporan: Laporan, audit: Audit, pengaturan: Pengaturan, profil: Profil,
  ...Object.fromEntries(PENGATURAN_TABS.map(t => [`pengaturan_${t.key}`, Pengaturan])),
  jadwal: Jadwal, kalender_akademik: KalenderAkademik, monitor_kbm: MonitorKBM, desain_jadwal: DesainJadwal,
  absensi_guru: AbsensiGuru, absensi_siswa: AbsensiSiswa,
  rekap_absensi_guru: RekapAbsensiGuru, rekap_absensi_siswa: RekapAbsensiSiswa,
  guru_pengganti: GuruPengganti, rekap_bulanan: RekapBulanan,
  bk_layanan: ProgramBK, asesmen: AsesmenBK, asesmen_soal: AsesmenSoal, aduan: KanalAduan,
  kalender: Kalender, sampah: Sampah, berkas: KelolaFile, nav_mobile: NavMobile,
  // menu akun & layanan (selalu tersedia untuk semua role)
  langganan: Langganan, tiket: Tiket, panduan: Panduan, legal: Legal,
  feedback: Feedback, feedback_admin: FeedbackAdmin
};

/** area aplikasi ditentukan oleh hash: #/saas → panel platform, #/super → portal Super Admin */
const areaOf = (hash) => {
  const h = String(hash || '');
  if (/^#\/super(\/|$)/.test(h)) return 'superlogin';   // #/super → portal eksklusif Super Admin
  if (/^#\/saas(\/|$)/.test(h)) return 'saas';
  return 'app';
};

/** path relatif terhadap prefix aplikasi (base) */
const relPath = () => {
  let p = String(window.location.pathname || '');
  const base = (window.__BASE__ || '');
  if (base && (p === base || p.startsWith(base + '/'))) p = p.slice(base.length) || '/';
  return p;
};
/** URL fisik portal Super Admin: <base>/super-admin (terpisah dari login sekolah) */
const onSuperLoginPath = () => /^\/super-admin\/?$/i.test(relPath());
/** URL halaman pendaftaran sekolah baru: <base>/daftar */
const onDaftarPath = () => /^\/daftar(\/|$)/i.test(relPath());
/** halaman publik presensi siswa: <base>/presensi/<token> (tanpa login) */
const presensiToken = () => {
  const m = /^\/presensi\/([A-Za-z0-9._%-]+)\/?$/i.exec(relPath());
  return m ? decodeURIComponent(m[1]) : '';
};
const onPresensiPath = () => !!presensiToken();
/** halaman publik rekap jadwal: <base>/jadwal-publik/<token> (tanpa login) */
const jadwalPublikToken = () => {
  const m = /^\/jadwal-publik\/([A-Za-z0-9._%-]+)\/?$/i.exec(relPath());
  return m ? decodeURIComponent(m[1]) : '';
};
const onJadwalPublikPath = () => !!jadwalPublikToken();
/** halaman publik aduan kekerasan: <base>/aduan/<token> */
const aduanToken = () => {
  const m = /^\/aduan\/([A-Za-z0-9._%-]+)\/?$/i.exec(relPath());
  return m ? decodeURIComponent(m[1]) : '';
};
const onAduanPath = () => !!aduanToken();
/** halaman publik asesmen BK: <base>/asesmen/<token> */
const asesmenToken = () => {
  const m = /^\/asesmen\/([A-Za-z0-9._%-]+)\/?$/i.exec(relPath());
  return m ? decodeURIComponent(m[1]) : '';
};
const onAsesmenPath = () => !!asesmenToken();

export default function App() {
  const [area, setArea] = useState(() => {
    if (onSuperLoginPath()) return 'superlogin';
    if (onDaftarPath()) return 'daftar';
    /* halaman publik tanpa login */
    if (onPresensiPath()) return 'presensi';
    if (onJadwalPublikPath()) return 'jadwalpublik';
    if (onAduanPath()) return 'aduan';
    if (onAsesmenPath()) return 'asesmen';
    /* portal publik siswa: <base>/<slug-sekolah>/portal-siswa (alamat lama /portal → 404) */
    if (onPortalPath()) return 'portal';
    return areaOf(window.location.hash);
  });
  useEffect(() => {
    /* halaman berbasis PATH (/daftar, /<slug>/portal-siswa, /super-admin) tidak boleh
       ditimpa oleh perubahan hash dari panel (mis. #/dashboard). */
    const onHash = () => {
      if (onSuperLoginPath() || onDaftarPath() || onPortalPath() || onPresensiPath() || onJadwalPublikPath() || onAduanPath() || onAsesmenPath()) return;
      setArea(areaOf(window.location.hash));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  if (area === 'presensi') return <ToastProvider><PresensiSiswa token={presensiToken()} /></ToastProvider>;
  if (area === 'jadwalpublik') return <ToastProvider><JadwalPublik token={jadwalPublikToken()} /></ToastProvider>;
  if (area === 'aduan') return <ToastProvider><AduanPublik token={aduanToken()} /></ToastProvider>;
  if (area === 'asesmen') return <ToastProvider><AsesmenPublik token={asesmenToken()} /></ToastProvider>;
  if (area === 'portal') return <ToastProvider><Portal /></ToastProvider>;
  if (area === 'superlogin') return <ToastProvider><SuperLogin /></ToastProvider>;
  if (area === 'daftar') return <ToastProvider><AdminApp daftarAwal /></ToastProvider>;
  if (area === 'saas') return <ToastProvider><SuperArea key="saas" /></ToastProvider>;
  return <ToastProvider><AdminApp /></ToastProvider>;
}

/* ================= PANEL SUPER ADMIN PLATFORM ================= */
function SuperArea() {
  const toast = useToast();
  const [boot, setBoot] = useState(null);
  /* tandai sejak awal agar /api/bootstrap memilih sesi Super Admin
     (bukan sesi sekolah yang mungkin ada di browser yang sama) */
  if (typeof window !== 'undefined') window.__PANEL__ = 'saas';
  useEffect(() => () => { if (typeof window !== 'undefined') window.__PANEL__ = ''; }, []);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await api('/api/bootstrap');
      setBoot(data);
      applyTheme(data.settings || {});
      setFavicon(data.platform || {});
    } catch (e) { toast.err(e.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function logout() {
    if (!await confirmDialog('Apakah Anda yakin ingin keluar dari Panel Super Admin?')) return;
    await api('/api/logout', { method: 'POST' }).catch(() => {});
    setBoot(null);
    window.location.hash = '';
    window.location.reload();
  }

  if (loading) return <div className="grid min-h-screen place-items-center"><Spinner label="Menyiapkan panel platform…" /></div>;
  if (!boot?.user || boot.scope !== 'super') {
    const base = (typeof window !== 'undefined' && window.__BASE__) || '';
    return (
      <div className="grid min-h-screen place-items-center px-4">
        <div className="card w-full max-w-[420px] p-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-900 text-white"><Server size={22} /></div>
          <h1 className="mt-3 text-[18px] font-extrabold text-slate-800">Panel Super Admin</h1>
          <p className="mt-1 text-[12.5px] text-slate-500">
            Panel ini hanya untuk Super Admin platform. Silakan masuk melalui portal khusus Super Admin.
          </p>
          <a href={base + '/super-admin'} className="btn-primary mt-4 inline-flex w-full items-center justify-center gap-2 py-2.5">
            <ShieldCheck size={15} /> Buka Portal Super Admin
          </a>
          <a href={base + '/'} className="btn-ghost mt-2 w-full justify-center"><LogOut size={15} /> Kembali ke login sekolah</a>
        </div>
      </div>
    );
  }
  return <SuperAdmin boot={boot} onReload={load} onLogout={logout} />;
}

function AdminApp({ daftarAwal = false }) {
  const toast = useToast();
  const [boot, setBoot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(() => {
    const h = window.location.hash.replace(/^#\/?/, '').split('?')[0];
    return PAGES[h] ? h : 'dashboard';
  });
  const [navOpen, setNavOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [filters, setFilters] = useState(() => {
    try { return JSON.parse(localStorage.getItem('stt:filters') || '{}'); } catch (e) { return {}; }
  });
  const [refreshKey, setRefreshKey] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationsRef = useRef(null);
  const notificationsButtonRef = useRef(null);
  const notificationPollErrorRef = useRef(false);
  const [notificationTop, setNotificationTop] = useState(0);
  const [announcements, setAnnouncements] = useState([]);
  const [openSiswaId, setOpenSiswaId] = useState(null);
  const [guide, setGuide] = useState(null);
  /* ---- sidebar lipat dan akordeon grup menu ---- */
  const [sideCollapsed, setSideCollapsed] = useState(() => {
    try { return localStorage.getItem('stt:nav-collapsed') === '1'; } catch (e) { return false; }
  });
  const [navSearch, setNavSearch] = useState('');
  /* null = semua grup terbuka (bawaan). Array = pilihan pengguna yang disimpan. */
  const [openGroups, setOpenGroups] = useState(() => {
    try {
      const raw = localStorage.getItem('stt:nav-groups');
      if (raw) { const arr = JSON.parse(raw); if (Array.isArray(arr)) return arr; }
    } catch (e) { }
    return null;
  });

  const load = useCallback(async () => {
    try {
      const data = await api('/api/bootstrap');
      /* Super Admin platform memakai panel tersendiri (#/saas) — jangan pernah
         dirender dengan panel sekolah (data sekolah tidak tersedia). */
      if (data && data.scope === 'super') {
        window.location.hash = '/saas/dashboard';
        setBoot(data);
        setLoading(false);
        return;
      }
      if (data && data.maintenance) {
        setBoot(data);
        setLoading(false);
        return;
      }
      setBoot(data);
      applyTheme(data.settings);
      setFavicon(data.platform || {});
      if (data.user && data.filters) {
        /* Satu tahun pelajaran penuh — semester tidak lagi dipakai sebagai filter.
           PENTING: TA lama di localStorage bisa sudah dihapus → kembali ke TA server
           (kalau tidak, jadwal & absensi tampak kosong karena TA-nya tidak ada). */
        setFilters(f => {
          const ids = (data.tahun || []).map(t => Number(t.id));
          const ta = ids.includes(Number(f.ta)) ? Number(f.ta) : Number(data.filters.taId);
          return { ...f, ta: ta || data.filters.taId };
        });
      }
    } catch (e) {
      /* 503 = mode pemeliharaan aktif → tampilkan halaman pemeliharaan */
      if (e.status === 503) setBoot({ maintenance: true, maintenance_pesan: e.message, settings: {}, platform: {} });
      else toast.err(e.message);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  /* ANTI AUTO-LOGOUT: kirim keep-alive berkala selama aplikasi terbuka.
     Sesi di server diperpanjang otomatis (sliding) sehingga pengguna tidak
     terlempar ke halaman login walau aplikasi dibiarkan terbuka lama. */
  useEffect(() => {
    if (!boot?.user) return;
    let alive = true;
    const touch = () => { api('/api/session/touch', { method: 'POST' }).catch(() => { }); };
    const t = setInterval(() => { if (alive && document.visibilityState !== 'hidden') touch(); }, 10 * 60 * 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') touch(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => { alive = false; clearInterval(t); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('focus', onVisible); };
  }, [boot?.user]);

  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash.replace(/^#\/?/, '').split('?')[0];
      if (PAGES[h]) setPage(h);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!notificationsOpen) return undefined;
    const updatePosition = () => {
      const rect = notificationsButtonRef.current?.getBoundingClientRect();
      if (rect) setNotificationTop(Math.ceil(rect.bottom + 8));
    };
    const onPointerDown = event => {
      if (!notificationsRef.current?.contains(event.target)) setNotificationsOpen(false);
    };
    const onKeyDown = event => { if (event.key === 'Escape') setNotificationsOpen(false); };
    updatePosition();
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [notificationsOpen]);

  useEffect(() => {
    setAnnouncements(Array.isArray(boot?.pengumuman) ? boot.pengumuman : []);
  }, [boot?.pengumuman]);

  useEffect(() => {
    if (!boot?.user || boot.scope !== 'tenant') return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const result = await api('/api/notifikasi');
        if (!active) return;
        if (!Array.isArray(result.rows)) throw new Error('Respons daftar notifikasi tidak valid.');
        setAnnouncements(result.rows);
        notificationPollErrorRef.current = false;
      } catch (error) {
        if (active && !notificationPollErrorRef.current) {
          notificationPollErrorRef.current = true;
          toast.err(`Gagal memuat notifikasi: ${error.message}`);
        }
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    refresh();
    const timer = setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [boot?.scope, boot?.user?.id, toast]);

  useEffect(() => {
    /* di halaman pendaftaran (/daftar) jangan menulis hash — URL harus tetap bersih */
    if (!daftarAwal) window.location.hash = '/' + page;
    setNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [page]);

  /* selesai daftar/login dari halaman /daftar → pindahkan ke URL aplikasi normal */
  useEffect(() => {
    if (!daftarAwal || !boot?.user) return;
    try { window.history.replaceState({}, '', (window.__BASE__ || '') + '/#/' + page); } catch (e) { /* abaikan */ }
  }, [daftarAwal, boot?.user]);

  useEffect(() => {
    localStorage.setItem('stt:filters', JSON.stringify(filters));
  }, [filters]);

  /* preferensi tampilan sidebar disimpan per peramban (bukan pengaturan sekolah) */
  useEffect(() => { try { localStorage.setItem('stt:nav-collapsed', sideCollapsed ? '1' : '0'); } catch (e) { } }, [sideCollapsed]);
  useEffect(() => {
    try { localStorage.setItem('stt:nav-groups', JSON.stringify(openGroups === null ? 'semua' : openGroups)); } catch (e) { }
  }, [openGroups]);

  const perms = boot?.perms || {};
  const can = useCallback((key, action = 'view') => !!(perms[key] && perms[key][action]), [perms]);
  const stopGuide = useCallback(() => setGuide(null), []);
  const startGuide = useCallback(step => {
    setGuide({ ...step, runId: Date.now() + Math.random() });
    if (step.page) setPage(step.page);
  }, []);
  const showAssistantTour = useCallback(tour => {
    if (!tour || !tour.id) return;
    if (tour.feature && !can(tour.feature, 'view')) {
      toast.err('Menu tersebut tidak tersedia untuk role Anda.');
      return;
    }
    setGuide({ ...tour, tourId: tour.id, runId: Date.now() + Math.random() });
    if (tour.page) setPage(tour.page);
    else if (tour.group) setNavOpen(true);
  }, [can, toast]);

  const navItems = useMemo(() => {
    const nav = boot?.settings?.nav || [];
    return nav.filter(n => !n.hidden && !['nav_mobile', 'feedback_admin', 'jurnal'].includes(n.key) && can(n.key, 'view')
      && (!['absensi_guru', 'absensi_siswa'].includes(n.key) || boot?.absensi_menu_visible));
  }, [boot, can]);

  useEffect(() => {
    if (!boot?.user) return;
    if (page === 'profil') return;
    if (['absensi_guru', 'absensi_siswa'].includes(page) && !boot.absensi_menu_visible) {
      setPage(navItems[0]?.key || 'dashboard');
      return;
    }
    const feature = page === 'pengaturan_nav_mobile' ? 'nav_mobile'
      : page.startsWith('pengaturan_') ? 'pengaturan' : page;
    if (!can(feature, 'view')) {
      const first = navItems[0]?.key;
      if (first && first !== page) setPage(first);
    }
  }, [boot, page, can, navItems]);

  async function logout() {
    if (!await confirmDialog('Apakah Anda yakin ingin keluar dari akun sekolah?')) return;
    await api('/api/logout', { method: 'POST' }).catch(() => {});
    setBoot(null);
    setUserOpen(false);
    window.location.reload();
  }

  if (loading) {
    return <div className="grid min-h-screen place-items-center"><Spinner label="Menyiapkan aplikasi…" /></div>;
  }

  if (boot?.maintenance) {
    return (
      <Maintenance
        pesan={boot.maintenance_pesan}
        namaApp={(boot.platform && boot.platform.app_nama) || (boot.settings && boot.settings.app_nama)}
        logo={(boot.platform && (boot.platform.logo || boot.platform.favicon)) || ''}
        onRetry={() => { setLoading(true); load(); }}
      />
    );
  }

  if (!boot?.user) {
    return <Login initialMode={daftarAwal ? 'daftar' : 'login'} onDone={async () => { await load(); }} />;
  }

  if (boot.scope === 'super') {
    return (
      <div className="grid min-h-screen place-items-center px-4">
        <div className="card max-w-[420px] p-6 text-center">
          <Spinner label="Membuka panel Super Admin…" />
          <a href="#/saas/dashboard" className="btn-primary mt-3 w-full justify-center py-2.5">Buka Panel Super Admin</a>
        </div>
      </div>
    );
  }

  const settings = boot.settings;
  const PageComp = PAGES[page] || Dashboard;
  const tahun = boot.tahun || [];
  const schoolLogo = settings.logo || settings.app_logo || '';
  const appLogo = settings.app_logo || settings.logo || '';
  /* nama aplikasi: pengaturan sekolah → branding GLOBAL (tanpa hardcode) */
  const appName = settings.app_nama || boot.platform?.app_nama || '';
  // dikelompokkan per grup menu (bukan hook — dipanggil setelah early return)
  const groups = (() => {
    const map = new Map();
    const query = navSearch.trim().toLocaleLowerCase();
    for (const f of boot.features || []) {
      if (f.key === 'desain_jadwal') continue;
      const item = navItems.find(n => n.key === f.key);
      if (!item) continue;
      if (!map.has(f.grup)) map.set(f.grup, []);
      if (f.key === 'pengaturan') {
        map.get(f.grup).push(...PENGATURAN_TABS
          .filter(t => !['identitas', 'lokasi', 'reset', 'tingkat', 'tahun'].includes(t.key)
            && (t.key !== 'nav_mobile' || can('nav_mobile', 'view')))
          .map(t => ({ key: `pengaturan_${t.key}`, label: t.label, Icon: t.icon })));
      } else {
        map.get(f.grup).push(item);
      }
    }
    const dataMaster = map.get('Data Master');
    const identitasTab = PENGATURAN_TABS.find(t => t.key === 'identitas');
    const lokasiTab = PENGATURAN_TABS.find(t => t.key === 'lokasi');
    const tahunTab = PENGATURAN_TABS.find(t => t.key === 'tahun');
    if (dataMaster && can('pengaturan', 'view')) {
      if (identitasTab) {
        dataMaster.unshift({ key: 'pengaturan_identitas', label: identitasTab.label, Icon: identitasTab.icon });
      }
      if (lokasiTab) {
        const kategoriIndex = dataMaster.findIndex(n => n.key === 'kategori');
        dataMaster.splice(kategoriIndex >= 0 ? kategoriIndex + 1 : dataMaster.length, 0,
          { key: 'pengaturan_lokasi', label: lokasiTab.label, Icon: lokasiTab.icon });
      }
    }
    if (tahunTab && dataMaster && can('pengaturan', 'view')) {
      dataMaster.push({ key: 'pengaturan_tahun', label: tahunTab.label, Icon: tahunTab.icon });
    }
    return [...map.entries()]
      .map(([group, items]) => [group, query
        ? items.filter(n => n.label.toLocaleLowerCase().includes(query))
        : items])
      .filter(([, items]) => items.length);
  })();

  /* tombol navigasi bawah: dari server (sesuai role & pengaturan admin),
     dengan fallback 3 menu pertama bila data belum tersedia */
  const bottomNav = (() => {
    const dariServer = Array.isArray(boot.bottom_nav) ? boot.bottom_nav : [];
    const tersedia = dariServer.length ? dariServer : navItems.map(n => ({ key: n.key, label: n.label, icon: n.icon }));
    return tersedia.filter(n => !['nav_mobile', 'feedback_admin', 'jurnal'].includes(n.key)
      && (!['absensi_guru', 'absensi_siswa'].includes(n.key) || boot.absensi_menu_visible));
  })();

  const ctx = {
    boot, can, filters, setFilters, toast, refreshKey,
    reloadBoot: load,
    guide, startGuide, stopGuide, showAssistantTour,
    page, setPage,
    openSiswaCard: (id) => { setOpenSiswaId(Number(id)); setPage('siswa'); },
    openSiswaId, clearOpenSiswa: () => setOpenSiswaId(null),
    bump: () => setRefreshKey(k => k + 1)
  };

  return (
    <div className="min-h-screen">
      {/* ================= HEADER ================= */}
      <header className="no-print sticky top-0 z-40 text-white shadow-lg" style={{ background: 'linear-gradient(120deg, var(--primary-700) 0%, var(--primary) 55%, #f59e0b 100%)' }}>
        <div className="mx-auto flex max-w-[1600px] items-center gap-3 px-3 py-2.5 sm:px-5">
          {/* LOGO SEKOLAH (ponsel) / logo aplikasi (desktop) */}
          <div className="flex min-w-0 items-center gap-2.5">
            {schoolLogo ? (
              <img src={schoolLogo} alt="" className="h-9 w-9 shrink-0 rounded-xl bg-white/90 object-contain p-1 shadow-soft sm:hidden" width="36" height="36" />
            ) : null}
            {appLogo ? (
              <img src={appLogo} alt="" className={cx('h-9 w-9 shrink-0 rounded-xl bg-white/90 object-contain p-1 shadow-soft', schoolLogo && 'hidden sm:block')} width="36" height="36" />
            ) : (
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/20 ring-1 ring-white/30"><ShieldCheck size={19} /></div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-[14px] font-extrabold uppercase leading-tight tracking-wide sm:text-[15.5px]">{appName}</h1>
              <p className="truncate text-[11px] text-white/80">{settings.sekolah_nama}</p>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <div className="hidden h-11 items-center gap-1.5 rounded-xl bg-white/15 px-2 ring-1 ring-white/20 md:flex" data-header-ta>
              <CalendarDays size={14} className="text-white/85" />
              <Dropdown value={filters.ta || ''} onChange={e => setFilters(f => ({ ...f, ta: Number(e.target.value) }))}
                className="!h-8 !py-0 cursor-pointer border-0 bg-transparent pr-1 text-[12px] font-semibold text-white outline-none [&>option]:text-slate-800">
                {tahun.map(t => <option key={t.id} value={t.id}>TP {t.nama}</option>)}
              </Dropdown>
            </div>

            <div className="relative" ref={notificationsRef}>
              <button type="button" onClick={() => { setNotificationsOpen(v => !v); setUserOpen(false); }}
                title="Notifikasi" aria-label="Notifikasi" aria-expanded={notificationsOpen}
                aria-controls="app-notifications" data-notification-toggle
                ref={notificationsButtonRef}
                className="relative grid h-11 w-11 place-items-center rounded-xl bg-white/15 ring-1 ring-white/20 transition hover:bg-white/25">
                <Bell size={17} />
                {announcements.length ? (
                  <span className="absolute -right-1 -top-1 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white ring-2 ring-orange-500">
                    {announcements.length > 9 ? '9+' : announcements.length}
                  </span>
                ) : null}
              </button>
              {notificationsOpen ? (
                <div id="app-notifications" role="region" aria-label="Notifikasi terbaru"
                  style={{ '--notification-top': `${notificationTop}px` }}
                  className="fixed left-3 right-3 top-[var(--notification-top)] z-50 overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-700 shadow-2xl md:absolute md:left-auto md:right-0 md:top-full md:mt-2 md:w-80 md:max-w-[calc(100vw-1.5rem)]"
                  data-notification-menu>
                  <div className="border-b border-slate-100 px-3.5 py-3">
                    <p className="text-[13px] font-bold text-slate-800">Notifikasi terbaru</p>
                  </div>
                  {announcements.length ? (
                    <div className="max-h-[70vh] overflow-y-auto divide-y divide-slate-100">
                      {announcements.map(item => (
                        <article key={item.id} className="px-3.5 py-3" data-notification-item={item.id}>
                          <div className="mb-1 flex items-center gap-2">
                            <span className={cx('rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase',
                              item.tipe === 'maintenance' ? 'bg-amber-100 text-amber-800'
                                : item.tipe === 'peringatan' ? 'bg-rose-100 text-rose-800'
                                  : 'bg-sky-100 text-sky-800')}>
                              {item.tipe || 'info'}
                            </span>
                          </div>
                          <p className="text-[12.5px] font-bold text-slate-800">{item.judul}</p>
                          {item.isi ? <p className="mt-1 whitespace-pre-wrap text-[11.5px] leading-relaxed text-slate-600">{item.isi}</p> : null}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="px-3.5 py-6 text-center text-[12.5px] text-slate-600" data-notification-empty>
                      Belum ada notifikasi
                    </p>
                  )}
                </div>
              ) : null}
            </div>

            <div className="relative">
              <button onClick={() => { setUserOpen(v => !v); setNotificationsOpen(false); }}
                aria-label="Menu akun" aria-expanded={userOpen} data-user-menu-toggle
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/25 md:w-auto md:justify-start md:gap-2 md:rounded-xl md:bg-white/15 md:py-1 md:pl-1 md:pr-2.5 md:ring-1 md:ring-white/20">
                <Avatar nama={boot.user.nama} src={boot.user.foto} size={34} />
                <span className="hidden text-left md:block">
                  <span className="block max-w-[86px] truncate text-[11px] font-bold leading-tight sm:max-w-[130px] sm:text-[12px]">{boot.user.nama}</span>
                  <span className="hidden text-[10.5px] text-white/80 sm:block">{boot.user.role_label}</span>
                </span>
                <ChevronDown size={14} className="hidden text-white/80 md:block" />
              </button>
              {userOpen ? (
                <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-700 shadow-2xl">
                  <div className="border-b border-slate-100 bg-slate-50 px-3.5 py-3">
                    <p className="truncate text-[13px] font-bold text-slate-800">{boot.user.nama}</p>
                    <p className="text-[11.5px] text-slate-500">{boot.user.jabatan || boot.user.role_label}</p>
                    {boot.user.nip ? <p className="text-[11px] text-slate-400">NIP. {boot.user.nip}</p> : null}
                  </div>
                  <button onClick={() => { setUserOpen(false); setProfileOpen(true); }} data-profile-open
                    className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[12.5px] font-semibold hover:bg-slate-50">
                    <UserCircle size={15} className="text-orange-500" /> Profil Akun
                  </button>
                  <button onClick={logout} className="flex w-full items-center gap-2 border-t border-slate-100 px-3.5 py-2.5 text-left text-[12.5px] font-semibold text-rose-600 hover:bg-rose-50">
                    <LogOut size={15} /> Keluar
                  </button>
                </div>
              ) : null}
            </div>

            {/* TOMBOL GARIS TIGA (hamburger) — pojok kanan atas, khusus ponsel */}
            <button onClick={() => setNavOpen(v => !v)}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/15 text-white ring-1 ring-white/20 transition hover:bg-white/25 lg:hidden"
              aria-label="Menu" aria-expanded={navOpen} data-hamburger>
              {navOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {/* filter mobile */}
        <div className="flex items-center gap-2 border-t border-white/15 px-3 pb-2 pt-1.5 md:hidden">
          <Dropdown value={filters.ta || ''} onChange={e => setFilters(f => ({ ...f, ta: Number(e.target.value) }))}
            className="flex-1 rounded-lg bg-white/15 px-2 py-1.5 text-[11.5px] font-semibold text-white outline-none ring-1 ring-white/20 [&>option]:text-slate-800">
            {tahun.map(t => <option key={t.id} value={t.id}>TP {t.nama}</option>)}
          </Dropdown>
        </div>
      </header>

      {boot.pengumuman && boot.pengumuman.length ? (
        <div className="no-print mx-auto max-w-[1600px] px-3 pt-3 sm:px-5">
          {boot.pengumuman.map(p => (
            <div key={p.id} className={cx('mb-2 rounded-xl border px-3 py-2 text-[12.5px]',
              p.tipe === 'maintenance' ? 'border-amber-200 bg-amber-50 text-amber-900' :
                p.tipe === 'peringatan' ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-sky-200 bg-sky-50 text-sky-800')}>
              <b>{p.judul}</b>{p.isi ? <span className="ml-1">— {p.isi}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
      {boot.tenant && boot.tenant.status === 'ditangguhkan' ? (
        <div className="no-print mx-auto max-w-[1600px] px-3 pt-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] text-rose-800">
            <ShieldAlert size={15} />
            <span className="min-w-0 flex-1">Masa aktif layanan sekolah berakhir — menu operasional dibatasi. Perpanjang untuk membuka kembali semua menu.</span>
            <button onClick={() => setPage('langganan')} className="rounded-lg bg-white px-2.5 py-1 text-[11.5px] font-bold text-rose-700 ring-1 ring-rose-200">Info &amp; Layanan</button>
          </div>
        </div>
      ) : boot.tenant && !boot.tenant.lifetime && boot.tenant.aktif_sampai ? (
        <div className="no-print mx-auto max-w-[1600px] px-3 pt-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[12px] text-amber-900">
            <CreditCard size={14} />
            <span className="min-w-0 flex-1">Paket <b>{boot.tenant.paket_nama}</b> aktif sampai <b>{boot.tenant.aktif_sampai}</b>.</span>
            <button onClick={() => setPage('langganan')} className="rounded-lg bg-white px-2.5 py-1 text-[11.5px] font-bold text-amber-800 ring-1 ring-amber-200">Perpanjang</button>
          </div>
        </div>
      ) : null}

      <div className="mx-auto flex max-w-[1600px] gap-5 px-3 py-5 pb-24 sm:px-5 lg:pb-5">
        {/* ================= SIDEBAR (akordeon grup) ================= */}
        {navOpen && <div className="no-print fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm lg:hidden" onClick={() => setNavOpen(false)} />}
        <aside
          className={cx('no-print fixed inset-y-0 left-0 z-40 w-[268px] shrink-0 overflow-y-auto border-r border-slate-200 bg-white p-3 transition-[width] duration-300 ease-in-out',
            'lg:static lg:block lg:self-start lg:rounded-2xl lg:border lg:border-white/70 lg:bg-white/80 lg:shadow-card lg:backdrop-blur-xl',
            navOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
            'lg:z-0 lg:overflow-visible',
            sideCollapsed ? 'lg:w-[78px]' : 'lg:w-[236px]')}>
          <div className="min-w-0">
          {/* header laci (ponsel): profil pengguna · tombol tutup */}
          <div className="mb-3 lg:hidden" data-drawer-head>
            <div className="flex items-center gap-2.5 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 px-3 py-2.5 text-white">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-extrabold leading-tight">{boot.user.nama}</p>
                <p className="truncate text-[10.5px] text-white/85">{boot.user.role_label}</p>
              </div>
              <button onClick={() => setNavOpen(false)} aria-label="Tutup menu"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/20 hover:bg-white/30">
                <X size={15} />
              </button>
            </div>
          </div>
          <div className={cx('mt-2 hidden items-center gap-2 lg:flex',
            sideCollapsed ? 'mb-2 lg:justify-center' : 'mb-6 lg:justify-between')}
            data-sidebar-controls>
            {!sideCollapsed ? (
              <label className="relative min-w-0 flex-1">
                <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input className="input !w-full !py-2 !pl-8 text-[12px]" type="search"
                  placeholder="Cari menu…" value={navSearch} onChange={e => setNavSearch(e.target.value)}
                  aria-label="Cari menu sidebar" data-nav-search />
              </label>
            ) : null}
            <button type="button" onClick={() => setSideCollapsed(v => !v)}
              title={sideCollapsed ? 'Tampilkan menu samping' : 'Lipat menu samping'}
              aria-label={sideCollapsed ? 'Tampilkan menu samping' : 'Lipat menu samping'}
              className="hidden h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-600 transition hover:bg-orange-50 hover:text-orange-600 lg:grid"
              data-nav-collapse>
              {sideCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
          </div>
          <nav className="space-y-0.5">
            {groups.map(([grup, items]) => {
              const isOpen = openGroups === null ? true : openGroups.includes(grup);
              /* saat menu dilipat (ikon saja) sub-menu selalu ditampilkan */
              const showItems = sideCollapsed || !!navSearch.trim() ? true : isOpen;
              /* AKORDEON EKSKLUSIF: membuka satu grup otomatis menutup grup lain */
              const toggleGroup = () => {
                const aktif = openGroups === null ? groups.map(g => g[0]) : openGroups.slice();
                setOpenGroups(aktif.includes(grup) && aktif.length === 1 ? [] : [grup]);
              };
              return (
                <div key={grup} className="min-w-0">
                  <button type="button" onClick={toggleGroup} aria-expanded={showItems}
                    title={grup}
                    className={cx('flex w-full items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-700',
                      sideCollapsed && 'lg:hidden')}
                    data-tour-id={grup === 'Akademik' ? 'menu-akademik' : undefined}>
                    <span className={cx('min-w-0 flex-1 truncate text-left', sideCollapsed && 'lg:hidden')}>{grup}</span>
                    <ChevronDown size={12} className={cx('shrink-0 transition-transform', showItems && 'rotate-180', sideCollapsed && 'lg:hidden')} />
                  </button>
                  <div className={cx('grid transition-[grid-template-rows,opacity] duration-300 ease-in-out',
                    showItems ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] pointer-events-none opacity-0')}
                    aria-hidden={!showItems} data-nav-submenu={grup}>
                    <div className="min-h-0 overflow-hidden space-y-0">
                      {items.map(n => (
                        <button key={n.key} tabIndex={showItems ? 0 : -1}
                          onClick={() => { setPage(n.key); setNavOpen(false); }}
                          title={n.label}
                          data-nav-key={n.key}
                          className={cx('nav-item',
                            (page === n.key || (page === 'pengaturan' && n.key === 'pengaturan_identitas')) && 'active',
                            sideCollapsed && 'lg:justify-center lg:px-0')}>
                          {n.Icon ? <n.Icon size={15} /> : <NavIcon name={n.icon} />}
                          <span className={cx('truncate', sideCollapsed && 'lg:hidden')}>{n.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </nav>
          </div>
        </aside>

        {/* ================= CONTENT ================= */}
        <main className="min-w-0 flex-1">
          <div className="page-motion">
            <PageComp key={page} ctx={ctx} />
          </div>
        </main>
      </div>

      {/* ================= NAVIGASI BAWAH (KHUSUS PONSEL) ================= */}
      <BottomNav items={bottomNav} page={page} onPick={(k) => { setPage(k); setNavOpen(false); }} />

      <GuideHighlight guide={guide} onClose={stopGuide} />
      {boot.platform?.assistant_widget_enabled !== false
        ? <HelpChatWidget onShowTour={showAssistantTour} />
        : null}

      <footer className="no-print mx-auto max-w-[1600px] px-4 pb-28 pt-2 text-center text-[11.5px] text-slate-400 lg:pb-6">
        {appName} v{boot.version} · {settings.sekolah_nama}
      </footer>

      <Modal open={profileOpen} onClose={() => setProfileOpen(false)} title="Profil Akun" size="xl">
        <Profil ctx={ctx} hideTitle />
      </Modal>
    </div>
  );
}

/* =====================================================================
   BOTTOM NAVIGATION — hanya tampil pada perangkat ponsel (lg:hidden).
   Susunan & visibilitas tombol diatur Administrator per role
   (menu Navigasi Mobile); tombol tengah = fokus utama (highlight).
   ===================================================================== */
function BottomNav({ items = [], page, onPick }) {
  if (!items.length) return null;
  const tengah = Math.floor(items.length / 2);
  return (
    <nav className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 shadow-[0_-6px_24px_rgba(15,23,42,0.10)] backdrop-blur lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} data-bottom-nav>
      <div className="mx-auto flex max-w-[640px] items-end justify-around px-1.5 pb-1.5 pt-1">
        {items.map((it, i) => {
          const aktif = page === it.key;
          const fokus = i === tengah;
          return (
            <button key={it.key} type="button" onClick={() => onPick(it.key)}
              data-bottom-nav-item={it.key} aria-current={aktif ? 'page' : undefined}
              className={cx('flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1 transition',
                fokus && '-mt-4')}>
              <span className={cx('grid place-items-center rounded-full transition',
                fokus ? 'h-11 w-11 shadow-lg' : 'h-8 w-8',
                fokus
                  ? (aktif ? 'bg-orange-600 text-white' : 'bg-orange-500 text-white hover:bg-orange-600')
                  : (aktif ? 'bg-orange-100 text-orange-600' : 'bg-slate-100 text-slate-500'))}>
                <NavIcon name={it.icon} />
              </span>
              <span className={cx('w-full truncate text-center text-[9.5px] font-bold leading-tight',
                fokus ? 'text-orange-700' : (aktif ? 'text-orange-600' : 'text-slate-500'))}>
                {it.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

const NAV_ICONS = {
  LayoutDashboard, ClipboardList, ShieldAlert, Users, School, ListChecks, UserCog, FileText, ScrollText, Settings,
  NotebookPen, HeartHandshake, ChartPie, UserCircle, CalendarDays, Trash2, FolderOpen,
  CreditCard, LifeBuoy, BookOpen, Scale, Inbox, MessageSquareWarning, CalendarRange, UserCheck, ClipboardCheck, FileSignature,
  Smartphone, UserRoundCheck, FileSpreadsheet, CalendarClock, Activity
};
function NavIcon({ name }) {
  const C = NAV_ICONS[name] || LayoutDashboard;
  return <C size={17} className="shrink-0" />;
}
