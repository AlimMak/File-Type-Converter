import type { ConversionSettings, ResizeSettings, TargetSizeUnit } from '../types';
import { isGifFile, isLossyOutputFormat, outputFormatToMime } from './support';

export interface ConvertedImageData {
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

const MIN_QUALITY = 0.1;
const MAX_QUALITY = 1;
const TARGET_SEARCH_ITERATIONS = 8;

export async function convertImageFile(
  file: File,
  settings: ConversionSettings,
): Promise<ConvertedImageData> {
  if (isGifFile(file)) {
    const animated = await isAnimatedGif(file);
    if (animated) {
      throw new Error('animated GIF not supported yet');
    }
  }

  const decoded = await decodeImage(file);

  try {
    const targetDimensions = getTargetDimensions(decoded.width, decoded.height, settings.resize);
    const mimeType = outputFormatToMime(settings.outputFormat);
    const lossyOutput = isLossyOutputFormat(settings.outputFormat);

    const blob =
      lossyOutput && settings.compression.mode === 'target-size'
        ? await encodeToTargetSize(
            decoded.source,
            targetDimensions.width,
            targetDimensions.height,
            mimeType,
            settings.compression.targetValue,
            settings.compression.targetUnit,
          )
        : await encodeAtQuality(
            decoded.source,
            targetDimensions.width,
            targetDimensions.height,
            mimeType,
            lossyOutput ? clamp(settings.quality, MIN_QUALITY, MAX_QUALITY) : undefined,
          );

    validateEncodedBlob(blob, mimeType);

    return {
      blob,
      mimeType,
      width: targetDimensions.width,
      height: targetDimensions.height,
    };
  } finally {
    decoded.cleanup();
  }
}

async function encodeAtQuality(
  source: CanvasImageSource,
  width: number,
  height: number,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  return drawAndEncode(source, width, height, mimeType, quality);
}

interface SearchCandidate {
  blob: Blob;
  quality: number;
  distance: number;
}

async function encodeToTargetSize(
  source: CanvasImageSource,
  width: number,
  height: number,
  mimeType: string,
  targetValue: number,
  targetUnit: TargetSizeUnit,
): Promise<Blob> {
  const targetBytes = targetToBytes(targetValue, targetUnit);
  const initialBlob = await encodeAtQuality(source, width, height, mimeType, MIN_QUALITY);
  let bestCandidate: SearchCandidate = {
    blob: initialBlob,
    quality: MIN_QUALITY,
    distance: Math.abs(initialBlob.size - targetBytes),
  };

  const tryQuality = async (quality: number): Promise<Blob> => {
    const clampedQuality = clamp(quality, MIN_QUALITY, MAX_QUALITY);
    const blob = await encodeAtQuality(source, width, height, mimeType, clampedQuality);
    const distance = Math.abs(blob.size - targetBytes);

    if (
      distance < bestCandidate.distance ||
      (distance === bestCandidate.distance && clampedQuality > bestCandidate.quality)
    ) {
      bestCandidate = {
        blob,
        quality: clampedQuality,
        distance,
      };
    }

    return blob;
  };

  await tryQuality(MAX_QUALITY);

  let low = MIN_QUALITY;
  let high = MAX_QUALITY;

  for (let index = 0; index < TARGET_SEARCH_ITERATIONS; index += 1) {
    const quality = (low + high) / 2;
    const blob = await tryQuality(quality);

    if (blob.size > targetBytes) {
      high = quality;
    } else {
      low = quality;
    }
  }

  return bestCandidate.blob;
}

function targetToBytes(targetValue: number, targetUnit: TargetSizeUnit): number {
  const normalizedTarget = Number.isFinite(targetValue) ? Math.max(1, Math.round(targetValue)) : 1;
  const multiplier = targetUnit === 'MB' ? 1024 * 1024 : 1024;
  return normalizedTarget * multiplier;
}

function getTargetDimensions(
  sourceWidth: number,
  sourceHeight: number,
  resize: ResizeSettings,
): { width: number; height: number } {
  if (resize.mode === 'width') {
    const targetWidth = Math.max(1, Math.round(resize.width));
    const ratio = targetWidth / sourceWidth;

    return {
      width: targetWidth,
      height: Math.max(1, Math.round(sourceHeight * ratio)),
    };
  }

  if (resize.mode === 'percentage') {
    const scale = Math.max(1, resize.percentage) / 100;

    return {
      width: Math.max(1, Math.round(sourceWidth * scale)),
      height: Math.max(1, Math.round(sourceHeight * scale)),
    };
  }

  return {
    width: sourceWidth,
    height: sourceHeight,
  };
}

async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          bitmap.close();
        },
      };
    } catch {
      // Fallback to HTMLImageElement decode path for browsers/codecs where createImageBitmap fails.
    }
  }

  if (typeof Image === 'undefined') {
    throw new Error('Image decoding is not available in this browser');
  }

  const objectUrl = URL.createObjectURL(file);
  const image = new Image();

  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => {
        resolve();
      };
      image.onerror = () => {
        reject(new Error('Could not decode this image file'));
      };
      image.src = objectUrl;
    });
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }

  return {
    source: image,
    width: image.naturalWidth,
    height: image.naturalHeight,
    cleanup: () => {
      URL.revokeObjectURL(objectUrl);
    },
  };
}

async function drawAndEncode(
  source: CanvasImageSource,
  width: number,
  height: number,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      const offscreenCanvas = new OffscreenCanvas(width, height);
      const context = offscreenCanvas.getContext('2d');

      if (context) {
        drawToContext(context, source, width, height);
        const blob = await offscreenCanvas.convertToBlob(
          quality === undefined ? { type: mimeType } : { type: mimeType, quality },
        );

        if (blob.size > 0) {
          return blob;
        }
      }
    } catch {
      // Continue with regular canvas fallback.
    }
  }

  if (typeof document === 'undefined') {
    throw new Error('Canvas is not available in this environment');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Could not initialize canvas context');
  }

  drawToContext(context, source, width, height);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (value) => {
        if (!value) {
          reject(new Error('Could not encode output file'));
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

function drawToContext(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
): void {
  context.clearRect(0, 0, width, height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, width, height);
}

function validateEncodedBlob(blob: Blob, expectedMimeType: string): void {
  if (!blob.type) {
    return;
  }

  if (expectedMimeType === 'image/png' || expectedMimeType === 'image/jpeg') {
    return;
  }

  if (blob.type !== expectedMimeType) {
    throw new Error(`${expectedMimeType.replace('image/', '').toUpperCase()} encoding is not supported`);
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.max(min, Math.min(max, value));
}

async function isAnimatedGif(file: File): Promise<boolean> {
  const bytes = new Uint8Array(await file.arrayBuffer());

  if (!hasGifHeader(bytes)) {
    return false;
  }

  if (bytes.length < 13) {
    return false;
  }

  let offset = 6;
  const packedFields = bytes[offset + 4];
  offset += 7;

  if ((packedFields & 0x80) !== 0) {
    const globalColorTableSize = 3 * 2 ** ((packedFields & 0x07) + 1);
    offset += globalColorTableSize;
  }

  let frameCount = 0;

  while (offset < bytes.length) {
    const marker = bytes[offset];
    offset += 1;

    if (marker === 0x3b) {
      break;
    }

    if (marker === 0x2c) {
      frameCount += 1;
      if (frameCount > 1) {
        return true;
      }

      if (offset + 9 > bytes.length) {
        return false;
      }

      const imagePacked = bytes[offset + 8];
      offset += 9;

      if ((imagePacked & 0x80) !== 0) {
        const localColorTableSize = 3 * 2 ** ((imagePacked & 0x07) + 1);
        offset += localColorTableSize;
      }

      if (offset >= bytes.length) {
        return false;
      }

      offset += 1;
      offset = skipSubBlocks(bytes, offset);
      continue;
    }

    if (marker === 0x21) {
      if (offset >= bytes.length) {
        return false;
      }

      offset += 1;
      offset = skipSubBlocks(bytes, offset);
      continue;
    }

    return false;
  }

  return false;
}

function hasGifHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 6) {
    return false;
  }

  const header = String.fromCharCode(...bytes.slice(0, 6));
  return header === 'GIF87a' || header === 'GIF89a';
}

function skipSubBlocks(bytes: Uint8Array, start: number): number {
  let offset = start;

  while (offset < bytes.length) {
    const blockSize = bytes[offset];
    offset += 1;

    if (blockSize === 0) {
      break;
    }

    offset += blockSize;
  }

  return offset;
}
