import Dropdown from '../components/Dropdown';
import DatePicker from '../components/DatePicker';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, BookOpenCheck, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, Eye,
  FileText, Loader2, Printer, RefreshCw, Repeat, Search, Trash2, UserPlus, Users, XCircle
} from 'lucide-react';
import { ModalJurnal } from './AbsensiGuru';
import { api, hariIni } from '../api';
import { Alert, Card, Empty, Field, Modal, Spinner, Stat, cx, useToast } from '../ui';

/* =====================================================================
   GURU PIKET & PENGGANTI
   Kepala Sekolah / Wakasek Kurikulum menunjuk guru pengganti pada slot jam
   pelajaran tertentu TANPA mengubah master jadwal — berlaku hanya pada
   tanggal tersebut. Sesi otomatis berpindah ke akun guru pengganti
   (presensi siswa, jurnal, kehadiran otomatis, dan alfa otomatis).
   ===================================================================== */
const geserTanggal = (iso, n) => {
  const d = new Date(String(iso) + 'T12:00:00');
  d.setDate(d.getDate() + n);
  const p = v => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const NO_RIWAYAT = [];

export default function GuruPengganti({ ctx }) {
  const { toast, can, filters } = ctx;
  const bolehUbah = can('guru_pengganti', 'write');
  const [tanggal, setTanggal] = useState(() => hariIni());
  const [data, setData] = useState(null);
  const [tukarPembatalan, setTukarPembatalan] = useState([]);
  const [tukarPembatalanBusy, setTukarPembatalanBusy] = useState(0);
  const [loading, setLoading] = useState(true);
  const [cari, setCari] = useState('');
  const [filterSlot, setFilterSlot] = useState({ kelas: '', guru: '' });
  const [filterRiwayat, setFilterRiwayat] = useState({
    periode: 'bulanan', tanggal: hariIni(), dari: '', sampai: '', kelas: '', guru: '', mapel: '', q: ''
  });
  const [pilihSlot, setPilihSlot] = useState(null);   // slot untuk modal penunjukan
  const [busy, setBusy] = useState(0);
  const [riwayatDipilih, setRiwayatDipilih] = useState([]);
  const [hapusRiwayatBusy, setHapusRiwayatBusy] = useState(false);
  const [detailRiwayat, setDetailRiwayat] = useState(null);
  const [detailRiwayatOpen, setDetailRiwayatOpen] = useState(false);
  const [detailRiwayatLoading, setDetailRiwayatLoading] = useState(false);
  const [detailRiwayatError, setDetailRiwayatError] = useState('');
  const [workflowSlot, setWorkflowSlot] = useState(null);
  const [workflowMode, setWorkflowMode] = useState('jurnal');

  const load = useCallback(() => {
    setLoading(true);
    const q = new URLSearchParams({ tanggal, riwayat_periode: filterRiwayat.periode,
      riwayat_tanggal: filterRiwayat.tanggal || tanggal });
    if (filters?.ta) q.set('ta', filters.ta);
    if (filterSlot.kelas) q.set('kelas', filterSlot.kelas);
    if (filterSlot.guru) q.set('guru', filterSlot.guru);
    if (filterRiwayat.dari) q.set('riwayat_dari', filterRiwayat.dari);
    if (filterRiwayat.sampai) q.set('riwayat_sampai', filterRiwayat.sampai);
    if (filterRiwayat.kelas) q.set('riwayat_kelas', filterRiwayat.kelas);
    if (filterRiwayat.guru) q.set('riwayat_guru', filterRiwayat.guru);
    if (filterRiwayat.mapel) q.set('riwayat_mapel', filterRiwayat.mapel);
    if (filterRiwayat.q) q.set('riwayat_q', filterRiwayat.q);
    api('/api/guru-pengganti?' + q.toString())
      .then(r => setData(r)).catch(e => toast.err(e.message)).finally(() => setLoading(false));
  }, [tanggal, filterSlot, filterRiwayat, filters?.ta]);
  useEffect(load, [load]);
  const loadPembatalanTukar = useCallback(async () => {
    const r = await api('/api/tukar-jadwal/pembatalan/masuk');
    setTukarPembatalan(r.permintaan || []);
  }, []);
  useEffect(() => {
    loadPembatalanTukar().catch(e => toast.err(e.message));
  }, [loadPembatalanTukar, toast]);

  async function putusPembatalanTukar(row, aksi) {
    const konfirmasi = aksi === 'setujui'
      ? 'Setujui pembatalan pertukaran ini? Jadwal akan kembali ke guru dan mata pelajaran semula.'
      : 'Tolak permintaan pembatalan ini? Pertukaran tetap berlaku.';
    if (!window.confirm(konfirmasi)) return;
    setTukarPembatalanBusy(row.id);
    try {
      const r = await api('/api/tukar-jadwal/pembatalan/putus', {
        method: 'POST', body: { id: row.id, aksi }
      });
      toast.ok(r.pesan || 'Keputusan pembatalan disimpan.');
      load();
      await loadPembatalanTukar();
    } catch (e) { toast.err(e.message); }
    finally { setTukarPembatalanBusy(0); }
  }

  const riwayat = data?.riwayat || NO_RIWAYAT;
  const riwayatBisaDihapus = useMemo(() => riwayat.filter(r => ['batal', 'ditolak'].includes(String(r.status))), [riwayat]);
  const riwayatPilihSet = useMemo(() => new Set(riwayatDipilih.map(Number)), [riwayatDipilih]);
  const semuaRiwayatDipilih = riwayatBisaDihapus.length > 0
    && riwayatBisaDihapus.every(r => riwayatPilihSet.has(Number(r.id)));
  useEffect(() => {
    const tersedia = new Set(riwayatBisaDihapus.map(r => Number(r.id)));
    setRiwayatDipilih(ids => {
      const next = ids.filter(id => tersedia.has(Number(id)));
      return next.length === ids.length ? ids : next;
    });
  }, [riwayatBisaDihapus]);

  function pilihSemuaRiwayat(checked) {
    setRiwayatDipilih(checked ? riwayatBisaDihapus.map(r => Number(r.id)) : []);
  }

  function pilihRiwayat(id, checked) {
    setRiwayatDipilih(ids => checked
      ? [...new Set([...ids, Number(id)])]
      : ids.filter(x => Number(x) !== Number(id)));
  }

  function cetakRiwayat() {
    const popup = window.open('', '_blank');
    if (!popup) {
      toast.err('Jendela cetak diblokir browser. Izinkan pop-up lalu coba lagi.');
      return;
    }
    const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
    const periodeLabel = {
      mingguan: 'Mingguan', bulanan: 'Bulanan', tahun: 'Tahun Pelajaran',
      custom: 'Rentang Tanggal', semua: 'Semua Periode'
    }[filterRiwayat.periode] || filterRiwayat.periode;
    const rentang = data?.filter_riwayat?.dari && data?.filter_riwayat?.sampai
      ? `${data.filter_riwayat.dari} s.d. ${data.filter_riwayat.sampai}` : '';
    const baris = riwayat.map(r => {
      const sesi = r.sesi ? `Jam ${r.sesi}${r.pasangan_sesi ? `, ${r.pasangan_sesi}` : ''}` : '-';
      const status = r.status === 'diterima' ? 'Aktif' : r.status === 'batal' ? 'Dibatalkan'
        : r.status === 'ditolak' ? 'Ditolak' : r.status === 'pending' ? 'Menunggu' : r.status;
      const jenis = r.jenis === 'penugasan' ? 'Penugasan Pengganti' : 'Tukar Jadwal';
      return `<tr><td>${esc(r.tanggal)}</td><td>${esc(sesi)}</td><td>${esc(r.kelas_nama || '-')}</td>
        <td>${esc(r.mapel_nama || '-')}</td><td>${esc(r.dari_nama || '-')}</td><td>${esc(r.ke_nama || '-')}</td>
        <td>${esc(jenis)}</td><td>${esc(status)}</td><td>${esc(r.alasan || r.catatan_putus || '-')}</td></tr>`;
    }).join('');
    const sekolah = ctx.boot?.settings?.sekolah_nama || 'Sekolah';
    const namaFilter = [
      filterRiwayat.kelas && `Kelas: ${(data?.kelas || []).find(x => String(x.id) === String(filterRiwayat.kelas))?.nama || filterRiwayat.kelas}`,
      filterRiwayat.guru && `Guru: ${(data?.guru || []).find(x => String(x.id) === String(filterRiwayat.guru))?.nama || filterRiwayat.guru}`,
      filterRiwayat.mapel && `Mapel: ${(data?.mapel || []).find(x => String(x.id) === String(filterRiwayat.mapel))?.nama || filterRiwayat.mapel}`,
      filterRiwayat.q && `Pencarian: ${filterRiwayat.q}`
    ].filter(Boolean).join(' · ');
    popup.document.open();
    popup.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8">
      <title>Riwayat Guru Piket / Pengganti</title>
      <style>
        @page{size:A4 landscape;margin:12mm}
        body{font:11px Arial,sans-serif;color:#172033}
        h1{font-size:18px;margin:0 0 4px}h2{font-size:14px;margin:0 0 12px}
        .meta{margin:4px 0;color:#475569}
        table{width:100%;border-collapse:collapse;margin-top:12px}
        th,td{border:1px solid #94a3b8;padding:6px;text-align:left;vertical-align:top}
        th{background:#e2e8f0}tr{break-inside:avoid}
        .aksi{margin:0 0 12px;padding:7px 12px}
        @media print{.aksi{display:none}}
      </style></head><body>
      <button class="aksi" onclick="window.print()">Cetak / Simpan PDF</button>
      <h1>${esc(sekolah)}</h1><h2>Riwayat Guru Piket / Pengganti</h2>
      <p class="meta">Periode: ${esc(periodeLabel)}${rentang ? ` · ${esc(rentang)}` : ''}</p>
      ${namaFilter ? `<p class="meta">${esc(namaFilter)}</p>` : ''}
      <p class="meta">Jumlah riwayat: ${riwayat.length}</p>
      <table><thead><tr><th>Tanggal</th><th>Jam</th><th>Kelas</th><th>Mata Pelajaran</th>
      <th>Guru Utama</th><th>Guru Pengganti</th><th>Jenis</th><th>Status</th><th>Alasan / Catatan</th></tr></thead>
      <tbody>${baris}</tbody></table></body></html>`);
    popup.document.close();
    popup.focus();
    popup.print();
  }

  async function hapusRiwayat() {
    if (!riwayatDipilih.length || !window.confirm(`Hapus ${riwayatDipilih.length} riwayat yang dipilih? Riwayat aktif atau menunggu tidak akan dihapus.`)) return;
    setHapusRiwayatBusy(true);
    try {
      const ids = [...new Set(riwayat.filter(r => riwayatPilihSet.has(Number(r.id)))
        .flatMap(r => (r.riwayat_ids || [r.id]).map(Number)))];
      const result = await api('/api/guru-pengganti/riwayat/hapus', { method: 'POST', body: { ids } });
      toast.ok(result.pesan || 'Riwayat terpilih dihapus.');
      setRiwayatDipilih([]);
      load();
    } catch (e) { toast.err(e.message); }
    finally { setHapusRiwayatBusy(false); }
  }

  async function lihatDetailRiwayat(row) {
    setDetailRiwayatOpen(true);
    setDetailRiwayat(null);
    setDetailRiwayatError('');
    setDetailRiwayatLoading(true);
    try {
      const result = await api(`/api/guru-pengganti/riwayat/detail?id=${encodeURIComponent(row.id)}`);
      setDetailRiwayat(result);
    } catch (e) {
      setDetailRiwayatError(e.message);
    } finally {
      setDetailRiwayatLoading(false);
    }
  }

  function bukaAlurPengganti(slot, mode) {
    setWorkflowMode(mode);
    setWorkflowSlot({
      ...slot, id: slot.jadwal_id, group_ids: slot.group_ids || [slot.jadwal_id],
      absensi: slot.absensi ? { ...slot.absensi, waktu_submit: slot.absensi.waktu || '' } : null,
      window: { ...slot.window, terbuka: !!slot.window?.aktif, aktif: !!slot.window?.aktif }
    });
  }

  async function batal(p) {
    if (!window.confirm(
      `Batalkan penunjukan ${p.ke_nama} dan kembalikan sesi ke guru semula?\n\n` +
      'Presensi siswa, jurnal, foto, dan poin otomatis dari pengganti pada sesi ini akan dihapus. Status sakit/izin guru semula akan dipulihkan.'
    )) return;
    setBusy(p.id);
    try {
      const r = await api('/api/guru-pengganti/batal', { method: 'POST', body: { id: p.id } });
      toast.ok(r.pesan || 'Penunjukan dibatalkan.');
      load();
    } catch (e) { toast.err(e.message); }
    finally { setBusy(0); }
  }

  const slots = useMemo(() => {
    const list = data?.slots || [];
    const kw = cari.trim().toLowerCase();
    const seen = new Set();
    return list.filter(s => {
      const ids = (s.group_ids || [s.jadwal_id]).map(Number);
      const key = ids.join(',');
      if (seen.has(key)) return false;
      seen.add(key);
      return !kw || (s.mapel_nama + ' ' + s.kelas_nama + ' ' + s.guru_nama + ' ' + (s.guru_efektif_nama || ''))
        .toLowerCase().includes(kw);
    }).filter(s => (!filterSlot.kelas || (s.kelas_ids || []).map(Number).includes(Number(filterSlot.kelas)))
      && (!filterSlot.guru || [Number(s.guru_id), Number(s.guru_efektif_id)].includes(Number(filterSlot.guru))));
  }, [data, cari, filterSlot]);

  if (loading && !data) return <Spinner label="Memuat data guru piket…" />;

  return (
    <div className="space-y-4" data-page="guru-pengganti">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-extrabold text-slate-800">Guru Piket &amp; Pengganti</h2>
          <p className="text-[12.5px] text-slate-500">
            Tunjuk guru pengganti ketika ada guru Sakit/Izin. Master jadwal pelajaran <b>tidak diubah</b> —
            penugasan hanya berlaku pada tanggal yang dipilih, dan sesi otomatis berpindah ke akun guru pengganti.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-ghost btn-sm" onClick={() => setTanggal(t => geserTanggal(t, -1))} data-hari-sebelum>
            <ChevronLeft size={14} /> Sebelumnya
          </button>
          <DatePicker type="date" className="input !w-auto" value={tanggal} onChange={e => setTanggal(e.target.value)} data-tanggal-pengganti />
          <button className="btn-ghost btn-sm" onClick={() => setTanggal(t => geserTanggal(t, 1))} data-hari-berikut>
            Berikutnya <ChevronRight size={14} />
          </button>
          <button className="btn-ghost btn-sm" onClick={load}><RefreshCw size={14} /> Muat Ulang</button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Slot Mengajar" value={data?.jumlah_slot || 0} sub={data?.tanggal_label} icon={CalendarClock} tone="sky" />
        <Stat label="Perlu Pengganti" value={data?.jumlah_perlu || 0} sub="guru sakit/izin belum diganti" icon={AlertTriangle} tone="orange" />
        <Stat label="Sudah Ditunjuk" value={data?.jumlah_pengganti || 0} sub="sesi berpindah ke guru pengganti" icon={Repeat} tone="violet" />
        <Stat label="Guru Tidak Hadir" value={(data?.tidak_hadir || []).length} sub="izin / sakit hari ini" icon={Users} tone="rose" />
      </div>

      {tukarPembatalan.length ? (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3" data-tukar-pembatalan-card>
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-600 text-white"><Repeat size={17} /></span>
            <div>
              <p className="text-[13px] font-extrabold text-amber-900">Permintaan Pembatalan Tukar Jadwal</p>
              <p className="text-[11.5px] text-amber-800">{tukarPembatalan.length} permintaan menunggu keputusan sekolah</p>
            </div>
          </div>
          <div className="mt-2 space-y-2">
            {tukarPembatalan.map(t => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white p-3" data-tukar-pembatalan={t.id}>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-bold text-slate-800">
                    {t.pembatalan_nama || 'Guru'} meminta membatalkan pertukaran {t.dari_nama} ↔ {t.ke_nama}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {t.mapel_nama || 'Mapel'} · {t.kelas_nama || '-'} · sesi {t.sesi} · {t.tanggal}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button className="btn-sm border border-emerald-300 bg-emerald-50 text-emerald-800"
                    disabled={tukarPembatalanBusy === t.id}
                    onClick={() => putusPembatalanTukar(t, 'setujui')} data-pembatalan-setuju={t.id}>
                    {tukarPembatalanBusy === t.id
                      ? <Loader2 size={13} className="animate-spin" />
                      : <CheckCircle2 size={13} />} Setujui Batal
                  </button>
                  <button className="btn-sm border border-rose-300 bg-rose-50 text-rose-700"
                    disabled={tukarPembatalanBusy === t.id}
                    onClick={() => putusPembatalanTukar(t, 'tolak')} data-pembatalan-tolak={t.id}>
                    <XCircle size={13} /> Tolak
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {(data?.tidak_hadir || []).length ? (
        <Card title="Notifikasi Guru Tidak Hadir" subtitle="Guru yang mengajukan Sakit/Izin — segera tunjuk pengganti agar kelas tetap terisi">
          <div className="space-y-2">
            {data.tidak_hadir.map(z => (
              <div key={z.id} className={cx('flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5',
                z.ada_pengganti ? 'border-emerald-200 bg-emerald-50/60' : 'border-rose-200 bg-rose-50/60')}
                data-tidak-hadir={z.id}>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-bold text-slate-800">{z.guru_nama}</p>
                  <p className="text-[11px] text-slate-600">
                    {z.status === 'sakit' ? 'Sakit' : z.status === 'izin' ? 'Izin' : 'Alpha'} · {z.mapel_nama || '-'} · sesi {z.sesi} · {z.jam}
                  </p>
                  {z.catatan ? <p className="text-[10.5px] italic text-slate-500">“{z.catatan}”</p> : null}
                </div>
                <span className={cx('badge', z.ada_pengganti ? 'badge-aman' : 'badge-siaga')}>
                  {z.ada_pengganti ? 'Sudah ada pengganti' : 'Belum ada pengganti'}
                </span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Card title={`Slot Jam Pelajaran — ${data?.tanggal_label || ''}`}
        subtitle="Klik Tunjuk Pengganti pada slot yang gurunya tidak hadir."
        right={<div className="flex flex-wrap items-center gap-2">
          {(data?.kelas || []).length ? (
            <Dropdown className="input !w-[150px] !py-1.5 text-[12px]" value={filterSlot.kelas}
              onChange={e => setFilterSlot(v => ({ ...v, kelas: e.target.value }))} data-filter-slot-kelas>
              <option value="">Semua kelas</option>
              {data.kelas.map(k => <option key={k.id} value={k.id}>{k.nama}</option>)}
            </Dropdown>
          ) : null}
          {(data?.guru || []).length ? (
            <Dropdown className="input !w-[170px] !py-1.5 text-[12px]" value={filterSlot.guru}
              onChange={e => setFilterSlot(v => ({ ...v, guru: e.target.value }))} data-filter-slot-guru>
              <option value="">Semua guru</option>
              {data.guru.map(g => <option key={g.id} value={g.id}>{g.nama}</option>)}
            </Dropdown>
          ) : null}
          <div className="relative">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input !w-[190px] !py-1.5 !pl-8 text-[12px]" value={cari}
              onChange={e => setCari(e.target.value)} placeholder="Cari mapel / kelas / guru…" data-cari-pengganti />
          </div>
        </div>}>
        {!slots.length ? (
          <Empty icon={CalendarClock} title="Tidak ada slot" desc="Belum ada jadwal mengajar pada tanggal ini." />
        ) : (
          <div className="tbl-wrap max-h-[64vh]">
            <table className="tbl" data-tbl="guru-pengganti">
              <thead>
                <tr>
                  <th className="w-12 c">Sesi</th><th>Jam</th><th>Mata Pelajaran</th><th>Kelas</th>
                  <th>Guru Pengampu</th><th>Guru Efektif</th><th className="c">Status</th><th className="c">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {slots.map(s => {
                  const izin = s.izin ? s.izin.status : '';
                  const p = s.pengganti;
                  const lewat = Boolean(s.window?.lewat);
                  return (
                    <tr key={s.jadwal_id} data-slot-pengganti={s.jadwal_id}
                      data-slot-pengganti-lewat={lewat ? '1' : '0'}
                      className={cx(izin && !p && 'bg-rose-50/50')}>
                      <td className="c font-bold">{s.label_sesi}</td>
                      <td className="whitespace-nowrap text-[11.5px]">{s.jam}</td>
                      <td className="font-semibold text-slate-700">{s.mapel_nama}</td>
                      <td className="text-[11.5px]">{s.kelas_nama}</td>
                      <td className="text-[11.5px]">{s.guru_nama}</td>
                      <td className="text-[11.5px]">
                        <span className={cx('font-semibold', p ? 'text-violet-700' : 'text-slate-700')}>{s.guru_efektif_nama}</span>
                        {p ? <span className="ml-1 badge badge-pantau">{p.jenis === 'penugasan' ? 'Pengganti' : 'Tukar'}</span> : null}
                      </td>
                      <td className="c">
                        {s.absensi ? (
                          <span className={cx('badge', s.absensi.status === 'hadir' ? 'badge-aman'
                            : s.absensi.status === 'sakit' ? 'badge-perhatian'
                              : s.absensi.status === 'izin' ? 'badge-pantau' : 'badge-siaga')}>
                            {s.absensi.status === 'hadir' ? 'Hadir' : s.absensi.status === 'sakit' ? 'Sakit'
                              : s.absensi.status === 'izin' ? 'Izin' : 'Alpha'}
                          </span>
                        ) : izin ? (
                          <span className="badge badge-siaga">{izin === 'sakit' ? 'Sakit' : 'Izin'} · tanpa pengganti</span>
                        ) : (
                          <span className="badge badge-netral">Belum diabsen</span>
                        )}
                      </td>
                      <td className="c">
                        <div className="flex items-center justify-center gap-1">
                          <button className={cx('btn-sm', p ? 'btn-ghost' : 'btn-soft')}
                            disabled={!bolehUbah || lewat}
                            onClick={() => setPilihSlot(s)} data-tunjuk={s.jadwal_id}
                            title={lewat ? 'Jam pelajaran sudah lewat. Guru pengganti tidak dapat ditunjuk atau diganti.'
                              : p ? 'Ganti guru pengganti' : 'Tunjuk guru pengganti'}>
                            <UserPlus size={13} /> {p ? 'Ganti' : 'Tunjuk'}
                          </button>
                          {p && p.jenis === 'penugasan' ? (
                            <button className="btn-sm border border-rose-200 bg-rose-50 text-rose-700"
                              disabled={!bolehUbah || busy === p.id}
                              onClick={() => batal(p)} data-batal={p.id}>
                              {busy === p.id ? <Loader2 size={13} className="animate-spin" /> : <XCircle size={13} />} Batal
                            </button>
                          ) : null}
                          {p?.jenis === 'penugasan'
                            && (Number(ctx.boot?.user?.id) === Number(p.ke_guru) || bolehUbah) ? (
                            <>
                              <button type="button" className="btn-sm btn-soft"
                                disabled={!s.window?.aktif}
                                onClick={() => bukaAlurPengganti(s, 'absensi')}
                                data-absensi-pengganti={s.jadwal_id}>
                                <Users size={13} /> Absensi Siswa
                              </button>
                              <button type="button" className="btn-sm btn-soft"
                                disabled={!s.window?.aktif || s.absensi?.status !== 'hadir'}
                                onClick={() => bukaAlurPengganti(s, 'jurnal')}
                                data-jurnal-pengganti={s.jadwal_id}>
                                <FileText size={13} /> {s.absensi?.materi ? 'Edit Jurnal' : 'Isi Jurnal'}
                              </button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!bolehUbah ? (
          <Alert tone="info" title="Hanya dapat dilihat">
            Penunjukan guru pengganti dilakukan oleh Kepala Sekolah / Wakasek Kurikulum.
          </Alert>
        ) : null}
      </Card>

      <Card title="Riwayat Guru Piket / Pengganti"
        subtitle="Cari seluruh riwayat berdasarkan kelas, guru, mapel, dan rentang periode.">
        <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" data-filter-riwayat-pengganti>
          <Field label="Cari nama guru / kelas">
            <input className="input" value={filterRiwayat.q}
              onChange={e => setFilterRiwayat(v => ({ ...v, q: e.target.value }))}
              placeholder="Nama guru, kelas, atau mapel…" data-riwayat-cari />
          </Field>
          <Field label="Kelas">
            <Dropdown className="input" value={filterRiwayat.kelas}
              onChange={e => setFilterRiwayat(v => ({ ...v, kelas: e.target.value }))} data-riwayat-kelas>
              <option value="">Semua kelas</option>
              {(data?.kelas || []).map(k => <option key={k.id} value={k.id}>{k.nama}</option>)}
            </Dropdown>
          </Field>
          <Field label="Nama Guru">
            <Dropdown className="input" value={filterRiwayat.guru}
              onChange={e => setFilterRiwayat(v => ({ ...v, guru: e.target.value }))} data-riwayat-guru>
              <option value="">Semua guru</option>
              {(data?.guru || []).map(g => <option key={g.id} value={g.id}>{g.nama}</option>)}
            </Dropdown>
          </Field>
          <Field label="Mata Pelajaran">
            <Dropdown className="input" value={filterRiwayat.mapel}
              onChange={e => setFilterRiwayat(v => ({ ...v, mapel: e.target.value }))} data-riwayat-mapel>
              <option value="">Semua mapel</option>
              {(data?.mapel || []).map(m => <option key={m.id} value={m.id}>{m.nama}</option>)}
            </Dropdown>
          </Field>
          <Field label="Periode">
            <Dropdown className="input" value={filterRiwayat.periode}
              onChange={e => setFilterRiwayat(v => ({ ...v, periode: e.target.value }))} data-riwayat-periode>
              <option value="mingguan">Mingguan</option>
              <option value="bulanan">Bulanan</option>
              <option value="tahun">Tahun Pelajaran</option>
              <option value="custom">Rentang Tanggal</option>
              <option value="semua">Semua Periode</option>
            </Dropdown>
          </Field>
          {filterRiwayat.periode === 'custom' ? (
            <>
              <Field label="Dari Tanggal">
                <DatePicker type="date" className="input" value={filterRiwayat.dari}
                  onChange={e => setFilterRiwayat(v => ({ ...v, dari: e.target.value }))} data-riwayat-dari />
              </Field>
              <Field label="Sampai Tanggal">
                <DatePicker type="date" className="input" value={filterRiwayat.sampai}
                  onChange={e => setFilterRiwayat(v => ({ ...v, sampai: e.target.value }))} data-riwayat-sampai />
              </Field>
            </>
          ) : filterRiwayat.periode !== 'semua' ? (
            <Field label="Tanggal Acuan">
              <DatePicker type="date" className="input" value={filterRiwayat.tanggal}
                onChange={e => setFilterRiwayat(v => ({ ...v, tanggal: e.target.value }))} data-riwayat-tanggal />
            </Field>
          ) : null}
          <div className="flex items-end gap-2">
            <button type="button" className="btn-primary btn-sm" onClick={load} data-riwayat-terapkan>
              <Search size={13} /> Terapkan Filter
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setFilterRiwayat({
              periode: 'bulanan', tanggal: hariIni(), dari: '', sampai: '', kelas: '', guru: '', mapel: '', q: ''
            })}>Reset</button>
          </div>
        </div>
        {!riwayat.length ? (
          <Empty icon={Repeat} title="Belum ada riwayat penugasan"
            desc="Penunjukan guru piket/pengganti akan tercatat di sini setelah disimpan." />
        ) : (
          <>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[12px] font-semibold text-slate-700">
                <input type="checkbox" checked={semuaRiwayatDipilih}
                  disabled={!riwayatBisaDihapus.length || hapusRiwayatBusy}
                  onChange={e => pilihSemuaRiwayat(e.target.checked)} data-riwayat-all />
                Pilih Semua
              </label>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-500" data-riwayat-count>{riwayatDipilih.length} dipilih</span>
                <button type="button" className="btn-ghost btn-sm" onClick={cetakRiwayat}
                  data-riwayat-cetak>
                  <Printer size={13} /> Cetak / PDF
                </button>
                <button type="button" className="btn-danger btn-sm" onClick={hapusRiwayat}
                  disabled={!riwayatDipilih.length || hapusRiwayatBusy} data-riwayat-hapus>
                  {hapusRiwayatBusy ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                  Hapus Terpilih
                </button>
              </div>
            </div>
            <p className="mb-2 text-[10.5px] text-slate-500">
              Hanya riwayat yang sudah dibatalkan atau ditolak yang dapat dihapus. Penugasan aktif dan permintaan menunggu harus diselesaikan terlebih dahulu.
            </p>
            <div className="tbl-wrap max-h-[42vh]">
              <table className="tbl" data-tbl="riwayat-guru-pengganti">
                <thead><tr><th className="w-10 c">Pilih</th><th>Jam</th><th>Kelas</th><th>Mapel</th><th>Guru Utama</th><th>Pengganti</th><th>Status</th><th>Catatan</th><th className="c">Detail</th></tr></thead>
                <tbody>
                  {riwayat.map(r => {
                    const dapatDihapus = ['batal', 'ditolak'].includes(String(r.status));
                    return (
                      <tr key={r.id} data-riwayat-pengganti={r.id}>
                        <td className="c">
                          <input type="checkbox" checked={riwayatPilihSet.has(Number(r.id))}
                            disabled={!dapatDihapus || hapusRiwayatBusy}
                            onChange={e => pilihRiwayat(r.id, e.target.checked)}
                            aria-label={`Pilih riwayat ${r.id}`} data-riwayat-item={r.id} />
                        </td>
                        <td>{r.sesi ? `Jam ${r.sesi}${r.pasangan_sesi ? ` ↔ ${r.pasangan_sesi}` : ''}` : '-'} · {r.tanggal}</td>
                        <td>{r.kelas_nama || '-'}</td>
                        <td>{r.mapel_nama || '-'}</td>
                        <td>{r.dari_nama || '-'}</td>
                        <td>{r.ke_nama || '-'}</td>
                        <td><span className={cx('badge', r.status === 'diterima' ? 'badge-aman' : 'badge-netral')}>
                          {r.status === 'diterima' ? 'Aktif' : r.status === 'batal' ? 'Dibatalkan' : r.status}
                        </span>{r.jumlah_slot > 1 ? ` · ${r.jumlah_slot} jam` : ''}</td>
                        <td className="text-[11px]">{r.alasan || r.catatan_putus || '-'}</td>
                        <td className="c">
                          <button type="button" className="btn-soft btn-sm" onClick={() => lihatDetailRiwayat(r)}
                            data-riwayat-detail-btn={r.id}>
                            <Eye size={13} /> Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <Modal open={detailRiwayatOpen} onClose={() => setDetailRiwayatOpen(false)}
        title="Detail Riwayat Guru Pengganti" size="xl"
        subtitle={detailRiwayat?.riwayat
          ? `${detailRiwayat.riwayat.tanggal} · ${detailRiwayat.riwayat.kelas_nama || '-'} · ${detailRiwayat.riwayat.label_sesi || '-'}`
          : 'Absensi guru, jurnal mengajar, dan presensi siswa'}
        footer={<button type="button" className="btn-ghost" onClick={() => setDetailRiwayatOpen(false)}>Tutup</button>}>
        {detailRiwayatLoading ? <Spinner label="Memuat detail riwayat…" /> : detailRiwayatError ? (
          <Alert tone="danger" title="Detail riwayat gagal dimuat">{detailRiwayatError}</Alert>
        ) : detailRiwayat ? (
          <div className="space-y-3" data-riwayat-detail>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[12px]">
              <p><b>Mata pelajaran:</b> {detailRiwayat.riwayat.mapel_nama || '-'}
                {detailRiwayat.riwayat.jam ? ` · ${detailRiwayat.riwayat.jam}` : ''}</p>
              <p className="mt-1"><b>Guru utama:</b> {detailRiwayat.riwayat.dari_nama || '-'}
                {' · '}<b>Guru pengganti:</b> {detailRiwayat.riwayat.ke_nama || '-'}</p>
              <p className="mt-1"><b>Alasan:</b> {detailRiwayat.riwayat.alasan || '-'}</p>
            </div>
            {!detailRiwayat.slots?.length ? (
              <Alert tone="info">Slot jadwal untuk riwayat ini sudah tidak tersedia.</Alert>
            ) : detailRiwayat.slots.map(slot => (
              <section key={slot.jadwal_id} className="rounded-xl border border-slate-200 p-3"
                data-riwayat-detail-slot={slot.jadwal_id}>
                <h4 className="text-[13px] font-bold text-slate-800">
                  {slot.label_sesi} · {slot.jam || '-'} · {slot.mapel_nama || '-'} · {slot.kelas_nama || '-'}
                </h4>
                <div className="mt-3 grid gap-3 lg:grid-cols-2">
                  <div className="space-y-3">
                    <div className="rounded-lg bg-slate-50 p-2.5" data-detail-absensi-guru>
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-600">
                        <Users size={13} /> Absensi Guru
                      </p>
                      {slot.guru_izin ? (
                        <p className="mt-1 text-[11.5px]">
                          Guru utama: <b>{slot.guru_izin.guru_nama}</b> · {slot.guru_izin.status_label}
                          {slot.guru_izin.catatan ? ` · ${slot.guru_izin.catatan}` : ''}
                        </p>
                      ) : null}
                      <p className="mt-1 text-[11.5px]">
                        Guru efektif: {slot.guru_absensi
                          ? <><b>{slot.guru_absensi.guru_nama || '-'}</b> · {slot.guru_absensi.status_label}
                            {slot.guru_absensi.waktu_submit ? ` · ${slot.guru_absensi.waktu_submit}` : ''}</>
                          : 'Belum check-in'}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-100 p-2.5" data-detail-jurnal>
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-600">
                        <FileText size={13} /> Jurnal Mengajar
                      </p>
                      {slot.jurnal?.materi ? (
                        <p className="mt-1 whitespace-pre-wrap text-[11.5px]"><b>Materi:</b> {slot.jurnal.materi}</p>
                      ) : <p className="mt-1 text-[11.5px] text-slate-500">Materi belum dicatat.</p>}
                      {slot.jurnal?.catatan ? (
                        <p className="mt-1 whitespace-pre-wrap text-[11.5px]"><b>Catatan:</b> {slot.jurnal.catatan}</p>
                      ) : null}
                      {slot.jurnal?.foto_url ? (
                        <img src={slot.jurnal.foto_url} alt="Bukti jurnal mengajar"
                          className="mt-2 max-h-44 max-w-full rounded-lg border border-slate-200 object-contain" />
                      ) : null}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-100 p-2.5" data-detail-absensi-siswa>
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-600">
                      <BookOpenCheck size={13} /> Absensi Siswa
                    </p>
                    {slot.presensi_siswa ? (
                      <>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {['H', 'S', 'I', 'A', 'B', 'belum'].map(k => (
                            <span key={k} className="chip !py-0.5 text-[10px]">
                              {k === 'belum' ? 'Belum' : k}: {slot.presensi_siswa.hitung?.[k] || 0}
                            </span>
                          ))}
                        </div>
                        <p className="mt-1 text-[10.5px] text-slate-500">
                          {slot.presensi_siswa.tercatat} dari {slot.presensi_siswa.total} siswa tercatat
                          {slot.presensi_siswa.pencatat ? ` · Pencatat: ${slot.presensi_siswa.pencatat}` : ''}
                        </p>
                        <div className="tbl-wrap mt-2 max-h-56">
                          <table className="tbl">
                            <thead><tr><th>Nama Siswa</th><th>Kelas</th><th>Status</th><th>Keterangan</th></tr></thead>
                            <tbody>{slot.presensi_siswa.siswa.map(s => (
                              <tr key={s.siswa_id}>
                                <td>{s.nama}</td><td>{s.kelas_nama || '-'}</td>
                                <td>{s.status || 'Belum dicatat'}</td><td>{s.keterangan || '-'}</td>
                              </tr>
                            ))}</tbody>
                          </table>
                        </div>
                      </>
                    ) : <p className="mt-1 text-[11.5px] text-slate-500">Sesi absensi siswa belum dibuat.</p>}
                  </div>
                </div>
              </section>
            ))}
          </div>
        ) : null}
      </Modal>

      <ModalJurnal open={!!workflowSlot} slot={workflowSlot} cfg={data?.config}
        tanggal={tanggal} user={ctx.boot?.user} startAbsensi={workflowMode === 'absensi'}
        onClose={() => setWorkflowSlot(null)}
        onPresensiSaved={load}
        onSaved={() => { setWorkflowSlot(null); load(); }} />

      <ModalTunjuk open={!!pilihSlot} slot={pilihSlot} tanggal={tanggal}
        onClose={() => setPilihSlot(null)} onSaved={() => { setPilihSlot(null); load(); }} />
    </div>
  );
}

/* ---------------- modal penunjukan ---------------- */
function ModalTunjuk({ open, slot, tanggal, onClose, onSaved }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [guruId, setGuruId] = useState('');
  const [status, setStatus] = useState('sakit');
  const [alasan, setAlasan] = useState('');
  const [busy, setBusy] = useState(false);
  const [cari, setCari] = useState('');

  useEffect(() => {
    if (!open || !slot) return;
    setLoading(true); setData(null); setGuruId(''); setStatus('sakit'); setAlasan(''); setCari('');
    api(`/api/guru-pengganti/kandidat?jadwal_id=${slot.jadwal_id}&tanggal=${tanggal}`)
      .then(r => setData(r)).catch(e => toast.err(e.message)).finally(() => setLoading(false));
  }, [open, slot?.jadwal_id, tanggal]);

  const kandidat = useMemo(() => {
    const list = data?.kandidat || [];
    const kw = cari.trim().toLowerCase();
    if (!kw) return list;
    return list.filter(k => (k.nama + ' ' + (k.nip || '') + ' ' + (k.jabatan || '')).toLowerCase().includes(kw));
  }, [data, cari]);

  async function kirim() {
    if (!guruId) return toast.err('Pilih guru pengganti terlebih dahulu.');
    if (alasan.trim().length < 5) return toast.err('Catatan sakit/izin wajib diisi minimal 5 karakter.');
    setBusy(true);
    try {
      const r = await api('/api/guru-pengganti/tunjuk', {
        method: 'POST', body: {
          jadwal_id: slot.jadwal_id, tanggal, ke_guru: Number(guruId), status, catatan: alasan, alasan
        }
      });
      toast.ok(r.pesan || 'Guru pengganti ditunjuk.');
      onSaved?.();
    } catch (e) { toast.err(e.message); }
    finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Tunjuk Guru Pengganti" size="lg"
      subtitle={data?.slot ? `${data.slot.mapel_nama} · ${data.slot.kelas_nama} · ${data.slot.label_sesi} (${data.slot.jam})` : ''}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Batal</button>
        <button className="btn-primary" disabled={busy || loading || !guruId || alasan.trim().length < 5} onClick={kirim} data-simpan-pengganti>
          {busy ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />} Tunjuk sebagai Pengganti
        </button>
      </>}>
      {loading ? <Spinner label="Memuat kandidat guru…" /> : !data ? null : (
        <div className="space-y-3" data-modal-pengganti>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[12px] text-slate-600">
            <p><b>Slot:</b> {data.slot.mapel_nama} · {data.slot.kelas_nama} · {data.slot.label_sesi} ({data.slot.jam})</p>
            <p><b>Guru semula:</b> {data.slot.guru_nama} · <b>Tanggal:</b> {data.tanggal_label}</p>
            {data.pengganti ? (
              <p className="mt-1 text-[11.5px] font-semibold text-violet-700">
                Saat ini digantikan <b>{data.pengganti.ke_nama}</b>
                {data.pengganti.dibuat_nama ? ` (ditunjuk ${data.pengganti.dibuat_nama})` : ''}
              </p>
            ) : null}
            <p className="mt-1 text-[11px] italic text-slate-500">Master jadwal tidak diubah — penugasan berlaku pada tanggal ini saja.</p>
          </div>

          <div className="relative">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input !pl-8" value={cari} onChange={e => setCari(e.target.value)}
              placeholder="Cari nama guru / NIP…" data-cari-kandidat />
          </div>

          <div className="max-h-[280px] space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-1.5">
            {!kandidat.length ? <p className="p-3 text-center text-[12px] text-slate-500">Tidak ada guru yang cocok.</p> : kandidat.map(k => (
              <button key={k.id} type="button" disabled={!k.bisa} onClick={() => setGuruId(String(k.id))}
                data-kandidat={k.id}
                className={cx('flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition',
                  guruId === String(k.id) ? 'bg-orange-50 ring-1 ring-orange-300' : 'hover:bg-slate-50',
                  !k.bisa && 'cursor-not-allowed opacity-50')}>
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] font-bold text-slate-800">{k.nama}</span>
                  <span className="block text-[10.5px] text-slate-500">
                    {k.jabatan || k.role_label}{k.nip ? ` · NIP ${k.nip}` : ''}
                  </span>
                </span>
                <span className="shrink-0 text-[10.5px] font-semibold">
                  {!k.bisa ? <span className="text-rose-600">Sedang mengajar</span>
                    : k.kelas_sama ? <span className="text-emerald-600">Mengampu kelas ini</span>
                      : <span className="text-slate-400">Siap</span>}
                </span>
              </button>
            ))}
          </div>

          <Field label="Guru utama tidak dapat mengajar karena" required>
            <div className="grid grid-cols-2 gap-2">
              {[
                ['sakit', 'Sakit'],
                ['izin', 'Izin']
              ].map(([value, label]) => (
                <button key={value} type="button" onClick={() => setStatus(value)}
                  className={cx('btn-sm justify-center', status === value
                    ? 'border border-orange-300 bg-orange-50 text-orange-800'
                    : 'btn-ghost')}
                  aria-pressed={status === value} data-status-pengganti={value}>
                  {label}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Catatan sakit / izin" required hint="Minimal 5 karakter; dicatat sebagai alasan ketidakhadiran guru utama.">
            <textarea className="input" rows={2} value={alasan} onChange={e => setAlasan(e.target.value)}
              placeholder="Tuliskan keterangan sakit atau izin…" data-alasan-pengganti />
          </Field>

          <p className="flex items-start gap-1.5 rounded-xl bg-violet-50 px-3 py-2 text-[11.5px] text-violet-900">
            <CheckCircle2 size={13} className="mt-0.5 shrink-0" />
            Setelah ditunjuk, sesi ini langsung masuk ke menu Absensi Guru milik guru pengganti (check-in, presensi siswa, jurnal).
            Ketidakhadiran guru semula tetap tercatat pada rekap absensi guru.
          </p>
        </div>
      )}
    </Modal>
  );
}
