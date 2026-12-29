/** Rules for files attached to evidence. Files live only in the browser (IndexedDB). */
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 25 * 1024 * 1024;

export const ALLOWED_TYPES: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/png': 'PNG',
  'image/jpeg': 'JPEG',
  'text/plain': 'Text',
  'text/csv': 'CSV',
  'application/json': 'JSON',
};

const EXT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  txt: 'text/plain',
  log: 'text/plain',
  csv: 'text/csv',
  json: 'application/json',
};

/** Resolves a usable MIME type from the browser-reported type or the file extension. */
export function resolveMime(name: string, reported: string): string | null {
  if (reported && ALLOWED_TYPES[reported]) return reported;
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return EXT_TYPES[ext] ?? null;
}

export function validateUpload(
  file: { name: string; size: number; type: string },
  usedBytes: number,
): { ok: true; mime: string } | { ok: false; error: string } {
  const mime = resolveMime(file.name, file.type);
  if (!mime)
    return { ok: false, error: `${file.name}: only PDF, PNG, JPEG, text, CSV and JSON files are accepted.` };
  if (file.size === 0) return { ok: false, error: `${file.name} is empty.` };
  if (file.size > MAX_FILE_BYTES)
    return {
      ok: false,
      error: `${file.name} is ${formatBytes(file.size)}; the limit is ${formatBytes(MAX_FILE_BYTES)} per file.`,
    };
  if (usedBytes + file.size > MAX_TOTAL_BYTES)
    return {
      ok: false,
      error: `Storage limit reached: ${formatBytes(MAX_TOTAL_BYTES)} of attachments per workspace.`,
    };
  return { ok: true, mime };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Strips path separators and control characters so a stored name is safe to show and download. */
export function safeFileName(name: string): string {
  // eslint-disable-next-line no-control-regex
  const cleaned = name.replace(/[\u0000-\u001f\u007f/\\]/g, '_').trim();
  return (cleaned || 'file').slice(0, 120);
}
