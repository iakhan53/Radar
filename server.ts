import express, { Request, Response } from 'express';
import dns from 'dns/promises';
import fs from 'fs';
import path from 'path';
import net from 'net';
import { fileURLToPath } from 'url';
import { XMLParser } from 'fast-xml-parser';
import JSZip from 'jszip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PYTHON_PROJECT_DIR = path.resolve(__dirname, 'python_project', 'InnovateRadar');
const MAX_FEED_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  processEntities: false,
  trimValues: true,
});

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) return true;
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIp(mapped);
    }
    return false;
  }
  return true;
}

async function assertPublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are permitted.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Local or internal hostnames are not permitted.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private or loopback IP addresses are not permitted.');
    }
    return parsed;
  }

  const resolved = await dns.lookup(host, { all: true });
  if (!resolved.length) {
    throw new Error('Could not resolve feed hostname.');
  }
  for (const record of resolved) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('Feed host resolves to a restricted IP address.');
    }
  }
  return parsed;
}

async function safeFetchText(initialUrl: string): Promise<{ text: string; finalUrl: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = await assertPublicHttpUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const response = await fetch(validated.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'InnovateRadarAI/1.0 (Public RSS Discovery Reader)',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('Redirect response missing Location header.');
        }
        currentUrl = new URL(location, validated.toString()).toString();
        continue;
      }

      if (!response.ok) {
        throw new Error(`Feed returned HTTP ${response.status}`);
      }

      const contentLength = Number(response.headers.get('content-length') || 0);
      if (contentLength > MAX_FEED_BYTES) {
        throw new Error('Feed response exceeds maximum allowed size (2 MB).');
      }

      const reader = response.body?.getReader();
      if (!reader) {
        const text = await response.text();
        if (text.length > MAX_FEED_BYTES) {
          throw new Error('Feed response exceeds maximum allowed size.');
        }
        return { text, finalUrl: validated.toString() };
      }

      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > MAX_FEED_BYTES) {
            await reader.cancel();
            throw new Error('Feed response exceeds maximum allowed size (2 MB).');
          }
          chunks.push(value);
        }
      }
      const decoder = new TextDecoder('utf-8');
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return { text: decoder.decode(merged), finalUrl: validated.toString() };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Too many redirects while fetching feed.');
}

function stripHtmlAndDecode(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = '';
  if (typeof value === 'string') {
    str = value;
  } else if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    str = String(record['#text'] ?? record['__cdata'] ?? '');
  } else {
    str = String(value);
  }
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function safeArticleUrl(raw: unknown): string {
  if (!raw) return '';
  let candidate = '';
  if (typeof raw === 'string') {
    candidate = raw.trim();
  } else if (Array.isArray(raw)) {
    const htmlLink = raw.find(
      (entry) => entry && typeof entry === 'object' && (entry as Record<string, unknown>)['@_rel'] === 'alternate'
    );
    const chosen = htmlLink || raw[0];
    candidate = typeof chosen === 'string'
      ? chosen
      : String((chosen as Record<string, unknown>)?.['@_href'] ?? (chosen as Record<string, unknown>)?.['#text'] ?? '');
  } else if (typeof raw === 'object') {
    candidate = String((raw as Record<string, unknown>)['@_href'] ?? (raw as Record<string, unknown>)['#text'] ?? '');
  }
  try {
    const u = new URL(candidate);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.toString();
    }
    return '';
  } catch {
    return '';
  }
}

interface ParsedFeedItem {
  title: string;
  url: string;
  publishedAt: string;
  author: string;
  content: string;
  sourceName: string;
}

function parseFeedXml(xml: string, fallbackSource: string): ParsedFeedItem[] {
  const parsed = xmlParser.parse(xml) as Record<string, unknown>;
  const items: ParsedFeedItem[] = [];

  // RSS 2.0
  const rss = parsed.rss as Record<string, unknown> | undefined;
  const channel = rss?.channel as Record<string, unknown> | undefined;
  if (channel) {
    const channelTitle = stripHtmlAndDecode(channel.title) || fallbackSource;
    const rawItems = channel.item ? (Array.isArray(channel.item) ? channel.item : [channel.item]) : [];
    for (const raw of rawItems.slice(0, 12)) {
      const entry = raw as Record<string, unknown>;
      const title = stripHtmlAndDecode(entry.title);
      const url = safeArticleUrl(entry.link || entry.guid);
      const rawDate = stripHtmlAndDecode(entry.pubDate || entry['dc:date']);
      const publishedAt = rawDate && !Number.isNaN(Date.parse(rawDate))
        ? new Date(rawDate).toISOString()
        : new Date().toISOString();
      const author = stripHtmlAndDecode(entry.author || entry['dc:creator']) || channelTitle;
      const content = stripHtmlAndDecode(entry['content:encoded'] || entry.description).slice(0, 900);
      if (title && url) {
        items.push({ title, url, publishedAt, author, content, sourceName: channelTitle });
      }
    }
    return items;
  }

  // Atom
  const feed = parsed.feed as Record<string, unknown> | undefined;
  if (feed) {
    const feedTitle = stripHtmlAndDecode(feed.title) || fallbackSource;
    const rawEntries = feed.entry ? (Array.isArray(feed.entry) ? feed.entry : [feed.entry]) : [];
    for (const raw of rawEntries.slice(0, 12)) {
      const entry = raw as Record<string, unknown>;
      const title = stripHtmlAndDecode(entry.title);
      const url = safeArticleUrl(entry.link);
      const rawDate = stripHtmlAndDecode(entry.published || entry.updated);
      const publishedAt = rawDate && !Number.isNaN(Date.parse(rawDate))
        ? new Date(rawDate).toISOString()
        : new Date().toISOString();
      const authorObj = entry.author as Record<string, unknown> | undefined;
      const author = stripHtmlAndDecode(authorObj?.name || entry.author) || feedTitle;
      const content = stripHtmlAndDecode(entry.summary || entry.content).slice(0, 900);
      if (title && url) {
        items.push({ title, url, publishedAt, author, content, sourceName: feedTitle });
      }
    }
    return items;
  }

  return items;
}

interface ProjectFileEntry {
  relativePath: string;
  content: string;
  sizeBytes: number;
}

function collectProjectFiles(baseDir: string, currentDir = baseDir): ProjectFileEntry[] {
  if (!fs.existsSync(baseDir)) return [];
  const results: ProjectFileEntry[] = [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === '__pycache__' || entry.name === '.DS_Store') continue;
    const fullPath = path.resolve(currentDir, entry.name);
    if (!fullPath.startsWith(baseDir + path.sep)) continue;
    if (entry.isDirectory()) {
      results.push(...collectProjectFiles(baseDir, fullPath));
    } else if (entry.isFile()) {
      const content = fs.readFileSync(fullPath, 'utf-8');
      const relativePath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      results.push({
        relativePath,
        content,
        sizeBytes: Buffer.byteLength(content, 'utf-8'),
      });
    }
  }
  return results.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'InnovateRadar AI' });
  });

  app.post('/api/feeds/fetch', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const sourceName = typeof req.body?.sourceName === 'string' ? req.body.sourceName.trim().slice(0, 120) : 'RSS Feed';

    if (!rawUrl) {
      res.status(400).json({ error: 'Feed URL is required.' });
      return;
    }

    try {
      const { text, finalUrl } = await safeFetchText(rawUrl);
      const items = parseFeedXml(text, sourceName);
      if (!items.length) {
        res.status(422).json({
          error: 'No valid RSS or Atom entries found at this URL.',
          finalUrl,
        });
        return;
      }
      res.json({
        sourceName,
        finalUrl,
        fetchedAt: new Date().toISOString(),
        items,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch RSS feed.';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/python-project', (_req: Request, res: Response) => {
    try {
      const files = collectProjectFiles(PYTHON_PROJECT_DIR);
      res.json({
        projectName: 'InnovateRadar',
        fileCount: files.length,
        files,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to read project files.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/python-project/download', async (_req: Request, res: Response) => {
    try {
      const files = collectProjectFiles(PYTHON_PROJECT_DIR);
      if (!files.length) {
        res.status(404).json({ error: 'Python project files not found.' });
        return;
      }
      const zip = new JSZip();
      const rootFolder = zip.folder('InnovateRadar');
      for (const file of files) {
        rootFolder?.file(file.relativePath, file.content);
      }
      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="InnovateRadar.zip"');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate zip archive.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`InnovateRadar AI listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
