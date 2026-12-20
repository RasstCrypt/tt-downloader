const axios = require('axios');
const cheerio = require('cheerio');

const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5',
    'Referer': 'https://www.capcut.com/'
};

class CapcutDownloader {
    constructor(url) {
        this.url = url;
    }

    isJunkVideo(url) {
        return !url || /cc_landing|eden-sg|video_en\d*\.mp4/i.test(url);
    }

    extractVideo($, html) {
        const candidates = [
            $('meta[property="og:video"]').attr('content'),
            $('meta[property="og:video:url"]').attr('content'),
            $('video').attr('src'),
            $('video source').attr('src')
        ];
        const found = candidates.find(u => !this.isJunkVideo(u));
        if (found) return found;

        // Cari mp4 di script JSON, utamakan host video CapCut
        const unescaped = html.replace(/\\u002F/g, '/').replace(/\\\//g, '/');
        const matches = unescaped.match(/https?:\/\/[^"'\s\\]+\.mp4[^"'\s\\]*/gi) || [];
        const clean = matches.filter(u => !this.isJunkVideo(u));
        return clean.find(u => /capcutvod|capcut\.com/i.test(u)) || clean[0] || null;
    }

    async fetchPage(url) {
        const response = await axios.get(url, {
            headers: HEADERS,
            timeout: 20000,
            maxRedirects: 5
        });
        return response;
    }

    async download() {
        try {
            if (!this.url.includes('capcut.com')) {
                throw new Error('URL CapCut tidak valid');
            }

            let response = await this.fetchPage(this.url);
            let html = typeof response.data === 'string' ? response.data : '';
            let $ = cheerio.load(html);
            let videoUrl = this.extractVideo($, html);

            if (!videoUrl) {
                // Link pendek /t/... sering nyangkut di landing.
                // Cari template id di halaman, lalu buka halaman template-nya langsung.
                const idMatch = html.match(/template-detail\/(?:[^/"']+\/)?(\d{10,})/)
                    || html.match(/template_id[="':\s]+(\d{10,})/)
                    || this.url.match(/template-detail\/(?:[^/"']+\/)?(\d{10,})/);
                if (idMatch) {
                    response = await this.fetchPage(`https://www.capcut.com/template-detail/${idMatch[1]}`);
                    html = typeof response.data === 'string' ? response.data : '';
                    $ = cheerio.load(html);
                    videoUrl = this.extractVideo($, html);
                }
            }

            if (!videoUrl) {
                throw new Error('Tidak dapat menemukan URL video template. Coba pakai link template-detail dari web CapCut');
            }

            const title = $('meta[property="og:title"]').attr('content')
                || $('title').text().trim()
                || 'CapCut Video';
            let thumbnail = $('meta[property="og:image"]').attr('content') || $('img').attr('src');
            if (thumbnail && thumbnail.startsWith('data:')) thumbnail = null;

            const safeFileName = title
                .replace(/\s*[-|]\s*CapCut.*$/i, '')
                .replace(/[^a-z0-9]/gi, '_')
                .replace(/_+/g, '_')
                .replace(/^_|_$/g, '')
                .toLowerCase() || 'video';

            return {
                platform: 'capcut',
                title,
                thumbnail,
                downloads: [{
                    type: 'video',
                    url: videoUrl,
                    filename: `capcut_${safeFileName}.mp4`
                }]
            };
        } catch (error) {
            console.error('CapCut Download Error:', error.message);
            throw new Error('Gagal mengunduh dari CapCut: ' + error.message);
        }
    }
}

module.exports = CapcutDownloader;
