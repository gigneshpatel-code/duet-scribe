import JSZip from 'jszip';

export interface EpubChapter {
  id: string;
  title: string;
  blocks: Array<{
    type: 'h1' | 'h2' | 'h3' | 'p' | 'blockquote' | 'li';
    text: string;
  }>;
}

export interface ParsedEpub {
  title: string;
  author: string;
  coverDataUrl?: string;
  chapters: EpubChapter[];
}

function resolveRelativePath(baseFile: string, href: string): string {
  const cleanHref = decodeURIComponent(href.split('#')[0]);
  const baseParts = baseFile.split('/');
  baseParts.pop();
  for (const part of cleanHref.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') baseParts.pop();
    else baseParts.push(part);
  }
  return baseParts.join('/');
}

function extractReadableBlocks(
  htmlString: string
): { heading: string; blocks: EpubChapter['blocks'] } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlString, 'text/html');
  doc.querySelectorAll('script, style, nav, svg, noscript').forEach((el) => el.remove());

  const titleEl = doc.querySelector('h1, h2, h3, title');
  const heading = (titleEl?.textContent || '').replace(/\s+/g, ' ').trim();

  const blocks: EpubChapter['blocks'] = [];
  const elements = doc.body
    ? Array.from(doc.body.querySelectorAll('h1, h2, h3, h4, p, blockquote, li'))
    : [];

  for (const el of elements) {
    // Skip elements nested inside another block we already capture
    if (el.parentElement && ['P', 'BLOCKQUOTE', 'LI'].includes(el.parentElement.tagName)) {
      continue;
    }
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const tag = el.tagName.toLowerCase();
    const type: EpubChapter['blocks'][number]['type'] =
      tag === 'h1'
        ? 'h1'
        : tag === 'h2'
          ? 'h2'
          : tag === 'h3' || tag === 'h4'
            ? 'h3'
            : tag === 'blockquote'
              ? 'blockquote'
              : tag === 'li'
                ? 'li'
                : 'p';
    blocks.push({ type, text });
  }

  if (blocks.length === 0 && doc.body) {
    const fallback = (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
    if (fallback) {
      blocks.push({ type: 'p', text: fallback });
    }
  }

  return { heading, blocks };
}

export async function parseEpubBook(bytes: ArrayBuffer, fallbackTitle = 'Untitled Book'): Promise<ParsedEpub> {
  const zip = await JSZip.loadAsync(bytes.slice(0));
  const parser = new DOMParser();

  // 1. Locate OPF rootfile via META-INF/container.xml
  let opfPath = '';
  const containerFile = zip.file('META-INF/container.xml');
  if (containerFile) {
    const containerXml = await containerFile.async('string');
    const containerDoc = parser.parseFromString(containerXml, 'application/xml');
    const rootfile = containerDoc.querySelector('rootfile');
    opfPath = rootfile?.getAttribute('full-path') || '';
  }

  if (!opfPath) {
    const fallbackOpf = Object.keys(zip.files).find((k) => k.toLowerCase().endsWith('.opf'));
    if (!fallbackOpf) throw new Error('Invalid EPUB archive: missing package manifest (.opf).');
    opfPath = fallbackOpf;
  }

  const opfEntry = zip.file(opfPath);
  if (!opfEntry) throw new Error('Could not read EPUB package file.');
  const opfXml = await opfEntry.async('string');
  const opfDoc = parser.parseFromString(opfXml, 'application/xml');

  const title =
    opfDoc.querySelector('metadata title, dc\\:title, title')?.textContent?.trim() ||
    fallbackTitle;
  const author =
    opfDoc.querySelector('metadata creator, dc\\:creator, creator')?.textContent?.trim() ||
    'EPUB Book';

  // Build manifest map
  const manifest = new Map<string, { href: string; mediaType: string; properties: string }>();
  opfDoc.querySelectorAll('manifest item').forEach((item) => {
    const id = item.getAttribute('id') || '';
    const href = item.getAttribute('href') || '';
    const mediaType = item.getAttribute('media-type') || '';
    const properties = item.getAttribute('properties') || '';
    if (id && href) manifest.set(id, { href, mediaType, properties });
  });

  // Attempt to extract cover image
  let coverDataUrl: string | undefined;
  let coverItemId = '';
  opfDoc.querySelectorAll('metadata meta').forEach((meta) => {
    if (meta.getAttribute('name') === 'cover') {
      coverItemId = meta.getAttribute('content') || '';
    }
  });
  let coverMeta = coverItemId ? manifest.get(coverItemId) : undefined;
  if (!coverMeta) {
    for (const entry of manifest.values()) {
      if (entry.properties.includes('cover-image') || (entry.mediaType.startsWith('image/') && entry.href.toLowerCase().includes('cover'))) {
        coverMeta = entry;
        break;
      }
    }
  }
  if (coverMeta && coverMeta.mediaType.startsWith('image/')) {
    const coverPath = resolveRelativePath(opfPath, coverMeta.href);
    const imgEntry = zip.file(coverPath);
    if (imgEntry) {
      try {
        const b64 = await imgEntry.async('base64');
        coverDataUrl = `data:${coverMeta.mediaType};base64,${b64}`;
      } catch {
        // Ignore unreadable cover
      }
    }
  }

  // Parse spine chapters
  const spineRefs = Array.from(opfDoc.querySelectorAll('spine itemref'))
    .map((el) => el.getAttribute('idref') || '')
    .filter(Boolean);

  const chapters: EpubChapter[] = [];
  for (let i = 0; i < spineRefs.length; i++) {
    const item = manifest.get(spineRefs[i]);
    if (!item) continue;
    const chapterPath = resolveRelativePath(opfPath, item.href);
    const entry = zip.file(chapterPath);
    if (!entry) continue;
    const html = await entry.async('string');
    const { heading, blocks } = extractReadableBlocks(html);
    if (blocks.length === 0) continue;
    chapters.push({
      id: `ch_${i + 1}`,
      title: heading || `Chapter ${chapters.length + 1}`,
      blocks,
    });
  }

  if (chapters.length === 0) {
    throw new Error('No readable text chapters were found inside this EPUB.');
  }

  return { title, author, coverDataUrl, chapters };
}
