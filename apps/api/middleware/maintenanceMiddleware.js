const { getMaintenanceState } = require('../services/maintenance.service');

const BYPASSED_EXACT_PATHS = new Set([
  '/remote-config',
  '/config/remote',
  '/app-config',
  '/system/config',
  '/health',
  '/provider/a1topup/callback',
  '/provider/a1topup/health',
  '/provider/a1topup/balance',
  '/provider/a1topup/operators',
  '/provider/a1topup/plans',
]);

/**
 * Enforces System Maintenance Mode on all retailer-facing API routes.
 * Super Admin routes (/api/admin/*), remote config endpoints, health checks,
 * and provider callbacks for in-progress transactions remain accessible.
 */
const maintenanceMiddleware = async (req, res, next) => {
  if (req.method === 'OPTIONS') {
    return next();
  }

  const reqPath = req.path || '/';
  if (reqPath.startsWith('/admin') || BYPASSED_EXACT_PATHS.has(reqPath)) {
    return next();
  }

  try {
    const state = await getMaintenanceState();
    if (state && state.maintenanceMode) {
      return res.status(503).json({
        success: false,
        code: 'MAINTENANCE_MODE_ACTIVE',
        errorCode: 'MAINTENANCE_MODE_ACTIVE',
        maintenanceMode: true,
        title: state.maintenanceTitle,
        message: state.maintenanceMessage,
        expectedRestorationMessage: state.expectedRestorationMessage,
        maintenanceIllustration: state.maintenanceIllustration,
        updatedAt: state.updatedAt,
      });
    }
  } catch (err) {
    console.error('[MaintenanceMiddleware] Failed to evaluate maintenance state:', err.message);
  }

  return next();
};

module.exports = { maintenanceMiddleware };
