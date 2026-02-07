interface ProgressBarProps {
  total: number;
  processed: number;
  isActive: boolean;
}

function ProgressBar({ total, processed, isActive }: ProgressBarProps) {
  if (total <= 0) {
    return null;
  }

  const ratio = Math.min(1, Math.max(0, processed / total));
  const percent = Math.round(ratio * 100);

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4">
      <div className="mb-2 flex items-center justify-between text-sm text-slate-300">
        <span>{isActive ? 'Converting files...' : 'Conversion complete'}</span>
        <span className="font-mono text-cyan-300">{percent}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full bg-cyan-400 transition-all duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-slate-400">
        <span className="font-mono text-slate-200">{processed}</span>
        {' / '}
        <span className="font-mono text-slate-200">{total}</span>
        {' files processed'}
      </p>
    </div>
  );
}

export default ProgressBar;
