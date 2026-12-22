const AppSettings = require('../models/AppSettings');
const realtimeService = require('./realtime.service');
const { getApp, isConfigured } = require('../config/firebase');
const { getMessaging } = require('firebase-admin/messaging');

const DEFAULT_MAINTENANCE_STATE = {
  maintenanceMode: false,
  maintenanceTitle: "We're Under Maintenance!",
  maintenanceMessage: 'A1Recharge is temporarily unavailable while we perform important system improvements. We will be back shortly.',
  expectedRestorationMessage: "We'll be back soon.",
  maintenanceIllustration: '',
  updatedAt: null,
  updatedBy: null,
  updatedByName: null,
};

const CACHE_TTL_MS = 5000;
let cachedState = null;
let cachedAt = 0;

function formatMaintenanceState(settings) {
  if (!settings) return { ...DEFAULT_MAINTENANCE_STATE };
  return {
    maintenanceMode: Boolean(settings.maintenanceMode),
    maintenanceTitle: settings.maintenanceTitle || DEFAULT_MAINTENANCE_STATE.maintenanceTitle,
    maintenanceMessage: settings.maintenanceMessage || DEFAULT_MAINTENANCE_STATE.maintenanceMessage,
    expectedRestorationMessage:
      settings.expectedRestorationMessage !== undefined && settings.expectedRestorationMessage !== null
        ? settings.expectedRestorationMessage
        : DEFAULT_MAINTENANCE_STATE.expectedRestorationMessage,
    maintenanceIllustration: settings.maintenanceIllustration || '',
    updatedAt: settings.maintenanceUpdatedAt || settings.updatedAt || null,
    updatedBy: settings.maintenanceUpdatedBy || settings.updatedBy || null,
    updatedByName: settings.maintenanceUpdatedByName || null,
  };
}

function setMaintenanceCache(settings) {
  cachedState = formatMaintenanceState(settings);
  cachedAt = Date.now();
  return cachedState;
}

function invalidateMaintenanceCache() {
  cachedState = null;
  cachedAt = 0;
}

async function getMaintenanceState({ bypassCache = false } = {}) {
  const now = Date.now();
  if (!bypassCache && cachedState && now - cachedAt < CACHE_TTL_MS) {
    return cachedState;
  }

  let settings = await AppSettings.findOne().lean();
  if (!settings) {
    settings = await AppSettings.create({});
  }

  return setMaintenanceCache(settings);
}

async function broadcastMaintenanceUpdate(settings) {
  const state = setMaintenanceCache(settings);
  const payload = {
    maintenanceMode: state.maintenanceMode,
    maintenanceTitle: state.maintenanceTitle,
    maintenanceMessage: state.maintenanceMessage,
    expectedRestorationMessage: state.expectedRestorationMessage,
    maintenanceIllustration: state.maintenanceIllustration,
    updatedAt: state.updatedAt ? new Date(state.updatedAt).toISOString() : new Date().toISOString(),
  };

  // 1. Real-time Socket.IO broadcast to all connected apps
  realtimeService.emitEvent('maintenance:status', payload);
  realtimeService.emitEvent('remote-config:updated', payload);

  // 2. Firebase Cloud Messaging silent data broadcast to subscribed retailer topic
  try {
    if (isConfigured()) {
      const app = getApp();
      if (app) {
        await getMessaging(app).send({
          topic: 'remote_config',
          data: {
            type: 'MAINTENANCE_MODE_UPDATE',
            maintenanceMode: String(payload.maintenanceMode),
            maintenanceTitle: String(payload.maintenanceTitle || ''),
            maintenanceMessage: String(payload.maintenanceMessage || ''),
            expectedRestorationMessage: String(payload.expectedRestorationMessage || ''),
            maintenanceIllustration: String(payload.maintenanceIllustration || ''),
            updatedAt: payload.updatedAt,
          },
          android: { priority: 'high' },
        });
      }
    }
  } catch (err) {
    console.warn('[MaintenanceService] FCM topic broadcast skipped/failed:', err.message);
  }

  return payload;
}

module.exports = {
  DEFAULT_MAINTENANCE_STATE,
  formatMaintenanceState,
  getMaintenanceState,
  setMaintenanceCache,
  invalidateMaintenanceCache,
  broadcastMaintenanceUpdate,
};
