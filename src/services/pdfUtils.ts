import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  InkStroke,
  Notebook,
  NotebookPageClip,
  PaperTemplate,
  PdfBook,
  StickyNote,
  ThemeMode,
} from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { pdfjsLib };

export function hexToRgbNorm(hex: string): { r: number; g: number; b: number } {
  const cleaned = hex.replace('#', '');
  const num = parseInt(cleaned.length === 3 ? cleaned.replace(/(.)/g, '$1$1') : cleaned, 16);
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

export async function extractPdfMetadataAndCover(
  bytes: ArrayBuffer
): Promise<{ pageCount: number; coverDataUrl?: string }> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice(0) });
  const doc = await loadingTask.promise;
  const pageCount = doc.numPages;
  let coverDataUrl: string | undefined;

  try {
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: 1 });
    const targetWidth = 340;
    const scale = targetWidth / viewport.width;
    const scaled = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(scaled.width);
    canvas.height = Math.round(scaled.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: scaled }).promise;
      coverDataUrl = canvas.toDataURL('image/jpeg', 0.84);
    }
  } catch {
    // Fallback to typographic book cover if thumbnail render fails
  } finally {
    await doc.destroy();
  }

  return { pageCount, coverDataUrl };
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      if (out.length > 0 && out.length < maxLines) out.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width > maxWidth && line) {
        out.push(line);
        if (out.length >= maxLines) return out;
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line && out.length < maxLines) out.push(line);
    if (out.length >= maxLines) break;
  }
  return out;
}

export interface PaperPageMeta {
  heading?: string;
  clipping?: NotebookPageClip;
}

export function drawPaperTemplate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  template: PaperTemplate,
  theme: ThemeMode,
  meta?: PaperPageMeta
): void {
  const bg =
    theme === 'eink'
      ? '#FFFFFF'
      : theme === 'dark'
        ? '#1E1D1A'
        : theme === 'sepia'
          ? '#F5ECD8'
          : '#FCFBF8';
  const line =
    theme === 'eink'
      ? 'rgba(0, 0, 0, 0.22)'
      : theme === 'dark'
        ? 'rgba(235, 229, 218, 0.14)'
        : theme === 'sepia'
          ? 'rgba(92, 68, 42, 0.16)'
          : 'rgba(42, 39, 34, 0.12)';
  const accent =
    theme === 'eink'
      ? 'rgba(0, 0, 0, 0.48)'
      : theme === 'dark'
        ? 'rgba(220, 145, 118, 0.28)'
        : 'rgba(186, 86, 74, 0.25)';

  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const unit = width / 26;

  // If this page carries a clipped Daily Papers story or Reading Highlights digest,
  // typeset it cleanly at the top of the sheet and leave ruled annotation space below.
  if (meta?.clipping) {
    const clip = meta.clipping;
    const padX = width * 0.065;
    const boxW = width - padX * 2;
    const topY = height * 0.045;

    const accentBarColor =
      theme === 'eink'
        ? '#000000'
        : clip.accent === 'amber'
          ? '#A66B24'
          : clip.accent === 'sage'
            ? '#3A6F4F'
            : '#8C232B';
    const inkPrimary =
      theme === 'dark' ? '#EFECE6' : '#1E1C1A';
    const inkMuted =
      theme === 'dark' ? 'rgba(239,236,230,0.62)' : 'rgba(38,34,30,0.58)';
    const inkBody =
      theme === 'dark' ? 'rgba(239,236,230,0.86)' : 'rgba(38,34,30,0.82)';

    // Measure text height dynamically so the clipping card fits neatly
    const eyebrowSize = Math.max(6, Math.round(width * 0.0135));
    const titleSize = Math.max(8, Math.round(width * 0.025));
    const bodySize = Math.max(6, Math.round(width * 0.0165));

    ctx.font = `600 ${titleSize}px Georgia, "Newsreader", serif`;
    const titleLines = wrapCanvasLines(ctx, clip.title, boxW - width * 0.05, 3);

    ctx.font = `${bodySize}px Georgia, "Newsreader", serif`;
    const bodyLines = wrapCanvasLines(ctx, clip.body, boxW - width * 0.05, 11);

    const cardPadding = width * 0.025;
    const boxH = Math.min(
      height * 0.44,
      cardPadding * 2 +
        eyebrowSize * 1.8 +
        titleLines.length * (titleSize * 1.25) +
        bodyLines.length * (bodySize * 1.38) +
        width * 0.022
    );

    // Subtle paper clipping card backdrop
    ctx.fillStyle =
      theme === 'eink'
        ? '#FFFFFF'
        : theme === 'dark'
          ? 'rgba(255, 255, 255, 0.045)'
          : 'rgba(255, 255, 255, 0.72)';
    ctx.strokeStyle = line;
    ctx.lineWidth = Math.max(1, width * 0.0014);
    ctx.fillRect(padX, topY, boxW, boxH);
    ctx.strokeRect(padX, topY, boxW, boxH);

    // Top accent ribbon
    ctx.fillStyle = accentBarColor;
    ctx.fillRect(padX, topY, boxW, Math.max(2, width * 0.005));

    let curY = topY + cardPadding + eyebrowSize;
    const innerX = padX + cardPadding;

    // Eyebrow (Source + Date/Subtitle)
    ctx.fillStyle = accentBarColor;
    ctx.font = `600 ${eyebrowSize}px Inter, system-ui, sans-serif`;
    const eyebrow = [clip.source.toUpperCase(), clip.subtitle?.toUpperCase()]
      .filter(Boolean)
      .join('  •  ');
    ctx.fillText(eyebrow, innerX, curY, boxW - cardPadding * 2);
    curY += titleSize * 1.35;

    // Headline
    ctx.fillStyle = inkPrimary;
    ctx.font = `600 ${titleSize}px Georgia, "Newsreader", serif`;
    for (const tl of titleLines) {
      ctx.fillText(tl, innerX, curY);
      curY += titleSize * 1.24;
    }

    curY += width * 0.006;

    // Clipped body summary
    ctx.fillStyle = inkBody;
    ctx.font = `${bodySize}px Georgia, "Newsreader", serif`;
    for (const bl of bodyLines) {
      if (curY > topY + boxH - cardPadding * 0.4) break;
      ctx.fillText(bl, innerX, curY);
      curY += bodySize * 1.36;
    }

    // Ruled margin notes area below clipping
    const notesHeaderY = topY + boxH + unit * 1.15;
    ctx.fillStyle = inkMuted;
    ctx.font = `600 ${Math.max(6, Math.round(width * 0.013))}px Inter, system-ui, sans-serif`;
    ctx.fillText('NOTES & ANNOTATIONS', padX, notesHeaderY);

    ctx.strokeStyle = line;
    ctx.lineWidth = Math.max(1, width * 0.0011);
    const spacing = unit * 1.08;
    for (let y = notesHeaderY + unit * 0.9; y < height - unit * 0.8; y += spacing) {
      ctx.beginPath();
      ctx.moveTo(padX, y);
      ctx.lineTo(width - padX, y);
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

  if (template === 'lined' || template === 'wide-lined') {
    const spacing = template === 'wide-lined' ? unit * 1.45 : unit * 1.05;
    const topMargin = height * 0.1;
    const leftMargin = width * 0.11;

    ctx.strokeStyle = line;
    ctx.lineWidth = Math.max(1, width * 0.0011);
    for (let y = topMargin; y < height - unit; y += spacing) {
      ctx.beginPath();
      ctx.moveTo(width * 0.04, y);
      ctx.lineTo(width * 0.96, y);
      ctx.stroke();
    }

    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.2, width * 0.0014);
    ctx.beginPath();
    ctx.moveTo(leftMargin, 0);
    ctx.lineTo(leftMargin, height);
    ctx.stroke();
  } else if (template === 'dot-grid') {
    const step = unit * 0.95;
    ctx.fillStyle = line;
    const dotRadius = Math.max(1.1, width * 0.0015);
    for (let y = step; y < height - step * 0.5; y += step) {
      for (let x = step; x < width - step * 0.5; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (template === 'grid') {
    const step = unit * 0.95;
    ctx.strokeStyle = line;
    ctx.lineWidth = Math.max(1, width * 0.001);
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (template === 'cornell') {
    const headerY = height * 0.11;
    const cueX = width * 0.28;
    const summaryY = height * 0.81;
    const spacing = unit * 1.05;

    ctx.strokeStyle = line;
    ctx.lineWidth = Math.max(1, width * 0.0011);
    for (let y = headerY + spacing; y < summaryY; y += spacing) {
      ctx.beginPath();
      ctx.moveTo(cueX, y);
      ctx.lineTo(width * 0.95, y);
      ctx.stroke();
    }
    for (let y = summaryY + spacing; y < height - unit * 0.6; y += spacing) {
      ctx.beginPath();
      ctx.moveTo(width * 0.05, y);
      ctx.lineTo(width * 0.95, y);
      ctx.stroke();
    }

    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.5, width * 0.0018);
    ctx.beginPath();
    ctx.moveTo(width * 0.05, headerY);
    ctx.lineTo(width * 0.95, headerY);
    ctx.moveTo(cueX, headerY);
    ctx.lineTo(cueX, summaryY);
    ctx.moveTo(width * 0.05, summaryY);
    ctx.lineTo(width * 0.95, summaryY);
    ctx.stroke();

    ctx.fillStyle = theme === 'dark' ? 'rgba(235,229,218,0.38)' : 'rgba(42,39,34,0.36)';
    ctx.font = `${Math.round(width * 0.014)}px Inter, sans-serif`;
    ctx.fillText('TOPIC / DATE', width * 0.055, headerY - width * 0.018);
    ctx.fillText('CUES & QUESTIONS', width * 0.055, headerY + width * 0.025);
    ctx.fillText('NOTES', cueX + width * 0.015, headerY + width * 0.025);
    ctx.fillText('SUMMARY', width * 0.055, summaryY + width * 0.024);
  } else if (template === 'planner') {
    const topY = height * 0.1;
    const midX = width * 0.54;
    const spacing = unit * 1.15;

    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.3, width * 0.0015);
    ctx.beginPath();
    ctx.moveTo(width * 0.05, topY);
    ctx.lineTo(width * 0.95, topY);
    ctx.moveTo(midX, topY + unit * 0.5);
    ctx.lineTo(midX, height * 0.94);
    ctx.stroke();

    ctx.fillStyle = theme === 'dark' ? 'rgba(235,229,218,0.45)' : 'rgba(42,39,34,0.45)';
    ctx.font = `600 ${Math.round(width * 0.015)}px Inter, sans-serif`;
    ctx.fillText('DAILY PLAN', width * 0.055, topY - width * 0.02);
    ctx.fillText('PRIORITIES & TASKS', width * 0.055, topY + unit * 0.9);
    ctx.fillText('SCHEDULE & NOTES', midX + width * 0.02, topY + unit * 0.9);

    ctx.strokeStyle = line;
    ctx.lineWidth = Math.max(1, width * 0.0011);
    const boxSize = unit * 0.42;
    for (let i = 0; i < 12; i++) {
      const y = topY + unit * 1.7 + i * spacing;
      if (y > height * 0.92) break;
      ctx.strokeRect(width * 0.055, y - boxSize * 0.85, boxSize, boxSize);
      ctx.beginPath();
      ctx.moveTo(width * 0.055 + boxSize * 1.5, y);
      ctx.lineTo(midX - width * 0.025, y);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(midX + width * 0.02, y);
      ctx.lineTo(width * 0.95, y);
      ctx.stroke();
    }
  } else if (template === 'daily-journal') {
    const padX = width * 0.065;
    const rightX = width - padX;
    const headerY = height * 0.095;
    const sageInk =
      theme === 'eink'
        ? '#000000'
        : theme === 'dark'
          ? 'rgba(155, 206, 174, 0.78)'
          : 'rgba(54, 102, 74, 0.78)';
    const titleInk =
      theme === 'dark' ? 'rgba(242, 238, 230, 0.9)' : 'rgba(32, 39, 34, 0.88)';

    // Eyebrow + Serif Date Heading
    ctx.fillStyle = sageInk;
    ctx.font = `600 ${Math.max(6, Math.round(width * 0.013))}px Inter, system-ui, sans-serif`;
    ctx.fillText('DAILY JOURNAL', padX, headerY - width * 0.036);

    ctx.fillStyle = titleInk;
    ctx.font = `500 ${Math.max(8, Math.round(width * 0.028))}px Georgia, "Newsreader", serif`;
    ctx.fillText(meta?.heading || 'Today’s Page', padX, headerY - width * 0.006);

    // Header rule
    ctx.strokeStyle = sageInk;
    ctx.lineWidth = Math.max(1.2, width * 0.0016);
    ctx.beginPath();
    ctx.moveTo(padX, headerY + width * 0.01);
    ctx.lineTo(rightX, headerY + width * 0.01);
    ctx.stroke();

    // Section 1: TOP 3 PRIORITIES
    const prioLabelY = headerY + unit * 1.35;
    ctx.fillStyle = sageInk;
    ctx.font = `600 ${Math.max(6, Math.round(width * 0.0135))}px Inter, system-ui, sans-serif`;
    ctx.fillText('TOP 3 PRIORITIES', padX, prioLabelY);

    ctx.strokeStyle = line;
    ctx.lineWidth = Math.max(1, width * 0.0012);
    const boxSize = unit * 0.44;
    const prioGap = unit * 1.25;
    for (let i = 0; i < 3; i++) {
      const y = prioLabelY + unit * 1.15 + i * prioGap;
      ctx.strokeRect(padX, y - boxSize * 0.85, boxSize, boxSize);
      ctx.beginPath();
      ctx.moveTo(padX + boxSize * 1.6, y);
      ctx.lineTo(rightX, y);
      ctx.stroke();
    }

    // Section 2: NOTES & THOUGHTS
    const notesStartY = prioLabelY + unit * 1.15 + 3 * prioGap + unit * 0.75;
    const reflectY = height * 0.75;

    ctx.fillStyle = sageInk;
    ctx.font = `600 ${Math.max(6, Math.round(width * 0.0135))}px Inter, system-ui, sans-serif`;
    ctx.fillText('NOTES & THOUGHTS', padX, notesStartY);

    ctx.strokeStyle = line;
    ctx.lineWidth = Math.max(1, width * 0.0011);
    const lineGap = unit * 1.08;
    for (let y = notesStartY + unit * 0.95; y < reflectY - unit * 0.7; y += lineGap) {
      ctx.beginPath();
      ctx.moveTo(padX, y);
      ctx.lineTo(rightX, y);
      ctx.stroke();
    }

    // Section 3: EVENING REFLECTION
    ctx.strokeStyle = sageInk;
    ctx.lineWidth = Math.max(1, width * 0.0013);
    ctx.beginPath();
    ctx.moveTo(padX, reflectY);
    ctx.lineTo(rightX, reflectY);
    ctx.stroke();

    ctx.fillStyle = sageInk;
    ctx.font = `600 ${Math.max(6, Math.round(width * 0.0135))}px Inter, system-ui, sans-serif`;
    ctx.fillText('EVENING REFLECTION', padX, reflectY + unit * 0.95);

    ctx.strokeStyle = line;
    ctx.lineWidth = Math.max(1, width * 0.0011);
    for (let y = reflectY + unit * 1.9; y < height - unit * 0.8; y += lineGap) {
      ctx.beginPath();
      ctx.moveTo(padX, y);
      ctx.lineTo(rightX, y);
      ctx.stroke();
    }
  } else if (template === 'music') {
    ctx.strokeStyle = line;
    ctx.lineWidth = Math.max(1, width * 0.0011);
    const staffGap = unit * 0.34;
    const groupGap = unit * 3.1;
    for (let y = height * 0.1; y < height - unit * 2.5; y += groupGap) {
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(width * 0.06, y + i * staffGap);
        ctx.lineTo(width * 0.94, y + i * staffGap);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

export function drawInkStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: InkStroke[],
  width: number,
  height: number
): void {
  const scaleFactor = width / 1000;

  for (const stroke of strokes) {
    if (!stroke.points.length) continue;
    ctx.save();
    ctx.lineCap = stroke.tool === 'highlighter' ? 'butt' : 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = stroke.color;

    if (stroke.tool === 'highlighter') {
      ctx.globalAlpha = 0.34;
      ctx.globalCompositeOperation = 'multiply';
    } else if (stroke.tool === 'pencil') {
      ctx.globalAlpha = 0.72;
    } else {
      ctx.globalAlpha = 1;
    }

    const pts = stroke.points;
    if (pts.length === 1) {
      const p = pts[0];
      const r = Math.max(1, (stroke.size * scaleFactor * Math.max(0.45, p.p)) / 2);
      ctx.fillStyle = stroke.color;
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }

    if (stroke.tool === 'highlighter') {
      ctx.lineWidth = Math.max(6, stroke.size * scaleFactor * 3.4);
      ctx.beginPath();
      ctx.moveTo(pts[0].x * width, pts[0].y * height);
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const mx = ((prev.x + curr.x) / 2) * width;
        const my = ((prev.y + curr.y) / 2) * height;
        ctx.quadraticCurveTo(prev.x * width, prev.y * height, mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x * width, last.y * height);
      ctx.stroke();
    } else {
      // Smooth variable-pressure segments for pen, fountain pen, and pencil
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[Math.max(0, i - 2)];
        const p1 = pts[i - 1];
        const p2 = pts[i];
        const mid1x = ((p0.x + p1.x) / 2) * width;
        const mid1y = ((p0.y + p1.y) / 2) * height;
        const mid2x = ((p1.x + p2.x) / 2) * width;
        const mid2y = ((p1.y + p2.y) / 2) * height;

        let pressureMult = 0.45 + p2.p * 0.95;
        if (stroke.tool === 'fountain') {
          const dx = Math.abs(p2.x - p1.x);
          const dy = Math.abs(p2.y - p1.y);
          const angleFactor = dy > dx ? 1.28 : 0.65;
          pressureMult = (0.4 + p2.p * 1.1) * angleFactor;
        }
        ctx.lineWidth = Math.max(0.9, stroke.size * scaleFactor * pressureMult);
        ctx.beginPath();
        ctx.moveTo(mid1x, mid1y);
        ctx.quadraticCurveTo(p1.x * width, p1.y * height, mid2x, mid2y);
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}

export async function exportNotebookToPdf(
  notebook: Notebook,
  theme: ThemeMode
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(notebook.title);
  pdfDoc.setCreator('Duet Scribe');
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const pageW = 612;
  const pageH = 792;
  const renderScale = 2;

  for (const nbPage of notebook.pages) {
    const canvas = document.createElement('canvas');
    canvas.width = pageW * renderScale;
    canvas.height = pageH * renderScale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawPaperTemplate(
        ctx,
        canvas.width,
        canvas.height,
        nbPage.template,
        theme === 'dark' ? 'paper' : theme,
        { heading: nbPage.heading, clipping: nbPage.clipping }
      );
      drawInkStrokes(ctx, nbPage.strokes, canvas.width, canvas.height);
    }

    const pngDataUrl = canvas.toDataURL('image/png');
    const pngBytes = await fetch(pngDataUrl).then((r) => r.arrayBuffer());
    const pngImage = await pdfDoc.embedPng(pngBytes);

    const pdfPage = pdfDoc.addPage([pageW, pageH]);
    pdfPage.drawImage(pngImage, { x: 0, y: 0, width: pageW, height: pageH });

    for (const note of nbPage.notes) {
      drawStickyNoteOnPdfPage(pdfPage, note, pageW, pageH, font);
    }
  }

  return pdfDoc.save();
}

function drawStickyNoteOnPdfPage(
  pdfPage: ReturnType<PDFDocument['addPage']>,
  note: StickyNote,
  pageW: number,
  pageH: number,
  font: Awaited<ReturnType<PDFDocument['embedFont']>>
) {
  if (!note.text.trim()) return;
  const boxW = Math.min(180, pageW * 0.34);
  const lines = wrapText(note.text.trim(), 28).slice(0, 6);
  const boxH = 22 + lines.length * 13;
  const x = Math.min(Math.max(14, note.x * pageW), pageW - boxW - 14);
  const yTop = pageH - note.y * pageH;
  const y = Math.max(14, Math.min(yTop - boxH, pageH - boxH - 14));

  const fillMap = {
    amber: rgb(0.99, 0.95, 0.8),
    sage: rgb(0.89, 0.95, 0.89),
    sky: rgb(0.89, 0.94, 0.99),
    rose: rgb(0.99, 0.9, 0.91),
  };

  pdfPage.drawRectangle({
    x,
    y,
    width: boxW,
    height: boxH,
    color: fillMap[note.color] || fillMap.amber,
    borderColor: rgb(0.55, 0.5, 0.42),
    borderWidth: 0.75,
    opacity: 0.94,
  });

  lines.forEach((line, idx) => {
    pdfPage.drawText(line, {
      x: x + 8,
      y: y + boxH - 16 - idx * 13,
      size: 9.5,
      font,
      color: rgb(0.15, 0.14, 0.12),
    });
  });
}

function wrapText(text: string, maxChars: number): string[] {
  const result: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/);
    let line = '';
    for (const w of words) {
      if ((line + ' ' + w).trim().length > maxChars) {
        if (line) result.push(line);
        line = w;
      } else {
        line = (line + ' ' + w).trim();
      }
    }
    if (line) result.push(line);
  }
  return result;
}

export async function exportAnnotatedPdf(
  originalBytes: ArrayBuffer,
  book: PdfBook
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(originalBytes.slice(0));
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();

  pages.forEach((pdfPage, index) => {
    const pageNum = index + 1;
    const ann = book.annotations[pageNum];
    if (!ann) return;
    const { width, height } = pdfPage.getSize();
    const scaleFactor = width / 1000;

    for (const stroke of ann.strokes) {
      if (stroke.points.length < 2) continue;
      const c = hexToRgbNorm(stroke.color);
      const color = rgb(c.r, c.g, c.b);
      const opacity = stroke.tool === 'highlighter' ? 0.3 : stroke.tool === 'pencil' ? 0.75 : 0.96;
      const thickness =
        stroke.tool === 'highlighter'
          ? Math.max(6, stroke.size * scaleFactor * 3.2)
          : Math.max(0.8, stroke.size * scaleFactor);

      for (let i = 1; i < stroke.points.length; i++) {
        const a = stroke.points[i - 1];
        const b = stroke.points[i];
        pdfPage.drawLine({
          start: { x: a.x * width, y: height - a.y * height },
          end: { x: b.x * width, y: height - b.y * height },
          thickness,
          color,
          opacity,
        });
      }
    }

    for (const note of ann.notes) {
      drawStickyNoteOnPdfPage(pdfPage, note, width, height, font);
    }
  });

  return pdfDoc.save();
}

export function triggerFileDownload(bytes: Uint8Array, filename: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function buildTypesetPdf(
  title: string,
  subtitle: string,
  author: string,
  chapters: Array<{ heading: string; paragraphs: string[] }>
): Promise<ArrayBuffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(title);
  pdfDoc.setAuthor(author);

  const serif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const serifItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const pageW = 540;
  const pageH = 720;

  // Cover page
  const cover = pdfDoc.addPage([pageW, pageH]);
  cover.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(0.97, 0.96, 0.93) });
  cover.drawRectangle({
    x: 34,
    y: 34,
    width: pageW - 68,
    height: pageH - 68,
    borderColor: rgb(0.22, 0.2, 0.18),
    borderWidth: 1.1,
  });
  cover.drawLine({
    start: { x: 64, y: pageH - 130 },
    end: { x: 140, y: pageH - 130 },
    thickness: 2,
    color: rgb(0.66, 0.44, 0.22),
  });
  cover.drawText('DUET SCRIBE EDITION', {
    x: 64,
    y: pageH - 114,
    size: 10,
    font: sans,
    color: rgb(0.45, 0.42, 0.37),
  });

  const titleLines = wrapText(title, 26);
  titleLines.forEach((line, idx) => {
    cover.drawText(line, {
      x: 64,
      y: pageH - 190 - idx * 42,
      size: 32,
      font: serifBold,
      color: rgb(0.11, 0.1, 0.09),
    });
  });

  const subLines = wrapText(subtitle, 54);
  subLines.forEach((line, idx) => {
    cover.drawText(line, {
      x: 64,
      y: pageH - 310 - idx * 20,
      size: 13.5,
      font: serifItalic,
      color: rgb(0.32, 0.29, 0.25),
    });
  });

  cover.drawText(author, {
    x: 64,
    y: 86,
    size: 13,
    font: serif,
    color: rgb(0.2, 0.19, 0.17),
  });

  // Content pages
  chapters.forEach((ch, idx) => {
    const p = pdfDoc.addPage([pageW, pageH]);
    p.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(0.99, 0.985, 0.97) });
    p.drawText(title.toUpperCase(), {
      x: 56,
      y: pageH - 44,
      size: 8.5,
      font: sans,
      color: rgb(0.5, 0.47, 0.42),
    });
    p.drawText(`${idx + 2}`, {
      x: pageW - 64,
      y: pageH - 44,
      size: 9,
      font: sans,
      color: rgb(0.5, 0.47, 0.42),
    });
    p.drawLine({
      start: { x: 56, y: pageH - 54 },
      end: { x: pageW - 56, y: pageH - 54 },
      thickness: 0.5,
      color: rgb(0.84, 0.81, 0.76),
    });

    p.drawText(ch.heading, {
      x: 56,
      y: pageH - 102,
      size: 20,
      font: serifBold,
      color: rgb(0.12, 0.11, 0.1),
    });

    let cursorY = pageH - 138;
    for (const para of ch.paragraphs) {
      const lines = wrapText(para, 66);
      for (const line of lines) {
        if (cursorY < 76) break;
        p.drawText(line, {
          x: 56,
          y: cursorY,
          size: 12.5,
          font: serif,
          color: rgb(0.16, 0.15, 0.14),
        });
        cursorY -= 20;
      }
      cursorY -= 12;
    }
  });

  const saved = await pdfDoc.save();
  const ab = new ArrayBuffer(saved.byteLength);
  new Uint8Array(ab).set(saved);
  return ab;
}

export async function generateStarterPdfBooks(): Promise<
  Array<{ title: string; author: string; bytes: ArrayBuffer }>
> {
  const guideBytes = await buildTypesetPdf(
    'Duet Scribe Field Guide',
    'A calm, tactile reading & handwriting studio built for your Lenovo Chromebook Duet 9.',
    'Duet Scribe Studio',
    [
      {
        heading: '1. Writing Directly on Books & Paper',
        paragraphs: [
          'Pick up your USI stylus or use touch and mouse to mark passages directly on this page. Every pen stroke, fountain nib flourish, and highlighter sweep is saved automatically in page-relative coordinates so your handwriting stays sharp at any zoom level or tablet orientation.',
          'Tap the Stylus-Only toggle in the floating pen dock to enable palm rejection while resting your hand on your Chromebook Duet screen. When Stylus-Only is active, your pen writes ink while your finger glides smoothly to turn pages and scroll.',
          'Try highlighting this paragraph with the translucent amber highlighter, or switch to the Sticky Note tool and tap the margin to pin a collapsible reading note.',
        ],
      },
      {
        heading: '2. Bringing Your PDF Library & Google Drive Together',
        paragraphs: [
          'Use the Import PDF button in the Library view to pull any PDF book, textbook, sheet music, or contract straight from your Chromebook Files app onto your bookshelf. Cover thumbnails and reading progress update automatically.',
          'Open the Google Drive tab to connect your Google Drive account. Once connected, you can pick PDFs directly through Google Picker, read and mark them up offline on your Duet 9, and export annotated PDFs or multi-page notebooks back to Google Drive.',
        ],
      },
      {
        heading: '3. Margin Practice Space',
        paragraphs: [
          'Use the open space below to test your pen pressure, fountain pen angle, pencil shading, and stroke eraser right on this page.',
          'When you are finished annotating any book, open the top Export menu to download a standard PDF with all of your handwriting and sticky notes embedded—or save it directly to Google Drive.',
        ],
      },
    ]
  );

  const essayBytes = await buildTypesetPdf(
    'The Art of Slow Reading',
    'Notes on deep focus, marginalia, and thinking with a pen in hand.',
    'Clara Whitfield',
    [
      {
        heading: 'I. Marginalia as Conversation',
        paragraphs: [
          'For centuries, serious readers did not keep their books pristine. They carried pencils into libraries, underlined sentences that startled them, drew stars beside half-formed arguments, and wrote counter-questions in the white margins.',
          'To read with a stylus in hand transforms a passive scroll into a dialogue. When a passage makes you pause, circling a phrase or pinning a brief note anchors the idea in memory far more durably than reading at speed.',
        ],
      },
      {
        heading: 'II. Paper Calm in a Noisy World',
        paragraphs: [
          'Digital devices often invite fragmentation—too many tabs, bright glare, and competing alerts. Switching your display into Paper White, Warm Sepia, or Dark Ink quiets the surface so attention returns to typography and ink.',
          'Try flipping your Chromebook Duet into portrait tablet mode or two-page landscape spread, tucking the writing dock to your preferred hand, and reading ten uninterrupted pages before checking any other window.',
        ],
      },
    ]
  );

  return [
    { title: 'Duet Scribe Field Guide', author: 'Duet Scribe Studio', bytes: guideBytes },
    { title: 'The Art of Slow Reading', author: 'Clara Whitfield', bytes: essayBytes },
  ];
}

export async function exportDailyPaperToPdf(
  edition: import('../types').DailyPaperEdition,
  calendarEvents: { today: import('../types').CalendarEventItem[]; tomorrow: import('../types').CalendarEventItem[] },
  userNotes: import('../types').DailyPaperUserNotes
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`The Daily Papers — ${edition.displayDate} (${edition.period})`);
  pdfDoc.setCreator('Duet Scribe');

  const serif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const serifItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const pageW = 612;
  const pageH = 792;
  const marginX = 50;

  let page = pdfDoc.addPage([pageW, pageH]);
  let cursorY = pageH - 48;

  const paintPageBg = (p: ReturnType<PDFDocument['addPage']>) => {
    p.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(0.985, 0.978, 0.962) });
  };
  paintPageBg(page);

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < 54) {
      page = pdfDoc.addPage([pageW, pageH]);
      paintPageBg(page);
      cursorY = pageH - 52;
    }
  };

  // Masthead
  page.drawRectangle({ x: marginX, y: cursorY - 12, width: pageW - marginX * 2, height: 22, color: rgb(0.42, 0.12, 0.14) });
  page.drawText(`MINISTERIAL DAILY BRIEFING  •  ${edition.editionLabel.toUpperCase()}`, {
    x: marginX + 12,
    y: cursorY - 5,
    size: 8.5,
    font: sans,
    color: rgb(0.97, 0.95, 0.9),
  });
  cursorY -= 44;

  page.drawText('THE DAILY PAPERS', {
    x: marginX,
    y: cursorY,
    size: 26,
    font: serifBold,
    color: rgb(0.11, 0.1, 0.09),
  });
  cursorY -= 18;
  page.drawText(`No. ${edition.editionNumber}  •  ${edition.displayDate}`, {
    x: marginX,
    y: cursorY,
    size: 10.5,
    font: serifItalic,
    color: rgb(0.38, 0.34, 0.29),
  });
  cursorY -= 10;
  page.drawLine({ start: { x: marginX, y: cursorY }, end: { x: pageW - marginX, y: cursorY }, thickness: 1.5, color: rgb(0.18, 0.16, 0.14) });
  cursorY -= 24;

  // Section I: The Diary
  const diaryList = edition.period === 'evening' ? calendarEvents.tomorrow : calendarEvents.today;
  page.drawText(
    edition.period === 'evening' ? 'I. TOMORROW’S DIARY' : 'I. TODAY’S DIARY',
    { x: marginX, y: cursorY, size: 13, font: serifBold, color: rgb(0.42, 0.12, 0.14) }
  );
  cursorY -= 16;

  if (diaryList.length === 0) {
    page.drawText('No scheduled engagements recorded for this diary window.', {
      x: marginX,
      y: cursorY,
      size: 10,
      font: serifItalic,
      color: rgb(0.4, 0.37, 0.33),
    });
    cursorY -= 20;
  } else {
    for (const ev of diaryList.slice(0, 10)) {
      ensureSpace(26);
      const timeLabel = ev.isAllDay
        ? 'ALL DAY'
        : new Date(ev.startIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      page.drawText(`${timeLabel}  —  ${ev.summary.slice(0, 74)}`, {
        x: marginX,
        y: cursorY,
        size: 10.5,
        font: serifBold,
        color: rgb(0.14, 0.13, 0.11),
      });
      cursorY -= 15;
    }
    cursorY -= 8;
  }

  // News sections
  for (const sec of edition.sections) {
    ensureSpace(46);
    page.drawLine({ start: { x: marginX, y: cursorY + 6 }, end: { x: pageW - marginX, y: cursorY + 6 }, thickness: 0.6, color: rgb(0.75, 0.71, 0.65) });
    cursorY -= 12;
    page.drawText(`${sec.roman}. ${sec.title.toUpperCase()}`, {
      x: marginX,
      y: cursorY,
      size: 13,
      font: serifBold,
      color: rgb(0.42, 0.12, 0.14),
    });
    cursorY -= 18;

    for (const art of sec.articles) {
      const titleLines = wrapText(art.title, 76);
      const summaryLines = wrapText(art.summary, 90);
      ensureSpace(16 + titleLines.length * 14 + summaryLines.length * 13);

      for (const line of titleLines) {
        page.drawText(line, { x: marginX, y: cursorY, size: 11.5, font: serifBold, color: rgb(0.11, 0.1, 0.09) });
        cursorY -= 14;
      }
      page.drawText(art.source.toUpperCase(), { x: marginX, y: cursorY, size: 8, font: sans, color: rgb(0.48, 0.44, 0.39) });
      cursorY -= 13;
      for (const line of summaryLines) {
        page.drawText(line, { x: marginX, y: cursorY, size: 10, font: serif, color: rgb(0.2, 0.19, 0.17) });
        cursorY -= 13;
      }
      cursorY -= 9;
    }
  }

  // Section V: Minister's Margin & Notes Page
  const notesPage = pdfDoc.addPage([pageW, pageH]);
  const canvas = document.createElement('canvas');
  canvas.width = pageW * 2;
  canvas.height = pageH * 2;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawPaperTemplate(ctx, canvas.width, canvas.height, 'lined', 'paper');
    drawInkStrokes(ctx, userNotes.strokes, canvas.width, canvas.height);
  }
  const pngUrl = canvas.toDataURL('image/png');
  const pngBytes = await fetch(pngUrl).then((r) => r.arrayBuffer());
  const pngImg = await pdfDoc.embedPng(pngBytes);
  notesPage.drawImage(pngImg, { x: 0, y: 0, width: pageW, height: pageH });

  notesPage.drawText(`V. MINISTER'S NOTES — ${edition.displayDate.toUpperCase()}`, {
    x: marginX,
    y: pageH - 42,
    size: 11,
    font: serifBold,
    color: rgb(0.42, 0.12, 0.14),
  });

  if (userNotes.typedNotes.trim()) {
    const typedLines = wrapText(userNotes.typedNotes.trim(), 80).slice(0, 18);
    typedLines.forEach((line, i) => {
      notesPage.drawText(line, {
        x: 78,
        y: pageH - 96 - i * 18,
        size: 10.5,
        font: serif,
        color: rgb(0.14, 0.13, 0.11),
      });
    });
  }

  for (const sticky of userNotes.notes) {
    drawStickyNoteOnPdfPage(notesPage, sticky, pageW, pageH, sans);
  }

  return pdfDoc.save();
}
