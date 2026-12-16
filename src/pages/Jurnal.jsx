import React, { useEffect, useState } from 'react';
import {
  Loader2, Save
} from 'lucide-react';
import { api } from '../api';
import { Alert, Card, Field, Spinner, useToast } from '../ui';
import MultiStudentPicker from '../components/MultiStudentPicker';
import { JenisField, KategoriField, LokasiField, PhotoField } from '../components/FormParts';

const jamNow = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const todayISO = () => {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/* =====================================================================
   BUKU PENGHUBUNG DIGITAL (jurnal harian)
   Wali kelas BOLEH mencatat siswa kelas lain di sini (temuan harian lintas kelas).
   Riwayat jurnal ditampilkan di Dashboard (tidak dicampur pada form input).
   ===================================================================== */
export default function Jurnal({ ctx }) {
  const { can, refreshKey, toast, boot } = ctx;
  const [kategori, setKategori] = useState([]);
  const [lokasi, setLokasi] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    siswa_ids: [], jenis: 'pelanggaran', kategori_ids: [], lokasi: '', jam: jamNow(),
    keterangan: '', tanggal: todayISO(), bukti_url: ''
  });
  const [hasil, setHasil] = useState(null);

  const cfg = boot.settings.jurnal_config || {};
  const set = patch => setForm(f => ({ ...f, ...patch }));

  useEffect(() => {
    api('/api/form-master')
      .then(m => {
        setKategori(m.kategori || []);
        setLokasi(m.lokasi || []);
      })
      .catch(e => toast.err(e.message))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  async function simpan(e) {
    e.preventDefault();
    if (!form.siswa_ids.length) return toast.err('Pilih minimal satu siswa terlebih dahulu.');
    if (!form.kategori_ids.length) return toast.err('Pilih minimal satu kategori poin.');
    setSaving(true);
    try {
      const r = await api('/api/jurnal/save', {
        method: 'POST',
        body: {
          ...form,
          siswa_id: form.siswa_ids[0] || '',
          siswa_ids: form.siswa_ids,
          kategori_id: form.kategori_ids[0] || '',
          kategori_ids: form.kategori_ids,
          tanggal: todayISO(),
          jam: jamNow()
        }
      });
      setHasil(r);
      toast.ok(`Temuan tercatat untuk ${r.jumlah} siswa · ${r.jumlah_kategori} kategori · total ${r.poin} poin.`);
      set({ siswa_ids: [], kategori_ids: [], keterangan: '', jam: jamNow(), bukti_url: '' });
    } catch (e2) { toast.err(e2.message); }
    finally { setSaving(false); }
  }

  if (loading) return <Spinner label="Menyiapkan buku penghubung…" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-extrabold text-slate-800">Buku Penghubung Digital</h2>
        </div>
      </div>

      {hasil ? (
        <Alert tone="ok" title={`${hasil.jumlah} siswa tercatat · ${hasil.jumlah_kategori || 1} kategori · total ${hasil.poin} poin`}>
          {hasil.sanksi ? `Rekomendasi sanksi siswa terakhir: ${hasil.sanksi.label} (akumulasi poin pelanggaran).` : 'Belum ada rekomendasi sanksi — pertahankan kedisiplinan siswa.'}
        </Alert>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[520px_1fr]">
        <Card title="Catat Temuan Cepat" subtitle="Bisa untuk beberapa siswa sekaligus" className="h-fit">
          {can('jurnal', 'write') ? (
            <form onSubmit={simpan} className="space-y-3" data-form="jurnal">
              <MultiStudentPicker label="Nama Siswa" required value={form.siswa_ids} all
                onChange={ids => set({ siswa_ids: ids })}
                hint="Semua siswa (lintas kelas) dapat dicatat di buku penghubung." />

              <LokasiField label="Lokasi Temuan" list={lokasi} value={form.lokasi}
                onChange={v => set({ lokasi: v })} required={!!cfg.wajib_lokasi}
                hint="Pilih “Lainnya” untuk menulis lokasi sendiri." />

              <JenisField value={form.jenis} onChange={v => set({ jenis: v })} />

              <KategoriField kategori={kategori} jenis={form.jenis} value={form.kategori_ids}
                onChange={v => set({ kategori_ids: v })} required
                hint="Boleh memilih beberapa kategori sekaligus — total poin dijumlahkan otomatis." />

              <Field label="Keterangan / Kronologi" hint={cfg.wajib_keterangan ? 'Wajib diisi sesuai pengaturan sekolah.' : 'Opsional — boleh dikosongkan.'}>
                <textarea className="input" value={form.keterangan} data-field="keterangan"
                  required={!!cfg.wajib_keterangan}
                  placeholder="Contoh: siswa datang pukul 07.20 tanpa dasi saat gerbang ditutup (opsional)"
                  onChange={e => set({ keterangan: e.target.value })} />
              </Field>

              <PhotoField value={form.bukti_url} onChange={url => set({ bukti_url: url })} settings={boot.settings} />

              <button type="submit" className="btn-primary w-full py-2.5" disabled={saving} data-save="jurnal">
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Simpan &amp; Teruskan ke Poin Siswa
              </button>
            </form>
          ) : (
            <Alert tone="info" title="Mode baca saja">Role Anda belum diberi izin mencatat pada buku penghubung.</Alert>
          )}
        </Card>

      </div>
    </div>
  );
}
