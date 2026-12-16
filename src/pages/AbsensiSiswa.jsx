import DatePicker from '../components/DatePicker';
import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock, CheckCircle2, Copy, Download, ExternalLink, Loader2, Lock, QrCode, Users, X
} from 'lucide-react';
import { api, hariIni } from '../api';
import { Alert, Card, Empty, Modal, Spinner, Stat, cx, useToast } from '../ui';
import AbsensiKelas from '../components/AbsensiKelas';

export default function AbsensiSiswa({ ctx }) {
  const { can, toast } = ctx;
  const [tanggal, setTanggal] = useState(() => hariIni());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [busyId, setBusyId] = useState(0);
  const load = useCallback(() => {
    setLoading(true);
    api(`/api/absensi-siswa?tanggal=${tanggal}`)
      .then(r => setData(r)).catch(e => toast.err(e.message)).finally(() => setLoading(false));
  }, [tanggal]);
  useEffect(load, [load]);

  async function bukaSesi(j) {
    setBusyId(j.id);
    try {
      const r = await api('/api/absensi-siswa/sesi', { method: 'POST', body: { jadwal_id: j.id, tanggal } });
      setDetail(r);
      toast.ok('Sesi presensi dibuka.');
      load();
    } catch (e) { toast.err(e.message); }
    finally { setBusyId(0); }
  }
  async function bukaSesiAda(j) {
    setBusyId(j.id);
    try { setDetail(await api(`/api/absensi-siswa/sesi?jadwal_id=${j.id}&tanggal=${tanggal}`)); }
    catch (e) { toast.err(e.message); }
    finally { setBusyId(0); }
  }
  /* Panel guru: nama pencatat TIDAK dikirim dari klien — server mencatat akun
     guru yang sedang login (lihat POST /api/absensi-siswa/simpan). */
  async function simpanPresensi({ items }) {
    const r = await api('/api/absensi-siswa/simpan', { method: 'POST', body: { sesi_id: detail.sesi.id, items } });
    setDetail(d => d ? {
      ...d,
      siswa: d.siswa.map(s => {
        const it = items.find(x => Number(x.siswa_id) === Number(s.id));
        return it ? { ...s, status: it.status, keterangan: it.keterangan, terisi: true } : s;
      })
    } : d);
    load();
    return r;
  }

  const jadwal = data?.jadwal || [];
  /* tombol presensi hanya aktif bila peran pengguna memang berhak MENGISI
     (izin absensi_siswa.write) dan server menyatakan sesi ini boleh dikelola. */
  const bolehKelola = can('absensi_siswa', 'write');
  const totalTerisi = jadwal.reduce((a, j) => a + (j.terisi || 0), 0);
  const sesiTerbuka = jadwal.filter(j => j.sesi_id).length;

  return (
    <div className="space-y-4" data-page="absensi-siswa">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-extrabold text-slate-800" data-tour-id="btn-absensi-siswa">Absensi Siswa per Mata Pelajaran</h2>
        </div>
        <div className="flex items-center justify-end">
          <div className="w-[150px] shrink-0">
            <DatePicker type="date" className="input !w-full" value={tanggal} max={hariIni()}
              onChange={e => { setTanggal(e.target.value); setDetail(null); }} data-tanggal-presensi />
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Sesi Mengajar" value={jadwal.length} sub={data?.tanggal_label} icon={CalendarClock} tone="sky" />
            <Stat label="Sesi Presensi Dibuka" value={sesiTerbuka} sub="tautan/QR aktif" icon={QrCode} tone="violet" />
            <Stat label="Siswa Sudah Dicatat" value={totalTerisi} sub="seluruh sesi hari ini" icon={Users} tone="emerald" />
          </div>

          {!detail ? (
            <Card title={`Sesi Mata Pelajaran — ${data?.tanggal_label || ''}`}
              subtitle={data?.lihat_semua
                ? 'Admin dan Kepala Sekolah dapat melihat seluruh jadwal; tindakan hanya tersedia bagi guru pemilik sesi atau admin.'
                : 'Jadwal mengajar Anda hari ini.'}>
              {loading ? <Spinner /> : !jadwal.length ? (
                <Empty icon={CalendarClock} title="Tidak ada jadwal pada tanggal ini"
                  desc={data?.lihat_semua ? 'Belum ada slot jadwal pada tanggal yang dipilih.' : 'Belum ada slot jadwal mengajar untuk akun ini pada tanggal yang dipilih.'} />
              ) : (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {jadwal.map(j => (
                    <div key={j.id} className="rounded-xl border border-slate-200 p-3"
                      data-sesi-jadwal={j.id} data-sesi-group={(j.group_ids || [j.id]).join(',')}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-bold text-slate-800">{j.mapel_nama || '-'}</p>
                          <p className="truncate text-[11.5px] text-slate-500">
                            {j.kelas_nama} · {j.label_sesi ? `${j.label_sesi} · ` : ''}{j.jam}
                            {j.group_ids?.length > 1 ? ` · ${j.group_ids.length} jam pelajaran` : ''}
                            {data?.lihat_semua && !j.tukar && j.guru_nama ? ` · ${j.guru_nama}` : ''}
                            {j.tukar ? ` · pengganti ${j.tukar.ke_nama}` : ''}
                          </p>
                        </div>
                        <span className={cx('badge shrink-0', j.sesi_id ? 'badge-aman' : 'badge-netral')}>
                          {j.sesi_id ? 'Sesi dibuka' : 'Belum dibuka'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11.5px] text-slate-500">
                        Terisi <b>{j.terisi}</b> siswa{j.pencatat ? ` · pencatat: ${j.pencatat}` : ''}
                      </p>
                      <div className="mt-2 flex gap-1.5">
                        {j.sesi_id ? (
                          <button className="btn-primary btn-sm flex-1" onClick={() => bukaSesiAda(j)}
                            disabled={!bolehKelola || !j.bisa || busyId === j.id} data-buka-presensi={j.id}
                            title={j.butuh_checkin
                              ? 'Lakukan Check-in Hadir pada menu Absensi Guru sebelum membuka presensi.'
                              : !bolehKelola || !j.bisa
                                ? 'Hanya guru pemilik sesi, wali kelas yang berwenang, atau admin yang berhak mengelola presensi ini.' : undefined}>
                            {busyId === j.id ? <Loader2 size={13} className="animate-spin" /> : <Users size={13} />} Buka Presensi
                          </button>
                        ) : (
                          <button className="btn-primary btn-sm flex-1" onClick={() => bukaSesi(j)}
                            disabled={!bolehKelola || !j.bisa || busyId === j.id} data-buat-sesi={j.id}
                            title={j.butuh_checkin
                              ? 'Lakukan Check-in Hadir pada menu Absensi Guru sebelum membuka presensi.'
                              : !bolehKelola || !j.bisa
                                ? 'Hanya guru pemilik sesi, wali kelas yang berwenang, atau admin yang berhak membuka presensi ini.' : undefined}>
                            {busyId === j.id ? <Loader2 size={13} className="animate-spin" /> : <QrCode size={13} />} Buat Sesi &amp; QR
                          </button>
                        )}
                      </div>
                      {j.butuh_checkin ? (
                        <p className="mt-1 text-[10.5px] font-semibold text-amber-700" data-presensi-checkin={j.id}>
                          Presensi terkunci — guru wajib Check-in Hadir terlebih dahulu di menu Absensi Guru.
                        </p>
                      ) : null}
                      {!j.bisa ? (
                        <p className="mt-1 text-[10.5px] text-slate-500" data-sesi-hanya-lihat={j.id}>
                          Hanya dapat dilihat — pengelolaan hanya untuk guru pemilik sesi, wali kelas yang berwenang, atau admin.
                        </p>
                      ) : null}
                      {j.tukar ? (
                        <p className="mt-1 text-[10.5px] font-semibold text-violet-700">
                          Sesi pengganti dari {j.tukar.dari_nama}
                        </p>
                      ) : null}
                      {j.window && !j.window.aktif ? (
                        <p className={cx('mt-1 flex items-start gap-1 text-[10.5px]', j.window.terkunci ? 'font-semibold text-amber-700' : 'text-slate-400')}>
                          {j.window.terkunci ? <Lock size={10} className="mt-0.5 shrink-0" /> : null}
                          {j.window.alasan}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button className="btn-ghost btn-sm" onClick={() => setDetail(null)}>← Kembali ke daftar sesi</button>
                <div className="flex flex-wrap gap-2">
                  <button className="btn-primary btn-sm" onClick={() => setQrOpen(true)} data-buka-qr><QrCode size={14} /> Generate Link &amp; Barcode Absensi Kelas</button>
                </div>
              </div>
              {!detail.window?.terbuka ? (
                <Alert tone="warn" title="Sesi presensi sudah ditutup" icon={Lock}>
                  {detail.window?.keterangan || 'Waktu pengisian presensi sudah berakhir.'}
                  <span className="mt-1 block">Presensi masih dapat dilihat, tetapi tidak dapat diubah lagi.</span>
                </Alert>
              ) : null}
              <Card bodyClass="p-3 sm:p-4">
                <AbsensiKelas detail={detail} simpan={simpanPresensi} mode="guru"
                  user={data?.saya} readOnly={detail.window?.terbuka === false} />
                {detail.pencatat_info && detail.pencatat_info.nama ? (
                  <div className="mt-3 flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-[12.5px] text-emerald-900"
                    data-pencatat-info>
                    <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
                    <span>
                      Absensi ini diwakili/diisi oleh: <b>{detail.pencatat_info.nama}</b>
                      {detail.pencatat_info.kelas ? <span> (Siswa Kelas {detail.pencatat_info.kelas})</span> : null}
                      {detail.pencatat_info.at ? (
                        <span className="mt-0.5 block text-[11px] font-normal text-emerald-700">Dicatat {String(detail.pencatat_info.at).slice(0, 16)}</span>
                      ) : null}
                    </span>
                  </div>
                ) : null}
              </Card>
              <Card title="Generate Link & Barcode Absensi Kelas">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="rounded-xl border border-slate-200 bg-white p-2" dangerouslySetInnerHTML={{ __html: detail.qr?.svg || '' }} />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="break-all rounded-lg bg-slate-50 px-2 py-1.5 font-mono text-[11px] text-slate-600">{detail.qr?.url}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <button className="btn-ghost btn-sm" onClick={async () => {
                        try { await navigator.clipboard.writeText(detail.qr?.url || ''); toast.ok('Tautan presensi disalin.'); }
                        catch (e) { toast.err('Gagal menyalin tautan.'); }
                      }}><Copy size={13} /> Salin Link</button>
                      <a className="btn-ghost btn-sm" href={detail.qr?.png} download={`qr-presensi-${detail.sesi.id}.png`}><Download size={13} /> Unduh QR</a>
                      <a className="btn-ghost btn-sm" href={detail.qr?.url} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Buka</a>
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          )}
      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="QR & Tautan Presensi" size="md"
        subtitle={detail ? `${detail.mapel?.nama} · ${(detail.kelas || []).map(k => k.nama).join(' + ')}` : ''}
        footer={<button className="btn-ghost" onClick={() => setQrOpen(false)}>Tutup</button>}>
        {detail?.qr ? (
          <div className="space-y-3 text-center">
            <div className="mx-auto w-[260px] rounded-2xl border border-slate-200 bg-white p-3" dangerouslySetInnerHTML={{ __html: detail.qr.svg || '' }} />
            <p className="break-all rounded-lg bg-slate-50 px-2 py-1.5 font-mono text-[11px] text-slate-600">{detail.qr.url}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button className="btn-ghost btn-sm" onClick={async () => {
                try { await navigator.clipboard.writeText(detail.qr.url); toast.ok('Tautan presensi disalin.'); } catch (e) { toast.err('Gagal menyalin.'); }
              }}><Copy size={13} /> Salin Link Presensi</button>
              <a className="btn-primary btn-sm" href={detail.qr.png} download={`qr-presensi-${detail.sesi.id}.png`}><Download size={13} /> Unduh QR Code</a>
            </div>
          </div>
        ) : <Spinner />}
      </Modal>
    </div>
  );
}
