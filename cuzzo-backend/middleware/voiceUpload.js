import path from 'node:path';
import { unlink } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import cloudinary from 'cloudinary';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import multer from 'multer';
import { documentsDir, useCloudinary } from './documentUpload.js';
import ChatDocument from '../models/ChatDocument.js';

const audioTypes = {
  '.webm': 'audio/webm',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.aac': 'audio/aac'
};

const storage = useCloudinary
  ? new CloudinaryStorage({
      cloudinary: cloudinary.v2,
      params: { folder: 'cuzzo_chat_voice', resource_type: 'raw', type: 'authenticated' }
    })
  : multer.diskStorage({
      destination: documentsDir,
      filename: (_req, file, callback) => {
        callback(null, `${randomBytes(24).toString('hex')}${path.extname(file.originalname).toLowerCase()}`);
      }
    });

export const saveVoiceDocument = async (file, ownerId) => {
  try {
    return await ChatDocument.create({
      owner: ownerId,
      storage: useCloudinary ? 'cloudinary' : 'local',
      storageKey: file.filename,
      name: 'Voice message',
      size: file.size,
      mimeType: audioTypes[path.extname(file.originalname).toLowerCase()]
    });
  } catch (error) {
    try {
      if (useCloudinary) await cloudinary.v2.uploader.destroy(file.filename, { resource_type: 'raw', type: 'authenticated' });
      else await unlink(path.join(documentsDir, file.filename));
    } catch (cleanupError) {
      console.error('Failed to remove unsaved voice note:', cleanupError);
    }
    throw error;
  }
};

export default multer({
  storage,
  fileFilter: (_req, file, callback) => {
    if (!audioTypes[path.extname(file.originalname).toLowerCase()]) {
      return callback(new multer.MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname));
    }
    callback(null, true);
  },
  limits: { fileSize: 5 * 1024 * 1024, files: 1 }
});
