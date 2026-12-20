import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { sanitizeOriginalFilename, verifyFileMagicBytes, type AllowedFileCategory } from '@quiz/shared';
import { getFormByCode, registerUploadedFile } from '@/lib/platform-store';

const UPLOAD_ROOT = path.resolve(process.cwd(), process.env.UPLOAD_STORAGE_DIR ?? '../../storage/uploads');

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug: code } = await context.params;
  const form = getFormByCode(code);
  if (!form) return NextResponse.json({ error: 'Form not found.' }, { status: 404 });

  const formData = await request.formData().catch(() => null);
  if (!formData) return NextResponse.json({ error: 'Expected multipart form data.' }, { status: 400 });

  const file = formData.get('file');
  const questionId = String(formData.get('questionId') ?? '');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Missing file payload.' }, { status: 400 });
  }

  const q = form.questions.find((x) => x.id === questionId);
  const maxMb = q?.optionsJson?.maxFileSizeMb ?? 5;
  if (file.size > maxMb * 1024 * 1024) {
    return NextResponse.json({ error: `File exceeds ${maxMb} MB limit.` }, { status: 413 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const allowedCategories = (q?.optionsJson?.allowedFileCategories ?? ['PDF', 'IMAGE', 'TEXT']) as AllowedFileCategory[];
  const check = verifyFileMagicBytes(file.name, bytes, allowedCategories);
  if (!check.allowed || !check.verifiedMimeType) {
    return NextResponse.json({ error: check.reason ?? 'File rejected by security check.' }, { status: 415 });
  }

  const storageKey = crypto.randomUUID();
  await fs.mkdir(UPLOAD_ROOT, { recursive: true });
  await fs.writeFile(path.join(UPLOAD_ROOT, storageKey), bytes);

  const originalDisplayName = sanitizeOriginalFilename(file.name);
  registerUploadedFile({
    storageKey,
    formId: form.id,
    questionId,
    originalDisplayName,
    verifiedMimeType: check.verifiedMimeType,
    sizeBytes: bytes.byteLength,
  });

  return NextResponse.json({
    ok: true,
    file: {
      storageKey,
      originalDisplayName,
      verifiedMimeType: check.verifiedMimeType,
      sizeBytes: bytes.byteLength,
      downloadUrl: `/api/files/${storageKey}`,
    },
  });
}
