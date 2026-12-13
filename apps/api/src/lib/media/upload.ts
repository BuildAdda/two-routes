// Multer config for the image library and the document importer (memory only).
import multer from 'multer';
import { env } from '../../config/env';
import { AppError } from '../http';

export const uploadMedia = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MEDIA_MAX_MB * 1024 * 1024, files: 20 },
  fileFilter: (_req, file, cb) => {
    // Real type is checked from the file content in processImage().
    if (file.mimetype.startsWith('image/') || file.mimetype === 'application/octet-stream') cb(null, true);
    else cb(AppError.badRequest('Only image files can be added to the library'));
  },
});

export const uploadDocument = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (/\.(docx|pdf)$/i.test(file.originalname) || ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(AppError.badRequest('Please upload a Word (.docx) or PDF file'));
    }
  },
});
