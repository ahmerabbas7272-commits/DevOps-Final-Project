import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env';
import { badRequest } from './errors';

const startsWith = (...bytes: number[]) => (buffer: Buffer) => bytes.every((b, i) => buffer[i] === b);
const isZip = startsWith(0x50, 0x4b, 0x03, 0x04);
const isOle = startsWith(0xd0, 0xcf, 0x11, 0xe0);
const isText = (buffer: Buffer) => !buffer.includes(0);

/** Allowed extensions, each with a check on the file's real content. */
const ALLOWED: Record<string, (buffer: Buffer) => boolean> = {
  '.pdf': startsWith(0x25, 0x50, 0x44, 0x46),
  '.png': startsWith(0x89, 0x50, 0x4e, 0x47),
  '.jpg': startsWith(0xff, 0xd8, 0xff),
  '.jpeg': startsWith(0xff, 0xd8, 0xff),
  '.zip': isZip,
  '.docx': isZip,
  '.xlsx': isZip,
  '.pptx': isZip,
  '.doc': isOle,
  '.txt': isText,
};

export interface StoredFile {
  name: string;
  key: string;
}

/** Checks an upload and stores it under a random name, so client file names never reach the file system. */
export const storeFile = async (file: Express.Multer.File): Promise<StoredFile> => {
  // Multer decodes file names as latin1; restore UTF-8 names.
  const original = path.basename(Buffer.from(file.originalname, 'latin1').toString('utf8'));
  const extension = path.extname(original).toLowerCase();
  const check = ALLOWED[extension];
  if (!check) {
    throw badRequest('That file type is not allowed', {
      file: `Use one of: ${Object.keys(ALLOWED).map((e) => e.slice(1)).join(', ')}`,
    });
  }
  if (!file.size || !check(file.buffer)) {
    throw badRequest('The file could not be accepted', { file: `This does not look like a valid ${extension} file` });
  }
  const key = `${randomUUID()}${extension}`;
  await mkdir(env.UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(env.UPLOAD_DIR, key), file.buffer, { flag: 'wx' });
  const name = original.replace(/[\u0000-\u001f\u007f]/g, '');
  return { key, name: name.length > 200 ? name.slice(0, 190) + extension : name };
};

export const filePath = (key: string) => path.join(env.UPLOAD_DIR, path.basename(key));

export const removeFile = async (key: string | null | undefined) => {
  if (!key) return;
  await unlink(filePath(key)).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') console.error('Could not remove file', key, error.message);
  });
};

/** Stores a file, runs the database work, and removes the file again if that work fails. */
export const withStoredFile = async <T>(
  file: Express.Multer.File | undefined,
  work: (stored: StoredFile | null) => Promise<T>,
): Promise<T> => {
  const stored = file ? await storeFile(file) : null;
  try {
    return await work(stored);
  } catch (error) {
    await removeFile(stored?.key);
    throw error;
  }
};
