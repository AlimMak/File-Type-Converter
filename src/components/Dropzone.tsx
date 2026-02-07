import { type ChangeEvent, type DragEvent, useRef, useState } from 'react';
import { INPUT_ACCEPT } from '../utils/support';

interface DropzoneProps {
  onFilesAdded: (files: File[]) => void;
  disabled?: boolean;
}

function Dropzone({ onFilesAdded, disabled = false }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const openFilePicker = (): void => {
    if (disabled) {
      return;
    }

    inputRef.current?.click();
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>): void => {
    const files = event.target.files;
    if (!files || files.length === 0) {
      return;
    }

    onFilesAdded(Array.from(files));
    event.target.value = '';
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    if (!disabled) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDragging(false);

    if (disabled) {
      return;
    }

    const droppedFiles = Array.from(event.dataTransfer.files ?? []);
    if (droppedFiles.length > 0) {
      onFilesAdded(droppedFiles);
    }
  };

  return (
    <div
      className={[
        'rounded-2xl border border-dashed p-7 transition-all',
        isDragging ? 'border-cyan-400 bg-slate-800/80 shadow-[0_0_0_1px_rgba(34,211,238,0.25)]' : '',
        disabled ? 'cursor-not-allowed border-slate-700/70 bg-slate-900/50 opacity-70' : '',
        !isDragging && !disabled ? 'border-slate-700 bg-slate-900/80 hover:border-slate-500' : '',
      ].join(' ')}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        multiple
        accept={INPUT_ACCEPT}
        className="hidden"
        type="file"
        onChange={handleFileInput}
      />

      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-lg font-semibold text-slate-100">Drop image files here</p>
        <p className="max-w-md text-sm text-slate-400">
          PNG, JPG, WEBP, GIF (static only), AVIF. Files stay in your browser and never upload.
        </p>
        <button
          type="button"
          className="rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={disabled}
          onClick={openFilePicker}
        >
          Choose Files
        </button>
      </div>
    </div>
  );
}

export default Dropzone;
