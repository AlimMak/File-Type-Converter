import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';
import type { PdfOutputFormat } from '../types';

let pdfWorkerConfigured = false;

interface PdfRenderOptions {
  format: PdfOutputFormat;
  quality: number;
  scale: number;
}

export interface RenderedPdfPage {
  pageNumber: number;
  blob: Blob;
  width: number;
  height: number;
  fileName: string;
}

export async function getPdfPageCount(file: File): Promise<number> {
  const pdfDocument = await loadPdfDocument(file);

  try {
    return pdfDocument.numPages;
  } finally {
    await pdfDocument.destroy();
  }
}

export function parsePageSelection(selection: string, pageCount: number): number[] {
  if (!Number.isFinite(pageCount) || pageCount < 1) {
    throw new Error('Could not read PDF page count');
  }

  const normalized = selection.trim();
  if (normalized === '' || normalized.toLowerCase() === 'all') {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }

  const selectedPages = new Set<number>();

  for (const rawToken of normalized.split(',')) {
    const token = rawToken.trim().replace(/\s+/g, '');

    if (token === '') {
      throw new Error('Invalid page selection: empty token');
    }

    const singleMatch = token.match(/^(\d+)$/);
    if (singleMatch) {
      const page = parsePositiveInteger(singleMatch[1], token);
      ensurePageInRange(page, pageCount, token);
      selectedPages.add(page);
      continue;
    }

    const rangeMatch = token.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      const start = parsePositiveInteger(rangeMatch[1], token);
      const end = parsePositiveInteger(rangeMatch[2], token);

      if (start > end) {
        throw new Error(`Invalid page range "${token}": start must be <= end`);
      }

      ensurePageInRange(start, pageCount, token);
      ensurePageInRange(end, pageCount, token);

      for (let page = start; page <= end; page += 1) {
        selectedPages.add(page);
      }

      continue;
    }

    throw new Error(`Invalid page selection token "${token}"`);
  }

  if (selectedPages.size === 0) {
    throw new Error('No pages selected');
  }

  return Array.from(selectedPages).sort((left, right) => left - right);
}

export async function renderPdfPagesToImages(
  file: File,
  pages: number[],
  options: PdfRenderOptions,
): Promise<RenderedPdfPage[]> {
  if (pages.length === 0) {
    throw new Error('No pages selected');
  }

  const pdfDocument = await loadPdfDocument(file);
  const outputFormat = options.format;
  const mimeType = outputFormat === 'jpg' ? 'image/jpeg' : 'image/png';
  const quality = outputFormat === 'jpg' ? clamp(options.quality, 0.1, 1) : undefined;
  const scale = Number.isFinite(options.scale) ? Math.max(0.5, Math.min(4, options.scale)) : 1.5;
  const baseName = sanitizePdfBaseName(file.name);

  try {
    const renderedPages: RenderedPdfPage[] = [];

    for (const pageNumber of pages) {
      if (pageNumber < 1 || pageNumber > pdfDocument.numPages) {
        throw new Error(`Page ${pageNumber} is out of range (1-${pdfDocument.numPages})`);
      }

      const page = await pdfDocument.getPage(pageNumber);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      const context = canvas.getContext('2d');
      if (!context) {
        throw new Error('Could not initialize canvas context for PDF rendering');
      }

      await page.render({
        canvasContext: context,
        viewport,
      }).promise;

      const blob = await canvasToBlob(canvas, mimeType, quality);

      renderedPages.push({
        pageNumber,
        blob,
        width: canvas.width,
        height: canvas.height,
        fileName: `${baseName}_page-${String(pageNumber).padStart(3, '0')}.${outputFormat}`,
      });

      if (typeof page.cleanup === 'function') {
        page.cleanup();
      }
    }

    return renderedPages;
  } finally {
    await pdfDocument.destroy();
  }
}

async function loadPdfDocument(file: File) {
  ensurePdfWorker();

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = getDocument({ data });

  try {
    return await loadingTask.promise;
  } catch (error) {
    await loadingTask.destroy();
    throw error;
  }
}

function ensurePdfWorker(): void {
  if (pdfWorkerConfigured) {
    return;
  }

  GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  pdfWorkerConfigured = true;
}

function parsePositiveInteger(value: string, token: string): number {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`Invalid page selection token "${token}"`);
  }

  return parsed;
}

function ensurePageInRange(page: number, pageCount: number, token: string): void {
  if (page < 1 || page > pageCount) {
    throw new Error(`Page selection "${token}" is out of range (1-${pageCount})`);
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.max(min, Math.min(max, value));
}

async function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (value) => {
        if (!value) {
          reject(new Error('Could not encode PDF page output'));
          return;
        }

        resolve(value);
      },
      mimeType,
      quality,
    );
  });

  return blob;
}

function sanitizePdfBaseName(fileName: string): string {
  const dotIndex = fileName.lastIndexOf('.');
  const withoutExt = dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName;

  const sanitized = withoutExt
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\.+$/g, '')
    .trim();

  return sanitized || 'document';
}
