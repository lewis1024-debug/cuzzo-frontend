import { randomUUID } from 'node:crypto';
import multer from 'multer';
import { ensureViewOnceDirectory, VIEW_ONCE_DIRECTORY } from '../utils/viewOnceMedia.js';

await ensureViewOnceDirectory();

const extensionForMimeType = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

const storage = multer.diskStorage({
  destination: VIEW_ONCE_DIRECTORY,
  filename: (req, file, callback) => {
    const extension = extensionForMimeType[file.mimetype];
    if (!req.user?.id || !extension) {
      callback(new multer.MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname));
      return;
    }
    callback(null, `${req.user.id}-${randomUUID()}.${extension}`);
  }
});

export default multer({
  storage,
  fileFilter: (_req, file, callback) => {
    if (!extensionForMimeType[file.mimetype]) {
      callback(new multer.MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname));
      return;
    }
    callback(null, true);
  },
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  }
});
