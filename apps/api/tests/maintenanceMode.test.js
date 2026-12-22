const express = require('express');
const http = require('http');
const AppSettings = require('../models/AppSettings');
const { updateSettings, getPublicRemoteConfig } = require('../controllers/admin/settingsController');
const { maintenanceMiddleware } = require('../middleware/maintenanceMiddleware');
const realtimeService = require('../services/realtime.service');
const { invalidateMaintenanceCache } = require('../services/maintenance.service');
const { logAudit } = require('../utils/auditHelper');

jest.mock('../models/AppSettings');
jest.mock('../utils/auditHelper', () => ({
  logAudit: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../config/firebase', () => ({
  isConfigured: jest.fn().mockReturnValue(false),
  getApp: jest.fn().mockReturnValue(null),
}));

function buildFindChain(doc) {
  const chain = {
    populate: jest.fn().mockImplementation(() => chain),
    lean: jest.fn().mockResolvedValue(doc),
    then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
  };
  return chain;
}

function request(server, method, path) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const req = http.request(
      { hostname: '127.0.0.1', port: addr.port, path, method },
      (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          let json = null;
          try {
            json = JSON.parse(body);
          } catch (_) {}
          resolve({ status: res.statusCode, body: json });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

describe('System Maintenance Mode', () => {
  let dbState;
  let server;
  let mockIoEmit;

  beforeAll((done) => {
    const app = express();
    app.use(express.json());
    app.get('/api/remote-config', getPublicRemoteConfig);
    app.use('/api', maintenanceMiddleware);

    // Simulated retailer & admin routes
    app.post('/api/auth/send-otp', (req, res) => res.json({ success: true }));
    app.get('/api/auth/me', (req, res) => res.json({ success: true }));
    app.post('/api/services/recharge/initiate', (req, res) => res.json({ success: true }));
    app.post('/api/provider/a1topup/mobile', (req, res) => res.json({ success: true }));
    app.post('/api/provider/a1topup/callback', (req, res) => res.json({ success: true }));
    app.get('/api/wallet/balance', (req, res) => res.json({ success: true }));
    app.post('/api/services/dmt/transfer', (req, res) => res.json({ success: true }));
    app.get('/api/admin/dashboard/stats', (req, res) => res.json({ success: true }));

    server = app.listen(0, '127.0.0.1', done);
  });

  afterAll((done) => {
    server.close(done);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    invalidateMaintenanceCache();

    dbState = {
      _id: 'settings_1',
      appName: 'A1 Recharge',
      maintenanceMode: false,
      maintenanceTitle: "We're Under Maintenance!",
      maintenanceMessage: 'A1Recharge is temporarily unavailable.',
      expectedRestorationMessage: "We'll be back soon.",
      maintenanceIllustration: '',
      maintenanceHistory: [],
      updatedAt: new Date('2026-12-22T08:00:00.000Z'),
    };

    mockIoEmit = jest.fn();
    realtimeService.setIo({ emit: mockIoEmit });

    AppSettings.findOne.mockImplementation(() => buildFindChain(dbState));
    AppSettings.create.mockImplementation(async (doc) => {
      dbState = { ...dbState, ...doc };
      return dbState;
    });
    AppSettings.findOneAndUpdate.mockImplementation((_filter, updateDoc) => {
      if (updateDoc.$set) {
        dbState = { ...dbState, ...updateDoc.$set, updatedAt: new Date() };
      }
      if (updateDoc.$push?.maintenanceHistory) {
        dbState.maintenanceHistory = [
          ...(dbState.maintenanceHistory || []),
          updateDoc.$push.maintenanceHistory,
        ];
      }
      return buildFindChain(dbState);
    });
  });

  it('enables maintenance mode, broadcasts in real-time, blocks all retailer endpoints, and preserves admin & callback access', async () => {
    const req = {
      admin: { _id: 'admin_1', name: 'Super Admin', email: 'super@a1.com' },
      body: {
        maintenanceMode: true,
        maintenanceTitle: 'Scheduled Upgrade',
        maintenanceMessage: 'We are upgrading our recharge servers.',
        expectedRestorationMessage: 'Back at 3:00 PM IST.',
      },
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    await updateSettings(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(200);
    expect(dbState.maintenanceMode).toBe(true);
    expect(dbState.maintenanceUpdatedByName).toBe('Super Admin');
    expect(dbState.maintenanceHistory).toHaveLength(1);
    expect(dbState.maintenanceHistory[0].action).toBe('ENABLED');
    expect(logAudit).toHaveBeenCalledWith(
      req.admin,
      'MAINTENANCE_MODE_ENABLED',
      'APP_SETTINGS',
      expect.objectContaining({ maintenanceMode: false }),
      expect.objectContaining({
        newConfig: expect.objectContaining({
          maintenanceMode: true,
          maintenanceTitle: 'Scheduled Upgrade',
        }),
      }),
      req
    );

    // Real-time broadcast to connected retailer apps
    expect(mockIoEmit).toHaveBeenCalledWith(
      'maintenance:status',
      expect.objectContaining({
        maintenanceMode: true,
        maintenanceTitle: 'Scheduled Upgrade',
        maintenanceMessage: 'We are upgrading our recharge servers.',
        expectedRestorationMessage: 'Back at 3:00 PM IST.',
      })
    );

    // Public remote-config remains accessible and reflects custom message
    const remoteRes = await request(server, 'GET', '/api/remote-config');
    expect(remoteRes.status).toBe(200);
    expect(remoteRes.body.data.maintenanceMode).toBe(true);
    expect(remoteRes.body.data.maintenanceTitle).toBe('Scheduled Upgrade');
    expect(remoteRes.body.data.expectedRestorationMessage).toBe('Back at 3:00 PM IST.');

    // Retailer login, existing session, and transaction APIs are all blocked with 503 MAINTENANCE_MODE_ACTIVE
    const blockedEndpoints = [
      ['POST', '/api/auth/send-otp'],
      ['GET', '/api/auth/me'],
      ['POST', '/api/services/recharge/initiate'],
      ['POST', '/api/provider/a1topup/mobile'],
      ['GET', '/api/wallet/balance'],
      ['POST', '/api/services/dmt/transfer'],
    ];

    for (const [method, path] of blockedEndpoints) {
      const r = await request(server, method, path);
      expect(r.status).toBe(503);
      expect(r.body.code).toBe('MAINTENANCE_MODE_ACTIVE');
      expect(r.body.title).toBe('Scheduled Upgrade');
      expect(r.body.message).toBe('We are upgrading our recharge servers.');
    }

    // Super Admin and provider webhook callbacks remain accessible
    const adminRes = await request(server, 'GET', '/api/admin/dashboard/stats');
    expect(adminRes.status).toBe(200);

    const callbackRes = await request(server, 'POST', '/api/provider/a1topup/callback');
    expect(callbackRes.status).toBe(200);
  });

  it('disables maintenance mode, logs DISABLED audit, broadcasts update, and restores retailer access', async () => {
    dbState.maintenanceMode = true;
    invalidateMaintenanceCache();

    const req = {
      admin: { _id: 'admin_1', name: 'Super Admin' },
      body: { maintenanceMode: false },
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    await updateSettings(req, res, jest.fn());

    expect(dbState.maintenanceMode).toBe(false);
    expect(dbState.maintenanceHistory[0].action).toBe('DISABLED');
    expect(logAudit).toHaveBeenCalledWith(
      req.admin,
      'MAINTENANCE_MODE_DISABLED',
      'APP_SETTINGS',
      expect.any(Object),
      expect.any(Object),
      req
    );
    expect(mockIoEmit).toHaveBeenCalledWith(
      'maintenance:status',
      expect.objectContaining({ maintenanceMode: false })
    );

    const loginRes = await request(server, 'POST', '/api/auth/send-otp');
    expect(loginRes.status).toBe(200);

    const rechargeRes = await request(server, 'POST', '/api/services/recharge/initiate');
    expect(rechargeRes.status).toBe(200);
  });
});
