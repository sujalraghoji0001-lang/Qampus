import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { getUploadedFile } from '@/lib/platform-store';

const UPLOAD_ROOT = path.resolve(process.cwd(), process.env.UPLOAD_STORAGE_DIR ?? '../../storage/uploads');

export async function GET(
  _request: Request,
  context: { params: Promise<{ storageKey: string }> }
) {
  const { storageKey } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(storageKey)) {
    return NextResponse.json({ error: 'Invalid storage key.' }, { status: 400 });
  }

  const meta = getUploadedFile(storageKey);
  if (!meta) return NextResponse.json({ error: 'File not found.' }, { status: 404 });

  const bytes = await fs.readFile(path.join(UPLOAD_ROOT, storageKey)).catch(() => null);
  if (!bytes) return NextResponse.json({ error: 'File missing on disk.' }, { status: 404 });

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      'Content-Type': meta.verifiedMimeType,
      'Content-Disposition': `attachment; filename="${meta.originalDisplayName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
