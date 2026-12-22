const mongoose = require('mongoose');

const appSettingsSchema = new mongoose.Schema({
  appName: { type: String, default: 'A1 Recharge' },
  supportNumber: { type: String, default: '+91 00000 00000' },
  whatsappNumber: { type: String, default: '+91 00000 00000' },
  supportEmail: { type: String, default: 'support@a1recharge.com' },
  
  maintenanceMode: { type: Boolean, default: false },
  maintenanceTitle: { type: String, default: "We're Under Maintenance!" },
  maintenanceMessage: {
    type: String,
    default: 'A1Recharge is temporarily unavailable while we perform important system improvements. We will be back shortly.',
  },
  expectedRestorationMessage: { type: String, default: "We'll be back soon." },
  maintenanceIllustration: { type: String, default: '' },
  maintenanceUpdatedAt: { type: Date, default: null },
  maintenanceUpdatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AdminUser',
    default: null,
  },
  maintenanceUpdatedByName: { type: String, default: null },
  maintenanceHistory: [
    {
      action: {
        type: String,
        enum: ['ENABLED', 'DISABLED', 'UPDATED'],
        required: true,
      },
      previousConfig: {
        maintenanceMode: Boolean,
        maintenanceTitle: String,
        maintenanceMessage: String,
        expectedRestorationMessage: String,
        maintenanceIllustration: String,
      },
      newConfig: {
        maintenanceMode: Boolean,
        maintenanceTitle: String,
        maintenanceMessage: String,
        expectedRestorationMessage: String,
        maintenanceIllustration: String,
      },
      changedAt: { type: Date, required: true },
      changedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AdminUser',
        default: null,
      },
      changedByName: { type: String, required: true },
    },
  ],
  
  minimumRecharge: { type: Number, default: 10 },
  maximumRecharge: { type: Number, default: 10000 },
  
  features: {
    bbps: { type: Boolean, default: true },
    aeps: { type: Boolean, default: false },
    dmt: { type: Boolean, default: false },
    insurance: { type: Boolean, default: false },
    pan: { type: Boolean, default: false }
  },

  banners: [{
    imageUrl: String,
    link: String,
    isActive: { type: Boolean, default: true }
  }],
  
  carouselImages: [{
    imageUrl: String,
    link: String,
    isActive: { type: Boolean, default: true }
  }],

  appVersion: {
    latestVersion: { type: String, default: '1.0.0' },
    minimumSupportedVersion: { type: String, default: '1.0.0' },
    forceUpdate: { type: Boolean, default: false },
    playStoreUrl: { type: String, default: '' }
  },

  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AdminUser'
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('AppSettings', appSettingsSchema);
