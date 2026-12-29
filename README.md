# Split Bill

Halaman web untuk membagi tagihan makan. Foto struknya, isi nama tiap orang, lalu tandai siapa pesan apa. Tidak perlu login.

## Cara hitungnya

- Tiap orang membayar pesanannya sendiri. Pesanan yang dimakan bareng dibagi rata ke orang yang ditandai.
- Pajak, servis, diskon, dan biaya lain dibagi proporsional: yang pesanannya lebih besar menanggung lebih besar.
- Jumlah semua orang selalu sama persis dengan total, sampai rupiah terakhir.
- Pajak dan servis bisa diisi angka (`15.000`) atau persen (`10%`).

## Privasi

Foto dibaca di perangkat yang membukanya dan tidak dikirim ke mana pun. Nama dan pesanan hanya tersimpan di browser itu.

## Isi repo

| File | Gunanya |
| --- | --- |
| `index.html` | Tampilan halaman |
| `app.js` | Kamera, pembaca foto, dan tombol-tombol |
| `hitung.js` | Membaca teks struk dan menghitung pembagian |
| `vendor/` | Pembaca tulisan dari gambar: model [PP-OCRv6 small](https://github.com/PaddlePaddle/PaddleOCR) (Apache 2.0) lewat [ppu-paddle-ocr](https://github.com/PT-Perkasa-Pilar-Utama/ppu-paddle-ocr) 6.12.0 (MIT) dan [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1 (MIT) |

Pembaca struknya sekitar 44 MB dan diunduh sekali di tiap perangkat, saat pertama dipakai.

Pembacaan struk bisa salah, jadi cek harga sebelum menagih teman.
