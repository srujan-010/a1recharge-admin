const a1TopupProvider = require('../services/providers/a1topup/provider.service');
const ProviderWallet = require('../models/ProviderWallet');
const { getProviderBalance } = require('../controllers/admin/providerController');

jest.mock('../models/ProviderWallet');

describe('A1Topup Token Authentication Migration', () => {
  const ORIGINAL_ENV = process.env;
  let mockGet;
  let logSpy;
  let errorSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = {
      ...ORIGINAL_ENV,
      A1TOPUP_BASE_URL: 'https://business.a1topup.com',
      A1TOPUP_API_TOKEN: 'test_secret_token_987654',
      A1TOPUP_FORMAT: 'json',
    };

    mockGet = jest.spyOn(a1TopupProvider.client, 'get');
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = ORIGINAL_ENV;
    jest.restoreAllMocks();
  });

  it('1. Successful mobile recharge uses token auth and never logs token', async () => {
    mockGet.mockResolvedValue({
      status: 200,
      data: {
        status: 'Success',
        txid: '5804',
        opid: 'BR0009XYZ',
        orderid: 'A1R_MOB_001',
      },
    });

    const result = await a1TopupProvider.recharge({
      orderId: 'A1R_MOB_001',
      mobileNumber: '9876543210',
      amount: 299,
      operatorCode: 'A',
      circleCode: '4',
    });

    expect(mockGet).toHaveBeenCalledWith('/recharge/api', {
      params: {
        token: 'test_secret_token_987654',
        format: 'json',
        number: '9876543210',
        amount: 299,
        operatorcode: 'A',
        circlecode: '4',
        orderid: 'A1R_MOB_001',
      },
    });

    const sentParams = mockGet.mock.calls[0][1].params;
    expect(sentParams.username).toBeUndefined();
    expect(sentParams.pwd).toBeUndefined();
    expect(sentParams.password).toBeUndefined();

    expect(result).toEqual({
      success: true,
      status: 'SUCCESS',
      message: 'BR0009XYZ',
      providerTransactionId: '5804',
      operatorReference: 'BR0009XYZ',
      orderId: 'A1R_MOB_001',
    });

    const allLogs = [...logSpy.mock.calls, ...errorSpy.mock.calls].flat().join(' ');
    expect(allLogs).not.toContain('test_secret_token_987654');
  });

  it('2. Successful DTH recharge uses token auth and preserves reference fields', async () => {
    mockGet.mockResolvedValue({
      status: 200,
      data: {
        status: 'SUCCESS',
        txid: '99120',
        opid: 'DTH_OP_441',
        orderid: 'A1DTH_002',
      },
    });

    const result = await a1TopupProvider.recharge({
      orderId: 'A1DTH_002',
      mobileNumber: '1234567890',
      amount: 350,
      operatorCode: 'TTV',
      circleCode: '0',
    });

    expect(mockGet).toHaveBeenCalledWith('/recharge/api', {
      params: expect.objectContaining({
        token: 'test_secret_token_987654',
        number: '1234567890',
        amount: 350,
        operatorcode: 'TTV',
        circlecode: '0',
        orderid: 'A1DTH_002',
      }),
    });

    const sentParams = mockGet.mock.calls[0][1].params;
    expect(sentParams.username).toBeUndefined();
    expect(sentParams.pwd).toBeUndefined();

    expect(result.success).toBe(true);
    expect(result.status).toBe('SUCCESS');
    expect(result.providerTransactionId).toBe('99120');
    expect(result.operatorReference).toBe('DTH_OP_441');
    expect(result.orderId).toBe('A1DTH_002');
  });

  it('3. Provider balance fetching uses token auth and parses valid balances', async () => {
    mockGet.mockResolvedValue({
      status: 200,
      data: { status: 'SUCCESS', balance: '15480.61' },
    });

    const result = await a1TopupProvider.balance();

    expect(mockGet).toHaveBeenCalledWith('/recharge/balance', {
      params: {
        token: 'test_secret_token_987654',
        format: 'json',
      },
    });
    expect(result).toEqual({
      success: true,
      balance: 15480.61,
      currency: 'INR',
    });

    const allLogs = [...logSpy.mock.calls, ...errorSpy.mock.calls].flat().join(' ');
    expect(allLogs).not.toContain('test_secret_token_987654');
  });

  it('4. Recharge status verification, health, operators, and plans all use token auth', async () => {
    mockGet.mockResolvedValueOnce({
      status: 200,
      data: {
        status: 'SUCCESS',
        txid: '7741',
        opid: 'OP_REF_7741',
        orderid: 'A1R_MOB_001',
      },
    });

    const statusRes = await a1TopupProvider.status('A1R_MOB_001');
    expect(mockGet).toHaveBeenLastCalledWith('/recharge/status', {
      params: {
        token: 'test_secret_token_987654',
        format: 'json',
        orderid: 'A1R_MOB_001',
      },
    });
    expect(statusRes.success).toBe(true);
    expect(statusRes.operatorReference).toBe('OP_REF_7741');

    mockGet.mockResolvedValueOnce({ status: 200, data: { balance: 5000 } });
    const healthRes = await a1TopupProvider.health();
    expect(healthRes.success).toBe(true);
    expect(mockGet.mock.calls[1][1].params.username).toBeUndefined();
    expect(mockGet.mock.calls[1][1].params.pwd).toBeUndefined();

    mockGet.mockResolvedValueOnce({ status: 200, data: { operators: [{ code: 'A' }] } });
    await a1TopupProvider.operators();
    expect(mockGet.mock.calls[2][1].params).toEqual({
      token: 'test_secret_token_987654',
      format: 'json',
    });

    mockGet.mockResolvedValueOnce({ status: 200, data: { plans: [] } });
    await a1TopupProvider.plans('A', '4');
    expect(mockGet.mock.calls[3][1].params).toEqual({
      token: 'test_secret_token_987654',
      format: 'json',
      operator: 'A',
      circle: '4',
    });
  });

  it('5. Invalid token handling separates AUTH_ERROR from PARSE_ERROR', async () => {
    // Case A: Provider returns ERROR status for invalid token
    mockGet.mockResolvedValueOnce({
      status: 200,
      data: { status: 'ERROR', message: 'Invalid Token' },
    });

    await expect(a1TopupProvider.balance()).rejects.toMatchObject({
      code: 'AUTH_ERROR',
    });

    // Case B: HTTP 401 Unauthorized
    const http401 = new Error('Request failed with status code 401');
    http401.response = { status: 401, data: { message: 'Unauthorized token' } };
    mockGet.mockRejectedValueOnce(http401);

    await expect(a1TopupProvider.balance()).rejects.toMatchObject({
      code: 'AUTH_ERROR',
    });

    // Case C: Missing token in env
    delete process.env.A1TOPUP_API_TOKEN;
    await expect(a1TopupProvider.balance()).rejects.toMatchObject({
      code: 'AUTH_ERROR',
    });

    // Case D: Balance parse failure (e.g. malformed HTML/object without balance)
    process.env.A1TOPUP_API_TOKEN = 'test_secret_token_987654';
    mockGet.mockResolvedValueOnce({
      status: 200,
      data: { status: 'SUCCESS', message: 'unexpected payload' },
    });

    await expect(a1TopupProvider.balance()).rejects.toMatchObject({
      code: 'PARSE_ERROR',
    });
  });

  it('6. Network failure handling classifies NETWORK_ERROR, marks timeout recharge PENDING, and retains lastKnownBalance', async () => {
    // Balance network failure
    const netErr = new Error('connect ECONNREFUSED 127.0.0.1:443');
    mockGet.mockRejectedValueOnce(netErr);

    await expect(a1TopupProvider.balance()).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });

    // Recharge timeout -> PENDING
    const timeoutErr = new Error('timeout of 10000ms exceeded');
    timeoutErr.code = 'ECONNABORTED';
    mockGet.mockRejectedValueOnce(timeoutErr);

    const timeoutRecharge = await a1TopupProvider.recharge({
      orderId: 'A1R_TIMEOUT_1',
      mobileNumber: '9876543210',
      amount: 100,
      operatorCode: 'A',
      circleCode: '4',
    });
    expect(timeoutRecharge.status).toBe('PENDING');
    expect(timeoutRecharge.success).toBe(false);

    // Controller retains lastKnownBalance instead of returning 0
    ProviderWallet.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        providerName: 'A1Topup',
        balance: 4321.5,
        lastCheckedAt: new Date('2026-12-04T10:00:00.000Z'),
      }),
    });
    mockGet.mockRejectedValueOnce(netErr);

    const req = { query: { providerName: 'A1Topup' } };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await getProviderBalance(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(502);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        status: 'offline',
        errorType: 'NETWORK_ERROR',
        lastKnownBalance: 4321.5,
      })
    );
  });
});
