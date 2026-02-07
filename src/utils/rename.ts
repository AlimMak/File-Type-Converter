import type { RenameContext, RenameSettings } from '../types';
import { getOutputExtension } from './support';

interface NameParts {
  stem: string;
  extension: string;
}

export function buildOutputName(
  originalName: string,
  renameSettings: RenameSettings,
  context: RenameContext,
): string {
  const parts = splitFileName(originalName);
  const extension = getOutputExtension(context.format);

  let stem = parts.stem;

  if (renameSettings.mode === 'suffix') {
    stem = `${parts.stem}${renameSettings.suffix || '_converted'}`;
  }

  if (renameSettings.mode === 'pattern') {
    const pattern = renameSettings.pattern.trim() || '{name}-{width}w';
    const tokens: Record<string, string> = {
      name: parts.stem,
      width: String(context.width),
      height: String(context.height),
      ext: extension,
      index: String(context.index + 1),
    };

    stem = pattern.replace(/\{(name|width|height|ext|index)\}/g, (_, token: string) => {
      return tokens[token] ?? '';
    });
  }

  const normalizedStem = sanitizeStem(stem) || `converted-${context.index + 1}`;
  const expectedSuffix = `.${extension}`;

  if (normalizedStem.toLowerCase().endsWith(expectedSuffix.toLowerCase())) {
    return normalizedStem;
  }

  return `${normalizedStem}${expectedSuffix}`;
}

function splitFileName(name: string): NameParts {
  const index = name.lastIndexOf('.');
  if (index < 0) {
    return {
      stem: name,
      extension: '',
    };
  }

  return {
    stem: name.slice(0, index),
    extension: name.slice(index + 1),
  };
}

function sanitizeStem(stem: string): string {
  const sanitized = stem
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\.+$/g, '')
    .trim();

  return sanitized;
}
