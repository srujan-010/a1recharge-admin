const DEFAULT_ALLOWED_ORIGINS = [
  'https://a1recharge-admin-admin.vercel.app',
  'https://a1recharge-admin.vercel.app',
  'https://a1recharge.com',
  'https://staging.a1recharge.com',
  'https://a1recharge-admin.onrender.com',
];

const VERCEL_PROJECT_PREVIEW_REGEX = /^https:\/\/a1recharge-admin(-[a-z0-9-]+)?\.vercel\.app$/;
const LOCAL_DEV_ORIGIN_REGEX = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function getConfiguredOrigins() {
  const extra = [process.env.CORS_ORIGINS, process.env.FRONTEND_URL]
    .filter(Boolean)
    .flatMap((val) => val.split(',').map((origin) => origin.trim()).filter(Boolean));

  return new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra]);
}

function isOriginAllowed(origin) {
  if (!origin) return true;

  if (getConfiguredOrigins().has(origin)) {
    return true;
  }

  if (VERCEL_PROJECT_PREVIEW_REGEX.test(origin)) {
    return true;
  }

  if (process.env.NODE_ENV !== 'production' && LOCAL_DEV_ORIGIN_REGEX.test(origin)) {
    return true;
  }

  return false;
}

const ALLOWED_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
const ALLOWED_HEADERS = [
  'Content-Type',
  'Authorization',
  'X-App-Platform',
  'X-App-Version',
  'Accept',
  'Origin',
  'X-Requested-With',
  'idempotency-key',
  'Idempotency-Key',
];

const corsOptions = {
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ALLOWED_METHODS,
  allowedHeaders: ALLOWED_HEADERS,
  optionsSuccessStatus: 204,
};

function applyCorsHeaders(req, res) {
  const origin = req.headers?.origin;
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', ALLOWED_METHODS.join(','));
    res.setHeader('Access-Control-Allow-Headers', ALLOWED_HEADERS.join(','));
    res.setHeader('Vary', 'Origin');
  }
}

module.exports = {
  corsOptions,
  isOriginAllowed,
  applyCorsHeaders,
};
