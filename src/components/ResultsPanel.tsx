import type { QueueItem } from '../types';
import { formatBytes, formatSavedLabel } from '../utils/format';

interface ResultsPanelProps {
  items: QueueItem[];
  isDownloadingZip: boolean;
  onDownloadOne: (id: string) => void;
  onDownloadAll: () => void;
}

function ResultsPanel({
  items,
  isDownloadingZip,
  onDownloadOne,
  onDownloadAll,
}: ResultsPanelProps) {
  const completed = items.filter((item) => item.result);

  if (completed.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 text-sm text-slate-400">
        Converted files will appear here once processing finishes.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4">
        <p className="text-sm text-slate-300">
          <span className="font-mono text-cyan-300">{completed.length}</span>
          {' files ready'}
        </p>

        <button
          type="button"
          className="rounded-xl bg-cyan-500 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={isDownloadingZip}
          onClick={onDownloadAll}
        >
          {isDownloadingZip ? 'Creating ZIP...' : 'Download all as ZIP'}
        </button>
      </div>

      <ul className="space-y-2">
        {completed.map((item) => {
          const result = item.result;
          if (!result) {
            return null;
          }

          return (
            <li key={item.id} className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-100">{result.fileName}</p>
                  <p className="font-mono text-xs text-slate-400">
                    {formatBytes(result.size)} · {result.width}x{result.height}
                  </p>
                  <p
                    className={`text-xs ${result.savedPercent >= 0 ? 'text-emerald-300' : 'text-amber-300'}`}
                  >
                    {formatSavedLabel(result.savedPercent)}
                  </p>
                </div>

                <button
                  type="button"
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 transition hover:border-cyan-400 hover:text-cyan-300"
                  onClick={() => {
                    onDownloadOne(item.id);
                  }}
                >
                  Download
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default ResultsPanel;
