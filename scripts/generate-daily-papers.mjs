#!/usr/bin/env node
/**
 * Generates Morning (7:00 AM GST) and Evening (9:00 PM GST) editions of
 * "The Daily Papers" from live international & financial RSS feeds.
 *
 * Output: public/daily-papers/latest.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_FILE = path.join(ROOT_DIR, 'public', 'daily-papers', 'latest.json');

const FEEDS = {
  headlines: [
    { source: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
    { source: 'The Guardian', url: 'https://www.theguardian.com/world/rss' },
    { source: 'NPR World', url: 'https://feeds.npr.org/1004/rss.xml' },
  ],
  finance: [
    { source: 'BBC Business', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
    { source: 'CNBC Markets', url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html' },
    { source: 'CNBC Finance', url: 'https://www.cnbc.com/id/10000664/device/rss/rss.html' },
    { source: 'Guardian Business', url: 'https://www.theguardian.com/uk/business/rss' },
  ],
  world: [
    { source: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
    { source: 'Sky News World', url: 'https://feeds.skynews.com/feeds/rss/world.xml' },
    { source: 'The Guardian International', url: 'https://www.theguardian.com/international/rss' },
  ],
};

function decodeEntities(str) {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#8217;|&#x2019;/g, '’')
    .replace(/&#8216;|&#x2018;/g, '‘')
    .replace(/&#8220;|&#x201c;/g, '“')
    .replace(/&#8221;|&#x201d;/g, '”')
    .replace(/&#8211;|&#x2013;/g, '–')
    .replace(/&#8212;|&#x2014;/g, '—')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&nbsp;/g, ' ');
}

function stripHtml(html) {
  return decodeEntities(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(re);
  return match ? match[1] : '';
}

function splitSentences(text) {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12);
}

function buildBriefingText(rawDescription, rawContent, title) {
  const cleanDesc = stripHtml(rawDescription);
  const cleanContent = stripHtml(rawContent);
  const bestFull = cleanContent.length > cleanDesc.length ? cleanContent : cleanDesc;

  if (!bestFull) {
    return {
      summary: `${title}. Open the full dispatch below for the latest reporting from the source newsroom.`,
      expanded:
        'Full article body was not included in the syndication feed. Use the link below to read the complete story directly from the publisher.',
    };
  }

  const sentences = splitSentences(bestFull);
  let summary = sentences.slice(0, 2).join(' ');
  if (!summary) summary = bestFull.slice(0, 260);
  if (summary.length > 290) {
    summary = summary.slice(0, 287).replace(/\s+\S*$/, '') + '…';
  }

  let expanded = sentences.slice(0, 6).join(' ');
  if (!expanded || expanded.length <= summary.length + 25) {
    expanded = bestFull.slice(0, 900);
    if (bestFull.length > 900) {
      expanded = expanded.replace(/\s+\S*$/, '') + '…';
    }
  }

  return { summary, expanded };
}

function parseRssItems(xml, sourceName) {
  const items = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];

  for (const block of itemMatches.slice(0, 12)) {
    const title = stripHtml(extractTag(block, 'title'));
    const link = stripHtml(extractTag(block, 'link'));
    const pubDateRaw = stripHtml(extractTag(block, 'pubDate') || extractTag(block, 'dc:date'));
    const description = extractTag(block, 'description');
    const contentEncoded = extractTag(block, 'content:encoded');

    if (!title || title.length < 10) continue;

    const { summary, expanded } = buildBriefingText(description, contentEncoded, title);
    const parsedDate = pubDateRaw ? new Date(pubDateRaw) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    items.push({
      id: `art_${Buffer.from(`${sourceName}:${title}`).toString('base64url').slice(0, 14)}`,
      title,
      source: sourceName,
      publishedAt,
      summary,
      expanded,
      url: link.startsWith('http') ? link : '',
    });
  }

  return items;
}

async function fetchFeed(feed) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(feed.url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'DuetScribeDailyPapers/1.0 (+https://github.com/gigneshpatel-code/duet-scribe)',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
    });
    if (!res.ok) {
      console.warn(`Feed warning (${feed.source}): HTTP ${res.status}`);
      return [];
    }
    const xml = await res.text();
    return parseRssItems(xml, feed.source);
  } catch (err) {
    console.warn(`Feed fetch skipped (${feed.source}):`, err instanceof Error ? err.message : err);
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

function dedupeAndSelect(articles, seenTitles, limit) {
  const sorted = [...articles].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  );

  // Interleave across sources so no single publisher dominates
  const bySource = new Map();
  for (const art of sorted) {
    const normTitle = art.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!normTitle || seenTitles.has(normTitle)) continue;
    if (!bySource.has(art.source)) bySource.set(art.source, []);
    bySource.get(art.source).push({ art, normTitle });
  }

  const chosen = [];
  const queues = Array.from(bySource.values());
  while (chosen.length < limit && queues.some((q) => q.length > 0)) {
    for (const q of queues) {
      if (chosen.length >= limit) break;
      const next = q.shift();
      if (!next) continue;
      if (seenTitles.has(next.normTitle)) continue;
      seenTitles.add(next.normTitle);
      chosen.push(next.art);
    }
  }
  return chosen;
}

function getUaeDateParts(now = new Date()) {
  // UAE Standard Time is UTC+4 year-round (no DST)
  const uaeMs = now.getTime() + 4 * 60 * 60 * 1000;
  const uae = new Date(uaeMs);
  const yyyy = uae.getUTCFullYear();
  const mm = String(uae.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(uae.getUTCDate()).padStart(2, '0');
  const hour = uae.getUTCHours();

  const weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
    uae.getUTCDay()
  ];
  const monthName = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ][uae.getUTCMonth()];

  // Edition number counted since Jan 1, 2026
  const epochDays = Math.floor((Date.UTC(yyyy, uae.getUTCMonth(), uae.getUTCDate()) - Date.UTC(2026, 0, 1)) / 86_400_000) + 1;

  return {
    dateKey: `${yyyy}-${mm}-${dd}`,
    displayDate: `${weekday}, ${uae.getUTCDate()} ${monthName} ${yyyy}`,
    hour,
    editionNumber: Math.max(1, epochDays),
  };
}

async function loadPreviousEditions() {
  const previousUrl = process.env.PREVIOUS_EDITION_URL;
  if (previousUrl) {
    try {
      const res = await fetch(previousUrl);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.editions)) return json.editions;
      }
    } catch {
      // Ignore network errors when bootstrapping first archive
    }
  }
  try {
    const raw = await fs.readFile(OUTPUT_FILE, 'utf8');
    const json = JSON.parse(raw);
    if (Array.isArray(json.editions)) return json.editions;
  } catch {
    // First run
  }
  return [];
}

const WMO_CONDITIONS = {
  0: 'Clear Sky',
  1: 'Mainly Clear',
  2: 'Partly Cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Mist',
  51: 'Light Drizzle',
  53: 'Drizzle',
  55: 'Heavy Drizzle',
  61: 'Light Rain',
  63: 'Rain',
  65: 'Heavy Rain',
  80: 'Rain Showers',
  95: 'Thunderstorm',
};

async function fetchUaeWeather() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=25.2048&longitude=55.2708&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FDubai&forecast_days=1',
      { signal: controller.signal }
    );
    if (!res.ok) return undefined;
    const data = await res.json();
    const tempC = Math.round(Number(data?.current?.temperature_2m));
    const highC = Math.round(Number(data?.daily?.temperature_2m_max?.[0]));
    const lowC = Math.round(Number(data?.daily?.temperature_2m_min?.[0]));
    const code = Number(data?.current?.weather_code ?? 0);
    if (!Number.isFinite(tempC)) return undefined;
    return {
      location: 'Dubai, UAE',
      tempC,
      highC: Number.isFinite(highC) ? highC : tempC + 2,
      lowC: Number.isFinite(lowC) ? lowC : tempC - 4,
      condition: WMO_CONDITIONS[code] || 'Fair',
    };
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchYahooQuote(symbol, label, prefix = '') {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7_000);
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=2d&interval=1d`,
      {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 DuetScribeDailyPapers/1.0' },
      }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const meta = json?.chart?.result?.[0]?.meta;
    const price = Number(meta?.regularMarketPrice);
    const prev = Number(meta?.chartPreviousClose ?? meta?.previousClose);
    if (!Number.isFinite(price)) return null;
    let changePct;
    let direction = 'flat';
    if (Number.isFinite(prev) && prev > 0) {
      const pct = ((price - prev) / prev) * 100;
      direction = pct > 0.05 ? 'up' : pct < -0.05 ? 'down' : 'flat';
      changePct = `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
    }
    const formatted =
      price >= 1000
        ? `${prefix}${Math.round(price).toLocaleString('en-US')}`
        : `${prefix}${price.toFixed(2)}`;
    return { label, value: formatted, changePct, direction };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchFxRates() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7_000);
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/GBP', {
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = await res.json();
    const rates = data?.rates || {};
    const items = [];
    if (Number.isFinite(rates.AED)) {
      items.push({ label: 'GBP/AED', value: Number(rates.AED).toFixed(2), direction: 'flat' });
    }
    if (Number.isFinite(rates.USD)) {
      items.push({ label: 'GBP/USD', value: Number(rates.USD).toFixed(3), direction: 'flat' });
    }
    return items;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchMarketsSnapshot() {
  const [sp500, ftse, gold, brent, fx] = await Promise.all([
    fetchYahooQuote('^GSPC', 'S&P 500'),
    fetchYahooQuote('^FTSE', 'FTSE 100'),
    fetchYahooQuote('GC=F', 'Gold', '$'),
    fetchYahooQuote('BZ=F', 'Brent', '$'),
    fetchFxRates(),
  ]);
  return [sp500, ftse, gold, brent, ...fx].filter(Boolean);
}

async function main() {
  const argEdition = process.argv.find((a) => a.startsWith('--edition='))?.split('=')[1];
  const now = new Date();
  const uae = getUaeDateParts(now);

  const period =
    argEdition === 'morning' || argEdition === 'evening'
      ? argEdition
      : uae.hour >= 16
        ? 'evening'
        : 'morning';

  const [headlineBatches, financeBatches, worldBatches, weather, markets] = await Promise.all([
    Promise.all(FEEDS.headlines.map(fetchFeed)),
    Promise.all(FEEDS.finance.map(fetchFeed)),
    Promise.all(FEEDS.world.map(fetchFeed)),
    fetchUaeWeather(),
    fetchMarketsSnapshot(),
  ]);

  const seenTitles = new Set();
  const headlines = dedupeAndSelect(headlineBatches.flat(), seenTitles, 5);
  const finance = dedupeAndSelect(financeBatches.flat(), seenTitles, 5);
  const world = dedupeAndSelect(worldBatches.flat(), seenTitles, 5);

  const editionId = `${uae.dateKey}-${period}`;
  const newEdition = {
    id: editionId,
    dateKey: uae.dateKey,
    displayDate: uae.displayDate,
    period,
    editionLabel: period === 'morning' ? 'Morning Edition • 7:00 AM' : 'Evening Edition • 9:00 PM',
    editionNumber: uae.editionNumber,
    generatedAt: now.toISOString(),
    leadHeadline: headlines[0]?.title || world[0]?.title || 'Global Briefing Dispatch',
    ...(weather ? { weather } : {}),
    ...(markets.length > 0 ? { markets } : {}),
    sections: [
      {
        id: 'headlines',
        roman: 'II',
        title: 'Global Headlines',
        subtitle: 'Top international developments curated for rapid briefing',
        articles: headlines,
      },
      {
        id: 'finance',
        roman: 'III',
        title: 'Financial & Markets Briefing',
        subtitle: 'Global equities, central banks, trade & business intelligence',
        articles: finance,
      },
      {
        id: 'world',
        roman: 'IV',
        title: 'World Affairs & Dispatch',
        subtitle: 'Diplomacy, geopolitics & wider international reporting',
        articles: world,
      },
    ],
  };

  const previous = await loadPreviousEditions();
  const merged = [newEdition, ...previous.filter((e) => e && e.id !== editionId)].slice(0, 14);

  const payload = {
    updatedAt: now.toISOString(),
    currentEditionId: editionId,
    editions: merged,
  };

  await fs.mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
  await fs.writeFile(OUTPUT_FILE, JSON.stringify(payload, null, 2) + '\n', 'utf8');

  console.log(
    `Generated ${editionId}: ${headlines.length} headlines, ${finance.length} finance, ${world.length} world, weather=${weather ? `${weather.tempC}C` : 'n/a'}, markets=${markets.length}.`
  );
}

main().catch((err) => {
  console.error('Daily Papers generation failed:', err);
  process.exit(1);
});
