import { mkdir, readdir, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const VIEW_ONCE_DIRECTORY = path.resolve(__dirname, '..', 'private-uploads', 'view-once');
export const VIEW_ONCE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const ASSET_ID_PATTERN = /^(?:[a-f\d]{24}|[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12})\.(jpg|png|webp)$/i;
const PRIVATE_FILENAME_PATTERN = /^[a-f\d]{24}-(?:[a-f\d]{24}|[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12})\.(jpg|png|webp)$/i;

export const isValidViewOnceAssetId = (assetId) => (
  typeof assetId === 'string' && ASSET_ID_PATTERN.test(assetId)
);

export const getViewOnceAssetPath = (ownerId, assetId) => {
  if (
    typeof ownerId !== 'string' ||
    !/^[a-f\d]{24}$/i.test(ownerId) ||
    !isValidViewOnceAssetId(assetId)
  ) {
    return null;
  }
  return path.join(VIEW_ONCE_DIRECTORY, `${ownerId}-${assetId}`);
};

export const ensureViewOnceDirectory = () => mkdir(VIEW_ONCE_DIRECTORY, { recursive: true });

export const deleteViewOnceAsset = async (ownerId, assetId) => {
  const filePath = getViewOnceAssetPath(ownerId, assetId);
  if (!filePath) return;
  try {
    await unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
};

export const cleanupOldViewOnceUploads = async (now = Date.now()) => {
  const files = await readdir(VIEW_ONCE_DIRECTORY, { withFileTypes: true });
  let removed = 0;
  for (const file of files) {
    if (!file.isFile() || !PRIVATE_FILENAME_PATTERN.test(file.name)) continue;
    const filePath = path.join(VIEW_ONCE_DIRECTORY, file.name);
    let details;
    try {
      details = await stat(filePath);
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    if (details.mtimeMs > now - VIEW_ONCE_MAX_AGE_MS) continue;
    try {
      await unlink(filePath);
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    removed += 1;
  }
  return removed;
};
