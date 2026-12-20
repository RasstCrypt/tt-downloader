const axios = require('axios');
const cheerio = require('cheerio');
const vm = require('vm');

class XiaohongshuDownloader {
    constructor(url) {
        this.url = url;
    }

    fixUrl(url) {
        if (!url) return url;
        return url.startsWith('http://') ? 'https://' + url.slice(7) : url;
    }

    parseInitialState(scriptContent) {
        // __INITIAL_STATE__ bukan JSON murni, isinya JS literal:
        // ada undefined, new Set([]), dll. JSON.parse pasti gagal.
        // Evaluasi di sandbox kosong, tanpa require/process.
        const sandbox = { window: {} };
        vm.createContext(sandbox);
        vm.runInContext(scriptContent, sandbox, { timeout: 2000 });
        return sandbox.window.__INITIAL_STATE__;
    }

    async download() {
        try {
            const headers = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.5',
                'Referer': 'https://www.xiaohongshu.com/',
                'Cookie': 'webId=auto;'
            };

            const response = await axios.get(this.url, {
                headers,
                timeout: 20000,
                maxRedirects: 5
            });
            const html = typeof response.data === 'string' ? response.data : '';
            const $ = cheerio.load(html);

            let scriptContent = '';
            $('script').each((i, elem) => {
                const content = $(elem).html();
                if (content && content.includes('window.__INITIAL_STATE__')) {
                    scriptContent = content;
                }
            });

            if (!scriptContent) {
                throw new Error('Tidak dapat menemukan data konten');
            }

            const data = this.parseInitialState(scriptContent);
            const noteState = data && data.note;
            const id = noteState && noteState.currentNoteId;
            const detail = id && noteState.noteDetailMap && noteState.noteDetailMap[id];
            const meta = detail && detail.note;

            if (!meta) {
                throw new Error('Data note kosong, kemungkinan link butuh xsec_token dari tombol Share atau kena login wall');
            }

            const downloads = [];
            const stream = meta.video && meta.video.media && meta.video.media.stream;
            const h264 = stream && (stream.h264 || stream.H264);
            if (h264 && h264.length && h264[0].masterUrl) {
                downloads.push({
                    type: 'video',
                    url: this.fixUrl(h264[0].masterUrl),
                    filename: `xiaohongshu_video_${id}.mp4`
                });
            }
            if (Array.isArray(meta.imageList)) {
                meta.imageList.forEach((img, index) => {
                    const imgUrl = img.urlDefault || img.urlPre || img.url;
                    if (imgUrl) {
                        downloads.push({
                            type: 'image',
                            url: this.fixUrl(imgUrl),
                            filename: `xiaohongshu_image_${id}_${index + 1}.jpg`
                        });
                    }
                });
            }

            if (downloads.length === 0) {
                throw new Error('Tidak ada media yang dapat diunduh');
            }

            return {
                platform: 'xiaohongshu',
                title: meta.title || meta.desc || '',
                author: meta.user ? {
                    name: meta.user.nickname || '',
                    username: meta.user.userId || '',
                    avatarUrl: meta.user.avatar || ''
                } : undefined,
                downloads
            };
        } catch (error) {
            console.error('Xiaohongshu Download Error:', error.message);
            throw new Error('Gagal mengunduh dari Xiaohongshu: ' + error.message);
        }
    }
}

module.exports = XiaohongshuDownloader;
