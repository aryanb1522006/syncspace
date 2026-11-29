import cors from 'cors';
import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { query } from './config/db.js';
import { env } from './config/env.js';
import { requestLogger } from './config/logger.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import applicationRoutes from './routes/applications.js';
import integrationRoutes from './routes/integrations.js';
import notificationRoutes from './routes/notifications.js';
import projectRoutes from './routes/projects.js';
import recommendationRoutes from './routes/recommendations.js';
import studentRoutes from './routes/students.js';
import taskRoutes from './routes/tasks.js';
import teamRoutes from './routes/teams.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { requestIdentity } from './middleware/auth.js';
import { authorizeMetrics, observeRequests, renderMetrics } from './services/metrics.js';
import { AppError } from './utils/AppError.js';
import { openApi } from './openapi.js';

export const app = express();

app.disable('x-powered-by');
if (env.trustProxy) app.set('trust proxy', 1);
app.use(requestLogger);
app.use(observeRequests);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || env.clientOrigins.includes(origin)) return callback(null, true);
    callback(new AppError(403, 'Origin is not allowed by CORS'));
  },
  credentials: false,
  exposedHeaders: ['Retry-After']
}));
// Resumes are private: they are only served through the owner-checked
// GET /api/students/:id/resume route, never as public static files.

const rateLimitResponse = (_req, res, _next, options) =>
  res.status(options.statusCode).json({ error: { message: 'Too many requests. Wait a moment and try again.' } });

const globalLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  limit: env.rateLimitMax,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: (req) => ['/health', '/health/live', '/health/ready'].includes(req.path),
  keyGenerator: (req) => {
    const loginRoute = /^\/auth(?:\/|$)/i.test(req.path);
    const user = loginRoute ? null : requestIdentity(req).user;
    return user ? `user:${user.id}` : `ip:${ipKeyGenerator(req.ip ?? req.socket.remoteAddress ?? '')}`;
  },
  handler: rateLimitResponse
});
const authLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  limit: env.authRateLimitMax,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: rateLimitResponse
});

app.use('/api', globalLimiter);
app.use('/api/auth', authLimiter);
app.use(express.json({ limit: '1mb' }));
app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'syncspace-api' }));
app.get('/api/health/live', (req, res) => res.json({ status: 'ok' }));
app.get('/api/health/ready', async (req, res, next) => {
  try {
    await query('SELECT 1');
    res.json({ status: 'ready', database: 'connected' });
  } catch (error) {
    req.log?.warn({ err: error }, 'Readiness check failed');
    res.status(503).json({ status: 'not_ready', database: 'unavailable' });
  }
});
app.get('/api/openapi.json', (_req, res) => res.json(openApi));
app.get('/api/metrics', authorizeMetrics, renderMetrics);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/integrations', integrationRoutes);

app.use(notFound);
app.use(errorHandler);
