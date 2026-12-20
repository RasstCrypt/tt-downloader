const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs').promises;
const fssync = require('fs');
const crypto = require('crypto');
const { pipeline } = require('stream/promises');
const { execFile } = require('child_process');
const { promisify } = require('util');
const axios = require('axios');
const downloader = require('./function/downloader');
const SoundCloudDownloader = require('./function/file/soundcloud');

function youtubePotArgs() {
  return process.env.POT_BASE_URL
    ? ['--extractor-args', `youtubepot-bgutilhttp:base_url=${process.env.POT_BASE_URL}`]
    : [];
}

function youtubeCookieArgs() {
  const p = process.env.YOUTUBE_COOKIES || path.join(__dirname, 'cookies.txt');
  return fssync.existsSync(p) ? ['--cookies', p] : [];
}

const execFileAsync = promisify(execFile);
const app = express();
const PORT = process.env.PORT || 3921;
const TEMP_DIR = path.join(__dirname, 'temp', 'downloads');
const MAX_CONVERT = 2;
let activeConvert = 0;
const convertQueue = [];

function safeFilename(name) {
  return path.basename(String(name || 'download')).replace(/[^\w.\- ]+/g, '_');
}

async function createTempFile(filename) {
  await fs.mkdir(TEMP_DIR, { recursive: true });
  const id = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  return path.join(TEMP_DIR, `${id}-${safeFilename(filename)}`);
}

async function cleanupFile(filePath) {
  if (!filePath) return;
  try {
    await fs.unlink(filePath);
    console.log(`File deleted: ${filePath}`);
  } catch (error) {
    if (error.code !== 'ENOENT') console.error(`Error deleting file ${filePath}:`, error.message);
  }
}

async function probeVideoCodec(filePath) {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'stream=codec_name',
      '-of', 'csv=p=0', filePath
    ]);
    return stdout.trim();
  } catch {
    return null;
  }
}

async function withConvertSlot(fn) {
  if (activeConvert >= MAX_CONVERT) {
    await new Promise(resolve => convertQueue.push(resolve));
  }
  activeConvert++;
  try {
    return await fn();
  } finally {
    activeConvert--;
    const next = convertQueue.shift();
    if (next) next();
  }
}

async function convertToH264(inputPath) {
  const codec = await probeVideoCodec(inputPath);
  console.log('Video codec:', codec || 'unknown');
  if (codec === 'h264') return inputPath;

  return withConvertSlot(async () => {
    const outputPath = inputPath.replace(/\.mp4$/i, '') + '-h264.mp4';
    console.log('Converting to H.264:', inputPath);
    await execFileAsync('ffmpeg', [
      '-y', '-i', inputPath,
      '-map', '0:v:0', '-map', '0:a?',
      '-c:v', 'libx264', '-preset', 'faster', '-crf', '23',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k',
      '-movflags', '+faststart',
      outputPath
    ], { maxBuffer: 1024 * 1024 * 10 });
    return outputPath;
  });
}

async function sendTempFile(res, sendPath, originalPath, filename, contentType) {
  const stat = await fs.stat(sendPath);
  res.setHeader('Content-Type', contentType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename(filename)}"`);
  res.setHeader('Content-Length', stat.size);

  const stream = fssync.createReadStream(sendPath);
  let cleaned = false;
  const cleanup = async () => {
    if (cleaned) return;
    cleaned = true;
    await cleanupFile(sendPath);
    if (originalPath && originalPath !== sendPath) await cleanupFile(originalPath);
  };
  stream.on('error', async (error) => {
    console.error('Stream error:', error);
    if (!res.headersSent) res.status(500).json({ error: 'Failed to download file' });
    await cleanup();
  });
  res.on('close', cleanup);
  stream.pipe(res);
}

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (_, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/health', (_, res) => res.json({ ok: true }));

app.post('/api/download', async (req, res) => {
  try {
    const { url } = req.body || {};
    if (!url) return res.status(400).json({ error: 'URL cannot be empty' });
    console.log('Downloading:', url);
    const result = await downloader.download(url);
    res.json(result);
  } catch (error) {
    console.error('Download error:', error);
    res.status(500).json({ error: error.message });
  }
});


app.get('/api/thumbnail', async (req, res) => {
  try {
    const url = req.query.url;
    if (!url) return res.status(400).end();
    const host = new URL(url).hostname;
    const allowed = /(cdninstagram\.com|fbcdn\.net|ytimg\.com|tiktokcdn|twimg\.com|vimeocdn\.com)$/i;
    if (!allowed.test(host)) return res.status(403).end();
    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 15000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://www.instagram.com/'
      }
    });
    res.set('Content-Type', response.headers['content-type'] || 'image/jpeg');
    res.set('Cache-Control', 'public, max-age=3600');
    return res.send(Buffer.from(response.data));
  } catch (error) {
    return res.status(502).end();
  }
});

app.get('/api/download/:platform/:filename', async (req, res) => {
  let tempFilePath = null;
  try {
    const { platform } = req.params;
    const filename = safeFilename(req.params.filename);
    const { fileUrl, compatible, format } = req.query;
    if (!fileUrl) return res.status(400).json({ error: 'File URL is required' });

    if (platform === 'soundcloud') {
      const soundcloudDL = new SoundCloudDownloader(fileUrl);
      const audioBuffer = await soundcloudDL.downloadAudio();
      tempFilePath = await createTempFile(filename);
      await fs.writeFile(tempFilePath, audioBuffer);
      return sendTempFile(res, tempFilePath, null, filename, 'audio/mpeg');
    }

    if (platform === 'youtube' || platform === 'generic') {
      tempFilePath = await createTempFile(filename);
      const outTemplate = tempFilePath.replace(/\.[^.]+$/, '') + '.%(ext)s';
      const isMp3 = format === 'mp3';
      const selector = /^[\w-]+(\+[\w-]+)?$/.test(format || '')
        ? format
        : 'bestvideo[vcodec^=avc1][height<=720]+bestaudio[ext=m4a]/best[height<=720]';
      const args = isMp3
        ? ['--no-warnings','--no-playlist','--js-runtimes','node',...youtubePotArgs(),...youtubeCookieArgs(),'-x','--audio-format','mp3','--audio-quality','192K','-o',outTemplate,fileUrl]
        : ['--no-warnings','--no-playlist','--js-runtimes','node',...youtubePotArgs(),...youtubeCookieArgs(),'-f',selector,'--merge-output-format','mp4','-o',outTemplate,fileUrl];
      console.log('yt-dlp:', isMp3 ? 'mp3' : selector, fileUrl);
      await execFileAsync('yt-dlp', args, { maxBuffer: 1024*1024*20, timeout: 600000 });
      const dir = path.dirname(tempFilePath);
      const base = path.basename(tempFilePath).replace(/\.[^.]+$/, '');
      const files = await fs.readdir(dir);
      const produced = files.find(f => f.startsWith(base + '.') && !f.endsWith('.part'));
      if (!produced) throw new Error('yt-dlp tidak menghasilkan file');
      const producedPath = path.join(dir, produced);
      return sendTempFile(res, producedPath, null, filename, isMp3 ? 'audio/mpeg' : 'video/mp4');
    }

    console.log('Downloading:', { platform, filename, compatible: compatible === '1' });
    const response = await axios.get(fileUrl, {
      responseType: 'stream',
      timeout: 60000,
      maxRedirects: 5,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://www.xiaohongshu.com/',
        'Accept': '*/*',
        'Accept-Language': 'en-US,en;q=0.5',
        'Cookie': 'webId=auto;'
      }
    });

    tempFilePath = await createTempFile(filename);
    await pipeline(response.data, fssync.createWriteStream(tempFilePath));

    let sendPath = tempFilePath;
    let contentType = response.headers['content-type'];
    if (compatible === '1' && filename.toLowerCase().endsWith('.mp4')) {
      sendPath = await convertToH264(tempFilePath);
      contentType = 'video/mp4';
    }

    return sendTempFile(res, sendPath, tempFilePath, filename, contentType);
  } catch (error) {
    console.error('Download error:', error.message);
    await cleanupFile(tempFilePath);
    if (!res.headersSent) {
      const statusCode = error.response?.status || 500;
      const messages = { 403: 'Access denied', 404: 'File not found', 429: 'Too many requests' };
      res.status(statusCode).json({ error: `${messages[statusCode] || 'Failed to download file'}: ${error.message}` });
    }
  }
});

setInterval(async () => {
  try {
    await fs.mkdir(TEMP_DIR, { recursive: true });
    const files = await fs.readdir(TEMP_DIR);
    const now = Date.now();
    for (const file of files) {
      const filePath = path.join(TEMP_DIR, file);
      const stats = await fs.stat(filePath).catch(() => null);
      if (stats && now - stats.mtimeMs > 3600000) await cleanupFile(filePath);
    }
  } catch (error) {
    console.error('Cleanup system error:', error.message);
  }
}, 600000);

app.use((err, req, res, next) => {
  console.error(err.stack);
  if (!res.headersSent) res.status(500).json({ error: 'Server error occurred' });
});

app.use((req, res) => res.status(404).json({ error: 'Not Found' }));

app.listen(PORT, () => {
  console.log(`SERVER RUNNING ON http://localhost:${PORT}`);
});
