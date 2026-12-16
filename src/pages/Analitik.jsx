import DatePicker from '../components/DatePicker';
import React, { useEffect, useState } from 'react';
import {
  Clock, MapPin, CalendarDays, TriangleAlert, Gavel
} from 'lucide-react';
import { api } from '../api';
import { Card, Empty, Spinner, useToast } from '../ui';

export default function Analitik({ ctx }) {
  const { filters, refreshKey } = ctx;
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState({ from: '', to: '' });

  useEffect(() => {
    setLoading(true);
    const q = new URLSearchParams({
      ta: filters.ta || '', from: range.from, to: range.to
    }).toString();
    api('/api/analitik?' + q).then(setData).catch(e => toast.err(e.message)).finally(() => setLoading(false));
  }, [filters.ta, range.from, range.to, refreshKey]);

  if (loading && !data) return <Spinner label="Mengolah pola pelanggaran…" />;
  const pola = data?.pola || { byDay: [], byHour: [], byLokasi: [], perKategori: [] };
  const maxDay = Math.max(1, ...pola.byDay.map(d => d.jml));
  const maxHour = Math.max(1, ...pola.byHour.map(d => d.jml));
  const maxLokasi = Math.max(1, ...pola.byLokasi.map(d => d.jml));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-extrabold text-slate-800">Analitik Pola &amp; Tren Pelanggaran</h2>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Dari
            <DatePicker type="date" className="input mt-1 !w-auto !py-1.5 text-[12px]" value={range.from}
              onChange={e => setRange(r => ({ ...r, from: e.target.value }))} />
          </label>
          <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Sampai
            <DatePicker type="date" className="input mt-1 !w-auto !py-1.5 text-[12px]" value={range.to}
              onChange={e => setRange(r => ({ ...r, to: e.target.value }))} />
          </label>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Distribusi per Hari">
          {pola.byDay.some(d => d.jml) ? (
            <div className="flex h-[190px] items-end gap-2" data-chart="day">
              {pola.byDay.map(d => {
                const height = Math.max(3, (d.jml / maxDay) * 140);
                return (
                  <div key={d.label} className="group relative flex flex-1 flex-col items-center gap-1.5" data-chart-bar={d.label}>
                    <span className="text-[10.5px] font-bold text-slate-500">{d.jml || ''}</span>
                    <div className="analytic-bar w-full rounded-t-md bg-gradient-to-t from-orange-600 to-amber-400"
                      style={{ height: height + 'px' }} title={`${d.label}: ${d.jml} kejadian, ${d.poin} poin`} />
                    <div className="pointer-events-none absolute left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg group-hover:block"
                      style={{ bottom: `${height + 22}px` }} role="tooltip" data-chart-tooltip>
                      {d.label}: {d.jml} kejadian · {d.poin} poin
                    </div>
                    <span className="text-[10.5px] font-semibold text-slate-500">{d.label.slice(0, 3)}</span>
                  </div>
                );
              })}
            </div>
          ) : <Empty icon={CalendarDays} title="Belum ada data" />}
        </Card>

        <Card title="Distribusi per Jam">
          {pola.byHour.some(d => d.jml) ? (
            <div className="flex h-[190px] items-end gap-1" data-chart="hour">
              {pola.byHour.map(d => {
                const height = Math.max(3, (d.jml / maxHour) * 150);
                return (
                  <div key={d.hour} className="group relative flex flex-1 flex-col items-center gap-1" data-chart-bar={String(d.hour).padStart(2, '0')}>
                    <div className="analytic-bar w-full rounded-t-sm bg-gradient-to-t from-rose-600 to-orange-400"
                      style={{ height: height + 'px' }} title={`${String(d.hour).padStart(2, '0')}:00 — ${d.jml} kejadian`} />
                    <div className="pointer-events-none absolute left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg group-hover:block"
                      style={{ bottom: `${height + 20}px` }} role="tooltip" data-chart-tooltip>
                      {String(d.hour).padStart(2, '0')}:00 — {d.jml} kejadian
                    </div>
                    <span className="text-[9px] font-semibold text-slate-400">{String(d.hour).padStart(2, '0')}</span>
                  </div>
                );
              })}
            </div>
          ) : <Empty icon={Clock} title="Belum ada data jam" desc="Isi jam pada form input kejadian / buku penghubung." />}
        </Card>

        <Card title="Distribusi per Lokasi">
          {pola.byLokasi.length ? (
            <div className="space-y-2">
              {pola.byLokasi.map(l => (
                <div key={l.label}>
                  <div className="mb-1 flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-slate-600">{l.label}</span>
                    <span className="font-bold text-slate-700">{l.jml}× · {l.poin} poin</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-400"
                      style={{ width: Math.max(2, (l.jml / maxLokasi) * 100) + '%' }} />
                  </div>
                </div>
              ))}
            </div>
          ) : <Empty icon={MapPin} title="Belum ada data lokasi" />}
        </Card>

        <Card title="Kategori Pelanggaran Terbanyak">
          {pola.perKategori.length ? (
            <div className="tbl-wrap max-h-[240px]">
              <table className="tbl">
                <thead><tr><th>Kategori</th><th className="w-16 text-center">Jumlah</th><th className="w-16 text-center">Poin</th></tr></thead>
                <tbody>
                  {pola.perKategori.map(k => (
                    <tr key={k.label}>
                      <td className="font-medium text-slate-700">{k.label}</td>
                      <td className="text-center font-bold">{k.jml}×</td>
                      <td className="text-center text-rose-600">{k.poin}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty icon={TriangleAlert} title="Belum ada data" />}
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Rekomendasi Sanksi Otomatis">
          <div className="space-y-2">
            {(data?.sanksi_rules || []).map(r => {
              const jumlah = (data?.sanksiRekap || []).find(x => x.label === r.label);
              return (
                <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-bold text-slate-700">{r.label}</p>
                    <p className="text-[11px] text-slate-500">≥ {r.min} poin{r.catatan ? ' · ' + r.catatan : ''}</p>
                  </div>
                  <span className="shrink-0 badge badge-netral">{jumlah ? jumlah.jumlah : 0} siswa</span>
                </div>
              );
            })}
            {!data?.sanksi_rules?.length ? <Empty icon={Gavel} title="Belum ada aturan sanksi" /> : null}
          </div>
        </Card>

        <Card title="Sebaran Status Disiplin">
          <div className="grid gap-2 sm:grid-cols-2">
            {(data?.statusDist || []).map(s => (
              <div key={s.label} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2">
                <span className="text-[12.5px] font-semibold text-slate-600">{s.label}</span>
                <span className="text-[13px] font-extrabold text-slate-800">{s.jumlah}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 tbl-wrap max-h-[220px]">
            <table className="tbl">
              <thead><tr><th>Kelas</th><th className="w-20 text-center">Siswa</th><th className="w-20 text-center">Poin Pel.</th></tr></thead>
              <tbody>
                {(data?.perKelas || []).map(k => (
                  <tr key={k.id}><td className="font-semibold">{k.nama}</td>
                    <td className="text-center">{k.jumlah}</td>
                    <td className="text-center font-bold text-rose-600">{k.pel}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
