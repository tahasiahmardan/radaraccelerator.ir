/**
 * Files (global spec: Files, Documents & Learning Resources). One storage abstraction for the whole
 * platform; what a file *is* comes from its bytes, never from its name (P-35).
 */

/** Office documents and images: what forms, tasks, reports and company documents accept. */
export const DOCUMENT_FILE_KINDS = ['pdf', 'image', 'word', 'excel', 'powerpoint'] as const;
/** Every kind the files module stores; video is only accepted by the learning library (6.2a, P-45). */
export const FILE_KINDS = [...DOCUMENT_FILE_KINDS, 'video'] as const;
export type FileKind = (typeof FILE_KINDS)[number];
export type DocumentFileKind = (typeof DOCUMENT_FILE_KINDS)[number];

export const FILE_KIND_LABELS: Record<FileKind, string> = {
  pdf: 'PDF',
  image: 'تصویر (JPG، PNG، WebP)',
  word: 'Word (docx)',
  excel: 'Excel (xlsx)',
  powerpoint: 'PowerPoint (pptx)',
  video: 'ویدئو (MP4، WebM)',
};

/** Accepted MIME types per kind, as detected from the file's content. */
export const FILE_KIND_MIMES: Record<FileKind, readonly string[]> = {
  pdf: ['application/pdf'],
  image: ['image/jpeg', 'image/png', 'image/webp'],
  word: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  excel: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  powerpoint: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  video: ['video/mp4', 'video/webm'],
};

/** File-name extensions offered by the browser's picker (a hint only; the server checks the content). */
export const FILE_KIND_EXTENSIONS: Record<FileKind, readonly string[]> = {
  pdf: ['.pdf'],
  image: ['.jpg', '.jpeg', '.png', '.webp'],
  word: ['.docx'],
  excel: ['.xlsx'],
  powerpoint: ['.pptx'],
  video: ['.mp4', '.webm'],
};

export function kindOfMime(mime: string): FileKind | null {
  return FILE_KINDS.find((k) => FILE_KIND_MIMES[k].includes(mime)) ?? null;
}

/** Hard ceiling for any single upload; a question can set a lower one. */
export const MAX_UPLOAD_MB = 25;
export const DEFAULT_UPLOAD_MB = 10;

export interface FileMeta {
  id: string;
  name: string;
  kind: FileKind;
  size: number;
  createdAt: string;
}

/** Keeps a safe display name: no path, no control characters, at most 160 characters. */
export function cleanFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'file';
  if (clean.length <= 160) return clean;
  const dot = clean.lastIndexOf('.');
  const ext = dot > 0 && clean.length - dot <= 8 ? clean.slice(dot) : '';
  return clean.slice(0, 160 - ext.length) + ext;
}

// ── Company documents (Company spec §13.2 E, P-36) ───────────────────────────
/** General company documents accept every office kind, up to the default size. */
export const COMPANY_DOC_KINDS: readonly FileKind[] = DOCUMENT_FILE_KINDS;
export const COMPANY_DOC_MAX_MB = DEFAULT_UPLOAD_MB;

export type CompanyDocumentSource = 'company' | 'application' | 'draft' | 'condition' | 'task' | 'report';
export const COMPANY_DOCUMENT_SOURCE_LABELS: Record<CompanyDocumentSource, string> = {
  company: 'مدرک شرکت',
  application: 'درخواست ارسال‌شده',
  draft: 'پیش‌نویس درخواست',
  condition: 'شرط پذیرش',
  task: 'وظیفه‌ی برنامه',
  report: 'گزارش دوره‌ای',
};

export interface CompanyDocument extends FileMeta {
  source: CompanyDocumentSource;
  uploadedBy: string | null;
  /** The platform record the file belongs to (spec: "linked to their relevant application, task, report"). */
  record: { label: string; href: string } | null;
  canDelete: boolean;
}

export interface CompanyDocumentsView {
  documents: CompanyDocument[];
  /** False for a graduated company: its documents stay readable but nothing new is added (P-36). */
  canUpload: boolean;
}

/** Featured images are promotional artwork, not lesson files. */
export const FEATURED_IMAGE_MAX_MB = 5;
export const featuredImageUrl = (id: string) => '/api/featured-images/' + id;
export const adminFeaturedImageUrl = (id: string) => '/api/admin/featured-images/' + id;
