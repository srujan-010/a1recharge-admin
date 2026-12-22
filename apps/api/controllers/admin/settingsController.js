const mongoose = require('mongoose');
const AppSettings = require('../../models/AppSettings');
const { logAudit } = require('../../utils/auditHelper');
const {
  broadcastMaintenanceUpdate,
  setMaintenanceCache,
  DEFAULT_MAINTENANCE_STATE,
} = require('../../services/maintenance.service');

// @desc    Get Global Settings
// @route   GET /api/admin/settings
// @access  Private (Admin)
const getSettings = async (req, res, next) => {
  try {
    let settings = await AppSettings.findOne()
      .populate('updatedBy', 'name email role')
      .populate('maintenanceUpdatedBy', 'name email role');

    // If no settings document exists, create a default singleton
    if (!settings) {
      settings = await AppSettings.create({});
    }

    setMaintenanceCache(settings);

    res.status(200).json({
      success: true,
      data: settings,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get Public Remote Config (Retailer Apps)
// @route   GET /api/remote-config
// @access  Public
const getPublicRemoteConfig = async (req, res, next) => {
  try {
    let settings = await AppSettings.findOne().lean();
    if (!settings) {
      settings = await AppSettings.create({});
    }

    setMaintenanceCache(settings);

    res.status(200).json({
      success: true,
      data: {
        maintenanceMode: Boolean(settings.maintenanceMode),
        maintenanceTitle: settings.maintenanceTitle || DEFAULT_MAINTENANCE_STATE.maintenanceTitle,
        maintenanceMessage: settings.maintenanceMessage || DEFAULT_MAINTENANCE_STATE.maintenanceMessage,
        expectedRestorationMessage:
          settings.expectedRestorationMessage !== undefined && settings.expectedRestorationMessage !== null
            ? settings.expectedRestorationMessage
            : DEFAULT_MAINTENANCE_STATE.expectedRestorationMessage,
        maintenanceIllustration: settings.maintenanceIllustration || '',
        maintenanceImageUrl: settings.maintenanceIllustration || '',
        updatedAt: settings.maintenanceUpdatedAt || settings.updatedAt || new Date(),
        appName: settings.appName || 'A1 Recharge',
        supportNumber: settings.supportNumber,
        whatsappNumber: settings.whatsappNumber,
        supportEmail: settings.supportEmail,
        minimumRecharge: settings.minimumRecharge,
        maximumRecharge: settings.maximumRecharge,
        features: settings.features,
        banners: settings.banners,
        carouselImages: settings.carouselImages,
        appVersion: settings.appVersion,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update Global Settings (Remote Config)
// @route   PUT /api/admin/settings
// @access  Private (Super Admin)
const updateSettings = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    // Never allow client to spoof server-managed audit fields
    delete payload._id;
    delete payload.createdAt;
    delete payload.updatedAt;
    delete payload.maintenanceUpdatedAt;
    delete payload.maintenanceUpdatedBy;
    delete payload.maintenanceUpdatedByName;
    delete payload.maintenanceHistory;

    const existing = await AppSettings.findOne().lean();
    const adminName = req.admin?.name || req.admin?.email || 'Super Admin';
    const now = new Date();

    const prevMode = Boolean(existing?.maintenanceMode);
    const nextMode =
      payload.maintenanceMode !== undefined ? Boolean(payload.maintenanceMode) : prevMode;

    const prevMaintenanceConfig = {
      maintenanceMode: prevMode,
      maintenanceTitle: existing?.maintenanceTitle || DEFAULT_MAINTENANCE_STATE.maintenanceTitle,
      maintenanceMessage: existing?.maintenanceMessage || DEFAULT_MAINTENANCE_STATE.maintenanceMessage,
      expectedRestorationMessage:
        existing?.expectedRestorationMessage ?? DEFAULT_MAINTENANCE_STATE.expectedRestorationMessage,
      maintenanceIllustration: existing?.maintenanceIllustration || '',
    };

    const nextMaintenanceConfig = {
      maintenanceMode: nextMode,
      maintenanceTitle:
        payload.maintenanceTitle !== undefined
          ? payload.maintenanceTitle
          : prevMaintenanceConfig.maintenanceTitle,
      maintenanceMessage:
        payload.maintenanceMessage !== undefined
          ? payload.maintenanceMessage
          : prevMaintenanceConfig.maintenanceMessage,
      expectedRestorationMessage:
        payload.expectedRestorationMessage !== undefined
          ? payload.expectedRestorationMessage
          : prevMaintenanceConfig.expectedRestorationMessage,
      maintenanceIllustration:
        payload.maintenanceIllustration !== undefined
          ? payload.maintenanceIllustration
          : prevMaintenanceConfig.maintenanceIllustration,
    };

    const maintenanceChanged =
      prevMaintenanceConfig.maintenanceMode !== nextMaintenanceConfig.maintenanceMode ||
      prevMaintenanceConfig.maintenanceTitle !== nextMaintenanceConfig.maintenanceTitle ||
      prevMaintenanceConfig.maintenanceMessage !== nextMaintenanceConfig.maintenanceMessage ||
      prevMaintenanceConfig.expectedRestorationMessage !== nextMaintenanceConfig.expectedRestorationMessage ||
      prevMaintenanceConfig.maintenanceIllustration !== nextMaintenanceConfig.maintenanceIllustration;

    const updateDoc = {
      $set: {
        ...payload,
        updatedBy: req.admin._id,
      },
    };

    let historyAction = null;
    if (maintenanceChanged) {
      if (!prevMode && nextMode) {
        historyAction = 'ENABLED';
      } else if (prevMode && !nextMode) {
        historyAction = 'DISABLED';
      } else {
        historyAction = 'UPDATED';
      }

      updateDoc.$set.maintenanceUpdatedAt = now;
      updateDoc.$set.maintenanceUpdatedBy = req.admin._id;
      updateDoc.$set.maintenanceUpdatedByName = adminName;
      updateDoc.$push = {
        maintenanceHistory: {
          action: historyAction,
          previousConfig: prevMaintenanceConfig,
          newConfig: nextMaintenanceConfig,
          changedAt: now,
          changedBy: req.admin._id,
          changedByName: adminName,
        },
      };
    }

    const settings = await AppSettings.findOneAndUpdate({}, updateDoc, {
      returnDocument: 'after',
      upsert: true,
      runValidators: true,
    })
      .populate('updatedBy', 'name email role')
      .populate('maintenanceUpdatedBy', 'name email role')
      .lean();

    // Keep the retailer backend's shared `systemconfigs` collection in sync
    if (mongoose.connection?.db) {
      await mongoose.connection.db.collection('systemconfigs').updateOne(
        { key: 'global' },
        {
          $set: {
            maintenanceMode: Boolean(settings.maintenanceMode),
            maintenanceTitle: settings.maintenanceTitle || DEFAULT_MAINTENANCE_STATE.maintenanceTitle,
            maintenanceMessage: settings.maintenanceMessage || DEFAULT_MAINTENANCE_STATE.maintenanceMessage,
            expectedRestorationMessage:
              settings.expectedRestorationMessage !== undefined && settings.expectedRestorationMessage !== null
                ? String(settings.expectedRestorationMessage)
                : DEFAULT_MAINTENANCE_STATE.expectedRestorationMessage,
            maintenanceImageUrl: settings.maintenanceIllustration || '',
            updatedAt: now,
          },
          $setOnInsert: { key: 'global', createdAt: now },
        },
        { upsert: true }
      );
    }

    // Immediately update in-memory cache and broadcast via Socket.IO & Firebase
    await broadcastMaintenanceUpdate(settings);

    const auditAction =
      historyAction === 'ENABLED'
        ? 'MAINTENANCE_MODE_ENABLED'
        : historyAction === 'DISABLED'
        ? 'MAINTENANCE_MODE_DISABLED'
        : 'UPDATE_APP_SETTINGS';

    await logAudit(
      req.admin,
      auditAction,
      'APP_SETTINGS',
      maintenanceChanged ? prevMaintenanceConfig : null,
      {
        updatedFields: Object.keys(payload),
        ...(maintenanceChanged ? { newConfig: nextMaintenanceConfig, changedAt: now } : {}),
      },
      req
    );

    res.status(200).json({
      success: true,
      message: 'Global settings updated successfully. These changes will immediately reflect in the mobile app.',
      data: settings,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSettings,
  getPublicRemoteConfig,
  updateSettings,
};
