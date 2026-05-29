import { Request, Response, NextFunction } from 'express';
import { registerUser, loginUser } from '../services/authService';
import { sendCreated, sendSuccess } from '../utils/response';
import { RegisterInput, LoginInput } from '../validators/schemas';

export async function register(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await registerUser(req.body as RegisterInput);
    sendCreated(res, result, 'User registered successfully');
  } catch (err) {
    next(err);
  }
}

export async function login(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await loginUser(req.body as LoginInput);
    sendSuccess(res, result, 'Login successful');
  } catch (err) {
    next(err);
  }
}
