import 'dotenv/config';
import { parseEncryptionKey } from '../services/tokenCrypto.js';

const isProduction = process.env.NODE_ENV === 'production';
const requiredInProduction = ['DATABASE_URL', 'JWT_SECRET', 'CLIENT_ORIGIN'];

const asBoolean = (value, fallback = false) => {
  if (value === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

const asNumber = (value, fallback) => {
  const parsed = Number(value ?? fallback);
  if (!Number.isFinite(parsed)) throw new Error(`Expected a number, received: ${value}`);
  return parsed;
};

const storageDriver = process.env.STORAGE_DRIVER ?? 'local';
if (!['local', 's3'].includes(storageDriver)) throw new Error('STORAGE_DRIVER must be local or s3');
const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || null;
const allowedEmailDomain = process.env.AUTH_ALLOWED_EMAIL_DOMAIN?.trim().toLowerCase().replace(/^@/, '') || null;
const passwordAuthEnabled = asBoolean(process.env.PASSWORD_AUTH_ENABLED, true);
// GitHub profile intelligence (OAuth). All four values are required
// together; the integration reports itself as unavailable otherwise.
const githubOAuthKeys = ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'GITHUB_REDIRECT_URI', 'TOKEN_ENCRYPTION_KEY'];
const githubOAuthConfigured = githubOAuthKeys.every((key) => process.env[key]?.trim());
const linkedinOAuthKeys = ['LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET', 'LINKEDIN_REDIRECT_URI'];
const linkedinOAuthConfigured = linkedinOAuthKeys.every((key) => process.env[key]?.trim());
const resendApiKey = process.env.RESEND_API_KEY?.trim() || null;
const acceptanceEmailFrom = process.env.ACCEPTANCE_EMAIL_FROM?.trim() || null;
const acceptanceEmailConfigured = Boolean(resendApiKey && acceptanceEmailFrom);
if (Boolean(resendApiKey) !== Boolean(acceptanceEmailFrom)) {
  throw new Error('RESEND_API_KEY and ACCEPTANCE_EMAIL_FROM must be configured together');
}
const tokenEncryptionKey = parseEncryptionKey(process.env.TOKEN_ENCRYPTION_KEY);
const adminEmails = (process.env.ADMIN_EMAILS ?? '')
  .split(',')
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

if (isProduction) {
  for (const key of requiredInProduction) {
    if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
  }
  if (process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters in production');
  if (asBoolean(process.env.METRICS_ENABLED, true) && !process.env.METRICS_TOKEN) {
    throw new Error('METRICS_TOKEN is required when production metrics are enabled');
  }
  if (Boolean(googleClientId) !== Boolean(allowedEmailDomain)) {
    throw new Error('GOOGLE_CLIENT_ID and AUTH_ALLOWED_EMAIL_DOMAIN must be configured together in production');
  }
  if (!passwordAuthEnabled && !googleClientId) {
    throw new Error('At least one production sign-in method must be enabled');
  }
  if (allowedEmailDomain && adminEmails.some((email) => !email.endsWith(`@${allowedEmailDomain}`))) {
    throw new Error(`Every ADMIN_EMAILS entry must use @${allowedEmailDomain}`);
  }
  if (!githubOAuthConfigured && githubOAuthKeys.slice(0, 3).some((key) => process.env[key]?.trim())) {
    throw new Error(`${githubOAuthKeys.join(', ')} must be configured together in production`);
  }
  if (!linkedinOAuthConfigured && linkedinOAuthKeys.some((key) => process.env[key]?.trim())) throw new Error(`${linkedinOAuthKeys.join(', ')} must be configured together in production`);
}

for (const key of ['GITHUB_REDIRECT_URI', 'LINKEDIN_REDIRECT_URI']) {
  if (!process.env[key]?.trim()) continue;
  const url = new URL(process.env[key].trim());
  if (url.hash || url.username || url.password || !['https:', 'http:'].includes(url.protocol) || (isProduction && url.protocol !== 'https:')) throw new Error(`${key} must be an absolute callback URL without a fragment; production requires HTTPS`);
}

if (storageDriver === 's3') {
  for (const key of ['S3_BUCKET', 'S3_REGION']) {
    if (!process.env[key]) throw new Error(`Missing required S3 variable: ${key}`);
  }
  if (Boolean(process.env.S3_ACCESS_KEY_ID) !== Boolean(process.env.S3_SECRET_ACCESS_KEY)) {
    throw new Error('S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be supplied together');
  }
}

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction,
  port: asNumber(process.env.PORT, 4000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/syncspace',
  databaseSslMode: process.env.DATABASE_SSL_MODE ?? (isProduction ? 'verify-full' : 'disable'),
  databaseSslCa: process.env.DATABASE_SSL_CA?.replace(/\\n/g, '\n'),
  databasePoolMax: asNumber(process.env.DATABASE_POOL_MAX, 10),
  databaseIdleTimeoutMs: asNumber(process.env.DATABASE_IDLE_TIMEOUT_MS, 30000),
  databaseConnectionTimeoutMs: asNumber(process.env.DATABASE_CONNECTION_TIMEOUT_MS, 5000),
  databaseStatementTimeoutMs: asNumber(process.env.DATABASE_STATEMENT_TIMEOUT_MS, 15000),
  jwtSecret: process.env.JWT_SECRET ?? 'development-only-change-me-please',
  googleClientId,
  allowedEmailDomain,
  passwordAuthEnabled,
  adminEmails,
  resendApiKey,
  acceptanceEmailFrom,
  acceptanceEmailConfigured,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  clientOrigins: (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173').split(',').map((origin) => origin.trim()),
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
  defaultCollegeId: asNumber(process.env.DEFAULT_COLLEGE_ID, 1),
  storageDriver,
  s3Bucket: process.env.S3_BUCKET,
  s3Region: process.env.S3_REGION ?? 'us-east-1',
  s3Endpoint: process.env.S3_ENDPOINT,
  s3ForcePathStyle: asBoolean(process.env.S3_FORCE_PATH_STYLE),
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID,
  s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  s3ServerSideEncryption: process.env.S3_SERVER_SIDE_ENCRYPTION ?? 'AES256',
  s3PresignExpiresSeconds: asNumber(process.env.S3_PRESIGN_EXPIRES_SECONDS, 300),
  trustProxy: asBoolean(process.env.TRUST_PROXY, isProduction),
  logLevel: process.env.LOG_LEVEL ?? (isProduction ? 'info' : 'debug'),
  metricsEnabled: asBoolean(process.env.METRICS_ENABLED, isProduction),
  metricsToken: process.env.METRICS_TOKEN,
  rateLimitWindowMs: asNumber(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  rateLimitMax: asNumber(process.env.RATE_LIMIT_MAX, 300),
  authRateLimitMax: asNumber(process.env.AUTH_RATE_LIMIT_MAX, 30),
  shutdownTimeoutMs: asNumber(process.env.SHUTDOWN_TIMEOUT_MS, 10000),

  // --- Recommendation ML / embedding configuration ---
  // Provider for text embeddings used across semantic skill matching, the
  // combined recommendation score, and duplicate-project detection.
  // 'hashing' (default): deterministic, offline, dependency-free.
  // 'transformers': real pretrained sentence embeddings via the optional
  //   '@huggingface/transformers' package (requires network access to fetch
  //   model weights on first use); falls back to 'hashing' automatically
  //   if unavailable.
  embeddingProvider: (process.env.EMBEDDING_PROVIDER ?? (isProduction ? 'transformers' : 'hashing')).trim(),
  embeddingModel: process.env.EMBEDDING_MODEL?.trim() || 'Xenova/all-MiniLM-L6-v2',
  embeddingDimensions: asNumber(process.env.EMBEDDING_DIMENSIONS, 256),
  // Where the optional 'transformers' provider caches downloaded model
  // weights on disk (~90MB for the default model). Without this pointed
  // at a persistent volume/mounted directory, a container restart or
  // redeploy re-downloads the model from Hugging Face on next use, which
  // both costs time and requires the network call to succeed again.
  embeddingCacheDir: process.env.EMBEDDING_CACHE_DIR?.trim() || undefined,
  // Minimum cosine similarity for two different skill names to be treated
  // as semantically related (e.g. "REST API" ~ "API Development"). 0.3 is
  // calibrated for the default 'hashing' provider, which relies on shared
  // vocabulary; it will not catch fully different-worded pairs like
  // "React" ~ "Frontend Development" (no shared tokens) - that requires
  // EMBEDDING_PROVIDER=transformers for genuine semantic embeddings, in
  // which case a higher threshold (e.g. 0.6-0.7) is more appropriate.
  semanticSkillThreshold: asNumber(process.env.SEMANTIC_SKILL_THRESHOLD, 0.3),
  // Weights for the combined recommendation score:
  //   finalScore = SKILL_SCORE_WEIGHT * skillScore + COSINE_SCORE_WEIGHT * cosineScore
  skillScoreWeight: asNumber(process.env.SKILL_SCORE_WEIGHT, 0.5),
  cosineScoreWeight: asNumber(process.env.COSINE_SCORE_WEIGHT, 0.5),
  // Minimum cosine similarity between two project description embeddings
  // for them to be flagged as highly similar/possible duplicates. 0.35 is
  // calibrated for the default deterministic 'hashing' embedding provider
  // (which surfaces shared-vocabulary overlap rather than deep semantic
  // similarity, so its similarity scores run lower than a transformer
  // model's). If EMBEDDING_PROVIDER=transformers is used instead, raise
  // this threshold (e.g. 0.85) since that provider's similarity scores run
  // much higher for genuinely related text.
  duplicateSimilarityThreshold: asNumber(process.env.DUPLICATE_SIMILARITY_THRESHOLD, 0.35),
  // Maximum word count for the generated project description summary.
  projectSummaryWordLimit: asNumber(process.env.PROJECT_SUMMARY_WORD_LIMIT, 50),

  // --- GitHub / LinkedIn profile intelligence ---
  githubOAuthConfigured,
  githubClientId: process.env.GITHUB_CLIENT_ID?.trim() || null,
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET?.trim() || null,
  // Prefer the API /api/integrations/github/callback bridge.
  githubRedirectUri: process.env.GITHUB_REDIRECT_URI?.trim() || null,
  linkedinOAuthConfigured,
  linkedinClientId: process.env.LINKEDIN_CLIENT_ID?.trim() || null,
  linkedinClientSecret: process.env.LINKEDIN_CLIENT_SECRET?.trim() || null,
  linkedinRedirectUri: process.env.LINKEDIN_REDIRECT_URI?.trim() || null,
  tokenEncryptionKey,
  // Most recently pushed public repositories analyzed per sync.
  githubMaxRepos: asNumber(process.env.GITHUB_MAX_REPOS, 20)
});
