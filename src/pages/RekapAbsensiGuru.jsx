import Dropdown from '../components/Dropdown';
import DatePicker from '../components/DatePicker';
import ExportMenu from '../components/ExportMenu';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award, CalendarRange, CheckCircle2, FileSpreadsheet, Printer, RefreshCw, Search, Trash2, UserCheck, Users, X
} from 'lucide-react';
import { api, docUrl } from '../api';
import { Alert, Card, Empty, Field, Spinner, Stat, cx } from '../ui';
import HapusKonfirmasi from '../components/HapusKonfirmasi';

const PERIODE = [
  { key: 'harian', label: 'Harian' },
  { key: 'mingguan', label: 'Mingguan' },
  { key: 'bulanan', label: 'Bulanan' },
  { key: 'tahun', label: 'Satu Tahun Pelajaran' },
  { key: 'custom', label: 'Rentang Tanggal' }
];
const RANKING_GURU = [
  { key: 'izin', label: 'Paling Banyak Izin', field: 'I', badge: 'badge-pantau' },
  { key: 'sakit', label: 'Paling Banyak Sakit', field: 'S', badge: 'badge-perhatian' },
  { key: 'alpha', label: 'Paling Banyak Alpha', field: 'A', badge: 'badge-siaga' },
  { key: 'total', label: 'Paling Banyak Tidak Hadir', field: null, badge: 'badge-waspada' }
];

export default function RekapAbsensiGuru({ ctx }) {
  const { toast, filters, can } = ctx;
  const bolehHapus = can('rekap_absensi_guru', 'write');
  const [f, setF] = useState({
    periode: 'bulanan', tanggal: new Date().toISOString().slice(0, 10),
    dari: '', sampai: '', guru: '', mapel: ''
  });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('guru');
  const [pilih, setPilih] = useState([]);
  const [konfirm, setKonfirm] = useState(null);
  const [hapusBusy, setHapusBusy] = useState(false);

  const qs = useCallback((extra = {}) => {
    const q = new URLSearchParams();
    q.set('periode', f.periode);
    if (f.tanggal) q.set('tanggal', f.tanggal);
    if (f.dari) q.set('dari', f.dari);
    if (f.sampai) q.set('sampai', f.sampai);
    if (f.guru) q.set('guru', f.guru);
    if (f.mapel) q.set('mapel', f.mapel);
    if (filters.ta) q.set('ta', filters.ta);
    Object.entries(extra).forEach(([k, v]) => { if (v !== '' && v !== undefined && v !== null) q.set(k, v); });
    return q.toString();
  }, [f, filters.ta]);

  const load = useCallback(() => {
    setLoading(true);
    api('/api/rekap/absensi-guru?' + qs())
      .then(r => setData(r)).catch(e => toast.err(e.message)).finally(() => setLoading(false));
  }, [qs]);
  useEffect(load, [load]);
  useEffect(() => { setPilih([]); }, [tab, f.periode, f.tanggal, f.dari, f.sampai, f.guru, f.mapel]);

  const hitung = data?.hitung || {};
  const rows = data?.rows || [];
  const guru = data?.guru || [];
  const detail = useMemo(() => rows, [rows]);
  const ranking = useMemo(() => Object.fromEntries(RANKING_GURU.map(item => {
    const rows = guru.map(g => ({
      ...g,
      nilai: item.field
        ? Number(g[item.field] || 0)
        : Number(g.I || 0) + Number(g.S || 0) + Number(g.A || 0)
    })).filter(g => g.nilai > 0)
      .sort((a, b) => b.nilai - a.nilai || String(a.guru_nama).localeCompare(String(b.guru_nama)))
      .slice(0, 10)
      .map((g, index) => ({ ...g, peringkat: index + 1 }));
    return [item.key, rows];
  })), [guru]);
  const guruDapatDipilih = useMemo(() => guru
    .filter(g => detail.some(r => Number(r.guru_id) === Number(g.guru_id) && (r.absensi_id || r.status === 'alpha')))
    .map(g => Number(g.guru_id)), [guru, detail]);
  const semuaGuruDipilih = guruDapatDipilih.length > 0
    && guruDapatDipilih.every(id => pilih.includes(id));
  const itemsTerpilih = useMemo(() => {
    const ids = new Set(pilih.map(Number));
    const items = new Map();
    for (const row of detail) {
      if (!ids.has(Number(row.guru_id)) || (!row.absensi_id && row.status !== 'alpha')) continue;
      for (const jadwal_id of row.jadwal_ids || [row.jadwal_id]) {
        const key = `${Number(jadwal_id)}|${row.tanggal}`;
        items.set(key, { jadwal_id: Number(jadwal_id), tanggal: row.tanggal, abaikan_rekap: true });
      }
    }
    return [...items.values()];
  }, [detail, pilih]);

  function pilihGuru(id) {
    setPilih(current => current.includes(Number(id))
      ? current.filter(x => x !== Number(id))
      : [...current, Number(id)]);
  }
  function pilihSemuaGuru() {
    setPilih(semuaGuruDipilih ? [] : guruDapatDipilih);
  }
  async function hapusTerpilih(pin) {
    setHapusBusy(true);
    try {
      const r = await api('/api/rekap/absensi-guru/hapus', {
        method: 'POST', body: { pin, items: konfirm?.items || [] }
      });
      toast.ok(r.pesan || 'Data absensi guru dihapus.');
      setKonfirm(null);
      setPilih([]);
      load();
    } catch (e) {
      toast.err(e.message);
      throw e;
    } finally { setHapusBusy(false); }
  }

  return (
    <div className="flex flex-col gap-4" data-page="rekap-absensi-guru">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-extrabold text-slate-800">Rekap Absensi Guru</h2>
        </div>
        <ExportMenu data-export-menu="rekap-absensi-guru" items={[
          {
            key: 'excel',
            label: 'Excel (.xlsx)',
            icon: FileSpreadsheet,
            href: docUrl('/api/rekap/absensi-guru/export?' + qs()),
            attributes: { 'data-export-guru': '' }
          },
          {
            key: 'pdf',
            label: 'PDF / Cetak',
            icon: Printer,
            href: docUrl('/api/rekap/absensi-guru/cetak?' + qs()),
            target: '_blank',
            rel: 'noreferrer',
            attributes: { 'data-cetak-guru': '' }
          }
        ]} />
      </div>

      <Card className="order-3">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Field label="Periode Rekap">
            <Dropdown className="input" value={f.periode} onChange={e => setF(s => ({ ...s, periode: e.target.value }))} data-periode>
              {PERIODE.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
            </Dropdown>
          </Field>
          {f.periode === 'custom' ? (
            <>
              <Field label="Dari Tanggal">
                <DatePicker type="date" className="input" value={f.dari} onChange={e => setF(s => ({ ...s, dari: e.target.value }))} />
              </Field>
              <Field label="Sampai Tanggal">
                <DatePicker type="date" className="input" value={f.sampai} onChange={e => setF(s => ({ ...s, sampai: e.target.value }))} />
              </Field>
            </>
          ) : (
            <Field label={f.periode === 'tahun' ? 'Tahun Pelajaran (dari header)' : 'Tanggal Acuan'}>
              <DatePicker type="date" className="input" value={f.tanggal} disabled={f.periode === 'tahun'}
                onChange={e => setF(s => ({ ...s, tanggal: e.target.value }))} />
            </Field>
          )}
          <Field label="Nama Guru">
            <Dropdown className="input" value={f.guru} onChange={e => setF(s => ({ ...s, guru: e.target.value }))} data-filter-guru>
              <option value="">Semua Guru</option>
              {(data?.guru_list || []).map(g => <option key={g.id} value={g.id}>{g.nama}{g.jabatan ? ` — ${g.jabatan}` : ''}</option>)}
            </Dropdown>
          </Field>
          <Field label="Mata Pelajaran">
            <Dropdown className="input" value={f.mapel} onChange={e => setF(s => ({ ...s, mapel: e.target.value }))} data-filter-mapel>
              <option value="">Semua Mata Pelajaran</option>
              {(data?.mapel_list || []).map(m => <option key={m.id} value={m.id}>{m.nama}</option>)}
            </Dropdown>
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className="btn-primary btn-sm" onClick={load}><Search size={13} /> Terapkan Filter</button>
          <button className="btn-ghost btn-sm" onClick={() => setF({ periode: 'bulanan', tanggal: new Date().toISOString().slice(0, 10), dari: '', sampai: '', guru: '', mapel: '' })}>
            <RefreshCw size={13} /> Reset
          </button>
          {data ? <span className="ml-auto text-[12px] font-semibold text-slate-500">Periode: <b className="text-slate-700">{data.label}</b></span> : null}
        </div>
      </Card>

      <div className="order-1 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Stat label="Total Mapel / Hari" value={hitung.total || 0} sub={data?.label} icon={CalendarRange} tone="sky" />
        <Stat label="Hadir" value={hitung.H || 0} sub="absensi tercatat" icon={UserCheck} tone="emerald" />
        <Stat label="Izin" value={hitung.I || 0} sub="dengan keterangan" icon={Users} tone="violet" />
        <Stat label="Sakit" value={hitung.S || 0} sub="dengan keterangan" icon={Users} tone="orange" />
        <Stat label="Alpha" value={hitung.A || 0} sub="jadwal terlewat tanpa absensi" icon={Users} tone="rose" />
        <Stat label="Belum Dicatat" value={hitung.belum || 0} sub="jadwal belum selesai" icon={Users} tone="sky" />
      </div>

      <div className="tabs order-2">
        <button className={cx('tab', tab === 'guru' && 'active')} onClick={() => setTab('guru')} data-tab="guru">Ringkasan per Guru</button>
        <button className={cx('tab', tab === 'detail' && 'active')} onClick={() => setTab('detail')} data-tab="detail">Rincian & Jurnal Mengajar</button>
        <button className={cx('tab', tab === 'peringkat' && 'active')} onClick={() => setTab('peringkat')} data-tab="peringkat">Peringkat Ketidakhadiran</button>
      </div>

      {loading ? <div className="order-4"><Spinner /></div> : tab === 'guru' ? (
        <Card className="order-4" title="Rekap Kehadiran per Guru" subtitle={`${guru.length} guru · periode ${data?.label || '-'}`}>
          {!guru.length ? <Empty icon={UserCheck} title="Belum ada data" desc="Tidak ada jadwal atau absensi pada periode ini." /> : (
            <div className="tbl-wrap" style={{ maxHeight: '62vh' }}>
              <table className="tbl" data-tbl="rekap-guru">
                <thead>
                  <tr>
                    {bolehHapus ? <th className="w-10 c"></th> : null}
                    <th>No</th><th>Nama Guru</th><th>Mata Pelajaran</th>
                    <th className="c">Hadir</th><th className="c">Izin</th><th className="c">Sakit</th>
                    <th className="c">Alpha</th><th className="c">Belum Dicatat</th><th className="c">Total Mapel/Hari</th><th className="c">% Hadir</th><th className="c">Jurnal</th>
                  </tr>
                </thead>
                <tbody>
                  {guru.map((g, i) => (
                    <tr key={g.guru_id}>
                      {bolehHapus ? (
                        <td className="c">
                          <input type="checkbox" className="h-4 w-4 cursor-pointer accent-orange-600"
                            checked={pilih.includes(Number(g.guru_id))}
                            disabled={!!data?.truncated || !guruDapatDipilih.includes(Number(g.guru_id)) || hapusBusy}
                            onChange={() => pilihGuru(g.guru_id)} data-pilih-guru={g.guru_id} />
                        </td>
                      ) : null}
                      <td className="c">{i + 1}</td>
                      <td className="font-semibold text-slate-700">{g.guru_nama}</td>
                      <td className="text-[13px] text-slate-500" data-rekap-mapel>{g.mapel_kosong ? '' : (g.mapel.join(', ') || '-')}</td>
                      <td className="c text-emerald-700 font-bold">{g.H}</td>
                      <td className="c">{g.I}</td>
                      <td className="c">{g.S}</td>
                      <td className="c text-rose-700 font-bold">{g.A}</td>
                      <td className="c">{g.belum}</td><td className="c">{g.total}</td>
                      <td className="c">{g.persen}%</td>
                      <td className="c">{g.materi}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={bolehHapus ? 4 : 3}>JUMLAH</td>
                    <td className="c">{hitung.H}</td><td className="c">{hitung.I}</td><td className="c">{hitung.S}</td>
                    <td className="c">{hitung.A}</td><td className="c">{hitung.belum}</td><td className="c">{hitung.total}</td>
                    <td className="c"></td><td className="c"></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>
      ) : tab === 'detail' ? (
        <Card className="order-4" title="Rincian Absensi & Jurnal Mengajar" subtitle={`${detail.length} baris · periode ${data?.label || '-'}`}>
          {!detail.length ? <Empty icon={CalendarRange} title="Belum ada data" desc="Tidak ada mapel mengajar pada periode ini." /> : (
            <div className="tbl-wrap" style={{ maxHeight: '68vh' }}>
              <table className="tbl" data-tbl="detail-guru">
                <thead>
                  <tr>
                    <th>No</th><th>Tanggal</th><th>Hari</th><th>Guru</th><th>Mata Pelajaran</th><th>Jam</th>
                    <th>Kelas</th><th>Status</th><th>Jurnal Materi</th><th>Catatan</th><th>Bukti</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.map((r, i) => (
                    <tr key={r.tanggal + '-' + r.guru_id + '-' + r.sesi}>
                      <td className="c">{i + 1}</td>
                      <td className="whitespace-nowrap">{r.tanggal}</td>
                      <td>{r.hari_label}</td>
                      <td className="font-semibold text-slate-700">{r.guru_nama}</td>
                      <td className="text-[13px]" data-rekap-mapel>{r.mapel_nama}</td>
                      <td className="whitespace-nowrap text-[11.5px]">
                        {r.label_sesi ? <b className="mr-1">{r.label_sesi}</b> : null}{r.jam}
                      </td>
                      <td className="text-[11.5px]">{r.kelas_nama}</td>
                      <td>
                        <span className={cx('badge',
                          r.status === 'hadir' ? 'badge-aman' : r.status === 'izin' ? 'badge-pantau'
                            : r.status === 'sakit' ? 'badge-perhatian' : 'badge-siaga')}>{r.status_label}</span>
                      </td>
                      <td className="max-w-[280px]">{r.materi || <span className="text-slate-400">-</span>}</td>
                      <td className="max-w-[180px] text-[11.5px] text-slate-500">{r.catatan || '-'}</td>
                      <td className="c">{r.foto_url ? <a className="link" href={r.foto_url} target="_blank" rel="noreferrer">Lihat</a> : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <div className="order-4 grid gap-4 xl:grid-cols-2">
          {RANKING_GURU.map(item => {
            const rows = ranking[item.key] || [];
            return (
              <div key={item.key} data-ranking-guru-card={item.key}>
                <Card title={item.label} subtitle={`10 guru teratas · ${data?.label || '-'}`}
                  right={<span className={cx('badge', item.badge)}>{item.key.toUpperCase()}</span>}>
                  {!rows.length ? <Empty icon={Award} title="Belum ada data"
                    desc="Tidak ada guru dengan status ini pada periode tersebut." /> : (
                    <div className="tbl-wrap" style={{ maxHeight: '40vh' }}>
                      <table className="tbl" data-ranking-guru={item.key}>
                        <thead><tr><th className="w-10">#</th><th>Nama Guru</th>
                          <th className="c">Jumlah</th><th className="c">% Hadir</th></tr></thead>
                        <tbody>
                          {rows.map(g => (
                            <tr key={g.guru_id}>
                              <td className="c font-bold text-slate-400">{g.peringkat}</td>
                              <td className="font-semibold text-slate-700">{g.guru_nama}</td>
                              <td className="c"><span className={cx('badge', item.badge)}>{g.nilai}</span></td>
                              <td className="c">{g.persen}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              </div>
            );
          })}
        </div>
      )}

      {bolehHapus && tab === 'guru' && data?.truncated ? (
        <Alert tone="warn" title="Persempit periode sebelum menghapus">
          Rincian periode ini melebihi batas tampilan. Gunakan filter tanggal/guru agar penghapusan mencakup seluruh data terpilih.
        </Alert>
      ) : null}
      {bolehHapus && tab === 'guru' && pilih.length ? (
        <div className="fixed bottom-24 left-1/2 z-[90] flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white/95 p-2.5 shadow-xl backdrop-blur lg:bottom-5"
          data-bulk-hapus-guru>
          <span className="chip">{pilih.length} guru dipilih</span>
          <button type="button" className="btn-ghost btn-sm"
            onClick={pilihSemuaGuru} data-pilih-semua-guru-bulk>
            <CheckCircle2 size={14} /> {semuaGuruDipilih ? 'Batalkan pilih semua' : 'Pilih Semua'}
          </button>
          <button type="button" className="btn bg-rose-600 text-white hover:brightness-95 btn-sm"
            disabled={hapusBusy || !itemsTerpilih.length || itemsTerpilih.length > 2000}
            onClick={() => setKonfirm({
              items: itemsTerpilih,
              ringkas: [
                `${pilih.length} guru dipilih pada periode ${data?.label || '-'}.`,
                `${itemsTerpilih.length} slot absensi, jurnal, dan Alpha historis terkait akan dihapus dari rekap.`
              ]
            })} data-hapus-guru-terpilih>
            <Trash2 size={13} /> Hapus Terpilih
          </button>
          <button type="button" className="btn-ghost btn-sm !px-2.5" aria-label="Batalkan pilihan"
            title="Batalkan pilihan" onClick={() => setPilih([])} data-batal-pilih-guru>
            <X size={15} />
          </button>
          {itemsTerpilih.length > 2000 ? (
            <span className="basis-full text-center text-[11px] text-slate-500">Filter periode agar maksimal 2.000 slot per penghapusan.</span>
          ) : null}
        </div>
      ) : null}
      <HapusKonfirmasi open={!!konfirm} busy={hapusBusy}
        judul="Hapus Absensi Guru Terpilih"
        ringkas={konfirm?.ringkas || []}
        onClose={() => setKonfirm(null)} onConfirm={hapusTerpilih} />

    </div>
  );
}
