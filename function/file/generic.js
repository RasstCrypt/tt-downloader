const { execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');
const execFileAsync = promisify(execFile);

function potArgs() {
    return process.env.POT_BASE_URL
        ? ['--extractor-args', `youtubepot-bgutilhttp:base_url=${process.env.POT_BASE_URL}`]
        : [];
}

function cookieArgs() {
    const p = process.env.YOUTUBE_COOKIES || path.join(__dirname, '..', '..', 'cookies.txt');
    return fs.existsSync(p) ? ['--cookies', p] : [];
}

class GenericDownloader {
    constructor(url) {
        this.url = url;
    }

    async download() {
        try {
            const { stdout } = await execFileAsync('yt-dlp', [
                '--no-warnings', '--no-playlist', '--js-runtimes', 'node',
                ...potArgs(), ...cookieArgs(), '-j', this.url
            ], { maxBuffer: 1024 * 1024 * 20, timeout: 60000 });
            const data = JSON.parse(stdout);
            const entry = data.entries && data.entries.length ? data.entries[0] : data;
            const formats = entry.formats || (entry.url ? [entry] : []);
            const safeTitle = (entry.title || 'download')
                .replace(/[^a-z0-9]/gi, '_').replace(/_+/g, '_')
                .replace(/^_|_$/g, '').toLowerCase().slice(0, 60) || 'download';

            const audioFormats = formats
                .filter(f => f.acodec && f.acodec !== 'none' && (!f.vcodec || f.vcodec === 'none'))
                .sort((a, b) => (b.abr || 0) - (a.abr || 0));
            const bestAudio = audioFormats.find(f => f.ext === 'm4a') || audioFormats[0];

            const byTier = {};
            for (const f of formats) {
                if (!f.vcodec || f.vcodec === 'none' || !f.width || !f.height) continue;
                const tier = Math.min(f.width, f.height);
                if (tier > 1080) continue;
                const score = (f.vcodec.startsWith('avc1') ? 1e12 : 0) + (f.filesize || f.filesize_approx || 0);
                if (!byTier[tier] || score > byTier[tier].score) byTier[tier] = { f, score };
            }
            const tiers = Object.keys(byTier).map(Number).sort((a, b) => b - a)
                .filter(t => [1080, 720, 480, 360, 240, 144].includes(t));

            const downloads = tiers.map(t => {
                const f = byTier[t].f;
                const hasAudio = f.acodec && f.acodec !== 'none';
                return {
                    type: 'video',
                    quality: t + 'p',
                    format: hasAudio || !bestAudio ? f.format_id : `${f.format_id}+${bestAudio.format_id}`,
                    url: this.url,
                    thumbnail: entry.thumbnail,
                    filename: `${safeTitle}_${t}p.mp4`
                };
            });

            if (downloads.length === 0 && formats.length) {
                const f = formats[formats.length - 1];
                downloads.push({
                    type: 'video',
                    quality: 'Original',
                    format: f.format_id,
                    url: this.url,
                    thumbnail: entry.thumbnail,
                    filename: `${safeTitle}.mp4`
                });
            }
            if (bestAudio || downloads.length) {
                downloads.push({
                    type: 'audio',
                    quality: 'MP3',
                    format: 'mp3',
                    url: this.url,
                    filename: `${safeTitle}.mp3`
                });
            }
            if (!downloads.length) throw new Error('Tidak ada format yang bisa diunduh dari link ini.');

            return {
                platform: 'generic',
                title: entry.title,
                thumbnail: entry.thumbnail,
                author: {
                    name: entry.uploader || entry.channel || entry.extractor_key || '',
                    username: entry.uploader_id || '',
                    avatarUrl: ''
                },
                stats: {
                    plays: entry.view_count || 0,
                    likes: entry.like_count || 0,
                    comments: entry.comment_count || 0
                },
                downloads
            };
        } catch (error) {
            const raw = (error.stderr || error.message || '').toString();
            const msg = raw.split('\n').filter(Boolean).pop();
            console.error('Generic Download Error:', msg);
            if (/Unsupported URL/i.test(raw)) {
                throw new Error('Link ini belum didukung. Coba platform lain atau cek lagi link-nya.');
            }
            if (/Sign in|login|cookies/i.test(raw)) {
                throw new Error('Situs ini minta login buat download. Belum bisa dari sini.');
            }
            throw new Error(error.message && !error.stderr ? error.message : 'Gagal mengunduh: ' + msg);
        }
    }
}

module.exports = GenericDownloader;
