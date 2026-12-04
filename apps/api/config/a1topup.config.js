require('dotenv').config();

module.exports = {
  baseUrl: process.env.A1TOPUP_BASE_URL || 'https://business.a1topup.com',
  get token() {
    return process.env.A1TOPUP_API_TOKEN;
  },
  format: process.env.A1TOPUP_FORMAT || 'json',
};
