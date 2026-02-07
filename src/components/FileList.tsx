import type { QueueItem } from '../types';
import { formatBytes, formatMimeType } from '../utils/format';

interface FileListProps {
  items: QueueItem[];
  onRemove: (id: string) => void;
}

const STATUS_CLASS_NAMES: Record<QueueItem['status'], string> = {
  queued: 'bg-slate-700 text-slate-200',
  converting: 'bg-cyan-500/20 text-cyan-300',
  done: 'bg-emerald-500/20 text-emerald-300',
  failed: 'bg-rose-500/20 text-rose-300',
};

function FileList({ items, onRemove }: FileListProps) {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 text-sm text-slate-400">
        No files yet. Add one or more images to start converting.
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {items.map((item) => {
        const fileType = formatMimeType(item.file.type);

        return (
          <li key={item.id} className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-3">
            <div className="flex gap-3">
              <div className="h-16 w-16 overflow-hidden rounded-lg border border-slate-700 bg-slate-800/80">
                {item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center px-1 text-center text-[10px] font-mono text-slate-400">
                    PREVIEW
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium text-slate-100">{item.file.name}</p>
                  <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${STATUS_CLASS_NAMES[item.status]}`}>
                    {item.status}
                  </span>
                </div>

                <p className="font-mono text-xs text-slate-400">
                  {fileType} · {formatBytes(item.file.size)}
                </p>

                {item.error ? (
                  <p className="mt-1 text-xs text-rose-300">{item.error}</p>
                ) : null}
              </div>

              <button
                type="button"
                className="h-fit rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-rose-400 hover:text-rose-300"
                onClick={() => {
                  onRemove(item.id);
                }}
              >
                Remove
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default FileList;
