const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const sharp = require('sharp');
const { mediaKind, normalizeUpload } = require('./mediaNormalize');

const picture = (format, width = 120, height = 80) =>
  sharp({ create: { width, height, channels: 4, background: { r: 200, g: 20, b: 40, alpha: 0.5 } } })[format]().toBuffer();
const file = (originalname, mimetype, buffer) => ({ originalname, mimetype, buffer, size: buffer.length });
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;

const clip = (name, codecArgs) => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'clip-')), name);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=321x241:rate=10:duration=1', ...codecArgs, out]);
  return fs.readFileSync(out);
};
const codecOf = (buffer) => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'probe-')), 'v.mp4');
  fs.writeFileSync(out, buffer);
  return execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,pix_fmt', '-of', 'csv=p=0', out]).toString().trim();
};

test('PNG and JPEG are both stored as WebP, transparency kept', async () => {
  for (const [format, name] of [['png', 'a.PNG'], ['jpeg', 'photo.one.jpg']]) {
    const out = await normalizeUpload(file(name, `image/${format}`, await picture(format)));
    assert.strictEqual(out.mimetype, 'image/webp');
    assert.ok(out.originalname.endsWith('.webp'));
    const meta = await sharp(out.buffer).metadata();
    assert.strictEqual(meta.format, 'webp');
    assert.strictEqual(meta.hasAlpha, format === 'png');
  }
});

test('very large images are scaled down and small ones are not enlarged', async () => {
  const big = await normalizeUpload(file('b.png', 'image/png', await picture('png', 6000, 3000)));
  assert.strictEqual((await sharp(big.buffer).metadata()).width, 4096);
  const small = await normalizeUpload(file('s.png', 'image/png', await picture('png')));
  assert.strictEqual((await sharp(small.buffer).metadata()).width, 120);
});

test('a broken image is refused and documents are left alone', async () => {
  await assert.rejects(normalizeUpload(file('x.jpg', 'image/jpeg', Buffer.from('not a picture'))), { status: 415 });
  const pdf = file('r.pdf', 'application/pdf', Buffer.from('%PDF-1.4'));
  const out = await normalizeUpload(pdf);
  assert.strictEqual(out.converted, false);
  assert.strictEqual(out.buffer, pdf.buffer);
  assert.strictEqual(mediaKind({ originalname: 'clip.MOV', mimetype: 'application/octet-stream' }), 'video');
});

test('videos in other formats become H.264 MP4', { skip: !hasFfmpeg }, async () => {
  for (const [name, args] of [['a.avi', ['-c:v', 'mpeg4']], ['b.mp4', ['-c:v', 'libx264', '-vf', 'scale=320:240', '-pix_fmt', 'yuv420p']]]) {
    const out = await normalizeUpload(file(name, 'video/x-test', clip(name, args)));
    assert.strictEqual(out.mimetype, 'video/mp4');
    assert.strictEqual(codecOf(out.buffer), 'h264,yuv420p');
  }
});

test('a playlist disguised as a video is refused', { skip: !hasFfmpeg }, async () => {
  const playlist = Buffer.from('#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\n/etc/hosts\n#EXT-X-ENDLIST\n');
  await assert.rejects(normalizeUpload(file('x.mp4', 'video/mp4', playlist)), { name: 'MediaError' });
});
