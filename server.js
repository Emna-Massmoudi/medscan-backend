const express = require('express');
const cors = require('cors');
const { getOllamaStatus } = require('./services/ollamaService');

const eyesRoute = require('./routes/eyes');
const prescriptionRoute = require('./routes/prescription');
const chatRoute = require('./routes/chat');

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PRODUCTION = NODE_ENV === 'production';
const JSON_LIMIT = process.env.JSON_LIMIT || '1mb';
const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS || 120000);
const CORS_ORIGINS = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  req.setTimeout(REQUEST_TIMEOUT_MS);
  res.setTimeout(REQUEST_TIMEOUT_MS);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.use(
  cors({
    origin(origin, callback) {
      if (!IS_PRODUCTION || !origin || CORS_ORIGINS.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error('Origine CORS non autorisee'));
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);

app.use(express.json({ limit: JSON_LIMIT }));

app.use((req, res, next) => {
  const startedAt = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - startedAt;
    console.log(
      `[HTTP] ${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`,
    );
  });
  next();
});

app.use('/analyze-eyes', eyesRoute);
app.use('/chat', chatRoute);
app.use('/explain-prescription', prescriptionRoute);

app.get('/', (req, res) => {
  res.send('Backend MedScan OK');
});

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Backend running',
    environment: NODE_ENV,
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.get('/ollama/status', async (req, res) => {
  const status = await getOllamaStatus();
  res.status(status.available ? 200 : 503).json(status);
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route introuvable',
  });
});

app.use((error, req, res, next) => {
  console.error('[Server] Error:', error.message);
  if (res.headersSent) return next(error);

  return res.status(500).json({
    success: false,
    error: IS_PRODUCTION ? 'Erreur serveur' : error.message,
  });
});

const server = app.listen(PORT, HOST, () => {
  console.log(`[Server] Environment: ${NODE_ENV}`);
  console.log(`[Server] Listening on http://${HOST}:${PORT}`);
  if (!IS_PRODUCTION) {
    console.log(`[Server] Windows/local URL: http://localhost:${PORT}`);
    console.log(`[Server] Android emulator URL: http://10.0.2.2:${PORT}`);
  }
});

server.headersTimeout = REQUEST_TIMEOUT_MS + 5000;
server.requestTimeout = REQUEST_TIMEOUT_MS;

function shutdown(signal) {
  console.log(`[Server] ${signal} received, shutting down...`);
  server.close(() => {
    console.log('[Server] Closed');
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
