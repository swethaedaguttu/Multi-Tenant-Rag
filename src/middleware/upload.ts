import multer, { FileFilterCallback } from 'multer';
import { Request } from 'express';
import path from 'path';
import fs from 'fs';
import { config } from '../config/env';
import { AppError } from './errorHandler';

// Ensure temp directory exists
const tempDir = config.UPLOAD_TEMP_DIR;
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, tempDir),
  filename: (_req, file, cb) => {
    // Use timestamp + random suffix to avoid name collisions
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `upload-${unique}${ext}`);
  },
});

function fileFilter(
  _req: Request,
  file: Express.Multer.File,
  cb: FileFilterCallback
): void {
  const allowedMimeTypes = ['application/pdf'];
  const allowedExtensions = ['.pdf'];
  const ext = path.extname(file.originalname).toLowerCase();

  if (
    allowedMimeTypes.includes(file.mimetype) &&
    allowedExtensions.includes(ext)
  ) {
    cb(null, true);
  } else {
    cb(new AppError('Only PDF files are allowed', 400));
  }
}

export const uploadMiddleware = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: config.MAX_FILE_SIZE_MB * 1024 * 1024,
    files: 1,
  },
}).single('file');

/**
 * Wrapper that converts multer's callback-style errors into thrown AppErrors
 * so they're caught by our centralized error handler.
 */
export function handleUpload(
  req: Request,
  res: import('express').Response,
  next: import('express').NextFunction
): void {
  uploadMiddleware(req, res, (err: unknown) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(new AppError(`File exceeds maximum size of ${config.MAX_FILE_SIZE_MB}MB`, 400));
      } else {
        next(new AppError(`Upload error: ${err.message}`, 400));
      }
    } else if (err instanceof AppError) {
      next(err);
    } else {
      next(new AppError('Unknown upload error', 500));
    }
  });
}
