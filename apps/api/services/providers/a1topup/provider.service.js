const axios = require('axios');
const ProviderInterface = require('../Provider.interface');
const config = require('../../../config/a1topup.config');

class A1TopupProvider extends ProviderInterface {
  constructor() {
    super();
    this.client = axios.create({
      baseURL: config.baseUrl,
      timeout: 10000, // 10s timeout
    });
  }

  _validateConfig() {
    if (!config.token || !config.baseUrl) {
      const err = new Error('A1 Topup configuration is incomplete. Check A1TOPUP_API_TOKEN environment variable.');
      err.code = 'AUTH_ERROR';
      throw err;
    }
  }

  _sanitizeMessage(message) {
    const text = String(message || 'Unknown provider error');
    if (config.token && text.includes(config.token)) {
      return text.split(config.token).join('***');
    }
    return text;
  }

  _createTypedError(message, code) {
    const err = new Error(this._sanitizeMessage(message));
    err.code = code;
    return err;
  }

  /**
   * Health check validates configuration, reachability, and authentication.
   */
  async health() {
    try {
      this._validateConfig();

      const response = await this.client.get('/recharge/balance', {
        params: {
          token: config.token,
          format: config.format || 'json',
        }
      });

      if (response.status === 200 && response.data !== undefined) {
        if (typeof response.data === 'object' && response.data !== null) {
          const rawStatus = String(response.data.status || response.data.Status || '').toUpperCase().trim();
          if (rawStatus === 'ERROR' || rawStatus === 'FAILED' || rawStatus === 'FAILURE') {
            throw this._createTypedError(
              `Provider Auth Failed: ${response.data.message || 'Invalid API token or IP'}`,
              'AUTH_ERROR'
            );
          }
        }

        return {
          success: true,
          status: 'healthy',
          message: 'Connected to A1 Topup successfully.',
          latency: response.headers?.['x-response-time'] || 'unknown',
        };
      }

      throw new Error(`Unexpected provider response status: ${response.status}`);
    } catch (error) {
      const safeMsg = this._sanitizeMessage(error.response?.data?.message || error.message);
      console.error('[A1TopupProvider] Health check failed:', safeMsg);
      return {
        success: false,
        status: 'unhealthy',
        message: safeMsg,
      };
    }
  }

  /**
   * Check balance of A1 Topup Wallet
   */
  async balance() {
    try {
      if (!config.token || !config.baseUrl) {
        console.error('[A1TopupProvider] Incomplete config:', {
          baseUrl: config.baseUrl,
          hasToken: !!config.token,
        });
        this._validateConfig();
      }

      const params = {
        token: config.token,
        format: config.format || 'json',
      };

      console.log(`[A1TopupProvider] GET ${config.baseUrl}/recharge/balance`);
      console.log(`[A1TopupProvider] Query Params: token=***, format=${params.format}`);

      const response = await this.client.get('/recharge/balance', { params });

      console.log(`[A1TopupProvider] Response HTTP Status: ${response.status}`);
      console.log(`[A1TopupProvider] Raw Response Data:`, response.data);

      if (response.status === 200 && response.data !== undefined && response.data !== null) {
        const rawData = response.data;
        let numericBalance = null;

        // Case 1: Raw data is a number (e.g., 394.49)
        if (typeof rawData === 'number') {
          numericBalance = rawData;
        }
        // Case 2: Raw data is a non-empty string containing numeric value (e.g., "394.49")
        else if (typeof rawData === 'string' && rawData.trim() !== '' && !isNaN(Number(rawData.trim()))) {
          numericBalance = parseFloat(rawData.trim());
        }
        // Case 3: Raw data is a JSON object (e.g., { balance: 394.49 } or { status: "SUCCESS", balance: 394.49 })
        else if (typeof rawData === 'object') {
          const rawStatus = String(rawData.status || rawData.Status || '').toUpperCase().trim();
          if (rawStatus === 'ERROR' || rawStatus === 'FAILED' || rawStatus === 'FAILURE') {
            throw this._createTypedError(
              `Provider Auth Failed: ${rawData.message || 'Invalid API token or IP'}`,
              'AUTH_ERROR'
            );
          }
          if (rawData.balance !== undefined && rawData.balance !== null && String(rawData.balance).trim() !== '' && !isNaN(Number(rawData.balance))) {
            numericBalance = parseFloat(rawData.balance);
          }
        }

        if (numericBalance === null || isNaN(numericBalance)) {
          throw this._createTypedError(
            `Invalid balance format returned from provider: ${JSON.stringify(rawData)}`,
            'PARSE_ERROR'
          );
        }

        console.log(`[A1TopupProvider] Parsed Balance: ${numericBalance}`);

        return {
          success: true,
          balance: numericBalance,
          currency: 'INR',
        };
      }

      throw this._createTypedError(`Unexpected provider response status: ${response.status}`, 'PROVIDER_ERROR');
    } catch (error) {
      let errorCode = error.code;
      if (!errorCode) {
        if (error.response?.status === 401 || error.response?.status === 403) {
          errorCode = 'AUTH_ERROR';
        } else if (!error.response) {
          errorCode = 'NETWORK_ERROR';
        } else {
          errorCode = 'PROVIDER_ERROR';
        }
      }

      const rawMessage = error.response?.data?.message || error.message;
      const safeMessage = this._sanitizeMessage(rawMessage);
      console.error(`[A1TopupProvider] Balance check failed (${errorCode}):`, safeMessage);

      const prefix = errorCode === 'AUTH_ERROR'
        ? 'Provider Authentication Error'
        : errorCode === 'PARSE_ERROR'
        ? 'Provider Balance Parse Error'
        : errorCode === 'NETWORK_ERROR'
        ? 'Provider Network Error'
        : 'Provider Balance Error';

      const wrappedMessage = safeMessage.startsWith('Provider ') ? safeMessage : `${prefix}: ${safeMessage}`;
      throw this._createTypedError(wrappedMessage, errorCode);
    }
  }

  /**
   * Fetch supported operators
   */
  async operators() {
    try {
      this._validateConfig();

      const response = await this.client.get('/api/operators', {
        params: {
          token: config.token,
          format: config.format || 'json',
        }
      });

      if (response.status === 200 && response.data) {
        if (response.data.status === 'ERROR') {
          throw this._createTypedError(`Failed to fetch operators: ${response.data.message}`, 'AUTH_ERROR');
        }

        return {
          success: true,
          data: response.data.operators || response.data,
        };
      }

      throw new Error(`Unexpected provider response status: ${response.status}`);
    } catch (error) {
      const safeMsg = this._sanitizeMessage(error.response?.data?.message || error.message);
      console.error('[A1TopupProvider] Fetch operators failed:', safeMsg);
      throw this._createTypedError(`Provider Operators Error: ${safeMsg}`, error.code || 'PROVIDER_ERROR');
    }
  }

  /**
   * Fetch plans for a given operator and circle
   */
  async plans(operatorCode, circleCode) {
    try {
      this._validateConfig();

      const response = await this.client.get('/api/plans', {
        params: {
          token: config.token,
          format: config.format || 'json',
          operator: operatorCode,
          circle: circleCode,
        }
      });

      if (response.status === 200 && response.data) {
        if (response.data.status === 'ERROR') {
          throw this._createTypedError(`Failed to fetch plans: ${response.data.message}`, 'AUTH_ERROR');
        }

        return {
          success: true,
          data: response.data.plans || response.data,
        };
      }

      throw new Error(`Unexpected provider response status: ${response.status}`);
    } catch (error) {
      const safeMsg = this._sanitizeMessage(error.response?.data?.message || error.message);
      console.error('[A1TopupProvider] Fetch plans failed:', safeMsg);
      throw this._createTypedError(`Provider Plans Error: ${safeMsg}`, error.code || 'PROVIDER_ERROR');
    }
  }

  /**
   * Execute Recharge
   */
  async recharge(options) {
    const { orderId, mobileNumber, amount, operatorCode, circleCode } = options;

    try {
      this._validateConfig();

      const payload = {
        token: config.token,
        format: config.format || 'json',
        number: mobileNumber,
        amount: amount,
        operatorcode: operatorCode,
        circlecode: circleCode,
        orderid: orderId,
      };

      console.log('\n--- A1 TOPUP RECHARGE API LOG ---');
      console.log(`URL: ${config.baseUrl}/recharge/api`);
      console.log(`Method: GET`);
      console.log(`Payload: ${JSON.stringify({ ...payload, token: '***' })}`);

      // Most Indian topup APIs strictly use GET with query parameters
      const response = await this.client.get('/recharge/api', { params: payload });

      console.log(`Status Code: ${response.status}`);
      console.log(`Raw Response: ${JSON.stringify(response.data)}`);
      console.log('---------------------------------\n');

      return this._normalizeResponse(response.data, orderId);
    } catch (error) {
      const safeMsg = this._sanitizeMessage(error.response?.data?.message || error.message);
      console.error('[A1TopupProvider] Recharge failed:', safeMsg);
      // Determine if error is a timeout or reachability issue to mark as PENDING instead of FAILED
      if (error.code === 'ECONNABORTED' || (error.message && error.message.includes('timeout'))) {
        return {
          success: false,
          status: 'PENDING',
          message: 'Provider timeout. Status unknown.',
          providerTransactionId: null,
          orderId: orderId,
        };
      }

      return {
        success: false,
        status: 'FAILED',
        message: safeMsg,
        providerTransactionId: null,
        orderId: orderId,
      };
    }
  }

  /**
   * Fetch status of a transaction
   */
  async status(providerTransactionId) {
    try {
      this._validateConfig();

      const response = await this.client.get('/recharge/status', {
        params: {
          token: config.token,
          format: config.format || 'json',
          orderid: providerTransactionId, // Actually the docs say orderid
        }
      });

      return this._normalizeResponse(response.data, providerTransactionId);
    } catch (error) {
      const safeMsg = this._sanitizeMessage(error.response?.data?.message || error.message);
      console.error('[A1TopupProvider] Status check failed:', safeMsg);
      throw this._createTypedError(`Provider Status Error: ${safeMsg}`, error.code || 'PROVIDER_ERROR');
    }
  }

  /**
   * Helper to normalize A1 Topup response
   */
  _normalizeResponse(data, orderId = null) {
    if (!data || typeof data !== 'object') {
      return {
        success: false,
        status: 'PENDING',
        message: 'Invalid or empty response from provider',
        providerTransactionId: null,
        operatorReference: null,
        orderId: orderId,
      };
    }

    // This maps A1 Topup's specific fields to our generic format
    let status = 'PENDING';
    
    // Some APIs use lowercase, some uppercase keys.
    const rawStatusValue = data.status || data.Status || '';
    const rawStatus = String(rawStatusValue).toUpperCase().trim();
    
    if (rawStatus === 'SUCCESS' || rawStatus === 'COMPLETED') {
      status = 'SUCCESS';
    } else if (rawStatus === 'FAILED' || rawStatus === 'ERROR' || rawStatus === 'FAILURE') {
      status = 'FAILED';
    } else {
      // Anything else is PENDING (Timeout, Unknown, etc)
      status = 'PENDING';
    }

    let rawMessage = data.message || data.opid || 'Processed';
    let cleanMessage = rawMessage;

    // Map dirty provider errors to clean UI errors
    if (status === 'FAILED') {
      if (rawMessage.includes('Invalid IP')) {
        cleanMessage = 'Provider network configuration error. Please contact admin.';
      } else if (rawMessage.includes('Insufficient Balance')) {
        cleanMessage = 'Provider temporarily unavailable due to low funds.';
      } else if (rawMessage.includes('Invalid Amount')) {
        cleanMessage = 'The selected plan amount is invalid for this operator/circle.';
      } else if (rawMessage.includes('Invalid Mobile')) {
        cleanMessage = 'The entered mobile number is invalid.';
      }
    }

    return {
      success: status === 'SUCCESS',
      status: status,
      message: cleanMessage,
      providerTransactionId: data.txid || data.txnid || data.provider_id || null,
      operatorReference: (status === 'FAILED') ? null : (data.opid || data.operator_ref || null), // Only map opid to operatorReference if SUCCESS. Otherwise it's an error message.
      orderId: data.orderid || data.client_id || orderId,
    };
  }
}

module.exports = new A1TopupProvider();
