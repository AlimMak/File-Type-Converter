export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }

  const units = ['B', 'KB', 'MB', 'GB'];
  const base = 1024;
  let value = bytes;
  let unitIndex = 0;

  while (value >= base && unitIndex < units.length - 1) {
    value /= base;
    unitIndex += 1;
  }

  const fractionDigits = value < 10 && unitIndex > 0 ? 1 : 0;
  return `${value.toFixed(fractionDigits)} ${units[unitIndex]}`;
}

export function calculatePercentSaved(originalBytes: number, convertedBytes: number): number {
  if (!Number.isFinite(originalBytes) || originalBytes <= 0) {
    return 0;
  }

  return ((originalBytes - convertedBytes) / originalBytes) * 100;
}

export function formatSavedLabel(percentSaved: number): string {
  if (!Number.isFinite(percentSaved)) {
    return '0.0%';
  }

  if (percentSaved >= 0) {
    return `${percentSaved.toFixed(1)}% saved`;
  }

  return `${Math.abs(percentSaved).toFixed(1)}% larger`;
}

export function formatMimeType(mimeType: string): string {
  if (!mimeType) {
    return 'UNKNOWN';
  }

  if (mimeType.toLowerCase() === 'application/pdf') {
    return 'PDF';
  }

  const value = mimeType.toLowerCase().replace('image/', '');
  return value.toUpperCase();
}
