import { zipSync } from 'fflate';

export interface ZipEntry {
  name: string;
  blob: Blob;
}

export async function createZipBlob(entries: ZipEntry[]): Promise<Blob> {
  const payload: Record<string, Uint8Array> = {};

  for (const entry of ensureUniqueNames(entries)) {
    const buffer = await entry.blob.arrayBuffer();
    payload[entry.name] = new Uint8Array(buffer);
  }

  const zippedData = zipSync(payload, { level: 6 });
  const blobData = new Uint8Array(zippedData.byteLength);
  blobData.set(zippedData);
  return new Blob([blobData], { type: 'application/zip' });
}

export async function downloadZip(entries: ZipEntry[], zipName = 'converted-images.zip'): Promise<void> {
  const zipBlob = await createZipBlob(entries);
  downloadBlob(zipBlob, zipName);
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = fileName;
  link.rel = 'noopener';
  link.click();

  window.setTimeout(() => {
    URL.revokeObjectURL(downloadUrl);
  }, 1000);
}

function ensureUniqueNames(entries: ZipEntry[]): ZipEntry[] {
  const seen = new Map<string, number>();

  return entries.map((entry) => {
    const normalized = entry.name.trim() || 'converted-file';
    const count = seen.get(normalized) ?? 0;

    if (count === 0) {
      seen.set(normalized, 1);
      return {
        name: normalized,
        blob: entry.blob,
      };
    }

    let attempt = count + 1;
    let candidate = buildIncrementedName(normalized, attempt);

    while (seen.has(candidate)) {
      attempt += 1;
      candidate = buildIncrementedName(normalized, attempt);
    }

    seen.set(normalized, attempt);
    seen.set(candidate, 1);

    return {
      name: candidate,
      blob: entry.blob,
    };
  });
}

function buildIncrementedName(fileName: string, suffix: number): string {
  const dotIndex = fileName.lastIndexOf('.');

  if (dotIndex <= 0) {
    return `${fileName} (${suffix})`;
  }

  const base = fileName.slice(0, dotIndex);
  const extension = fileName.slice(dotIndex);
  return `${base} (${suffix})${extension}`;
}
