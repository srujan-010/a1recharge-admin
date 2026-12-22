const { updatePaymentStatus } = require('../controllers/admin/walletController');
const Transaction = require('../models/Transaction');
const WalletLedger = require('../models/WalletLedger');
const ManualPayment = require('../models/ManualPayment');
const { logAudit } = require('../utils/auditHelper');

jest.mock('../models/Transaction');
jest.mock('../models/WalletLedger');
jest.mock('../models/ManualPayment');
jest.mock('../utils/auditHelper', () => ({
  logAudit: jest.fn().mockResolvedValue(undefined),
}));

function buildPopulateChain(doc) {
  const chain = {
    populate: jest.fn().mockImplementation(() => chain),
    then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
  };
  return chain;
}

describe('ManualPayment Paid Timestamp & Audit History', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('records server paidAt, paidBy, paidByName, and statusHistory when marked PAID', async () => {
    const txn = {
      _id: 'txn_1',
      referenceId: 'MP_REF_1',
      paymentStatus: 'UNPAID',
      paymentMethod: null,
      save: jest.fn().mockResolvedValue(true),
    };
    Transaction.findById.mockResolvedValue(txn);
    WalletLedger.updateMany.mockResolvedValue({ modifiedCount: 1 });

    const existingMP = {
      _id: 'mp_1',
      paymentId: 'MP_REF_1',
      paymentStatus: 'UNPAID',
      paymentMethod: null,
      paidAt: null,
      statusHistory: [],
    };
    ManualPayment.findOne.mockResolvedValue(existingMP);

    let capturedUpdate;
    ManualPayment.findOneAndUpdate.mockImplementation((_filter, update) => {
      capturedUpdate = update;
      return buildPopulateChain({
        ...existingMP,
        ...update.$set,
        statusHistory: [update.$push.statusHistory],
      });
    });

    const req = {
      params: { id: 'txn_1' },
      body: { paymentStatus: 'PAID', paymentMethod: 'UPI' },
      headers: { 'idempotency-key': 'idem-key-1' },
      admin: { _id: 'admin_1', name: 'Super Admin', email: 'admin@a1.com' },
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();

    await updatePaymentStatus(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(txn.paymentStatus).toBe('PAID');
    expect(txn.paymentMethod).toBe('UPI');
    expect(capturedUpdate.$set.paidAt).toBeInstanceOf(Date);
    expect(capturedUpdate.$set.paidBy).toBe('admin_1');
    expect(capturedUpdate.$set.paidByName).toBe('Super Admin');
    expect(capturedUpdate.$push.statusHistory).toMatchObject({
      action: 'MARKED_PAID',
      previousStatus: 'UNPAID',
      newStatus: 'PAID',
      paymentMethod: 'UPI',
      changedByName: 'Super Admin',
      idempotencyKey: 'idem-key-1',
    });
    expect(logAudit).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({
          paymentStatus: 'PAID',
          paidByName: 'Super Admin',
          paidAt: expect.any(Date),
        }),
      })
    );
  });

  it('prevents duplicate audit events on repeated clicks or duplicate idempotency keys', async () => {
    const paidAtOriginal = new Date('2026-12-22T08:12:00.000Z');
    const txn = {
      _id: 'txn_1',
      referenceId: 'MP_REF_1',
      paymentStatus: 'PAID',
      paymentMethod: 'UPI',
      save: jest.fn(),
    };
    Transaction.findById.mockResolvedValue(txn);

    ManualPayment.findOne.mockResolvedValue({
      _id: 'mp_1',
      paymentStatus: 'PAID',
      paymentMethod: 'UPI',
      paidAt: paidAtOriginal,
      paidByName: 'Super Admin',
      statusHistory: [{ action: 'MARKED_PAID', idempotencyKey: 'idem-key-1' }],
    });

    const req = {
      params: { id: 'txn_1' },
      body: { paymentStatus: 'PAID', paymentMethod: 'UPI' },
      headers: { 'idempotency-key': 'idem-key-1' },
      admin: { _id: 'admin_1', name: 'Super Admin' },
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();

    await updatePaymentStatus(req, res, next);

    expect(txn.save).not.toHaveBeenCalled();
    expect(ManualPayment.findOneAndUpdate).not.toHaveBeenCalled();
    expect(logAudit).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        isDuplicate: true,
      })
    );
  });

  it('preserves historical paidAt when marked UNPAID and records MARKED_UNPAID in statusHistory', async () => {
    const historicalPaidAt = new Date('2026-12-22T08:12:00.000Z');
    const txn = {
      _id: 'txn_1',
      referenceId: 'MP_REF_1',
      paymentStatus: 'PAID',
      paymentMethod: 'UPI',
      save: jest.fn().mockResolvedValue(true),
    };
    Transaction.findById.mockResolvedValue(txn);
    WalletLedger.updateMany.mockResolvedValue({ modifiedCount: 1 });

    const existingMP = {
      _id: 'mp_1',
      paymentId: 'MP_REF_1',
      paymentStatus: 'PAID',
      paymentMethod: 'UPI',
      paidAt: historicalPaidAt,
      paidBy: 'admin_1',
      paidByName: 'Super Admin',
      statusHistory: [{ action: 'MARKED_PAID', newStatus: 'PAID', changedAt: historicalPaidAt }],
    };
    ManualPayment.findOne.mockResolvedValue(existingMP);

    let capturedUpdate;
    ManualPayment.findOneAndUpdate.mockImplementation((_filter, update) => {
      capturedUpdate = update;
      return buildPopulateChain({
        ...existingMP,
        ...update.$set,
        statusHistory: [...existingMP.statusHistory, update.$push.statusHistory],
      });
    });

    const req = {
      params: { id: 'txn_1' },
      body: { paymentStatus: 'UNPAID' },
      headers: { 'idempotency-key': 'idem-key-2' },
      admin: { _id: 'admin_2', name: 'Finance Admin' },
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();

    await updatePaymentStatus(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(capturedUpdate.$set.paymentStatus).toBe('UNPAID');
    // Historical paidAt/paidBy must NOT be wiped in $set
    expect(capturedUpdate.$set.paidAt).toBeUndefined();
    expect(capturedUpdate.$set.paidBy).toBeUndefined();
    expect(capturedUpdate.$set.unpaidAt).toBeInstanceOf(Date);
    expect(capturedUpdate.$set.unpaidByName).toBe('Finance Admin');
    expect(capturedUpdate.$push.statusHistory).toMatchObject({
      action: 'MARKED_UNPAID',
      previousStatus: 'PAID',
      newStatus: 'UNPAID',
      changedByName: 'Finance Admin',
      paidAtSnapshot: historicalPaidAt,
    });
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
