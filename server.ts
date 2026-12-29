import 'dotenv/config';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createStorage } from './server/storage.ts';
import type { ImagePosition } from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

function detectImageMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png';
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // GIF
  if (buf.subarray(0, 6).toString('ascii').startsWith('GIF8')) {
    return 'image/gif';
  }
  // WebP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function isValidPosition(pos: unknown): pos is ImagePosition {
  return pos === 'left' || pos === 'right' || pos === 'alternate';
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIp(ip: string): boolean {
  const clean = ip.split('%')[0].toLowerCase();
  if (net.isIPv4(clean)) {
    return isPrivateIpv4(clean);
  }
  if (!net.isIPv6(clean)) {
    return true;
  }
  if (clean === '::' || clean === '::1') return true;
  if (clean.startsWith('::ffff:')) {
    const mapped = clean.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) return isPrivateIpv4(mapped);
    return true;
  }
  const firstHextet = parseInt(clean.split(':')[0] || '0', 16);
  if ((firstHextet & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((firstHextet & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((firstHextet & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  return false;
}

async function assertPublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Please enter a valid http:// or https:// image URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Private or local network URLs are not allowed.');
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('Private or local IP addresses are not allowed.');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true }).catch(() => []);
  if (records.length === 0) {
    throw new Error('Could not resolve the image hostname.');
  }
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error('Private or local network addresses are not allowed.');
    }
  }
  return parsed;
}

async function fetchPublicImageBuffer(rawUrl: string): Promise<Buffer> {
  let currentUrl = await assertPublicHttpUrl(rawUrl);

  for (let redirectCount = 0; redirectCount <= 2; redirectCount++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let response: Response;
    try {
      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'image/png,image/jpeg,image/webp,image/gif,image/*;q=0.8',
          'User-Agent': 'PrimarySing/1.0',
        },
      });
    } finally {
      clearTimeout(timeout);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location || redirectCount === 2) {
        throw new Error('Too many redirects while fetching image.');
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = await assertPublicHttpUrl(nextUrl);
      continue;
    }

    if (!response.ok) {
      throw new Error(`Could not download image (HTTP ${response.status}).`);
    }

    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > MAX_IMAGE_BYTES) {
      throw new Error('Image at that URL must be 5 MB or smaller.');
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Empty response received from image URL.');
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > MAX_IMAGE_BYTES) {
          await reader.cancel().catch(() => {});
          throw new Error('Image at that URL must be 5 MB or smaller.');
        }
        chunks.push(value);
      }
    }

    return Buffer.concat(chunks, totalBytes);
  }

  throw new Error('Unable to fetch image from URL.');
}

async function startServer() {
  const app = express();
  const storage = createStorage();

  await storage.init();

  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/songs', async (req, res) => {
    try {
      const archivedParam = req.query.archived;
      const filter =
        archivedParam === 'true' ? 'archived' : archivedParam === 'all' ? 'all' : 'active';
      const songs = await storage.listSongs(filter);
      res.json({ songs });
    } catch (error) {
      console.error('Failed to list songs:', error);
      res.status(500).json({ error: 'Unable to load songs right now.' });
    }
  });

  app.post('/api/songs', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim() : '';
      const lyrics = typeof body.lyrics === 'string' ? body.lyrics.trim() : '';
      if (body.chorus !== undefined && typeof body.chorus !== 'string') {
        res.status(400).json({ error: 'Chorus must be text.' });
        return;
      }
      const chorus = typeof body.chorus === 'string' ? body.chorus.trim() : '';
      const imagePosition = isValidPosition(body.imagePosition) ? body.imagePosition : 'right';
      const wordsPerSlide =
        typeof body.wordsPerSlide === 'number' && Number.isFinite(body.wordsPerSlide)
          ? Math.max(8, Math.min(60, Math.round(body.wordsPerSlide)))
          : 22;
      const pictureIds = Array.isArray(body.pictureIds)
        ? body.pictureIds.filter(
            (id): id is string => typeof id === 'string' && VALID_ID_RE.test(id),
          )
        : [];

      if (!title || title.length > 160) {
        res.status(400).json({ error: 'Song title must be between 1 and 160 characters.' });
        return;
      }
      if (subtitle.length > 160) {
        res.status(400).json({ error: 'Subtitle must be 160 characters or fewer.' });
        return;
      }
      if (!lyrics || lyrics.length > 20000) {
        res.status(400).json({ error: 'Lyrics must be between 1 and 20,000 characters.' });
        return;
      }
      if (chorus.length > 10000) {
        res.status(400).json({ error: 'Chorus must be 10,000 characters or fewer.' });
        return;
      }

      const song = await storage.createSong({
        title,
        subtitle,
        lyrics,
        chorus,
        imagePosition,
        pictureIds,
        wordsPerSlide,
      });
      res.status(201).json({ song });
    } catch (error) {
      console.error('Failed to create song:', error);
      res.status(500).json({ error: 'Unable to save song.' });
    }
  });

  app.patch('/api/songs/:id', async (req, res) => {
    try {
      const { id } = req.params;
      if (!VALID_ID_RE.test(id)) {
        res.status(400).json({ error: 'Invalid song ID.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const update: Record<string, unknown> = {};

      if (body.title !== undefined) {
        if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 160) {
          res.status(400).json({ error: 'Song title must be between 1 and 160 characters.' });
          return;
        }
        update.title = body.title.trim();
      }
      if (body.subtitle !== undefined) {
        if (typeof body.subtitle !== 'string' || body.subtitle.trim().length > 160) {
          res.status(400).json({ error: 'Subtitle must be 160 characters or fewer.' });
          return;
        }
        update.subtitle = body.subtitle.trim();
      }
      if (body.lyrics !== undefined) {
        if (typeof body.lyrics !== 'string' || !body.lyrics.trim() || body.lyrics.trim().length > 20000) {
          res.status(400).json({ error: 'Lyrics must be between 1 and 20,000 characters.' });
          return;
        }
        update.lyrics = body.lyrics.trim();
      }
      if (body.chorus !== undefined) {
        if (typeof body.chorus !== 'string' || body.chorus.trim().length > 10000) {
          res.status(400).json({ error: 'Chorus must be 10,000 characters or fewer.' });
          return;
        }
        update.chorus = body.chorus.trim();
      }
      if (body.imagePosition !== undefined) {
        if (!isValidPosition(body.imagePosition)) {
          res.status(400).json({ error: 'Invalid image position.' });
          return;
        }
        update.imagePosition = body.imagePosition;
      }
      if (body.pictureIds !== undefined) {
        if (!Array.isArray(body.pictureIds)) {
          res.status(400).json({ error: 'Invalid picture selection.' });
          return;
        }
        update.pictureIds = body.pictureIds.filter(
          (pid): pid is string => typeof pid === 'string' && VALID_ID_RE.test(pid),
        );
      }
      if (body.wordsPerSlide !== undefined) {
        if (typeof body.wordsPerSlide !== 'number' || !Number.isFinite(body.wordsPerSlide)) {
          res.status(400).json({ error: 'Invalid words per slide value.' });
          return;
        }
        update.wordsPerSlide = Math.max(8, Math.min(60, Math.round(body.wordsPerSlide)));
      }
      if (body.archived !== undefined) {
        if (typeof body.archived !== 'boolean') {
          res.status(400).json({ error: 'Invalid archived flag.' });
          return;
        }
        update.archived = body.archived;
      }

      const song = await storage.updateSong(id, update);
      if (!song) {
        res.status(404).json({ error: 'Song not found.' });
        return;
      }
      res.json({ song });
    } catch (error) {
      console.error('Failed to update song:', error);
      res.status(500).json({ error: 'Unable to update song.' });
    }
  });

  app.delete('/api/songs/:id', async (req, res) => {
    try {
      const { id } = req.params;
      if (!VALID_ID_RE.test(id)) {
        res.status(400).json({ error: 'Invalid song ID.' });
        return;
      }
      const deleted = await storage.deleteSong(id);
      if (!deleted) {
        res.status(404).json({ error: 'Song not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to delete song:', error);
      res.status(500).json({ error: 'Unable to delete song.' });
    }
  });

  app.get('/api/pictures', async (_req, res) => {
    try {
      const pictures = await storage.listPictures();
      res.json({ pictures });
    } catch (error) {
      console.error('Failed to list pictures:', error);
      res.status(500).json({ error: 'Unable to load pictures.' });
    }
  });

  app.post('/api/pictures', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const rawTitle = typeof body.title === 'string' ? body.title.trim() : '';
      const title = rawTitle.slice(0, 120) || 'Uploaded Picture';
      const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';

      const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({ error: 'Please upload a valid PNG, JPG, WebP, or GIF image.' });
        return;
      }

      const declaredMime = match[1].toLowerCase();
      if (!ALLOWED_MIME_TYPES.has(declaredMime)) {
        res.status(400).json({ error: 'Only PNG, JPG, WebP, and GIF images are supported.' });
        return;
      }

      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
        res.status(400).json({ error: 'Image file must be under 5 MB.' });
        return;
      }

      const detectedMime = detectImageMime(buffer);
      if (!detectedMime || !ALLOWED_MIME_TYPES.has(detectedMime)) {
        res.status(400).json({ error: 'Uploaded file is not a recognized image format.' });
        return;
      }

      const picture = await storage.createPicture(title, detectedMime, buffer);
      res.status(201).json({ picture });
    } catch (error) {
      console.error('Failed to upload picture:', error);
      res.status(500).json({ error: 'Unable to save picture.' });
    }
  });

  app.post('/api/pictures/from-url', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
      const rawTitle = typeof body.title === 'string' ? body.title.trim() : '';

      if (!rawUrl || rawUrl.length > 2000) {
        res.status(400).json({ error: 'Please enter a valid image URL.' });
        return;
      }

      let buffer: Buffer;
      try {
        buffer = await fetchPublicImageBuffer(rawUrl);
      } catch (fetchErr) {
        res.status(400).json({
          error: fetchErr instanceof Error ? fetchErr.message : 'Unable to download image URL.',
        });
        return;
      }

      const detectedMime = detectImageMime(buffer);
      if (!detectedMime || !ALLOWED_MIME_TYPES.has(detectedMime)) {
        res.status(400).json({
          error: 'URL did not point to a recognized PNG, JPG, WebP, or GIF image.',
        });
        return;
      }

      let fallbackTitle = 'Web Picture';
      try {
        const parsed = new URL(rawUrl);
        const lastSegment = parsed.pathname.split('/').filter(Boolean).pop() ?? '';
        const cleaned = decodeURIComponent(lastSegment)
          .replace(/\.[^.]+$/, '')
          .replace(/[_-]+/g, ' ')
          .trim();
        if (cleaned) fallbackTitle = cleaned.slice(0, 80);
      } catch {
        // ignore
      }

      const title = rawTitle.slice(0, 120) || fallbackTitle;
      const picture = await storage.createPicture(title, detectedMime, buffer);
      res.status(201).json({ picture });
    } catch (error) {
      console.error('Failed to import picture from URL:', error);
      res.status(500).json({ error: 'Unable to save picture from URL.' });
    }
  });

  app.get('/api/pictures/:id/image', async (req, res) => {
    try {
      const { id } = req.params;
      if (!VALID_ID_RE.test(id)) {
        res.status(400).end();
        return;
      }
      const binary = await storage.getPictureBinary(id);
      if (!binary) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', binary.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(binary.data);
    } catch (error) {
      console.error('Failed to serve picture:', error);
      res.status(500).end();
    }
  });

  app.delete('/api/pictures/:id', async (req, res) => {
    try {
      const { id } = req.params;
      if (!VALID_ID_RE.test(id)) {
        res.status(400).json({ error: 'Invalid picture ID.' });
        return;
      }
      const deleted = await storage.deletePicture(id);
      if (!deleted) {
        res.status(404).json({ error: 'Picture not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to delete picture:', error);
      res.status(500).json({ error: 'Unable to delete picture.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Primary Sing listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
