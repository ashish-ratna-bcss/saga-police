/**
 * One storage format per media type, applied when a file is uploaded:
 *   images → WebP, videos → MP4 (H.264 video, AAC audio).
 * Anything else (PDF, documents, audio) is stored as it arrived.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const sharp = require('sharp');

const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const FFPROBE = process.env.FFPROBE_PATH || 'ffprobe';
const VIDEO_TIMEOUT_MS = Number(process.env.MEDIA_CONVERT_TIMEOUT_MS || 240000);
const MAX_PARALLEL_VIDEOS = 2;

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tif', '.tiff', '.avif', '.heic', '.heif', '.svg']);
const VIDEO_EXT = new Set(['.mp4', '.m4v', '.mov', '.webm', '.mkv', '.avi', '.mpg', '.mpeg', '.3gp', '.flv', '.wmv']);
// Real video containers only. Playlist formats are refused because they can point ffmpeg at other files.
const VIDEO_CONTAINERS = ['mov', 'mp4', 'matroska', 'webm', 'avi', 'mpeg', 'mpegts', 'flv', 'asf'];

class MediaError extends Error {
  constructor(message, status = 422) {
    super(message);
    this.name = 'MediaError';
    this.status = status;
  }
}

const mediaKind = ({ mimetype = '', originalname = '' }) => {
  const type = String(mimetype).toLowerCase();
  const ext = path.extname(originalname).toLowerCase();
  if (type.startsWith('image/') || IMAGE_EXT.has(ext)) return 'image';
  if (type.startsWith('video/') || VIDEO_EXT.has(ext)) return 'video';
  return 'other';
};

const withExtension = (name, ext) => {
  const parsed = path.posix.parse(String(name || 'file'));
  return path.posix.join(parsed.dir, `${parsed.name || 'file'}${ext}`);
};

/**
 * Turns the picture upright and re-encodes it as WebP (animation is kept).
 * keepMetadata keeps camera date and location, which matter for uploaded evidence.
 */
const toWebp = async (buffer, { maxSide = 4096, quality = 82, keepMetadata = false } = {}) => {
  try {
    let image = sharp(buffer, { animated: true })
      .rotate()
      .resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true });
    if (keepMetadata) image = image.keepMetadata();
    return await image.webp({ quality, effort: 3 }).toBuffer();
  } catch {
    throw new MediaError('This image could not be read. Upload it as JPG, PNG or WebP.', 415);
  }
};

const run = (bin, args, timeoutMs) => new Promise((resolve, reject) => {
  const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.resume();
  child.on('error', (error) => {
    clearTimeout(timer);
    reject(error.code === 'ENOENT' ? new MediaError('Video upload is not available: ffmpeg is missing on the server.', 503) : error);
  });
  child.on('close', (code) => {
    clearTimeout(timer);
    if (timedOut) reject(new MediaError('This video takes too long to convert. Upload a shorter or smaller one.'));
    else if (code !== 0) reject(new MediaError('This video could not be read. Upload it as MP4.', 415));
    else resolve(stdout);
  });
});

let activeVideos = 0;
const waiting = [];
const withVideoSlot = async (task) => {
  while (activeVideos >= MAX_PARALLEL_VIDEOS) {
    await new Promise((resolve) => waiting.push(resolve));
  }
  activeVideos += 1;
  try {
    return await task();
  } finally {
    activeVideos -= 1;
    waiting.shift()?.();
  }
};

const toMp4 = (buffer) => withVideoSlot(async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'saga-video-'));
  const input = path.join(dir, 'input');
  const output = path.join(dir, 'output.mp4');
  try {
    await fs.promises.writeFile(input, buffer);
    const info = JSON.parse(await run(FFPROBE, [
      '-v', 'error', '-protocol_whitelist', 'file',
      '-show_entries', 'format=format_name:stream=codec_type,codec_name,pix_fmt',
      '-of', 'json', input,
    ], 30000));
    const containers = String(info.format?.format_name || '').split(',');
    const video = info.streams?.find((s) => s.codec_type === 'video');
    const audio = info.streams?.find((s) => s.codec_type === 'audio');
    if (!video || !containers.some((c) => VIDEO_CONTAINERS.includes(c))) {
      throw new MediaError('This video could not be read. Upload it as MP4.', 415);
    }

    // Already the right codecs: only repackage, which takes seconds and loses no quality.
    const ready = video.codec_name === 'h264' && video.pix_fmt === 'yuv420p' && (!audio || audio.codec_name === 'aac');
    const codecArgs = ready
      ? ['-c', 'copy']
      : [
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
        '-vf', "scale='min(1920,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2",
        '-c:a', 'aac', '-b:a', '128k',
      ];
    await run(FFMPEG, [
      '-v', 'error', '-nostdin', '-y', '-protocol_whitelist', 'file', '-i', input,
      '-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '0',
      ...codecArgs, '-movflags', '+faststart', output,
    ], VIDEO_TIMEOUT_MS);
    return await fs.promises.readFile(output);
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
});

/** Takes a multer file and returns it in the storage format. `converted` is false for other types. */
const normalizeUpload = async (file) => {
  const kind = mediaKind(file);
  if (kind === 'other' || !file.buffer?.length) return { ...file, converted: false };
  const image = kind === 'image';
  const buffer = image ? await toWebp(file.buffer, { keepMetadata: true }) : await toMp4(file.buffer);
  return {
    ...file,
    buffer,
    size: buffer.length,
    mimetype: image ? 'image/webp' : 'video/mp4',
    originalname: withExtension(file.originalname, image ? '.webp' : '.mp4'),
    converted: true,
  };
};

module.exports = { MediaError, mediaKind, withExtension, toWebp, toMp4, normalizeUpload };
