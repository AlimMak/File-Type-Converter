import type { FormatSupport, OutputFormat } from '../types';

const OUTPUT_MIME_TYPES: Record<OutputFormat, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
};

const LOSSY_OUTPUT_FORMATS = new Set<OutputFormat>(['jpg', 'webp', 'avif']);

const INPUT_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'application/pdf',
]);

const INPUT_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'pdf']);

export const INPUT_ACCEPT =
  '.png,.jpg,.jpeg,.webp,.gif,.avif,.pdf,image/png,image/jpeg,image/webp,image/gif,image/avif,application/pdf';

export function outputFormatToMime(format: OutputFormat): string {
  return OUTPUT_MIME_TYPES[format];
}

export function isLossyOutputFormat(format: OutputFormat): boolean {
  return LOSSY_OUTPUT_FORMATS.has(format);
}

export function getOutputExtension(format: OutputFormat): string {
  return format;
}

export function isGifFile(file: Pick<File, 'name' | 'type'>): boolean {
  if (file.type.toLowerCase() === 'image/gif') {
    return true;
  }

  return getFileExtension(file.name) === 'gif';
}

export function isPdfFile(file: Pick<File, 'name' | 'type'>): boolean {
  if (file.type.toLowerCase() === 'application/pdf') {
    return true;
  }

  return getFileExtension(file.name) === 'pdf';
}

export function isSupportedInputFile(file: Pick<File, 'name' | 'type'>): boolean {
  const mimeType = file.type.toLowerCase();
  if (mimeType && INPUT_MIME_TYPES.has(mimeType)) {
    return true;
  }

  const extension = getFileExtension(file.name);
  return INPUT_EXTENSIONS.has(extension);
}

async function canEncodeMimeType(mimeType: string): Promise<boolean> {
  if (typeof document === 'undefined') {
    return false;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 2;

  const context = canvas.getContext('2d');
  if (!context || typeof canvas.toBlob !== 'function') {
    return false;
  }

  context.fillStyle = '#000';
  context.fillRect(0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, mimeType, 0.8);
  });

  if (!blob) {
    return false;
  }

  if (mimeType === 'image/png' || mimeType === 'image/jpeg') {
    return true;
  }

  return blob.type === mimeType;
}

export async function detectOutputFormatSupport(): Promise<FormatSupport> {
  const [png, jpg, webp, avif] = await Promise.all([
    canEncodeMimeType('image/png'),
    canEncodeMimeType('image/jpeg'),
    canEncodeMimeType('image/webp'),
    canEncodeMimeType('image/avif'),
  ]);

  const outputFormats: OutputFormat[] = [];

  if (png) {
    outputFormats.push('png');
  }

  if (jpg) {
    outputFormats.push('jpg');
  }

  if (webp) {
    outputFormats.push('webp');
  }

  if (avif) {
    outputFormats.push('avif');
  }

  if (outputFormats.length === 0) {
    outputFormats.push('png');
  }

  return {
    outputFormats,
    canEncodeWebp: webp,
    canEncodeAvif: avif,
  };
}

function getFileExtension(fileName: string): string {
  const dotIndex = fileName.lastIndexOf('.');
  if (dotIndex < 0 || dotIndex === fileName.length - 1) {
    return '';
  }

  return fileName.slice(dotIndex + 1).toLowerCase();
}
