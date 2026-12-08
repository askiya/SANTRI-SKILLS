// extension/supabase-kit.js — Bahan jalur Supabase: SQL tetap, kode Apps Script, prompt AI, dan pemeriksa hasilnya.
//
// Kunci rahasia Supabase (sb_secret_) ditolak untuk User-Agent mirip browser, termasuk milik Apps Script, dan
// service_role lama dihentikan awal 2027. Karena itu Apps Script memakai publishable key untuk memanggil satu fungsi,
// santri_db, yang memeriksa rahasia acak buatan Apps Script sendiri. Tabelnya tertutup untuk anon dan authenticated.
'use strict';

const SUPABASE_SQL = String.raw`-- Santri Skills: penghubung Apps Script ke Supabase.
-- Aman dijalankan ulang. Tidak menghapus data. Pakai satu proyek Supabase untuk satu aplikasi.
create schema if not exists santri;
revoke all on schema santri from public;

create table if not exists santri.pengaturan (
  id int primary key check (id = 1),
  kunci_hash text,
  resmi boolean not null default false
);
insert into santri.pengaturan (id) values (1) on conflict do nothing;

create table if not exists santri.tabel (
  nama text primary key,
  kunci text not null,
  kolom jsonb not null
);

create or replace function santri.tipe(t text) returns text
language sql immutable set search_path = '' as $fn$
  select case t
    when 'text' then 'text' when 'number' then 'numeric' when 'boolean' then 'boolean'
    when 'datetime' then 'timestamptz' when 'json' then 'jsonb' end
$fn$;

-- Satu perintah dari Apps Script. Nama tabel dan kolom selalu dicocokkan dengan santri.tabel.
create or replace function santri.jalankan(p jsonb) returns jsonb
language plpgsql set search_path = '' as $fn$
declare
  v_aksi text := p->>'aksi';
  v_nama text := p->>'tabel';
  v_t santri.tabel%rowtype;
  v_resmi boolean;
  v_syarat text := 'true';
  v_urut text := '';
  v_isi text;
  v_op text;
  v_tipe text;
  v_hasil jsonb;
  v_jumlah bigint;
  s jsonb;
  k record;
begin
  select x.resmi into v_resmi from santri.pengaturan x where x.id = 1;
  if v_aksi = 'info' then return jsonb_build_object('resmi', v_resmi); end if;
  if v_aksi = 'resmi' then
    update santri.pengaturan set resmi = true where id = 1;
    return 'true'::jsonb;
  end if;

  select * into v_t from santri.tabel x where x.nama = v_nama;

  if v_aksi = 'siapkan' then
    if v_nama is null or octet_length(v_nama) not between 1 and 63 then raise exception 'Nama tabel tidak valid.'; end if;
    if v_t.nama is null and exists (select 1 from pg_catalog.pg_tables x where x.schemaname = 'public' and x.tablename = v_nama) then
      raise exception 'Tabel "%" sudah dipakai aplikasi lain di proyek Supabase ini. Pakai proyek baru.', v_nama;
    end if;
    if v_t.nama is not null and v_t.kunci <> p->>'kunci' then raise exception 'Kolom kunci tabel "%" berubah.', v_nama; end if;
    v_tipe := santri.tipe(p->'kolom'->>(p->>'kunci'));
    if v_tipe is null then raise exception 'Kolom kunci tabel "%" tidak valid.', v_nama; end if;
    execute format('create table if not exists public.%I (_urut bigint generated always as identity, %I %s primary key)', v_nama, p->>'kunci', v_tipe);
    execute format('alter table public.%I enable row level security', v_nama);
    execute format('revoke all on public.%I from public, anon, authenticated', v_nama);
    execute format('create index if not exists %I on public.%I (_urut)', 'sx_' || md5(v_nama || '/_urut'), v_nama);
    for k in select x.key, x.value from jsonb_each_text(p->'kolom') x loop
      if santri.tipe(k.value) is null then raise exception 'Tipe kolom "%" di tabel "%" tidak dikenal.', k.key, v_nama; end if;
      if v_t.kolom ? k.key and v_t.kolom->>k.key <> k.value then
        if v_resmi then raise exception 'Tipe kolom "%" di tabel "%" berubah.', k.key, v_nama; end if;
        execute format('truncate public.%I', v_nama);
        execute format('alter table public.%I alter column %I type %s using null', v_nama, k.key, santri.tipe(k.value));
      end if;
      execute format('alter table public.%I add column if not exists %I %s', v_nama, k.key, santri.tipe(k.value));
    end loop;
    for k in select x.value from jsonb_array_elements_text(coalesce(p->'indeks', '[]')) x loop
      if not (p->'kolom' ? k.value) then raise exception 'Kolom indeks "%" tidak ada di tabel "%".', k.value, v_nama; end if;
      execute format('create index if not exists %I on public.%I (%I)', 'sx_' || md5(v_nama || '/' || k.value), v_nama, k.value);
    end loop;
    insert into santri.tabel (nama, kunci, kolom) values (v_nama, p->>'kunci', p->'kolom')
      on conflict (nama) do update set kolom = santri.tabel.kolom || excluded.kolom;
    return 'true'::jsonb;
  end if;

  if v_t.nama is null then raise exception 'Tabel "%" tidak dikenal.', v_nama; end if;

  if v_aksi = 'kosongkan' then
    if v_resmi then raise exception 'Sudah pindah resmi. Data Supabase tidak boleh dikosongkan.'; end if;
    execute format('truncate public.%I', v_nama);
    return 'true'::jsonb;
  end if;

  if v_aksi = 'tambah' then
    for k in select distinct y.key from jsonb_array_elements(p->'baris') x, jsonb_object_keys(x.value) y(key) loop
      if not (v_t.kolom ? k.key) then raise exception 'Kolom "%" tidak ada di tabel "%".', k.key, v_nama; end if;
    end loop;
    select string_agg(format('%I', x), ', ') into v_isi from jsonb_object_keys(v_t.kolom) x;
    execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1)', v_nama, v_isi, v_isi, v_nama) using p->'baris';
    get diagnostics v_jumlah = row_count;
    return to_jsonb(v_jumlah);
  end if;

  if v_aksi = 'ubah' then
    for k in select x from jsonb_object_keys(p->'isi') x loop
      if not (v_t.kolom ? k.x) then raise exception 'Kolom "%" tidak ada di tabel "%".', k.x, v_nama; end if;
    end loop;
    select string_agg(format('%I = r.%I', x, x), ', ') into v_isi from jsonb_object_keys(p->'isi') x;
    if v_isi is null then return '0'::jsonb; end if;
    execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I, $1) r where t.%I = %L::%s',
      v_nama, v_isi, v_nama, v_t.kunci, p->>'id', santri.tipe(v_t.kolom->>v_t.kunci)) using p->'isi';
    get diagnostics v_jumlah = row_count;
    return to_jsonb(v_jumlah);
  end if;

  if v_aksi = 'hapus' then
    execute format('delete from public.%I where %I in (select x::%s from jsonb_array_elements_text($1) x)',
      v_nama, v_t.kunci, santri.tipe(v_t.kolom->>v_t.kunci)) using p->'id';
    get diagnostics v_jumlah = row_count;
    return to_jsonb(v_jumlah);
  end if;

  -- baca dan hitung: saring = [[kolom, pembanding, nilai], ...]
  for s in select x.value from jsonb_array_elements(coalesce(p->'saring', '[]')) x loop
    v_tipe := santri.tipe(v_t.kolom->>(s->>0));
    if v_tipe is null then raise exception 'Kolom "%" tidak ada di tabel "%".', s->>0, v_nama; end if;
    v_op := case s->>1 when 'sama' then '=' when 'beda' then '<>' when 'lebih' then '>' when 'minimal' then '>='
      when 'kurang' then '<' when 'maksimal' then '<=' when 'mirip' then 'mirip' when 'salah_satu' then 'salah_satu' end;
    if v_op is null then raise exception 'Pembanding "%" tidak dikenal.', s->>1; end if;
    if v_op = 'mirip' then
      v_syarat := v_syarat || format(' and strpos(lower(%I::text), lower(%L)) > 0', s->>0, coalesce(s->>2, ''));
    elsif v_op = 'salah_satu' then
      v_syarat := v_syarat || format(' and %I in (select x::%s from jsonb_array_elements_text(%L::jsonb) x)', s->>0, v_tipe, s->>2);
    elsif s->>2 is null then
      v_syarat := v_syarat || format(case v_op when '=' then ' and %I is null' when '<>' then ' and %I is not null' else ' and false and %I is null' end, s->>0);
    else
      v_syarat := v_syarat || format(case v_op when '<>' then ' and %I is distinct from %L::%s' else ' and %I ' || v_op || ' %L::%s' end, s->>0, s->>2, v_tipe);
    end if;
  end loop;

  if v_aksi = 'hitung' then
    execute format('select count(*) from public.%I where %s', v_nama, v_syarat) into v_jumlah;
    return to_jsonb(v_jumlah);
  end if;

  if v_aksi = 'baca' then
    for s in select x.value from jsonb_array_elements(coalesce(p->'urut', '[]')) x loop
      if not (v_t.kolom ? (s->>0)) then raise exception 'Kolom "%" tidak ada di tabel "%".', s->>0, v_nama; end if;
      v_urut := v_urut || format('%I %s, ', s->>0, case when s->>1 = 'turun' then 'desc nulls last' else 'asc nulls first' end);
    end loop;
    execute format('select coalesce(jsonb_agg(to_jsonb(b) - ''_urut''), ''[]'') from (select * from public.%I where %s order by %s_urut limit %s offset %s) b',
      v_nama, v_syarat, v_urut, least(coalesce((p->>'batas')::int, 5000), 5000), coalesce((p->>'lewati')::int, 0)) into v_hasil;
    return v_hasil;
  end if;

  raise exception 'Perintah "%" tidak dikenal.', v_aksi;
end
$fn$;

-- Kunci pertama yang datang menjadi pemilik. Setelah itu kunci lain selalu ditolak.
create or replace function public.santri_klaim(kunci text) returns boolean
language plpgsql security definer set search_path = '' as $fn$
declare v_hash text := encode(sha256(convert_to(santri_klaim.kunci, 'UTF8')), 'hex');
begin
  if coalesce(length(santri_klaim.kunci), 0) < 40 then return false; end if;
  update santri.pengaturan set kunci_hash = v_hash where id = 1 and kunci_hash is null;
  return exists (select 1 from santri.pengaturan x where x.id = 1 and x.kunci_hash = v_hash);
end
$fn$;

-- Semua perintah dalam satu panggilan berhasil bersama atau batal bersama.
create or replace function public.santri_db(kunci text, perintah jsonb) returns jsonb
language plpgsql security definer set search_path = '' set statement_timeout = '60s' as $fn$
declare
  v_hasil jsonb := '[]';
  p jsonb;
begin
  if not exists (select 1 from santri.pengaturan x where x.id = 1
    and x.kunci_hash = encode(sha256(convert_to(santri_db.kunci, 'UTF8')), 'hex')) then
    raise exception 'KUNCI_SALAH' using errcode = '28000';
  end if;
  for p in select x.value from jsonb_array_elements(perintah) x loop
    v_hasil := v_hasil || jsonb_build_array(santri.jalankan(p));
  end loop;
  return v_hasil;
end
$fn$;

revoke all on all tables in schema santri from public, anon, authenticated;
revoke all on all functions in schema santri from public, anon, authenticated;
revoke all on function public.santri_klaim(text) from public, anon, authenticated;
revoke all on function public.santri_db(text, jsonb) from public, anon, authenticated;
grant execute on function public.santri_klaim(text) to anon;
grant execute on function public.santri_db(text, jsonb) to anon;
notify pgrst, 'reload schema';
`;

// Bagian Apps Script yang sama untuk semua aplikasi. TABEL_SUPABASE datang dari Database.gs buatan AI.
const SUPABASE_RUNTIME = String.raw`
// Alat bantu Supabase dari Santri Skills. Jangan diubah.
function sbAlamat_(fungsi, isi) {
  var res = UrlFetchApp.fetch(SB_ATUR.url + '/rest/v1/rpc/' + fungsi, {
    method: 'post', contentType: 'application/json', headers: { apikey: SB_ATUR.kunciPublik },
    payload: JSON.stringify(isi), muteHttpExceptions: true
  });
  var kode = res.getResponseCode();
  var teks = res.getContentText();
  if (kode >= 200 && kode < 300) return teks ? JSON.parse(teks) : null;
  var pesan = teks;
  try { pesan = JSON.parse(teks).message || teks; } catch (err) { /* bukan JSON */ }
  if (kode === 404) pesan = 'SQL dari Santri Skills belum dijalankan di Supabase.';
  else if (String(pesan).indexOf('KUNCI_SALAH') >= 0) pesan = 'Rahasia penghubung tidak cocok. Jalankan lagi siapkanAplikasi (atau pindahkanData).';
  else if (kode === 401) pesan = 'Publishable key Supabase salah.';
  else if (kode >= 500) pesan = 'Supabase sedang tidak bisa dihubungi. Cek apakah proyeknya di-pause.';
  throw new Error('Supabase: ' + String(pesan).slice(0, 300));
}

function sbPanggil_(perintah) {
  var kunci = PropertiesService.getScriptProperties().getProperty('SANTRI_DB_KUNCI');
  if (!kunci) throw new Error('Supabase belum tersambung. Jalankan siapkanAplikasi (atau pindahkanData) dulu.');
  return sbAlamat_('santri_db', { kunci: kunci, perintah: perintah });
}

function sbSambungkan_() {
  var props = PropertiesService.getScriptProperties();
  var kunci = props.getProperty('SANTRI_DB_KUNCI');
  if (!kunci) {
    kunci = [1, 2, 3].map(function () { return Utilities.getUuid(); }).join('').replace(/-/g, '');
    props.setProperty('SANTRI_DB_KUNCI', kunci);
  }
  if (sbAlamat_('santri_klaim', { kunci: kunci }) !== true) {
    throw new Error('Proyek Supabase ini sudah dipakai aplikasi lain. Buat proyek Supabase baru, lalu ulangi dari Santri Skills.');
  }
}

function sbTabel_(nama) {
  for (var i = 0; i < TABEL_SUPABASE.length; i++) if (TABEL_SUPABASE[i].tabel === nama) return TABEL_SUPABASE[i];
  throw new Error('Tabel "' + nama + '" tidak ada di TABEL_SUPABASE.');
}

function sbKeDb_(nilai, tipe, zona) {
  var kosong = nilai === '' || nilai === null || nilai === undefined;
  if (tipe === 'text') {
    if (kosong) return '';
    if (Object.prototype.toString.call(nilai) !== '[object Date]') return String(nilai);
    zona = zona || Session.getScriptTimeZone();
    return Utilities.formatDate(nilai, zona, Utilities.formatDate(nilai, zona, 'HHmmss') === '000000' ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm:ss");
  }
  if (kosong) return null;
  if (tipe === 'number') {
    var angka = Object.prototype.toString.call(nilai) === '[object Date]' ? NaN : Number(nilai);
    if (!isFinite(angka)) throw new Error('"' + nilai + '" bukan angka');
    return angka;
  }
  if (tipe === 'boolean') {
    var b = String(nilai).toLowerCase();
    if (['true', '1', 'ya'].indexOf(b) >= 0) return true;
    if (['false', '0', 'tidak'].indexOf(b) >= 0) return false;
    throw new Error('"' + nilai + '" bukan TRUE/FALSE');
  }
  if (tipe === 'datetime') {
    var tanggal = Object.prototype.toString.call(nilai) === '[object Date]' ? nilai : new Date(nilai);
    if (isNaN(tanggal.getTime())) throw new Error('"' + nilai + '" bukan tanggal');
    return tanggal.toISOString();
  }
  if (typeof nilai !== 'string') return nilai;
  try { return JSON.parse(nilai); } catch (err) { throw new Error('isinya bukan JSON'); }
}

function sbObjek_(tabel, obj) {
  var t = sbTabel_(tabel);
  var out = {};
  Object.keys(obj).forEach(function (kolom) {
    if (kolom.indexOf('__') !== 0 && t.kolom[kolom]) out[kolom] = sbKeDb_(obj[kolom], t.kolom[kolom]);
  });
  return out;
}

function sbDariDb_(t, baris) {
  Object.keys(t.kolom).forEach(function (kolom) {
    var v = baris[kolom];
    if (v === undefined || v === null) baris[kolom] = t.kolom[kolom] === 'text' ? '' : null;
    else if (t.kolom[kolom] === 'datetime') baris[kolom] = new Date(v);
  });
  return baris;
}

function sbSaring_(t, saring) {
  return (saring || []).map(function (s) {
    var tipe = t.kolom[s[0]];
    if (!tipe) throw new Error('Kolom "' + s[0] + '" tidak ada di tabel "' + t.tabel + '".');
    var nilai = s[1] === 'mirip' ? String(s[2]) : s[1] === 'salah_satu' ? s[2].map(function (v) { return sbKeDb_(v, tipe); }) : sbKeDb_(s[2], tipe);
    return [s[0], s[1], nilai];
  });
}

// opsi: { saring: [[kolom, pembanding, nilai]], urut: [[kolom, 'naik' | 'turun']], batas, lewati }
function sbBaca_(tabel, opsi) {
  var t = sbTabel_(tabel);
  var o = opsi || {};
  var saring = sbSaring_(t, o.saring);
  var semua = [];
  var lewati = o.lewati || 0;
  while (true) {
    var minta = o.batas === undefined ? 5000 : Math.min(5000, o.batas - semua.length);
    if (minta <= 0) break;
    var hasil = sbPanggil_([{ aksi: 'baca', tabel: tabel, saring: saring, urut: o.urut || [], batas: minta, lewati: lewati }])[0];
    hasil.forEach(function (b) { semua.push(sbDariDb_(t, b)); });
    lewati += hasil.length;
    if (hasil.length < minta) break;
  }
  return semua;
}

function sbHitung_(tabel, saring) {
  return sbPanggil_([{ aksi: 'hitung', tabel: tabel, saring: sbSaring_(sbTabel_(tabel), saring) }])[0];
}

// Perintah tulis. Gabungkan beberapa dengan sbSekaligus_ supaya berhasil bersama atau batal bersama.
function sbPerintahTambah_(tabel, daftar) {
  return { aksi: 'tambah', tabel: tabel, baris: daftar.map(function (o) { return sbObjek_(tabel, o); }) };
}
function sbPerintahUbah_(tabel, id, isi) {
  var t = sbTabel_(tabel);
  return { aksi: 'ubah', tabel: tabel, id: sbKeDb_(id, t.kolom[t.kunci]), isi: sbObjek_(tabel, isi) };
}
function sbPerintahHapus_(tabel, daftarId) {
  return { aksi: 'hapus', tabel: tabel, id: daftarId };
}
function sbSekaligus_(perintah) { return perintah.length ? sbPanggil_(perintah) : []; }
function sbTambah_(tabel, daftar) { return daftar.length ? sbPanggil_([sbPerintahTambah_(tabel, daftar)])[0] : 0; }
function sbUbah_(tabel, id, isi) { return sbPanggil_([sbPerintahUbah_(tabel, id, isi)])[0]; }
function sbHapus_(tabel, daftarId) { return daftarId.length ? sbPanggil_([sbPerintahHapus_(tabel, daftarId)])[0] : 0; }

// Aplikasi yang memakai Supabase sejak awal: buat tabel, nyalakan penjaga harian. Aman diulang, data tidak dihapus.
function siapkanSupabase_() {
  sbSambungkan_();
  TABEL_SUPABASE.forEach(function (t) { sbPanggil_([{ aksi: 'siapkan', tabel: t.tabel, kunci: t.kunci, kolom: t.kolom, indeks: t.indeks || [] }]); });
  sbPanggil_([{ aksi: 'resmi' }]);
  sbPenjaga_();
}

function sbPenjaga_() {
  try {
    ScriptApp.getProjectTriggers().forEach(function (p) { if (p.getHandlerFunction() === 'jagaSupabase') ScriptApp.deleteTrigger(p); });
    ScriptApp.newTrigger('jagaSupabase').timeBased().everyDays(1).atHour(3).create();
    cadangkanSupabase_();
  } catch (err) { console.warn('Cadangan otomatis belum aktif: ' + err.message); }
}

// Menyalin semua data Google Sheets ke Supabase. Aman diulang. Google Sheets hanya dibaca.
function pindahkanData() { return sbPindah_(false); }

// Salinan terakhir, lalu Supabase menjadi data resmi. Jalankan saat aplikasi sedang tidak dipakai.
function pindahResmi() { return sbPindah_(true); }

function sbBacaSheet_(ss, t, masalah, catatan) {
  var sheet = ss.getSheetByName(t.tabel);
  if (!sheet || sheet.getLastRow() < 1) { catatan.push(t.tabel + ': sheet belum ada, tabel dibuat kosong.'); return []; }
  var isi = sheet.getDataRange().getValues();
  var zona = ss.getSpreadsheetTimeZone();
  var kepala = isi[0].map(function (h) { return String(h).trim(); });
  var posisi = {};
  kepala.forEach(function (h, i) {
    if (!h) return;
    if (posisi[h] !== undefined) masalah.push(t.tabel + ': kolom "' + h + '" ada dua.');
    posisi[h] = i;
    var adaIsi = isi.some(function (r, n) { return n > 0 && r[i] !== ''; });
    if (!t.kolom[h] && adaIsi) masalah.push(t.tabel + ': kolom "' + h + '" berisi data tetapi belum terdaftar di TABEL_SUPABASE.');
  });
  if (posisi[t.kunci] === undefined) { masalah.push(t.tabel + ': kolom kunci "' + t.kunci + '" tidak ditemukan.'); return []; }
  var sudah = {};
  var otomatis = 0;
  var hasil = [];
  for (var r = 1; r < isi.length; r++) {
    if (isi[r].every(function (v) { return v === '' || v === false; })) continue;
    var baris = {};
    Object.keys(t.kolom).forEach(function (kolom) {
      if (posisi[kolom] === undefined) return;
      try { baris[kolom] = sbKeDb_(isi[r][posisi[kolom]], t.kolom[kolom], zona); } catch (err) {
        masalah.push(t.tabel + ' baris ' + (r + 1) + ' kolom "' + kolom + '": ' + err.message + '.');
      }
    });
    if (baris[t.kunci] === '' && t.kolom[t.kunci] === 'text') { baris[t.kunci] = 'AUTO-' + (r + 1); otomatis++; }
    var id = String(baris[t.kunci]);
    if (baris[t.kunci] === null) masalah.push(t.tabel + ' baris ' + (r + 1) + ': ' + t.kunci + ' kosong.');
    else if (sudah['#' + id]) masalah.push(t.tabel + ' baris ' + (r + 1) + ': ' + t.kunci + ' "' + id + '" sudah dipakai baris ' + sudah['#' + id] + '.');
    sudah['#' + id] = r + 1;
    hasil.push(baris);
  }
  if (otomatis) catatan.push(t.tabel + ': ' + otomatis + ' baris tanpa ID diberi ID otomatis.');
  return hasil;
}

function sbPindah_(resmi) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Aplikasi sedang sibuk. Coba lagi sebentar lagi.');
  try {
    sbSambungkan_();
    if (sbPanggil_([{ aksi: 'info' }])[0].resmi) throw new Error('Sudah pindah resmi. Data Supabase tidak boleh ditimpa data Google Sheets yang lama.');
    var ss = SpreadsheetApp.openById(SB_ATUR.spreadsheet);
    var masalah = [];
    var catatan = [];
    // Periksa semuanya dulu. Tidak ada yang ditulis bila masih ada masalah.
    var siap = TABEL_SUPABASE.map(function (t) { return { t: t, baris: sbBacaSheet_(ss, t, masalah, catatan) }; });
    if (masalah.length) {
      throw new Error('BELUM DIPINDAHKAN. Ada ' + masalah.length + ' masalah:\n- ' + masalah.slice(0, 15).join('\n- ') + '\nSalin pesan ini, lalu klik "Ada masalah?" di Santri Skills.');
    }
    catatan.forEach(function (c) { console.log(c); });
    var beda = [];
    siap.forEach(function (s) {
      sbPanggil_([{ aksi: 'siapkan', tabel: s.t.tabel, kunci: s.t.kunci, kolom: s.t.kolom, indeks: s.t.indeks || [] }, { aksi: 'kosongkan', tabel: s.t.tabel }]);
      for (var i = 0; i < s.baris.length; i += 500) sbPanggil_([{ aksi: 'tambah', tabel: s.t.tabel, baris: s.baris.slice(i, i + 500) }]);
      var jumlah = sbHitung_(s.t.tabel);
      console.log(s.t.tabel + ': ' + s.baris.length + ' di Google Sheets, ' + jumlah + ' di Supabase');
      if (jumlah !== s.baris.length) beda.push(s.t.tabel);
    });
    if (beda.length) throw new Error('Jumlah data belum sama di: ' + beda.join(', ') + '. Jalankan sekali lagi.');
    if (!resmi) { console.log('SEMUA DATA COCOK. Kembali ke Santri Skills.'); return; }
    sbPanggil_([{ aksi: 'resmi' }]);
    sbPenjaga_();
    console.log('PINDAH RESMI SELESAI. Kembali ke Santri Skills untuk langkah terakhir.');
  } finally {
    lock.releaseLock();
  }
}

// Setiap hari: menjaga proyek gratis tidak tertidur. Setiap Minggu: cadangan ke Google Drive.
function jagaSupabase() {
  sbPanggil_([{ aksi: 'info' }]);
  // Pengunjung bisa memanggil fungsi tanpa garis bawah, jadi cadangan dibatasi sekali sehari.
  var hari = new Date().toDateString();
  var props = PropertiesService.getScriptProperties();
  if (new Date().getDay() !== 0 || props.getProperty('SANTRI_DB_CADANGAN') === hari) return;
  props.setProperty('SANTRI_DB_CADANGAN', hari);
  cadangkanSupabase_();
}

function cadangkanSupabase_() {
  var props = PropertiesService.getScriptProperties();
  var folder = null;
  try { folder = DriveApp.getFolderById(props.getProperty('SANTRI_DB_FOLDER')); } catch (err) { folder = null; }
  if (!folder) {
    folder = DriveApp.createFolder('Cadangan Supabase');
    props.setProperty('SANTRI_DB_FOLDER', folder.getId());
  }
  var data = {};
  TABEL_SUPABASE.forEach(function (t) { data[t.tabel] = sbBaca_(t.tabel); });
  folder.createFile('supabase-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd-HHmm') + '.json', JSON.stringify(data), 'application/json');
  var berkas = [];
  var it = folder.getFiles();
  while (it.hasNext()) { var f = it.next(); if (/^supabase-[\d-]+\.json$/.test(f.getName())) berkas.push(f); }
  berkas.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
  berkas.slice(8).forEach(function (f) { f.setTrashed(true); });
}
`;

const DATABASE_END = '// SELESAI DATABASE.GS';
const SB_BLOCK_START = '// ===== SUPABASE (Santri Skills) MULAI =====';
const BRIDGE_START = '// ===== JEMBATAN (Santri Skills) MULAI =====';
const SB_BLOCK_END = '// ===== SUPABASE (Santri Skills) SELESAI =====';

/** Menerima alamat dashboard atau alamat proyek; mengembalikan ref proyek atau ''. */
function supabaseRef(raw) {
  const m = /^https:\/\/(?:supabase\.com\/dashboard\/project\/([a-z0-9]{15,30})(?:[/?#]|$)|([a-z0-9]{15,30})\.supabase\.co(?:[/?#]|$))/.exec(String(raw || '').trim());
  return m ? m[1] || m[2] : '';
}

/** '' bila benar, atau pesan untuk member. */
function publishableKeyProblem(raw) {
  const key = String(raw || '').trim();
  if (!key) return 'Tempel dulu Publishable key.';
  if (/^sb_secret_/.test(key) || /^eyJ/.test(key)) return 'Itu bukan Publishable key. Jangan tempel kunci rahasia di sini.';
  return /^sb_publishable_[\w-]{10,}$/.test(key) ? '' : 'Publishable key diawali sb_publishable_.';
}

const stripComments = (code) => String(code || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'`\\])\/\/.*$/gm, '$1');
const topNames = (code, kinds) => [...stripComments(code).matchAll(new RegExp(`^(?:${kinds})\\s+([A-Za-z_$][\\w$]*)`, 'gm'))].map(m => m[1]);

function stripSupabaseBlock(kode) {
  const text = String(kode || '');
  const at = [SB_BLOCK_START, BRIDGE_START].map(m => text.indexOf(m)).filter(i => i >= 0);
  return (at.length ? text.slice(0, Math.min(...at)) : text).trimEnd();
}

/** Memeriksa Database.gs buatan AI sebelum digabung. Tidak ada kode yang dijalankan di ekstensi. */
function checkDatabaseGs(database, kode) {
  const text = String(database || '').trim();
  const code = stripComments(text);
  const base = stripSupabaseBlock(kode);
  const problems = [];
  const fns = topNames(text, 'function');
  const baseFns = new Set(topNames(base, 'function'));
  const baseVars = new Set(topNames(base, 'var|let|const|class'));
  const runtime = new Set(topNames(SUPABASE_RUNTIME, 'function'));
  if (!text) return { ok: false, problems: ['Database.gs belum dimasukkan.'], replaced: [], tables: 0 };
  if (!text.includes(DATABASE_END)) problems.push('Kodenya terpotong: baris penutup belum ada.');
  if (!/^var\s+TABEL_SUPABASE\s*=/m.test(code)) problems.push('Daftar TABEL_SUPABASE belum ada.');
  if (/sb_secret_\w|eyJ[\w-]{20,}\./.test(text)) problems.push('Ada kunci rahasia di dalam kode.');
  if (/\bSpreadsheetApp\b/.test(code)) problems.push('Masih memakai SpreadsheetApp, jadi datanya belum pindah.');
  const banned = fns.filter(f => runtime.has(f) || ['doGet', 'doPost', 'setupDatabase'].includes(f));
  if (banned.length) problems.push(`Fungsi ini tidak boleh ditulis ulang: ${banned.join(', ')}.`);
  const clash = [...fns.filter(f => baseVars.has(f)), ...topNames(text, 'var|let|const|class').filter(v => baseVars.has(v) || baseFns.has(v))];
  if (clash.length) problems.push(`Nama ini bentrok dengan Kode.gs: ${[...new Set(clash)].join(', ')}.`);
  const replaced = fns.filter(f => baseFns.has(f));
  if (!replaced.length) problems.push('Belum ada fungsi Kode.gs yang digantikan.');
  return { ok: !problems.length, problems, replaced, tables: (code.match(/["']?tabel["']?\s*:/g) || []).length };
}

/** Satu Kode.gs siap tempel. Deklarasi fungsi terakhir yang dipakai, jadi kode lama tidak perlu dihapus. */
function mergeSupabase(kode, database, { ref, key, spreadsheetId }) {
  const atur = JSON.stringify({ url: `https://${ref}.supabase.co`, kunciPublik: String(key).trim(), spreadsheet: spreadsheetId });
  return [stripSupabaseBlock(kode), '', SB_BLOCK_START, String(database).trim(), '', `var SB_ATUR = ${atur};`, SUPABASE_RUNTIME.trim(), SB_BLOCK_END, ''].join('\n');
}

const SB_TABLE_SPEC = `var TABEL_SUPABASE = [
  { "tabel": "Products", "kunci": "productId", "kolom": { "productId": "text", "stock": "number", "createdAt": "datetime" }, "indeks": ["createdAt"] }
];
Tipe yang boleh: text, number, boolean, datetime, json. Semua kolom harus terdaftar. Kolom ID, nomor HP, barcode, PIN, hash, dan tanggal berbentuk teks memakai text. "kunci" adalah kolom unik tiap baris.`;

const SB_TOOLS = `sbBaca_(tabel, { saring: [[kolom, pembanding, nilai]], urut: [[kolom, 'naik' atau 'turun']], batas, lewati }) -> array objek, urutan bawaan = urutan masuk
sbHitung_(tabel, saring) -> angka
sbTambah_(tabel, [objek]); sbUbah_(tabel, id, { kolom: nilai }); sbHapus_(tabel, [id])
sbSekaligus_([sbPerintahTambah_(tabel, [objek]), sbPerintahUbah_(tabel, id, isi), sbPerintahHapus_(tabel, [id])]) -> berhasil bersama atau batal bersama
Pembanding: sama, beda, lebih, minimal, kurang, maksimal, mirip, salah_satu.
Nilai datetime dibaca sebagai Date. Kolom kosong dibaca '' untuk text dan null untuk tipe lain.`;

function databasePrompt({ call = '', name = '' } = {}) {
  return [
    call,
    `Aplikasi Google Apps Script "${name || 'saya'}" akan memindahkan datanya dari Google Sheets ke Supabase. Kode.gs terlampir. Pakai MODE SATU FILE: tulis tepat satu file bernama Database.gs. Jangan menulis ulang Kode.gs, jangan membuat SQL, dan jangan meminta kunci apa pun.`,
    `ISI DATABASE.GS
1. Daftar semua sheet yang menyimpan data, nama tabel dan kolom persis sama dengan header sheet:
${SB_TABLE_SPEC}
2. Fungsi pengganti dengan nama dan parameter PERSIS sama seperti di Kode.gs (pakai "function nama() {}"), untuk:
   - semua fungsi dasar yang membaca atau menulis baris data di sheet;
   - fungsi daftar, laporan, riwayat, dan cek sesi yang membaca seluruh tabel besar, supaya penyaringan terjadi di database.
   Hasil dan pesan errornya harus sama seperti fungsi lama.
3. Baris terakhir persis: ${DATABASE_END}`,
    `ALAT YANG SUDAH TERSEDIA (jangan ditulis ulang)
${SB_TOOLS}`,
    `ATURAN
- Jangan memakai SpreadsheetApp dan jangan menulis ulang doGet, doPost, atau setupDatabase. Fungsi yang mengurus struktur sheet dibiarkan.
- Pertahankan bentuk objek yang dipakai kode lain (misalnya table.rows, table.map, row.__row), LockService, hak akses, dan validasi.
- Simpan teks apa adanya, tanpa awalan ' untuk anti-formula.
- Variabel baru harus memakai var dengan nama yang belum ada di Kode.gs.
- Jangan memotong kode. Kalau tidak muat, berhenti di akhir sebuah fungsi dan tunggu saya mengetik "lanjut".`,
    'Tulis Database.gs sebagai file yang bisa diunduh, atau satu blok kode utuh.',
  ].filter(Boolean).join('\n\n');
}

function databaseFixPrompt(problems) {
  return `Database.gs tadi belum bisa dipakai:\n- ${problems.join('\n- ')}\n\nPerbaiki, lalu kirim ulang Database.gs utuh dalam satu file. Baris terakhir harus persis: ${DATABASE_END}`;
}

if (typeof module !== 'undefined') {
  module.exports = { SB_TABLE_SPEC, SB_TOOLS, BRIDGE_START, topNames, stripComments, SUPABASE_SQL, SUPABASE_RUNTIME, DATABASE_END, supabaseRef, publishableKeyProblem, stripSupabaseBlock, checkDatabaseGs, mergeSupabase, databasePrompt, databaseFixPrompt };
}
