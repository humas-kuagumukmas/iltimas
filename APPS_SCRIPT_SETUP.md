# Backend Apps Script ILTIMAS

`Code.gs` menyediakan backend Google Sheets untuk rekap pernikahan, data kontak/pengaturan, tampilan publik, login Admin, statistik penggunaan anonim, dan foto pegawai yang disimpan di Google Drive. Backend ini ditujukan untuk Spreadsheet milik KUA Gumukmas saja.

## Pemasangan

1. Masuk ke Google sebagai akun pengelola KUA Gumukmas, lalu buat Spreadsheet khusus ILTIMAS.
2. Dari Spreadsheet itu pilih **Extensions → Apps Script**, ganti isi `Code.gs` dengan file [`Code.gs`](Code.gs), lalu simpan.
3. Pilih fungsi `setupIltimas` di editor Apps Script dan tekan **Run**. Berikan izin yang diminta. Fungsi ini membuat tab penyimpanan dan menautkan Spreadsheet ke project; hasilnya tercatat di execution log tanpa menunggu dialog konfirmasi.
4. Pilih fungsi `setAdminPassword`, tekan **Run**, lalu masukkan kata sandi unik minimal 16 karakter melalui dialog. Pastikan dialog pada Spreadsheet dijawab sebelum batas waktu eksekusi. Jangan memakai kata sandi akun Google.
5. Pilih fungsi `setupFotoPegawai` dan tekan **Run**. Berikan izin Google Drive. Fungsi ini membuat folder khusus foto pegawai dengan akses lihat publik; foto diunggah Admin akan dikompres di browser menjadi JPG maksimal 120 KB.
6. Pilih **Deploy → New deployment → Web app**. Atur **Execute as: Me** dan **Who has access: Anyone**, lalu tekan **Deploy** dan salin URL yang berakhiran `/exec`.
7. Ganti nilai `REKAP_URL` pada `index.html` dengan URL `/exec` tersebut. URL lama Wuluhan tidak boleh digunakan. Commit dan push perubahan ILTIMAS agar situs memakai backend Gumukmas.

Akses **Anyone** diperlukan agar pengunjung situs statis dapat membaca informasi publik. Penulisan data, unggah/hapus rekap, dan statistik admin memerlukan sesi yang diterbitkan setelah kata sandi diverifikasi. Sesi berlaku sampai enam jam tidak aktif. Foto pegawai yang diunggah dapat dilihat publik; unggah hanya foto yang disetujui untuk ditampilkan. Jangan membagikan Spreadsheet atau URL deployment dengan akses editor kepada publik.

Untuk backend yang sudah pernah dipasang, salin `Code.gs` versi terbaru ke project Apps Script, jalankan `setupFotoPegawai` sekali untuk memberi izin Drive dan membuat folder, lalu pilih **Deploy → Manage deployments → Edit → New version → Deploy**. URL `/exec` tetap sama.

Script Properties `SPREADSHEET_ID`, `ADMIN_PASSWORD_SALT`, dan `ADMIN_PASSWORD_HASH` dibuat/dikelola oleh fungsi setup. Kata sandi tidak disimpan di source code atau lembar Spreadsheet. Tab `Pemakaian` hanya menyimpan hitungan agregat harian; jangan mengunggah daftar nama, NIK, alamat, atau file mentah pernikahan ke backend ini.

Untuk perubahan kode setelah deployment: pilih **Deploy → Manage deployments → Edit**, pilih **New version**, lalu **Deploy**. URL `/exec` tetap sama.
