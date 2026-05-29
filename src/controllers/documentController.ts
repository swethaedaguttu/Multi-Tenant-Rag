import { Request, Response, NextFunction } from 'express';
import {
  ingestDocument,
  getDocumentsByTenant,
  deleteDocument,
} from '../services/documentService';
import { sendCreated, sendSuccess, sendError } from '../utils/response';
import { AppError } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../types';

export async function upload(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.file) {
      sendError(res, 'No file uploaded. Attach a PDF as multipart/form-data field "file"', 400);
      return;
    }

    const { tenantId } = req.params;
    const user = (req as AuthenticatedRequest).user;

    const document = await ingestDocument({
      tenantId: tenantId as string,
      uploadedBy: user.userId,
      file: req.file,
    });

    sendCreated(
      res,
      document,
      'Document uploaded. Ingestion is processing in the background.'
    );
  } catch (err) {
    next(err);
  }
}

export async function list(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { tenantId } = req.params;
    const documents = await getDocumentsByTenant(tenantId as string);
    sendSuccess(res, documents);
  } catch (err) {
    next(err);
  }
}

export async function remove(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const tenantId = req.params["tenantId"] as string;
    const documentId = req.params["documentId"] as string;

    if (!tenantId || !documentId) {
      throw new AppError('Missing tenantId or documentId', 400);
    }

    await deleteDocument(documentId, tenantId);
    sendSuccess(res, null, 'Document deleted successfully');
  } catch (err) {
    next(err);
  }
}
