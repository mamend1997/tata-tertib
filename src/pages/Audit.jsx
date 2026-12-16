import Dropdown from '../components/Dropdown';
import React, { useCallback, useEffect, useState } from 'react';
import { Activity, ScrollText, Search, ShieldCheck } from 'lucide-react';
import { api, waktu } from '../api';
import { Card, Empty, Spinner, cx, useToast } from '../ui';

const TONE = {
  TAMBAH: 'badge-aman', UBAH: 'badge-pantau', HAPUS: 'badge-siaga', IMPORT: 'badge-perhatian',
  LOGIN: 'badge-netral', LOGOUT: 'badge-netral', CETAK: 'badge-prestasi', EXPORT: 'badge-prestasi',
  WA: 'badge-aman'
};

export default function Audit({ ctx }) {
  const { refreshKey } = ctx;
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [modul, setModul] = useState([]);
  const [q, setQ] = useState('');
  const [filterModul, setFilterModul] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    const p = new URLSearchParams({ q, modul: filterModul, limit: 300 }).toString();
    api('/api/audit?' + p).then(r => { setRows(r.rows); setModul(r.modul); })
      .catch(e => toast.err(e.message)).finally(() => setLoading(false));
  }, [q, filterModul, toast]);
  useEffect(() => {
    const timer = window.setTimeout(load, 220);
    return () => window.clearTimeout(timer);
  }, [load, refreshKey]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-[19px] font-extrabold text-slate-800">Log Aktivitas Sistem</h2>
      </div>

      <Card title="Riwayat Aktivitas" subtitle={`${rows.length} catatan terakhir`}
        right={
          <div className="flex w-full flex-nowrap items-center gap-2 sm:w-auto" data-filter-audit>
            <div className="relative min-w-0 flex-1">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className="input !w-full min-w-0 !py-1.5 !pl-8 text-[12px] sm:!w-[240px]" placeholder="Cari nama / aksi / detail…"
                value={q} onChange={e => setQ(e.target.value)} data-cari-audit />
            </div>
            <div className="w-[150px] shrink-0">
              <Dropdown className="input !w-full !py-1.5 text-[12px]" value={filterModul} onChange={e => setFilterModul(e.target.value)} data-modul-audit>
                <option value="">Semua modul</option>
                {modul.map(m => <option key={m} value={m}>{m}</option>)}
              </Dropdown>
            </div>
          </div>
        }>
        {loading ? <Spinner /> : rows.length ? (
          <div className="tbl-wrap max-h-[70vh]">
            <table className="tbl" data-tbl="audit">
              <thead><tr><th className="w-40">Waktu</th><th className="w-36">Pengguna</th><th className="w-24">Aksi</th><th className="w-24">Modul</th><th>Detail</th><th className="w-28">IP</th></tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap text-[12px]">{waktu(r.created_at)}</td>
                    <td>
                      <p className="font-semibold text-slate-700">{r.nama}</p>
                      <p className="text-[10.5px] text-slate-400">{r.role}</p>
                    </td>
                    <td><span className={cx('badge', TONE[r.aksi] || 'badge-netral')}>{r.aksi}</span></td>
                    <td className="text-[12px] text-slate-600">{r.modul}</td>
                    <td className="text-[12px] text-slate-600">{r.detail}</td>
                    <td className="font-mono text-[10.5px] text-slate-400">{r.ip || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty icon={ScrollText} title="Belum ada aktivitas" />}
      </Card>

    </div>
  );
}
