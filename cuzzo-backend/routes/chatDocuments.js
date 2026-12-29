import express from 'express';
import { open, unlink } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import cloudinary from 'cloudinary';
import authMiddleware from '../middleware/auth.js';
import documentUpload, { documentsDir, useCloudinary } from '../middleware/documentUpload.js';
import ChatDocument from '../models/ChatDocument.js';
import Message from '../models/Message.js';

export default function chatDocumentRoutes({ hasConversationAccess, isChatDeletedForUser }) {
  const router = express.Router();

  router.post('/upload-document', authMiddleware, documentUpload.single('document'), async (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'No document uploaded' });
    try {
      const document = await ChatDocument.create({
        owner: req.user.id,
        storage: useCloudinary ? 'cloudinary' : 'local',
        storageKey: req.file.filename,
        name: req.file.originalname.slice(0, 255),
        size: req.file.size,
        mimeType: (req.file.mimetype || '').slice(0, 120)
      });
      res.status(201).json({ assetId: document.id, name: document.name, size: document.size, mimeType: document.mimeType });
    } catch (error) {
      console.error('Failed to save document metadata:', error);
      try {
        if (useCloudinary) await cloudinary.v2.uploader.destroy(req.file.filename, { resource_type: 'raw', type: 'authenticated' });
        else await unlink(path.join(documentsDir, req.file.filename));
      } catch (cleanupError) {
        console.error('Failed to remove unsaved document:', cleanupError);
      }
      res.status(500).json({ message: 'Could not save document' });
    }
  });

  const streamAttachment = (field) => async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.messageId)) return res.status(400).json({ message: 'Invalid message' });
      const message = await Message.findOne({
        _id: req.params.messageId,
        $or: [{ sender: req.user.id }, { receiver: req.user.id }]
      }).select(`sender receiver ${field} isForwarded deletedFor deletedForEveryone`).lean();
      if (
        !message?.[field] ||
        message.deletedForEveryone ||
        (message.deletedFor || []).some((userId) => String(userId) === req.user.id)
      ) {
        return res.status(404).json({ message: 'Document not found' });
      }
      const sender = message.sender.toString();
      const other = sender === req.user.id ? message.receiver.toString() : sender;
      if (!(await hasConversationAccess(req.user.id, other)) || await isChatDeletedForUser(req.user.id, other)) {
        return res.status(404).json({ message: 'Document not found' });
      }
      if (!message[field].assetId) {
        return res.status(410).json({ message: 'This older document is unavailable. Please ask the sender to resend it.' });
      }
      // Only the server marks a message as forwarded, after checking the forwarder could see the original.
      const document = await ChatDocument.findOne({
        _id: message[field].assetId,
        ...(message.isForwarded ? {} : { owner: sender })
      }).select('+storageKey').lean();
      if (!document) return res.status(404).json({ message: 'Document not found' });

      let source;
      if (document.storage === 'local') {
        if (path.basename(document.storageKey) !== document.storageKey) throw new Error('Invalid document storage key');
        const handle = await open(path.join(documentsDir, document.storageKey), 'r');
        source = handle.createReadStream();
      } else {
        const url = cloudinary.v2.url(document.storageKey, {
          resource_type: 'raw', type: 'authenticated', sign_url: true, secure: true
        });
        const response = await fetch(url, { redirect: 'error' });
        if (!response.ok || !response.body) throw new Error(`Private document provider returned ${response.status}`);
        source = Readable.fromWeb(response.body);
      }
      res.attachment(document.name);
      res.set({ 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
      await pipeline(source, res);
    } catch (error) {
      console.error('Failed to retrieve chat document:', error);
      if (res.headersSent) res.destroy(error);
      else res.status(error.code === 'ENOENT' ? 404 : 503).json({ message: 'Could not retrieve document' });
    }
  };

  router.get('/messages/:messageId/document', authMiddleware, streamAttachment('document'));
  router.get('/messages/:messageId/voice', authMiddleware, streamAttachment('voice'));

  return router;
}
