import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import cloudinary from 'cloudinary';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import multer from 'multer';
import { randomBytes } from 'node:crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const documentsDir = path.join(__dirname, '..', 'private', 'chat-documents');
const allowedExtensions = new Set([
  '.pdf', '.doc', '.docx', '.odt', '.rtf', '.txt', '.csv',
  '.xls', '.xlsx', '.ods', '.ppt', '.pptx', '.odp'
]);

dotenv.config({ path: path.join(__dirname, '..', '.env') });
fs.mkdirSync(documentsDir, { recursive: true });

cloudinary.v2.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

export const useCloudinary = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
);

const storage = useCloudinary
  ? new CloudinaryStorage({
      cloudinary: cloudinary.v2,
      params: {
        folder: 'cuzzo_chat_documents',
        resource_type: 'raw',
        type: 'authenticated',
        allowed_formats: [...allowedExtensions].map((extension) => extension.slice(1))
      }
    })
  : multer.diskStorage({
      destination: documentsDir,
      filename: (_req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();
        callback(null, `${randomBytes(24).toString('hex')}${extension}`);
      }
    });

const documentFilter = (_req, file, callback) => {
  const extension = path.extname(file.originalname).toLowerCase();
  if (!allowedExtensions.has(extension)) {
    return callback(new multer.MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname));
  }
  callback(null, true);
};

export default multer({
  storage,
  fileFilter: documentFilter,
  limits: {
    fileSize: 15 * 1024 * 1024,
    files: 1
  }
});
