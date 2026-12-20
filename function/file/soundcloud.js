const scdl = require('soundcloud-downloader').default;
const { spawn } = require('child_process');

class SoundCloudDownloader {
    constructor(url) {
        this.url = url;
        this.CLIENT_ID = process.env.SOUNDCLOUD_CLIENT_ID || 'yLfooVZK5emWPvRLZQlSuGTO8pof6z4t';
    }

    formatDuration(ms) {
        const minutes = Math.floor(ms / 60000);
        const seconds = ((ms % 60000) / 1000).toFixed(0);
        return `${minutes}:${seconds.padStart(2, '0')}`;
    }

    async download() {
        try {
            if (!this.url.includes('soundcloud.com')) {
                throw new Error('URL SoundCloud tidak valid');
            }

            const info = await scdl.getInfo(this.url, this.CLIENT_ID);
            const artwork = info.artwork_url?.replace('-large', '-t500x500') || info.user.avatar_url;
            const result = {
                platform: 'soundcloud',
                title: info.title,
                thumbnail: artwork,
                author: {
                    name: info.user.username,
                    username: info.user.permalink,
                    avatarUrl: info.user.avatar_url
                },
                metadata: {
                    title: info.title,
                    description: info.description || '',
                    duration: this.formatDuration(info.duration),
                    genre: info.genre || '',
                    created_at: new Date(info.created_at).toLocaleDateString(),
                    artwork,
                    waveform_url: info.waveform_url,
                    stats: {
                        plays: info.playback_count || 0,
                        likes: info.likes_count || 0,
                        reposts: info.reposts_count || 0,
                        comments: info.comment_count || 0
                    },
                    author: {
                        name: info.user.username,
                        username: info.user.permalink,
                        avatar: info.user.avatar_url,
                        followers: info.user.followers_count,
                        tracks: info.user.track_count
                    }
                },
                downloads: [{
                    type: 'audio',
                    url: this.url,
                    filename: `${info.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${info.id}.mp3`
                }]
            };
            return result;
        } catch (error) {
            console.error('SoundCloud Download Error:', error.message);
            throw new Error('Gagal mengunduh dari SoundCloud: ' + error.message);
        }
    }

    convertToMp3(inputBuffer) {
        return new Promise((resolve, reject) => {
            const ffmpeg = spawn('ffmpeg', [
                '-v', 'error',
                '-i', 'pipe:0',
                '-vn',
                '-c:a', 'libmp3lame',
                '-b:a', '192k',
                '-f', 'mp3',
                'pipe:1'
            ]);
            const chunks = [];
            const errors = [];
            ffmpeg.stdout.on('data', chunk => chunks.push(chunk));
            ffmpeg.stderr.on('data', chunk => errors.push(chunk));
            ffmpeg.on('error', reject);
            ffmpeg.on('close', code => {
                if (code === 0 && chunks.length) resolve(Buffer.concat(chunks));
                else reject(new Error(Buffer.concat(errors).toString() || `ffmpeg exit ${code}`));
            });
            ffmpeg.stdin.on('error', () => {});
            ffmpeg.stdin.end(inputBuffer);
        });
    }

    async downloadAudio() {
        try {
            const stream = await scdl.download(this.url, this.CLIENT_ID);
            const chunks = [];
            const audioBuffer = await new Promise((resolve, reject) => {
                stream.on('data', chunk => chunks.push(chunk));
                stream.on('end', () => resolve(Buffer.concat(chunks)));
                stream.on('error', reject);
            });

            // Stream SoundCloud sekarang AAC dalam container MP4, bukan MP3.
            // Convert biar file .mp3 isinya beneran MP3.
            try {
                return await this.convertToMp3(audioBuffer);
            } catch (error) {
                console.error('Convert MP3 gagal, kirim file asli:', error.message);
                return audioBuffer;
            }
        } catch (error) {
            console.error('Audio Download Error:', error.message);
            throw new Error('Gagal mengunduh audio: ' + error.message);
        }
    }
}

module.exports = SoundCloudDownloader;
