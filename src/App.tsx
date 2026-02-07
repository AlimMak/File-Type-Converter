import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Dropzone from './components/Dropzone';
import FileList from './components/FileList';
import ProgressBar from './components/ProgressBar';
import ResultsPanel from './components/ResultsPanel';
import SettingsPanel from './components/SettingsPanel';
import type { ConversionSettings, FormatSupport, OutputFormat, QueueItem } from './types';
import { mapWithConcurrency } from './utils/concurrency';
import { convertImageFile } from './utils/convert';
import { calculatePercentSaved } from './utils/format';
import { buildOutputName } from './utils/rename';
import { detectOutputFormatSupport, isLossyOutputFormat, isSupportedInputFile } from './utils/support';
import { downloadBlob, downloadZip } from './utils/zip';

const SETTINGS_STORAGE_KEY = 'file-type-converter-settings-v1';

const DEFAULT_SETTINGS: ConversionSettings = {
  outputFormat: 'webp',
  quality: 0.82,
  resize: {
    mode: 'original',
    width: 1920,
    percentage: 100,
  },
  rename: {
    mode: 'suffix',
    suffix: '_converted',
    pattern: '{name}-{width}w',
  },
  compression: {
    mode: 'quality',
    targetValue: 300,
    targetUnit: 'KB',
  },
  concurrency: 3,
};

const DEFAULT_SUPPORT: FormatSupport = {
  outputFormats: ['png', 'jpg', 'webp'],
  canEncodeWebp: true,
  canEncodeAvif: false,
};

function App() {
  const [settings, setSettings] = useState<ConversionSettings>(() => loadStoredSettings());
  const [support, setSupport] = useState<FormatSupport>(DEFAULT_SUPPORT);
  const [items, setItems] = useState<QueueItem[]>([]);
  const [isConverting, setIsConverting] = useState(false);
  const [processedCount, setProcessedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);

  const itemsRef = useRef<QueueItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    return () => {
      for (const item of itemsRef.current) {
        revokePreview(item.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    let canceled = false;

    void detectOutputFormatSupport()
      .then((detectedSupport) => {
        if (canceled) {
          return;
        }

        setSupport(detectedSupport);
        setSettings((previous) => {
          if (detectedSupport.outputFormats.includes(previous.outputFormat)) {
            return previous;
          }

          return {
            ...previous,
            outputFormat: detectedSupport.outputFormats[0],
          };
        });
      })
      .catch(() => {
        if (!canceled) {
          setSupport(DEFAULT_SUPPORT);
        }
      });

    return () => {
      canceled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  const statusSummary = useMemo(() => {
    const summary = {
      queued: 0,
      converting: 0,
      done: 0,
      failed: 0,
    };

    for (const item of items) {
      summary[item.status] += 1;
    }

    return summary;
  }, [items]);

  const convertibleItems = useMemo(
    () => items.filter((item) => isSupportedInputFile(item.file)),
    [items],
  );

  const addFiles = useCallback((files: File[]) => {
    if (files.length === 0) {
      return;
    }

    setItems((previous) => {
      const next = [...previous];

      for (const file of files) {
        const supported = isSupportedInputFile(file);
        next.push({
          id: createQueueId(),
          file,
          previewUrl: supported ? URL.createObjectURL(file) : '',
          status: supported ? 'queued' : 'failed',
          error: supported ? undefined : 'Unsupported file type. Use PNG, JPG, WEBP, GIF, or AVIF.',
        });
      }

      return next;
    });
  }, []);

  const removeFile = useCallback((id: string) => {
    setItems((previous) => {
      const target = previous.find((item) => item.id === id);
      if (target) {
        revokePreview(target.previewUrl);
      }

      return previous.filter((item) => item.id !== id);
    });
  }, []);

  const runConversion = useCallback(async () => {
    if (isConverting || convertibleItems.length === 0) {
      return;
    }

    const lossyOutput = isLossyOutputFormat(settings.outputFormat);

    const activeSettings: ConversionSettings = {
      ...settings,
      resize: { ...settings.resize },
      rename: { ...settings.rename },
      compression: {
        ...settings.compression,
        mode: lossyOutput ? settings.compression.mode : 'quality',
      },
    };

    setIsConverting(true);
    setProcessedCount(0);
    setTotalCount(convertibleItems.length);
    setItems((previous) =>
      previous.map((item) => {
        if (!isSupportedInputFile(item.file)) {
          return item;
        }

        return {
          ...item,
          status: 'queued',
          error: undefined,
          result: undefined,
        };
      }),
    );

    try {
      await mapWithConcurrency(convertibleItems, activeSettings.concurrency, async (item, index) => {
        setItems((previous) =>
          previous.map((current) =>
            current.id === item.id
              ? {
                  ...current,
                  status: 'converting',
                  error: undefined,
                }
              : current,
          ),
        );

        try {
          const converted = await convertImageFile(item.file, activeSettings);
          const fileName = buildOutputName(item.file.name, activeSettings.rename, {
            width: converted.width,
            height: converted.height,
            format: activeSettings.outputFormat,
            index,
          });

          const result = {
            blob: converted.blob,
            mimeType: converted.mimeType,
            width: converted.width,
            height: converted.height,
            fileName,
            size: converted.blob.size,
            savedPercent: calculatePercentSaved(item.file.size, converted.blob.size),
          };

          setItems((previous) =>
            previous.map((current) =>
              current.id === item.id
                ? {
                    ...current,
                    status: 'done',
                    error: undefined,
                    result,
                  }
                : current,
            ),
          );
        } catch (error) {
          setItems((previous) =>
            previous.map((current) =>
              current.id === item.id
                ? {
                    ...current,
                    status: 'failed',
                    error: getErrorMessage(error),
                    result: undefined,
                  }
                : current,
            ),
          );
        } finally {
          setProcessedCount((value) => value + 1);
        }
      });
    } finally {
      setIsConverting(false);
    }
  }, [convertibleItems, isConverting, settings]);

  const downloadSingle = useCallback(
    (id: string) => {
      const target = items.find((item) => item.id === id);
      if (!target?.result) {
        return;
      }

      downloadBlob(target.result.blob, target.result.fileName);
    },
    [items],
  );

  const downloadAll = useCallback(async () => {
    const entries = items
      .map((item) => item.result)
      .filter((result): result is NonNullable<QueueItem['result']> => Boolean(result))
      .map((result) => ({
        name: result.fileName,
        blob: result.blob,
      }));

    if (entries.length === 0 || isDownloadingZip) {
      return;
    }

    setIsDownloadingZip(true);

    try {
      await downloadZip(entries);
    } finally {
      setIsDownloadingZip(false);
    }
  }, [isDownloadingZip, items]);

  const canConvert = convertibleItems.length > 0;

  return (
    <div className="min-h-screen text-slate-100">
      <main className="mx-auto w-full max-w-7xl px-4 py-8 lg:px-8">
        <header className="mb-6 rounded-3xl border border-slate-800/80 bg-slate-900/60 p-6">
          <p className="mb-1 text-xs uppercase tracking-[0.22em] text-cyan-300">Offline image conversion</p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 md:text-3xl">
            File Type Converter
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">
            Convert multiple images in-browser, tune output quality and size, then download each file or a ZIP.
          </p>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1.25fr_0.9fr]">
          <section className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-400">
              1) Dropzone + file list
            </h2>
            <Dropzone onFilesAdded={addFiles} disabled={isConverting} />

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4">
              <div className="mb-3 flex flex-wrap gap-2 text-xs">
                <StatusChip label="Queued" value={statusSummary.queued} tone="slate" />
                <StatusChip label="Converting" value={statusSummary.converting} tone="cyan" />
                <StatusChip label="Done" value={statusSummary.done} tone="emerald" />
                <StatusChip label="Failed" value={statusSummary.failed} tone="rose" />
              </div>
              <FileList items={items} onRemove={removeFile} />
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-400">
              2) Conversion settings
            </h2>
            <SettingsPanel
              settings={settings}
              supportedFormats={support.outputFormats}
              disabled={isConverting}
              canConvert={canConvert}
              onSettingsChange={setSettings}
              onConvert={() => {
                void runConversion();
              }}
            />
          </section>
        </div>

        <section className="mt-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-400">
            3) Results + download
          </h2>
          <ProgressBar total={totalCount} processed={processedCount} isActive={isConverting} />
          <ResultsPanel
            items={items}
            isDownloadingZip={isDownloadingZip}
            onDownloadOne={downloadSingle}
            onDownloadAll={() => {
              void downloadAll();
            }}
          />
        </section>
      </main>
    </div>
  );
}

interface StatusChipProps {
  label: string;
  value: number;
  tone: 'slate' | 'cyan' | 'emerald' | 'rose';
}

function StatusChip({ label, value, tone }: StatusChipProps) {
  const classes: Record<StatusChipProps['tone'], string> = {
    slate: 'border-slate-700 bg-slate-800/60 text-slate-200',
    cyan: 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300',
    emerald: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300',
    rose: 'border-rose-500/50 bg-rose-500/10 text-rose-300',
  };

  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 ${classes[tone]}`}>
      <span className="text-[11px]">{label}</span>
      <span className="font-mono text-xs">{value}</span>
    </span>
  );
}

function loadStoredSettings(): ConversionSettings {
  if (typeof window === 'undefined') {
    return DEFAULT_SETTINGS;
  }

  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_SETTINGS;
    }

    const parsed = JSON.parse(raw) as Partial<ConversionSettings>;
    return normalizeSettings(parsed);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function normalizeSettings(input: Partial<ConversionSettings>): ConversionSettings {
  return {
    outputFormat: isOutputFormat(input.outputFormat) ? input.outputFormat : DEFAULT_SETTINGS.outputFormat,
    quality: clampNumber(input.quality, 0.1, 1, DEFAULT_SETTINGS.quality),
    resize: {
      mode: isResizeMode(input.resize?.mode) ? input.resize.mode : DEFAULT_SETTINGS.resize.mode,
      width: clampInteger(input.resize?.width, 1, 20000, DEFAULT_SETTINGS.resize.width),
      percentage: clampInteger(
        input.resize?.percentage,
        1,
        500,
        DEFAULT_SETTINGS.resize.percentage,
      ),
    },
    rename: {
      mode: isRenameMode(input.rename?.mode) ? input.rename.mode : DEFAULT_SETTINGS.rename.mode,
      suffix: typeof input.rename?.suffix === 'string' ? input.rename.suffix : DEFAULT_SETTINGS.rename.suffix,
      pattern:
        typeof input.rename?.pattern === 'string' ? input.rename.pattern : DEFAULT_SETTINGS.rename.pattern,
    },
    compression: {
      mode: isCompressionMode(input.compression?.mode)
        ? input.compression.mode
        : DEFAULT_SETTINGS.compression.mode,
      targetValue: clampInteger(
        input.compression?.targetValue,
        1,
        100000,
        DEFAULT_SETTINGS.compression.targetValue,
      ),
      targetUnit: isTargetSizeUnit(input.compression?.targetUnit)
        ? input.compression.targetUnit
        : DEFAULT_SETTINGS.compression.targetUnit,
    },
    concurrency: clampInteger(input.concurrency, 1, 6, DEFAULT_SETTINGS.concurrency),
  };
}

function isOutputFormat(value: unknown): value is OutputFormat {
  return value === 'png' || value === 'jpg' || value === 'webp' || value === 'avif';
}

function isResizeMode(value: unknown): value is ConversionSettings['resize']['mode'] {
  return value === 'original' || value === 'width' || value === 'percentage';
}

function isRenameMode(value: unknown): value is ConversionSettings['rename']['mode'] {
  return value === 'keep' || value === 'suffix' || value === 'pattern';
}

function isCompressionMode(value: unknown): value is ConversionSettings['compression']['mode'] {
  return value === 'quality' || value === 'target-size';
}

function isTargetSizeUnit(value: unknown): value is ConversionSettings['compression']['targetUnit'] {
  return value === 'KB' || value === 'MB';
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return fallback;
  }

  return Math.max(min, Math.min(max, value));
}

function clampInteger(value: unknown, min: number, max: number, fallback: number): number {
  const clamped = clampNumber(value, min, max, fallback);
  return Math.round(clamped);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  return 'Conversion failed for this file';
}

function createQueueId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `file-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function revokePreview(url: string): void {
  if (!url) {
    return;
  }

  URL.revokeObjectURL(url);
}

export default App;
