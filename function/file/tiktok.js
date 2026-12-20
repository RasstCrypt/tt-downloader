const axios = require('axios');

class TikTokDownloader {
    constructor(url) {
        this.url = url;
        this.scrapers = {
            tikwm: this.tikwm.bind(this),
            ttdownloader: this.ttdownloader.bind(this),
            tikdown: this.tikdown.bind(this),
            ssstik: this.ssstik.bind(this),
            musicaldown: this.musicaldown.bind(this)
        };
    }

    async download() {
        for (const scraper of Object.values(this.scrapers)) {
            try {
                const result = await scraper();
                if (result) return result;
            } catch (error) {
                console.error(`Scraper error (${scraper.name}):`, error.message);
                continue;
            }
        }
        throw new Error('Semua metode scraping gagal');
    }

    absolute(url) {
        if (!url) return null;
        return url.startsWith('http') ? url : 'https://www.tikwm.com' + url;
    }

    async tikwm() {
        try {
            const response = await axios.post('https://www.tikwm.com/api/', {
                url: this.url,
                count: 12,
                cursor: 0,
                web: 1,
                hd: 1
            }, { timeout: 20000 });

            if (response.data.code !== 0) return null;
            const data = response.data.data;
            const username = data.author.unique_id;

            const getOriginalUrl = async (url) => {
                if (!url) return null;
                try {
                    const headResponse = await axios.head(url, {
                        maxRedirects: 0,
                        timeout: 10000,
                        validateStatus: (status) => status >= 200 && status < 400
                    });
                    return headResponse.headers.location || url;
                } catch (error) {
                    return url;
                }
            };

            let downloads;

            if (Array.isArray(data.images) && data.images.length > 0) {
                // Slideshow foto: tidak ada file video, hdplay isinya cuma audio
                downloads = data.images.map((img, i) => ({
                    type: 'image',
                    url: this.absolute(img),
                    filename: `tiktok_${username}_${i + 1}.jpg`
                }));
                if (data.music) {
                    downloads.push({
                        type: 'audio',
                        url: await getOriginalUrl(this.absolute(data.music)),
                        filename: `tiktok_${username}_audio.mp3`
                    });
                }
            } else {
                const urls = await Promise.all([
                    getOriginalUrl(this.absolute(data.hdplay || data.play)),
                    getOriginalUrl(this.absolute(data.wmplay)),
                    getOriginalUrl(this.absolute(data.music))
                ]);
                downloads = [
                    { type: 'video_hd', url: urls[0], filename: `tiktok_${username}_hd.mp4` },
                    { type: 'video_watermark', url: urls[1], filename: `tiktok_${username}_watermark.mp4` },
                    { type: 'audio', url: urls[2], filename: `tiktok_${username}_audio.mp3` }
                ].filter(item => item.url);
            }

            return {
                platform: 'tiktok',
                title: data.title,
                author: {
                    name: data.author.nickname,
                    username: username,
                    avatarUrl: data.author.avatar
                },
                stats: {
                    plays: data.play_count,
                    likes: data.digg_count,
                    shares: data.share_count,
                    comments: data.comment_count
                },
                thumbnail: data.cover,
                downloads
            };
        } catch (error) {
            throw new Error('TikWM Error: ' + error.message);
        }
    }

    async ttdownloader() { throw new Error('TTDownloader belum diimplementasi'); }
    async tikdown() { throw new Error('TikDown belum diimplementasi'); }
    async ssstik() { throw new Error('SssTik belum diimplementasi'); }
    async musicaldown() { throw new Error('MusicalDown belum diimplementasi'); }
}

module.exports = TikTokDownloader;
