export type AllowedFileCategory = 'PDF' | 'IMAGE' | 'DOCUMENT' | 'SPREADSHEET' | 'TEXT';

export interface FileMagicCheckResult {
  allowed: boolean;
  verifiedMimeType?: string;
  reason?: string;
}

const BLOCKED_EXTENSIONS = new Set([
  'php', 'phtml', 'phar', 'sh', 'bash', 'bat', 'cmd', 'ps1', 'exe', 'dll', 'msi',
  'js', 'mjs', 'cjs', 'ts', 'jsx', 'tsx', 'svg', 'svgz', 'html', 'htm', 'xhtml',
  'xml', 'jsp', 'asp', 'aspx', 'py', 'rb', 'pl', 'jar', 'war',
]);

export function sanitizeOriginalFilename(name: string): string {
  const base = name.replace(/^.*[\\/]/, '');
  const cleaned = base.replace(/[^\w.\-() ]+/g, '_').trim();
  return (cleaned || 'upload').slice(0, 140);
}

function getExtension(filename: string): string {
  const clean = filename.trim().toLowerCase();
  const idx = clean.lastIndexOf('.');
  return idx >= 0 ? clean.slice(idx + 1) : '';
}

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((b, i) => bytes[i] === b);
}

/**
 * Validates file content strictly via magic bytes and XSS/webshell signatures.
 * Never trusts client-provided Content-Type headers.
 */
export function verifyFileMagicBytes(
  filename: string,
  bytes: Uint8Array,
  allowedCategories: AllowedFileCategory[] = ['PDF', 'IMAGE', 'DOCUMENT', 'SPREADSHEET', 'TEXT']
): FileMagicCheckResult {
  const ext = getExtension(filename);
  if (BLOCKED_EXTENSIONS.has(ext)) {
    return { allowed: false, reason: `File extension ".${ext}" is blocked for security.` };
  }

  if (bytes.length === 0) {
    return { allowed: false, reason: 'Empty files are not allowed.' };
  }

  // Inspect leading text sample for disguised SVG, HTML, or PHP/script payloads
  const headText = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(0, Math.min(bytes.length, 512)))
    .trimStart()
    .toLowerCase();

  if (
    headText.startsWith('<?php') ||
    headText.startsWith('<svg') ||
    headText.includes('<script') ||
    headText.startsWith('<!doctype html') ||
    headText.startsWith('<html') ||
    headText.startsWith('<?xml') && headText.includes('<svg') ||
    headText.startsWith('#!')
  ) {
    return { allowed: false, reason: 'Executable script, HTML, or SVG content detected and blocked.' };
  }

  // PDF: %PDF-
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    if (!allowedCategories.includes('PDF')) return { allowed: false, reason: 'PDF files are not allowed.' };
    return { allowed: true, verifiedMimeType: 'application/pdf' };
  }

  // PNG
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    if (!allowedCategories.includes('IMAGE')) return { allowed: false, reason: 'Image files are not allowed.' };
    return { allowed: true, verifiedMimeType: 'image/png' };
  }

  // JPEG
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    if (!allowedCategories.includes('IMAGE')) return { allowed: false, reason: 'Image files are not allowed.' };
    return { allowed: true, verifiedMimeType: 'image/jpeg' };
  }

  // GIF87a / GIF89a
  if (
    startsWith(bytes, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) ||
    startsWith(bytes, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
  ) {
    if (!allowedCategories.includes('IMAGE')) return { allowed: false, reason: 'Image files are not allowed.' };
    return { allowed: true, verifiedMimeType: 'image/gif' };
  }

  // WEBP (RIFF....WEBP)
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes.length >= 12 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    if (!allowedCategories.includes('IMAGE')) return { allowed: false, reason: 'Image files are not allowed.' };
    return { allowed: true, verifiedMimeType: 'image/webp' };
  }

  // ZIP-based Office formats (DOCX, XLSX)
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    if (ext === 'docx' && allowedCategories.includes('DOCUMENT')) {
      return {
        allowed: true,
        verifiedMimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      };
    }
    if (ext === 'xlsx' && allowedCategories.includes('SPREADSHEET')) {
      return {
        allowed: true,
        verifiedMimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      };
    }
    return { allowed: false, reason: 'Unsupported archive format.' };
  }

  // Plain text / CSV (must be printable UTF-8 without null bytes)
  if ((ext === 'txt' || ext === 'csv') && allowedCategories.includes(ext === 'csv' ? 'SPREADSHEET' : 'TEXT')) {
    const hasNull = bytes.subarray(0, Math.min(bytes.length, 1024)).some((b) => b === 0);
    if (!hasNull) {
      return { allowed: true, verifiedMimeType: ext === 'csv' ? 'text/csv' : 'text/plain' };
    }
  }

  return { allowed: false, reason: 'File signature does not match an allowed safe format.' };
}
