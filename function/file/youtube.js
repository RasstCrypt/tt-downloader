const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

function potArgs() {
    return process.env.POT_BASE_URL
        ? ['--extractor-args', `youtubepot-bgutilhttp:base_url=${process.env.POT_BASE_URL}`]
        : [];
}

function cookieArgs() {
    const p = process.env.YOUTUBE_COOKIES || path.join(__dirname, '..', '..', 'cookies.txt');
    return fs.existsSync(p) ? ['--cookies', p] : [];
}
const { promisify } = require('util');
const execFileAsync = promisify(execFile);

class YouTubeDownloader {
    constructor(url) {
        this.url = url;
    }

    async download() {
        try {
            const { stdout } = await execFileAsync('yt-dlp', [
                '--no-warnings', '--no-playlist', '--js-runtimes', 'node', ...potArgs(), ...cookieArgs(), '-j', this.url
            ], { maxBuffer: 1024 * 1024 * 20, timeout: 60000 });
            const data = JSON.parse(stdout);
            const safeTitle = (data.title || 'youtube')
                .replace(/[^a-z0-9]/gi, '_').replace(/_+/g, '_')
                .replace(/^_|_$/g, '').toLowerCase().slice(0, 60) || 'youtube';

            const audioFormats = (data.formats || [])
                .filter(f => f.acodec && f.acodec !== 'none' && (!f.vcodec || f.vcodec === 'none') && f.ext === 'm4a')
                .sort((a, b) => (b.abr || 0) - (a.abr || 0));
            const audioId = audioFormats[0] ? audioFormats[0].format_id : null;

            const byTier = {};
            for (const f of data.formats || []) {
                if (!(f.vcodec || '').startsWith('avc1') || !f.width || !f.height) continue;
                const tier = Math.min(f.width, f.height);
                if (tier > 1080) continue;
                const size = f.filesize || f.filesize_approx || 0;
                if (!byTier[tier] || size > (byTier[tier].filesize || byTier[tier].filesize_approx || 0)) {
                    byTier[tier] = f;
                }
            }
            const tiers = Object.keys(byTier).map(Number).sort((a, b) => b - a)
                .filter(t => [1080, 720, 480, 360, 240, 144].includes(t));

            const downloads = tiers.map(t => ({
                type: 'video',
                quality: t + 'p',
                format: audioId ? `${byTier[t].format_id}+${audioId}` : byTier[t].format_id,
                url: this.url,
                thumbnail: data.thumbnail,
                filename: `${safeTitle}_${t}p.mp4`
            }));
            downloads.push({
                type: 'audio',
                quality: 'MP3',
                format: 'mp3',
                url: this.url,
                filename: `${safeTitle}.mp3`
            });

            return {
                platform: 'youtube',
                title: data.title,
                thumbnail: data.thumbnail,
                author: {
                    name: data.uploader || data.channel || '',
                    username: data.uploader_id || '',
                    avatarUrl: ''
                },
                stats: {
                    plays: data.view_count || 0,
                    likes: data.like_count || 0,
                    comments: data.comment_count || 0
                },
                downloads
            };
        } catch (error) {
            const raw = (error.stderr || error.message || '').toString();
            const msg = raw.split('\n').filter(Boolean).pop();
            console.error('YouTube Download Error:', msg);
            if (/unavailable|Private video|removed/i.test(raw)) {
                throw new Error('Video YouTube tidak tersedia. Mungkin sudah dihapus, di-private, atau link-nya salah.');
            }
            if (/Sign in to confirm|not a bot/i.test(raw)) {
                throw new Error('YouTube lagi nge-flag server ini sebagai bot. Coba lagi nanti.');
            }
            if (/age/i.test(raw)) {
                throw new Error('Video ini dibatasi umur, nggak bisa diunduh tanpa login.');
            }
            throw new Error('Gagal mengunduh dari YouTube: ' + msg);
        }
    }
}

module.exports = YouTubeDownloader;
