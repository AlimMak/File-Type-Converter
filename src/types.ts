export type InputFormat = 'png' | 'jpg' | 'jpeg' | 'webp' | 'gif' | 'avif' | 'pdf';
export type OutputFormat = 'png' | 'jpg' | 'webp' | 'avif';
export type PdfOutputFormat = 'png' | 'jpg';
export type FileStatus = 'queued' | 'converting' | 'done' | 'failed';
export type ResizeMode = 'original' | 'width' | 'percentage';
export type RenameMode = 'keep' | 'suffix' | 'pattern';
export type CompressionMode = 'quality' | 'target-size';
export type TargetSizeUnit = 'KB' | 'MB';

export interface ResizeSettings {
  mode: ResizeMode;
  width: number;
  percentage: number;
}

export interface RenameSettings {
  mode: RenameMode;
  suffix: string;
  pattern: string;
}

export interface CompressionSettings {
  mode: CompressionMode;
  targetValue: number;
  targetUnit: TargetSizeUnit;
}

export interface ConversionSettings {
  outputFormat: OutputFormat;
  quality: number;
  resize: ResizeSettings;
  rename: RenameSettings;
  compression: CompressionSettings;
  pdf: {
    outputFormat: PdfOutputFormat;
    renderScale: number;
  };
  concurrency: number;
}

export interface ConvertedFile {
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
  fileName: string;
  size: number;
  savedPercent: number;
}

export interface QueueItem {
  id: string;
  file: File;
  previewUrl: string;
  status: FileStatus;
  inputKind: 'image' | 'pdf';
  error?: string;
  pdfPageCount?: number;
  pdfPageSelection?: string;
  pdfSelectionError?: string;
  pdfMetaLoading?: boolean;
  result?: ConvertedFile;
  pageResults?: ConvertedFile[];
}

export interface FormatSupport {
  outputFormats: OutputFormat[];
  canEncodeWebp: boolean;
  canEncodeAvif: boolean;
}

export interface RenameContext {
  width: number;
  height: number;
  format: OutputFormat;
  index: number;
}
