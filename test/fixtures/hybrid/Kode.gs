// Contoh jawaban AI untuk metode "lengkap": antrean sederhana.
var TABEL_SUPABASE = [
  { "tabel": "Antrean", "kunci": "id", "kolom": { "id": "text", "nama": "text", "hp": "text", "status": "text", "dibuat": "datetime" }, "indeks": ["status"] },
  { "tabel": "Layanan", "kunci": "id", "kolom": { "id": "text", "nama": "text", "harga": "number" } }
];
function doGet() { return ContentService.createTextOutput('Server aktif'); }
function setupDatabase() {
  if (!sbHitung_('Layanan')) sbTambah_('Layanan', [{ id: 'L1', nama: 'Cukur', harga: 25000 }]);
}
function apiRequest(aksi, data, token) {
  if (aksi === 'layanan.list') return { ok: true, data: sbBaca_('Layanan') };
  if (aksi === 'auth.login') return { ok: data.pin === '1234', token: 'T' };
  if (token !== 'T') return { ok: false, message: 'Silakan login.' };
  if (aksi === 'antrean.list') return { ok: true, data: sbBaca_('Antrean', { saring: [['status', 'sama', 'tunggu']] }).map(function (b) { b.dibuat = b.dibuat.toISOString(); return b; }) };
  if (aksi === 'antrean.ambil') {
    sbTambah_('Antrean', [{ id: Utilities.getUuid(), nama: data.nama, hp: data.hp, status: 'tunggu', dibuat: new Date() }]);
    return { ok: true };
  }
  return { ok: false, message: 'Aksi tidak dikenal.' };
}
