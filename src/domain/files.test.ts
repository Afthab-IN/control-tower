import { describe, expect, it } from 'vitest';
import { MAX_FILE_BYTES, MAX_TOTAL_BYTES, resolveMime, safeFileName, validateUpload } from './files';

describe('evidence attachments', () => {
  it('accepts allowed types and resolves by extension when the browser reports none', () => {
    expect(resolveMime('a.pdf', 'application/pdf')).toBe('application/pdf');
    expect(resolveMime('export.CSV', '')).toBe('text/csv');
    expect(resolveMime('run.exe', 'application/x-msdownload')).toBeNull();
    expect(resolveMime('page.html', 'text/html')).toBeNull();
  });

  it('enforces the per-file and workspace size caps', () => {
    expect(validateUpload({ name: 'a.png', size: 1000, type: 'image/png' }, 0).ok).toBe(true);
    expect(validateUpload({ name: 'a.png', size: MAX_FILE_BYTES + 1, type: 'image/png' }, 0).ok).toBe(false);
    expect(validateUpload({ name: 'a.png', size: 1000, type: 'image/png' }, MAX_TOTAL_BYTES - 10).ok).toBe(
      false,
    );
    expect(validateUpload({ name: 'a.png', size: 0, type: 'image/png' }, 0).ok).toBe(false);
  });

  it('sanitises file names', () => {
    expect(safeFileName('../../etc/passwd')).toBe('.._.._etc_passwd');
    expect(safeFileName('  ')).toBe('file');
    expect(safeFileName('a\u0000b.txt')).toBe('a_b.txt');
  });
});
