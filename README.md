<div align="center">

rast-tt
Paste link. Klik download. Beres.

Self-hosted downloader buat TikTok, YouTube, Instagram, dan teman-temannya.
Satu container Docker, nggak perlu daftar API key ke mana-mana.

[Docker](#quick-start)
[Node.js](#jalan-tanpa-docker)
[yt-dlp](https://github.com/yt-dlp/yt-dlp)
[License](#license)

</div>

Platform yang jalan
Platform	Yang bisa diambil	Catatan
TikTok	Video, slideshow foto + audio	Tombol utama otomatis convert HEVC ke H.264 biar bisa diputar di mana aja. File HEVC aslinya tetap dikasih sebagai tombol kedua
YouTube / Shorts	1080p / 720p / 480p / 360p + MP3	Butuh cookies, baca bagian YouTube
Instagram	Reels, video post	Ada preview thumbnail
Facebook	Video publik	
X / Twitter	Video publik	
SoundCloud	MP3 192 kbps beneran	Bukan rename ekstensi doang
CapCut	Link template	Short link capcut.com/t/... sering mental ke halaman promo, bakal error apa adanya
Xiaohongshu / RedNote	Video, post foto	
Sisanya	Apa pun yang dikenal yt-dlp	Link nggak dikenal dilempar ke generic extractor. Kalau situsnya butuh login, error-nya jelas, bukan diam
Belum jalan: Threads. Udah dicoba tiga jalur, semuanya buntu untuk sekarang.

Quick start
Butuh Docker + plugin Compose. Udah, itu aja.

git clone https://github.com/RasstCrypt/tt-downloader.git
cd tt-downloader
docker compose up --build -d
Buka http://localhost:3921

Yang naik dua container:

Container	Isinya
rast-tt	App-nya, port 3921
bgutil-provider	PO token provider, syarat dari YouTube
YouTube butuh cookies
Ini bagian yang paling sering bikin orang bingung, jadi diterangin terang-terangan.

YouTube ngeblokir IP datacenter. Tanpa cookies kamu bakal kena "Sign in to confirm you're not a bot". Udah pakai cookies pun format videonya tetap disembunyiin kalau nggak ada solver tantangan JavaScript-nya (yt-dlp-ejs, udah termasuk di image Docker).

Caranya:

Bikin akun Google throwaway. Jangan pakai akun utama, akunnya bisa kena flag atau suspend.
Login ke youtube.com pakai akun itu, tonton satu video.
Export cookies pakai extension Get cookies.txt LOCALLY, format Netscape.
Simpan sebagai cookies.txt di root project, sejajar sama docker-compose.yml.
Jalanin lagi: docker compose up -d
[!WARNING]
cookies.txt itu setara password. File ini di-mount ke container, nggak pernah masuk ke image, dan udah ada di .gitignore + .dockerignore. Biarin begitu. Jangan commit, jangan share.

Cookies ada umurnya. Kalau suatu hari tombol kualitas YouTube hilang, export ulang cookies baru terus restart container. Nggak perlu rebuild.

Platform selain YouTube jalan tanpa cookies sama sekali.

Konfigurasi
Diatur lewat environment variable di docker-compose.yml:

Variable	Default	Buat apa
PORT	3921	Port app
POT_BASE_URL	localhost:4416	Alamat bgutil PO token provider
YOUTUBE_COOKIES	./cookies.txt	Path file cookies
Jalan tanpa Docker
Bisa, tapi siap-siap ribet. Butuh Node.js 22, ffmpeg, Python 3, terus:

pip install -U --pre "yt-dlp[default]" yt-dlp-ejs bgutil-ytdlp-pot-provider
npm install
npm start
Plus bgutil provider jalan di port 4416 buat YouTube:

docker run --name bgutil-provider -d -p 4416:4416 brainicism/bgutil-ytdlp-pot-provider
Serius, pakai Docker aja. Setup manual ini gampang pecah dengan cara yang kreatif.

Kalau tiba-tiba error
YouTube rajin ganti aturan. Kalau download mulai gagal, jangan panik, rebuild dulu. Itu narik yt-dlp nightly terbaru:

git pull
docker compose up --build -d
docker image prune -f
Masih gagal juga? Cek urutan ini: cookies masih segar nggak, container bgutil-provider masih Up nggak (docker compose ps), baru lihat log (docker compose logs -f app).

Cara kerjanya
flowchart LR
    A[Paste link] --> B{Platform apa?}
    B -->|dikenal| C[Extractor khusus]
    B -->|nggak dikenal| D[Generic yt-dlp]
    C --> E[Tombol download]
    D --> E
    E --> F[Proxy / convert ffmpeg]
    F --> G[File ke browser]
function/downloader.js ngarahin URL ke extractor per platform di function/file/, atau ke fallback generic.
server.js ngelayanin UI, nge-proxy download, convert HEVC ke H.264 pakai ffmpeg, dan nge-proxy thumbnail buat CDN yang ngeblokir hotlink (Instagram, Facebook, dan kawan-kawan).
File temporary dibersihin otomatis setelah 1 jam.
Log container dibatasi 30 MB biar disk kecil tetap napas.
License
Apache-2.0. Pakai buat download konten yang memang hak kamu. Urusan copyright kontennya tanggung jawab masing-masing.



## Quick Deploy

### 1. Vercel Deployment (Easiest)
1. Click the "Deploy" button

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FRasstCrypt%2Ftt-downloader)

2. Login/Register to Vercel if needed
3. Wait for automatic deployment
4. Your app is ready to use!

## Notes on Vercel Deployment
When using Vercel deployment, please note that there are limitations: maximum file size of 45MB, execution timeout of 10 seconds (free plan), and no persistent storage. For larger files or longer processing times, consider using local deployment instead.

### 2. Local Installation (Recommend)

#### Prerequisites
- Node.js installed on your server

#### Steps
1. **Clone the repository:**  
   ```sh
   git clone https://github.com/RasstCrypt/tt-downloader
   
   ```
2. **Install dependencies:**  
   ```sh
   npm install
   ```
3. **Start the server:**  
   ```sh
   npm start
   ```
4. **Access the web:**  
   Open your browser and go to:  
   ```
   http://localhost:<PORT>
   ```

## Development
```sh
# Install dependencies
npm install

# Run in development mode
npm run dev

# Run in production mode
npm start
```


## Tech Stack
- Node.js
- Express
- Vercel Serverless Functions (for Vercel deployment)

## License
This project is licensed under the **Apache 2.0 License**.
