import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { config } from './config/env';
import { logger } from './config/logger';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

// Routes
import authRoutes from './routes/authRoutes';
import tenantRoutes from './routes/tenantRoutes';
import documentRoutes from './routes/documentRoutes';
import queryRoutes from './routes/queryRoutes';
import healthRoutes from './routes/healthRoutes';

const app = express();

// ─────────────────────────────────────────────
// Security middleware
// ─────────────────────────────────────────────

// Sets security-relevant HTTP headers (XSS protection, no sniff, etc.)
app.use(helmet());

// CORS — restrict origins in production
app.use(
  cors({
    origin:
      config.NODE_ENV === 'production'
        ? process.env['ALLOWED_ORIGINS']?.split(',') ?? []
        : '*',
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Global rate limiter — prevents brute force and abuse
const globalLimiter = rateLimit({
  windowMs: config.RATE_LIMIT_WINDOW_MS,
  max: config.RATE_LIMIT_MAX_REQUESTS,
  message: { success: false, error: 'Too many requests, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(globalLimiter);

// Stricter limit on auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: { success: false, error: 'Too many auth attempts, please try again later.' },
});

// ─────────────────────────────────────────────
// Body parsing
// ─────────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// ─────────────────────────────────────────────
// Request logging
// ─────────────────────────────────────────────
app.use((req, _res, next) => {
  logger.debug(`${req.method} ${req.path}`, {
    ip: req.ip,
    userAgent: req.get('user-agent'),
  });
  next();
});

// ─────────────────────────────────────────────
// Routes
// ─────────────────────────────────────────────
app.use('/health', healthRoutes);
app.use('/auth', authLimiter, authRoutes);
app.use('/tenant', tenantRoutes);

// Nested tenant routes — document and query routes share the tenantId param
app.use('/tenant/:tenantId/documents', documentRoutes);
app.use('/tenant/:tenantId/query', queryRoutes);

// ─────────────────────────────────────────────
// Error handling (must be last)
// ─────────────────────────────────────────────
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
