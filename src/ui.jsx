import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity, AlertTriangle, BookOpen, CalendarClock, CalendarDays, CheckCircle2, ClipboardCheck,
  ClipboardList, CreditCard, Database, FileText, FolderOpen, GraduationCap, HeartPulse, History,
  Info, LayoutDashboard, LifeBuoy, MessageSquare, Paintbrush, School, Settings, ShieldAlert, Smartphone,
  Sparkles, Tags, Trash2, UserCheck, UserRound, Users, X, XCircle
} from 'lucide-react';
import { inisial, statusKelas } from './api';

export const cx = (...a) => a.filter(Boolean).join(' ');

let dialogDispatch = null;
const queuedDialogs = [];

function requestDialog(type, message, defaultValue = '') {
  return new Promise(resolve => {
    const request = { type, message: String(message ?? ''), defaultValue, resolve };
    if (dialogDispatch) dialogDispatch(request);
    else queuedDialogs.push(request);
  });
}

export const confirmDialog = message => requestDialog('confirm', message);
export const alertDialog = message => requestDialog('alert', message);
export const promptDialog = (message, defaultValue = '') => requestDialog('prompt', message, defaultValue);

function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const [promptValue, setPromptValue] = useState('');
  const activeDialog = useRef(null);
  const queue = useRef([]);
  const dispatch = useCallback(request => {
    if (activeDialog.current) queue.current.push(request);
    else {
      activeDialog.current = request;
      setDialog(request);
    }
  }, []);

  useEffect(() => {
    dialogDispatch = dispatch;
    while (queuedDialogs.length) dispatch(queuedDialogs.shift());
    return () => {
      if (dialogDispatch === dispatch) dialogDispatch = null;
    };
  }, [dispatch]);

  useEffect(() => {
    setPromptValue(dialog?.defaultValue || '');
  }, [dialog]);

  const finish = useCallback(value => {
    const current = activeDialog.current;
    if (!current) return;
    const next = queue.current.shift() || null;
    activeDialog.current = next;
    setDialog(next);
    current.resolve(value);
  }, []);
  const cancel = () => finish(dialog?.type === 'confirm' ? false : null);
  const submitPrompt = event => {
    event?.preventDefault();
    finish(promptValue);
  };

  return (
    <>
      {children}
      <Modal open={!!dialog} onClose={cancel} title={
        dialog?.type === 'confirm' ? 'Konfirmasi' : dialog?.type === 'prompt' ? 'Masukkan informasi' : 'Informasi'
      } footer={dialog ? (
        <>
          {dialog.type !== 'alert' ? <button type="button" className="btn-ghost btn-sm" onClick={cancel}>Batal</button> : null}
          <button type="button" className="btn-primary btn-sm"
            onClick={dialog.type === 'prompt' ? submitPrompt : () => finish(dialog.type === 'confirm')}>
            {dialog.type === 'alert' ? 'Tutup' : dialog.type === 'confirm' ? 'Lanjutkan' : 'Simpan'}
          </button>
        </>
      ) : null}>
        <div className="space-y-3">
          <p className="whitespace-pre-line text-[13px] leading-relaxed text-slate-700">{dialog?.message}</p>
          {dialog?.type === 'prompt' ? (
            <input autoFocus className="input" value={promptValue} onChange={event => setPromptValue(event.target.value)}
              onKeyDown={event => { if (event.key === 'Enter') submitPrompt(event); }}
              aria-label="Masukkan nilai" data-custom-prompt-input />
          ) : null}
        </div>
      </Modal>
    </>
  );
}

/* ---------------- Toast ---------------- */
const ToastCtx = createContext({ push: () => {} });
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((msg, type = 'ok') => {
    const id = Math.random().toString(36).slice(2);
    setItems(list => [...list, { id, msg, type }]);
    setTimeout(() => setItems(list => list.filter(i => i.id !== id)), 4500);
  }, []);
  const value = useMemo(() => ({
    push,
    ok: (m) => push(m, 'ok'),
    err: (m) => push(m, 'err'),
    info: (m) => push(m, 'info')
  }), [push]);
  return (
    <ToastCtx.Provider value={value}>
      <DialogProvider>
        {children}
        {/* di ponsel: naikkan agar tidak tertutup navigasi bawah */}
        <div className="no-print pointer-events-none fixed bottom-20 right-4 z-[80] flex w-[min(92vw,380px)] flex-col gap-2 lg:bottom-4">
          {items.map(i => (
            <div key={i.id}
              className={cx('pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] font-medium shadow-card backdrop-blur animate-fadeUp',
                i.type === 'ok' && 'border-emerald-200 bg-emerald-50/95 text-emerald-800',
                i.type === 'err' && 'border-rose-200 bg-rose-50/95 text-rose-800',
                i.type === 'info' && 'border-sky-200 bg-sky-50/95 text-sky-800')}>
              {i.type === 'ok' ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : i.type === 'err' ? <XCircle size={16} className="mt-0.5 shrink-0" /> : <Info size={16} className="mt-0.5 shrink-0" />}
              <span className="leading-snug">{i.msg}</span>
            </div>
          ))}
        </div>
      </DialogProvider>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/* ---------------- Badge status ---------------- */
export function StatusBadge({ label, size = 'md' }) {
  return (
    <span className={cx(statusKelas(label), size === 'sm' && 'px-2 py-0.5 text-[10.5px]')}>
      <span className={cx('inline-block h-1.5 w-1.5 rounded-full',
        String(label).toLowerCase() === 'aman' && 'bg-emerald-500',
        String(label).toLowerCase() === 'pantau' && 'bg-sky-500',
        String(label).toLowerCase() === 'perhatian' && 'bg-amber-500',
        String(label).toLowerCase() === 'kritis' && 'bg-orange-500',
        String(label).toLowerCase() === 'siaga' && 'bg-rose-500',
        String(label).toLowerCase() === 'waspada' && 'bg-red-600')} />
      {label}
    </span>
  );
}

/* ---------------- Modal ---------------- */
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md', closeOnBackdrop = false }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = previousOverflow; };
  }, [open, onClose]);
  if (!open) return null;
  const w = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl', xl: 'max-w-6xl' }[size] || 'max-w-2xl';
  const backdrop = (e) => { if (closeOnBackdrop && e.target === e.currentTarget) onClose?.(); };
  /* Panel selalu muat di layar: header & footer tetap, isi digulir sendiri.
     Modal WAJIB dirender lewat portal ke <body>: induk dengan backdrop-blur/transform
     (mis. .card) menjadi containing block sehingga `position:fixed` terkurung di dalam
     kartu — akibatnya modal tampil terpotong dan tombol Simpan tidak terjangkau. */
  return createPortal(
    <div data-modal="1" data-modal-title={title || ''}
      className="no-print fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-slate-900/45 backdrop-blur-sm"
      onMouseDown={backdrop}>
      <div className="flex min-h-full items-end justify-center p-0 sm:items-center sm:p-4" onMouseDown={backdrop}>
        <div className={cx('flex max-h-[calc(100dvh-0.5rem)] w-full flex-col animate-pop overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl', w)}>
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="min-w-0">
              <h3 className="truncate text-[15px] font-bold text-slate-800">{title}</h3>
              {subtitle ? <p className="mt-0.5 text-[12.5px] text-slate-500">{subtitle}</p> : null}
            </div>
            <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600" aria-label="Tutup">
              <X size={18} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer ? <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3">{footer}</div> : null}
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ---------------- form bits ---------------- */
export function Field({ label, required, children, className }) {
  return (
    <div className={className}>
      {label ? (
        <label className="label">
          {label}{required ? <span className="text-rose-500"> *</span> : null}
        </label>
      ) : null}
      {children}
    </div>
  );
}

export function Stat({ label, value, icon: Icon, tone = 'orange', onClick }) {
  const tones = {
    orange: 'from-orange-500 to-amber-500',
    rose: 'from-rose-500 to-orange-500',
    sky: 'from-sky-500 to-cyan-500',
    emerald: 'from-emerald-500 to-teal-500',
    violet: 'from-violet-500 to-fuchsia-500',
    slate: 'from-slate-500 to-slate-600'
  };
  return (
    <button type="button" onClick={onClick}
      className={cx('kpi group flex items-start gap-3 text-left transition', onClick && 'hover:-translate-y-0.5 hover:shadow-lg')}>
      <div className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-soft', tones[tone] || tones.orange)}>
        {Icon ? <Icon size={19} /> : null}
      </div>
      <div className="min-w-0">
        <div className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>
        <div className="mt-0.5 text-xl font-extrabold leading-tight text-slate-800">{value}</div>
      </div>
    </button>
  );
}

export function Card({ title, right, children, className, bodyClass }) {
  return (
    <section className={cx('card', className)}>
      {(title || right) ? (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div className="min-w-0">
            {title ? <h2 className="section-title truncate">{title}</h2> : null}
          </div>
          {right}
        </header>
      ) : null}
      <div className={cx('p-4', bodyClass)}>{children}</div>
    </section>
  );
}

export function Empty({ icon: Icon = Info, title = 'Belum ada data' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-orange-50 text-orange-500"><Icon size={22} /></div>
      <p className="text-[13.5px] font-semibold text-slate-700">{title}</p>
    </div>
  );
}

function pageTitleIcon(title) {
  const text = title.toLocaleLowerCase();
  if (text.includes('kalender')) return CalendarDays;
  if (text.includes('desain')) return Paintbrush;
  if (text.includes('jadwal')) return CalendarClock;
  if (text.includes('rekap') || text.includes('laporan')) return ClipboardList;
  if (text.includes('absensi siswa')) return ClipboardCheck;
  if (text.includes('absensi guru')) return UserCheck;
  if (text.includes('masukan')) return MessageSquare;
  if (text.includes('deteksi') || text.includes('aduan')) return ShieldAlert;
  if (text.includes('asesmen') || text.includes('soal')) return ClipboardCheck;
  if (text.includes('audit') || text.includes('log aktivitas')) return History;
  if (text.includes('pengaturan') || text.includes('konfigurasi')) return Settings;
  if (text.includes('bimbingan') || text.includes('program layanan')) return HeartPulse;
  if (text.includes('tindak lanjut') || text.includes('catatan')) return ClipboardList;
  if (text.includes('kategori')) return Tags;
  if (text.includes('kelas') || text.includes('sekolah')) return School;
  if (text.includes('pengguna') || text.includes('pegawai') || text.includes('guru')) return Users;
  if (text.includes('siswa')) return GraduationCap;
  if (text.includes('profil')) return UserRound;
  if (text.includes('file') || text.includes('berkas')) return FolderOpen;
  if (text.includes('sampah')) return Trash2;
  if (text.includes('navigasi') || text.includes('menu role')) return Smartphone;
  if (text.includes('ai')) return Sparkles;
  if (text.includes('petunjuk')) return BookOpen;
  if (text.includes('tiket') || text.includes('kendala') || text.includes('bantuan') || text.includes('layanan')) return LifeBuoy;
  if (text.includes('database') || text.includes('backup')) return Database;
  if (text.includes('pembayaran') || text.includes('penagihan') || text.includes('paket')) return CreditCard;
  if (text.includes('monitoring')) return Activity;
  if (text.includes('dashboard') || text.includes('selamat datang')) return LayoutDashboard;
  return FileText;
}

function titleText(children) {
  return React.Children.toArray(children).map(child => {
    if (typeof child === 'string' || typeof child === 'number') return String(child);
    if (React.isValidElement(child)) return titleText(child.props.children);
    return '';
  }).join(' ').trim();
}

export function PageTitle({ children, className = '', ...props }) {
  const Icon = pageTitleIcon(titleText(children));
  return (
    <h2 {...props} className={cx('flex items-center gap-2 text-[19px] font-extrabold text-slate-800', className)}
      data-page-title>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-soft"
        aria-hidden="true">
        <Icon size={18} />
      </span>
      <span>{children}</span>
    </h2>
  );
}

export function Spinner({ label }) {
  const message = label || 'Memuat data…';
  return (
    <div className="w-full space-y-3 py-3" role="status" aria-label={message} aria-busy="true"
      data-skeleton-loading>
      <span className="sr-only">{message}</span>
      <div className="space-y-3" aria-hidden="true">
        <div className="flex items-center gap-3">
          <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="skeleton-shimmer h-4 w-1/3 max-w-56 rounded" />
            <div className="skeleton-shimmer h-3 w-2/3 max-w-96 rounded" />
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {[1, 2, 3].map(item => <div key={item} className="skeleton-shimmer h-9 rounded-lg" />)}
        </div>
        <div className="space-y-2">
          <div className="skeleton-shimmer h-3 w-full rounded" />
          <div className="skeleton-shimmer h-3 w-11/12 rounded" />
          <div className="skeleton-shimmer h-3 w-4/5 rounded" />
        </div>
      </div>
    </div>
  );
}

export function Avatar({ nama, src, size = 34 }) {
  return (
    <span className="relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-orange-500 to-amber-500 text-white"
      style={{ width: size, height: size, fontSize: 13, fontWeight: 700 }}>
      {inisial(nama)}
      {src ? <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" onError={(e) => e.currentTarget.remove()} /> : null}
    </span>
  );
}

export function Alert({ tone = 'warn', title, children, icon: Icon }) {
  const tones = {
    warn: 'border-amber-200 bg-amber-50 text-amber-900',
    danger: 'border-rose-200 bg-rose-50 text-rose-900',
    info: 'border-sky-200 bg-sky-50 text-sky-900',
    ok: 'border-emerald-200 bg-emerald-50 text-emerald-900'
  };
  const IconC = Icon || (tone === 'ok' ? CheckCircle2 : tone === 'info' ? Info : AlertTriangle);
  return (
    <div className={cx('flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[12.5px] leading-relaxed', tones[tone])}>
      <IconC size={16} className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        {title ? <p className="font-bold">{title}</p> : null}
        <div>{children}</div>
      </div>
    </div>
  );
}
