import Dropdown from '../components/Dropdown';
import React, { useEffect, useState } from 'react';
import { GraduationCap, Loader2, Pencil, Plus, School, Trash2, Upload, Users, X } from 'lucide-react';
import { api } from '../api';
import { Card, Empty, Field, Modal, Spinner, confirmDialog } from '../ui';
import ImportModal from '../components/ImportModal';
import { KenaikanKelas, TingkatJenjang } from './PengaturanTingkat';

export default function Kelas({ ctx }) {
  const { can, refreshKey, bump, toast } = ctx;
  const [data, setData] = useState({ rows: [], wali: [] });
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [tingkatOpen, setTingkatOpen] = useState(false);
  const [selected, setSelected] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const load = () => {
    setLoading(true);
    api('/api/kelas').then(setData).catch(e => toast.err(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, [refreshKey]);
  useEffect(() => { setSelected([]); }, [refreshKey]);

  const semuaDipilih = data.rows.length > 0 && data.rows.every(k => selected.includes(k.id));
  const toggleAll = () => setSelected(semuaDipilih ? [] : data.rows.map(k => k.id));
  const toggleRow = id => setSelected(list => list.includes(id) ? list.filter(x => x !== id) : [...list, id]);

  async function hapusMasal() {
    if (!selected.length) return toast.err('Pilih minimal satu kelas terlebih dahulu.');
    if (!await confirmDialog(`Hapus ${selected.length} kelas terpilih ke Kotak Sampah? Kelas dengan siswa aktif tidak dapat dihapus.`)) return;
    setBulkBusy(true);
    try {
      const r = await api('/api/kelas/bulk-delete', { method: 'POST', body: { ids: selected } });
      toast.ok(r.pesan || `${r.dihapus} kelas dipindahkan ke Kotak Sampah.`);
      setSelected([]);
      load();
      bump();
    } catch (e) { toast.err(e.message); }
    finally { setBulkBusy(false); }
  }

  async function hapus(k) {
    if (!await confirmDialog(`Hapus kelas ${k.nama}?`)) return;
    try {
      await api('/api/kelas/' + k.id, { method: 'DELETE' });
      toast.ok('Kelas dihapus.');
      setSelected(list => list.filter(id => id !== k.id));
      load();
    }
    catch (e) { toast.err(e.message); }
  }

  const totalSiswa = data.rows.reduce((a, k) => a + (k.jumlah || 0), 0);
  /* daftar tingkat mengikuti jenjang & format yang diatur di Pengaturan */
  const tingkatList = (data.tingkat && data.tingkat.list) || ['X', 'XI', 'XII'];
  const tingkatAwal = tingkatList[0] || 'X';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-extrabold text-slate-800">Data Kelas</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={() => setImportOpen(true)} data-import-kelas><Upload size={15} /> Import Excel</button>
          {can('pengaturan', 'view') ? (
            <button className="btn-ghost" onClick={() => setTingkatOpen(true)} data-open-tingkat>
              <GraduationCap size={15} /> Jenjang &amp; Tingkat Kelas
            </button>
          ) : null}
          {can('kelas', 'write') ? <button className="btn-primary" onClick={() => setEdit({ tingkat: tingkatAwal })} data-guide-target="setup-class-add" data-tour-id="btn-tambah-kelas"><Plus size={15} /> Tambah Kelas</button> : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card flex items-center gap-3 p-4">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white"><School size={18} /></div>
          <div><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Jumlah Kelas</p><p className="text-[19px] font-extrabold text-slate-800">{data.rows.length}</p></div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-cyan-500 text-white"><Users size={18} /></div>
          <div><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Siswa Terdaftar</p><p className="text-[19px] font-extrabold text-slate-800">{totalSiswa}</p></div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white"><GraduationCap size={18} /></div>
          <div><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Wali Kelas Aktif</p><p className="text-[19px] font-extrabold text-slate-800">{data.rows.filter(k => k.wali_id).length}</p></div>
        </div>
      </div>

      <Card title="Daftar Kelas" subtitle={`${data.rows.length} kelas`}>
        {loading ? <Spinner /> : data.rows.length ? (
          <div className="tbl-wrap">
            <table className="tbl" data-kelas-table>
              <thead><tr>
                {can('kelas', 'delete') ? <th className="w-9 text-center"></th> : null}
                <th>Nama Kelas</th><th>Tingkat</th><th>Jurusan</th><th>Wali Kelas</th>
                <th className="text-center" title="Target jam pelajaran per pekan (khusus kelas)">Target Jam/Pekan</th>
                <th className="text-center">Siswa</th><th className="w-24">Aksi</th></tr></thead>
              <tbody>
                {data.rows.map(k => (
                  <tr key={k.id} className={selected.includes(k.id) ? 'bg-orange-50/60' : ''}>
                    {can('kelas', 'delete') ? (
                      <td className="text-center">
                        <input type="checkbox" className="h-4 w-4 cursor-pointer accent-orange-600"
                          checked={selected.includes(k.id)} onChange={() => toggleRow(k.id)}
                          data-kelas-select={k.id} aria-label={`Pilih kelas ${k.nama}`} />
                      </td>
                    ) : null}
                    <td className="font-semibold text-slate-700">{k.nama}</td>
                    <td><span className="badge badge-netral">{k.tingkat}</span></td>
                    <td className="text-[12.5px]">{k.jurusan || '-'}</td>
                    <td>
                      {k.wali_nama ? (
                        <span className="text-[12.5px] font-medium text-slate-700">{k.wali_nama}{k.wali_nip ? <span className="block text-[10.5px] text-slate-400">NIP {k.wali_nip}</span> : null}</span>
                      ) : <span className="text-[11.5px] italic text-slate-400">belum ditetapkan</span>}
                    </td>
                    <td className="text-center" data-kelas-target={k.id}>
                      {Number(k.target_jam) > 0
                        ? <span className="badge badge-siaga">{k.target_jam} jam (khusus)</span>
                        : <span className="text-[11.5px] text-slate-400">standar</span>}
                    </td>
                    <td className="text-center font-semibold">{k.jumlah}</td>
                    <td>
                      <div className="flex gap-0.5">
                        {can('kelas', 'write') ? <button onClick={() => setEdit(k)} className="rounded-lg p-1.5 text-orange-600 hover:bg-orange-50" title="Ubah"><Pencil size={14} /></button> : null}
                        {can('kelas', 'delete') ? <button onClick={() => hapus(k)} className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50" title="Hapus"><Trash2 size={14} /></button> : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty icon={School} title="Belum ada kelas" desc="Tambahkan kelas atau import dari Excel." />}
      </Card>

      {selected.length > 0 ? (
        <div className="fixed bottom-5 left-1/2 z-[80] flex max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-xl"
          data-kelas-bulk-bar>
          <span className="px-1 text-[13px] font-semibold text-slate-700">
            Terpilih: <b className="text-orange-700" data-kelas-count>{selected.length}</b>
          </span>
          <button className="btn-ghost btn-sm" disabled={!data.rows.length}
            onClick={toggleAll} data-kelas-all>
            {semuaDipilih ? 'Batal Pilih Semua' : 'Pilih Semua'}
          </button>
          {can('kelas', 'delete') ? (
            <button className="btn-danger btn-sm" disabled={bulkBusy} onClick={hapusMasal} data-kelas-delete>
              {bulkBusy ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />} Hapus Terpilih
            </button>
          ) : null}
          <button className="btn-icon" aria-label="Tutup pilihan" onClick={() => setSelected([])} data-kelas-close>
            <X size={15} />
          </button>
        </div>
      ) : null}

      <FormKelas open={!!edit} row={edit} wali={data.wali} tingkatList={tingkatList} tingkatAwal={tingkatAwal}
        onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); bump(); }} toast={toast} />
      <ImportModal open={importOpen} jenis="kelas" onClose={() => setImportOpen(false)} onDone={() => { load(); bump(); }} />
      <Modal open={tingkatOpen} onClose={() => setTingkatOpen(false)} title="Jenjang & Tingkat Kelas" size="xl">
        {tingkatOpen ? (
          <div className="space-y-4">
            <TingkatJenjang ctx={ctx} readOnly={!can('pengaturan', 'write')} />
            <KenaikanKelas ctx={ctx} readOnly={!can('pengaturan', 'write')} />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function FormKelas({ open, row, wali, onClose, onSaved, toast, tingkatList = ['X', 'XI', 'XII'], tingkatAwal = 'X' }) {
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setForm({
      id: row?.id || '', nama: row?.nama || '', tingkat: row?.tingkat || tingkatAwal,
      jurusan: row?.jurusan || '', wali_id: row?.wali_id || '',
      target_jam: row?.target_jam ? String(row.target_jam) : ''
    });
  }, [open, row]);

  async function submit(e) {
    e.preventDefault(); setBusy(true);
    try { await api('/api/kelas/save', { method: 'POST', body: form }); toast.ok('Data kelas disimpan.'); onSaved?.(); }
    catch (e2) { toast.err(e2.message); } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title={form.id ? 'Ubah Kelas' : 'Tambah Kelas'}
      footer={<><button className="btn-ghost" onClick={onClose}>Batal</button><button className="btn-primary" form="fKelas" disabled={busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : null} Simpan</button></>}>
      <form id="fKelas" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Nama Kelas" required hint="Contoh: X TKJ 1"><input className="input" value={form.nama || ''} required onChange={e => setForm(f => ({ ...f, nama: e.target.value }))} /></Field>
        <Field label="Tingkat Kelas" required>
          <Dropdown className="input" value={form.tingkat || tingkatAwal} onChange={e => setForm(f => ({ ...f, tingkat: e.target.value }))}>
            {tingkatList.map(tk => <option key={tk} value={tk}>{tk}</option>)}
          </Dropdown>
        </Field>
        <Field label="Jurusan Kelas" className="sm:col-span-2">
          <input className="input" value={form.jurusan || ''} placeholder="Teknik Komputer & Jaringan" onChange={e => setForm(f => ({ ...f, jurusan: e.target.value }))} />
        </Field>
        <Field label="Target Jam Pelajaran per Pekan (khusus kelas ini)"
          hint={`Kosong / 0 = ikut standar sekolah (diatur di Pengaturan Jadwal). Contoh: kelas tingkat akhir 36 jam.`}
          className="sm:col-span-2">
          <input type="number" min="0" max="80" className="input" data-kelas-target-jam
            value={form.target_jam || ''} placeholder="mis. 36 — kosong = standar sekolah"
            onChange={e => setForm(f => ({ ...f, target_jam: e.target.value }))} />
        </Field>
        <Field label="Wali Kelas" className="sm:col-span-2" hint={wali.length ? '' : 'Belum ada akun dengan role Wali Kelas. Tambahkan dulu di menu Akun Pengguna.'}>
          <Dropdown className="input" value={form.wali_id || ''} onChange={e => setForm(f => ({ ...f, wali_id: e.target.value }))}>
            <option value="">— belum ditetapkan —</option>
            {wali.map(u => <option key={u.id} value={u.id}>{u.nama}{u.nip ? ` — NIP ${u.nip}` : ''}</option>)}
          </Dropdown>
        </Field>
      </form>
    </Modal>
  );
}
