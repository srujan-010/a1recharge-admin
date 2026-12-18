const express = require('express');
const http = require('http');
const cors = require('cors');
const { corsOptions, isOriginAllowed } = require('../config/cors');
const { errorHandler } = require('../middleware/errorHandler');
const { protectAdmin } = require('../middleware/adminAuth');

function makeRequest(server, method, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method,
        headers,
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          resolve({ status: res.statusCode, headers: res.headers, body });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

describe('Production CORS & Preflight Configuration', () => {
  const ORIGINAL_ENV = process.env;
  let server;

  beforeAll((done) => {
    process.env = { ...ORIGINAL_ENV, NODE_ENV: 'production' };

    const app = express();
    app.use(cors(corsOptions));
    app.options('/{*splat}', cors(corsOptions));
    app.use(express.json());

    app.get('/api/admin/dashboard/live', protectAdmin, (req, res) => {
      res.json({ success: true });
    });

    app.get('/api/admin/dashboard/error-test', () => {
      const err = new Error('Simulated backend error');
      err.statusCode = 500;
      throw err;
    });

    app.use(errorHandler);
    server = app.listen(0, '127.0.0.1', done);
  });

  afterAll((done) => {
    process.env = ORIGINAL_ENV;
    server.close(done);
  });

  it('allows exact Vercel frontend origin in production and blocks unknown origins', () => {
    expect(isOriginAllowed('https://a1recharge-admin-admin.vercel.app')).toBe(true);
    expect(isOriginAllowed('https://a1recharge-admin.vercel.app')).toBe(true);
    expect(isOriginAllowed('https://evil-site.com')).toBe(false);
    expect(isOriginAllowed('http://localhost:3000')).toBe(false);
  });

  it('handles OPTIONS preflight before auth middleware with required methods and headers', async () => {
    const res = await makeRequest(server, 'OPTIONS', '/api/admin/dashboard/live', {
      Origin: 'https://a1recharge-admin-admin.vercel.app',
      'Access-Control-Request-Method': 'PATCH',
      'Access-Control-Request-Headers': 'Content-Type, Authorization',
    });

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('https://a1recharge-admin-admin.vercel.app');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['access-control-allow-methods']).toContain('PATCH');
    expect(res.headers['access-control-allow-methods']).toContain('OPTIONS');
    expect(res.headers['access-control-allow-headers']).toContain('Authorization');
    expect(res.headers['access-control-allow-headers']).toContain('Content-Type');
  });

  it('includes CORS headers on error responses for allowed origins', async () => {
    const res = await makeRequest(server, 'GET', '/api/admin/dashboard/error-test', {
      Origin: 'https://a1recharge-admin-admin.vercel.app',
    });

    expect(res.status).toBe(500);
    expect(res.headers['access-control-allow-origin']).toBe('https://a1recharge-admin-admin.vercel.app');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('returns 403 and no Access-Control-Allow-Origin for disallowed origins', async () => {
    const res = await makeRequest(server, 'GET', '/api/admin/dashboard/live', {
      Origin: 'https://evil-site.com',
    });

    expect(res.status).toBe(403);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
