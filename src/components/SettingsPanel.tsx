import type { ConversionSettings, OutputFormat, PdfOutputFormat, ResizeMode } from '../types';
import { isLossyOutputFormat } from '../utils/support';

interface SettingsPanelProps {
  settings: ConversionSettings;
  supportedFormats: OutputFormat[];
  hasPdfFiles: boolean;
  disabled?: boolean;
  canConvert: boolean;
  onSettingsChange: (next: ConversionSettings) => void;
  onConvert: () => void;
}

const FORMAT_LABELS: Record<OutputFormat, string> = {
  png: 'PNG',
  jpg: 'JPG',
  webp: 'WEBP',
  avif: 'AVIF',
};

function SettingsPanel({
  settings,
  supportedFormats,
  hasPdfFiles,
  disabled = false,
  canConvert,
  onSettingsChange,
  onConvert,
}: SettingsPanelProps) {
  const lossy = isLossyOutputFormat(settings.outputFormat);
  const targetSizeAvailable = lossy;
  const usingTargetSizeMode = settings.compression.mode === 'target-size';

  const updateSettings = (patch: Partial<ConversionSettings>): void => {
    onSettingsChange({
      ...settings,
      ...patch,
    });
  };

  const updateResize = (mode: ResizeMode): void => {
    onSettingsChange({
      ...settings,
      resize: {
        ...settings.resize,
        mode,
      },
    });
  };

  const updateCompression = (patch: Partial<ConversionSettings['compression']>): void => {
    onSettingsChange({
      ...settings,
      compression: {
        ...settings.compression,
        ...patch,
      },
    });
  };

  const updatePdfSettings = (patch: Partial<ConversionSettings['pdf']>): void => {
    onSettingsChange({
      ...settings,
      pdf: {
        ...settings.pdf,
        ...patch,
      },
    });
  };

  return (
    <div className="space-y-5 rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5">
      <div>
        <p className="mb-2 text-sm font-semibold text-slate-200">Output format</p>
        <select
          value={settings.outputFormat}
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
          disabled={disabled}
          onChange={(event) => {
            updateSettings({
              outputFormat: event.target.value as OutputFormat,
            });
          }}
        >
          {supportedFormats.map((format) => (
            <option key={format} value={format}>
              {FORMAT_LABELS[format]}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-200">PDF export</p>
          {!hasPdfFiles ? <span className="text-xs text-slate-500">No PDFs in queue</span> : null}
        </div>

        <select
          value={settings.pdf.outputFormat}
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 disabled:opacity-45"
          disabled={disabled || !hasPdfFiles}
          onChange={(event) => {
            updatePdfSettings({
              outputFormat: event.target.value as PdfOutputFormat,
            });
          }}
        >
          <option value="png">PNG</option>
          <option value="jpg">JPG</option>
        </select>
        <p className="mt-1 text-xs text-slate-400">Used for PDF pages only. JPG uses the quality slider.</p>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-200">Quality</p>
          {!usingTargetSizeMode ? (
            <span className="font-mono text-xs text-cyan-300">{Math.round(settings.quality * 100)}</span>
          ) : null}
        </div>

        <p className="mb-2 text-xs text-slate-400">Compression mode</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
              settings.compression.mode === 'quality'
                ? 'border-cyan-500 bg-cyan-500/10 text-cyan-300'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
            }`}
            disabled={disabled}
            onClick={() => {
              updateCompression({ mode: 'quality' });
            }}
          >
            Manual quality
          </button>
          <button
            type="button"
            className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
              settings.compression.mode === 'target-size'
                ? 'border-cyan-500 bg-cyan-500/10 text-cyan-300'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
            } disabled:cursor-not-allowed disabled:opacity-45`}
            disabled={disabled || !targetSizeAvailable}
            onClick={() => {
              updateCompression({ mode: 'target-size' });
            }}
          >
            Target size
          </button>
        </div>

        {usingTargetSizeMode ? (
          <div className="mt-3 space-y-2">
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                max={100000}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 disabled:opacity-50"
                value={settings.compression.targetValue}
                disabled={disabled || !targetSizeAvailable}
                onChange={(event) => {
                  const nextTargetValue = Number(event.target.value);
                  updateCompression({
                    targetValue: Number.isFinite(nextTargetValue)
                      ? Math.max(1, Math.min(100000, Math.round(nextTargetValue)))
                      : 1,
                  });
                }}
              />
              <select
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 disabled:opacity-50"
                value={settings.compression.targetUnit}
                disabled={disabled || !targetSizeAvailable}
                onChange={(event) => {
                  updateCompression({
                    targetUnit: event.target.value as ConversionSettings['compression']['targetUnit'],
                  });
                }}
              >
                <option value="KB">KB</option>
                <option value="MB">MB</option>
              </select>
            </div>

            <p className="text-xs text-slate-400">Best-effort binary search (8 tries).</p>
          </div>
        ) : (
          <div className="mt-3">
            <input
              type="range"
              min={10}
              max={100}
              step={1}
              disabled={disabled || !lossy}
              className="w-full accent-cyan-400 disabled:opacity-40"
              value={Math.round(settings.quality * 100)}
              onChange={(event) => {
                updateSettings({
                  quality: Number(event.target.value) / 100,
                });
              }}
            />
            <p className="mt-1 text-xs text-slate-400">
              {lossy
                ? 'Applies to JPG, WEBP, and AVIF output.'
                : 'Lossless format selected. Quality slider is disabled.'}
            </p>
          </div>
        )}

        {!targetSizeAvailable ? (
          <p className="mt-2 text-xs text-amber-300">
            Target-size mode is only available for JPG, WEBP, and AVIF output.
          </p>
        ) : null}
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-slate-200">Resize</p>

        <div className="space-y-2 text-sm">
          <label className="flex items-center gap-2 text-slate-300">
            <input
              type="radio"
              name="resizeMode"
              checked={settings.resize.mode === 'original'}
              disabled={disabled}
              onChange={() => {
                updateResize('original');
              }}
            />
            Keep original size
          </label>

          <label className="flex items-center gap-2 text-slate-300">
            <input
              type="radio"
              name="resizeMode"
              checked={settings.resize.mode === 'width'}
              disabled={disabled}
              onChange={() => {
                updateResize('width');
              }}
            />
            Resize by width
          </label>

          {settings.resize.mode === 'width' ? (
            <input
              type="number"
              min={1}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              disabled={disabled}
              value={settings.resize.width}
              onChange={(event) => {
                const nextWidth = Number(event.target.value);
                onSettingsChange({
                  ...settings,
                  resize: {
                    ...settings.resize,
                    width: Number.isFinite(nextWidth) ? Math.max(1, Math.round(nextWidth)) : 1,
                  },
                });
              }}
            />
          ) : null}

          <label className="flex items-center gap-2 text-slate-300">
            <input
              type="radio"
              name="resizeMode"
              checked={settings.resize.mode === 'percentage'}
              disabled={disabled}
              onChange={() => {
                updateResize('percentage');
              }}
            />
            Resize by percentage
          </label>

          {settings.resize.mode === 'percentage' ? (
            <input
              type="number"
              min={1}
              max={500}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              disabled={disabled}
              value={settings.resize.percentage}
              onChange={(event) => {
                const nextPercentage = Number(event.target.value);
                onSettingsChange({
                  ...settings,
                  resize: {
                    ...settings.resize,
                    percentage: Number.isFinite(nextPercentage)
                      ? Math.max(1, Math.round(nextPercentage))
                      : 100,
                  },
                });
              }}
            />
          ) : null}
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-slate-200">Rename rule</p>
        <select
          className="mb-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
          value={settings.rename.mode}
          disabled={disabled}
          onChange={(event) => {
            onSettingsChange({
              ...settings,
              rename: {
                ...settings.rename,
                mode: event.target.value as ConversionSettings['rename']['mode'],
              },
            });
          }}
        >
          <option value="keep">Keep name</option>
          <option value="suffix">Add suffix</option>
          <option value="pattern">Pattern</option>
        </select>

        {settings.rename.mode === 'suffix' ? (
          <input
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            value={settings.rename.suffix}
            disabled={disabled}
            placeholder="_converted"
            onChange={(event) => {
              onSettingsChange({
                ...settings,
                rename: {
                  ...settings.rename,
                  suffix: event.target.value,
                },
              });
            }}
          />
        ) : null}

        {settings.rename.mode === 'pattern' ? (
          <input
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            value={settings.rename.pattern}
            disabled={disabled}
            placeholder="{name}-{width}w"
            onChange={(event) => {
              onSettingsChange({
                ...settings,
                rename: {
                  ...settings.rename,
                  pattern: event.target.value,
                },
              });
            }}
          />
        ) : null}

        <p className="mt-1 text-xs text-slate-400">Pattern tokens: {'{name}'}, {'{width}'}, {'{height}'}, {'{ext}'}, {'{index}'}</p>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-200">Concurrency</p>
          <span className="font-mono text-xs text-cyan-300">{settings.concurrency}</span>
        </div>

        <input
          type="range"
          min={1}
          max={6}
          step={1}
          value={settings.concurrency}
          className="w-full accent-cyan-400"
          disabled={disabled}
          onChange={(event) => {
            updateSettings({
              concurrency: Math.max(1, Math.min(6, Number(event.target.value))),
            });
          }}
        />
      </div>

      <button
        type="button"
        className="w-full rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
        disabled={!canConvert || disabled}
        onClick={onConvert}
      >
        {disabled ? 'Converting...' : 'Start conversion'}
      </button>
    </div>
  );
}

export default SettingsPanel;
