import React, { useEffect, useRef } from 'react';
import { NotebookPage } from '../types';
import { drawInkStrokes, drawPaperTemplate } from '../services/pdfUtils';

interface NotebookThumbProps {
  page?: NotebookPage;
  className?: string;
}

export const NotebookThumb: React.FC<NotebookThumbProps> = ({ page, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !page) return;
    const w = 180;
    const h = 232;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    drawPaperTemplate(ctx, w, h, page.template, 'paper', {
      heading: page.heading,
      clipping: page.clipping,
    });
    drawInkStrokes(ctx, page.strokes || [], w, h);
  }, [page]);

  if (!page) return null;

  return (
    <canvas
      ref={canvasRef}
      className={`block h-full w-full object-cover ${className}`}
      aria-hidden="true"
    />
  );
};
