const mongoose = require('mongoose');
const Announcement = require('../models/Announcement');
const {
  createAnnouncement,
  getAnnouncements,
  updateAnnouncement,
  toggleAnnouncementStatus,
  duplicateAnnouncement,
  deleteAnnouncement,
  getActiveRetailerAnnouncements,
  dismissAnnouncement,
} = require('../controllers/admin/announcementController');
const { logAudit } = require('../utils/auditHelper');

jest.mock('../utils/auditHelper', () => ({
  logAudit: jest.fn().mockResolvedValue(undefined),
}));

function makeFindChain(docs) {
  const chain = {
    populate: jest.fn().mockImplementation(() => chain),
    sort: jest.fn().mockImplementation(() => chain),
    lean: jest.fn().mockResolvedValue(docs),
  };
  return chain;
}

describe('Announcement Management & Retailer Delivery', () => {
  let store = [];
  const admin = { _id: new mongoose.Types.ObjectId(), name: 'Super Admin', email: 'super@a1.com', role: 'SUPER_ADMIN' };
  const retailer1 = { _id: new mongoose.Types.ObjectId(), accountType: 'BUSINESS', role: 'retailer' };
  const retailer2 = { _id: new mongoose.Types.ObjectId(), accountType: 'PERSONAL', role: 'retailer' };

  beforeEach(() => {
    jest.clearAllMocks();
    store = [];

    jest.spyOn(Announcement, 'create').mockImplementation(async (doc) => {
      const created = {
        _id: new mongoose.Types.ObjectId(),
        readBy: [],
        dismissedBy: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        ...doc,
      };
      store.push(created);
      return created;
    });

    jest.spyOn(Announcement, 'find').mockImplementation((query = {}) => {
      let filtered = [...store];
      if (query.status?.$in) {
        filtered = filtered.filter((d) => query.status.$in.includes(d.status));
      }
      return makeFindChain(filtered);
    });

    jest.spyOn(Announcement, 'findById').mockImplementation((id) => {
      const found = store.find((d) => String(d._id) === String(id)) || null;
      return makeFindChain(found);
    });

    jest.spyOn(Announcement, 'findByIdAndUpdate').mockImplementation((id, update) => {
      const idx = store.findIndex((d) => String(d._id) === String(id));
      if (idx === -1) return makeFindChain(null);
      store[idx] = { ...store[idx], ...(update.$set || {}), updatedAt: new Date() };
      return makeFindChain(store[idx]);
    });

    jest.spyOn(Announcement, 'findOneAndUpdate').mockImplementation((filter, update) => {
      const idx = store.findIndex((d) => String(d._id) === String(filter._id));
      if (idx === -1) return makeFindChain(null);
      if (update.$push?.dismissedBy) {
        store[idx].dismissedBy = [...(store[idx].dismissedBy || []), update.$push.dismissedBy];
      }
      return makeFindChain(store[idx]);
    });

    jest.spyOn(Announcement, 'findByIdAndDelete').mockImplementation((id) => {
      const idx = store.findIndex((d) => String(d._id) === String(id));
      if (idx === -1) return { lean: jest.fn().mockResolvedValue(null) };
      const [removed] = store.splice(idx, 1);
      return { lean: jest.fn().mockResolvedValue(removed) };
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates, edits, schedules, expires, targets, duplicates, deactivates, and deletes announcements with audit logs', async () => {
    // 1. Create Jio Recharge Update announcement
    const resCreate = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await createAnnouncement(
      {
        admin,
        body: {
          title: 'Jio Recharge Update',
          message: 'Jio ₹299 and ₹319 recharge plans are currently unavailable. Please choose another available plan.',
          category: 'Recharge Plan Update',
          operator: 'Jio',
          priority: 'HIGH',
          displayFrequency: 'UNTIL_DISMISSED',
          targetAudience: 'ALL_RETAILERS',
          status: 'ACTIVE',
        },
      },
      resCreate,
      jest.fn()
    );
    expect(resCreate.status).toHaveBeenCalledWith(201);
    const jioAnn = resCreate.json.mock.calls[0][0].data;
    expect(jioAnn.effectiveStatus).toBe('ACTIVE');
    expect(logAudit).toHaveBeenCalledWith(admin, 'ANNOUNCEMENT_CREATED', 'ANNOUNCEMENT', null, expect.any(Object), expect.any(Object), jioAnn._id);

    // 2. Create Scheduled (future) announcement
    const futureStart = new Date(Date.now() + 3600 * 1000).toISOString();
    const resSched = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await createAnnouncement(
      {
        admin,
        body: {
          title: 'Scheduled Maintenance Notice',
          message: 'Planned upgrade tonight.',
          category: 'Maintenance Notice',
          status: 'ACTIVE',
          startAt: futureStart,
        },
      },
      resSched,
      jest.fn()
    );
    expect(resSched.json.mock.calls[0][0].data.effectiveStatus).toBe('SCHEDULED');

    // 3. Create Expired announcement
    const pastStart = new Date(Date.now() - 7200 * 1000).toISOString();
    const pastExpiry = new Date(Date.now() - 3600 * 1000).toISOString();
    const resExp = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await createAnnouncement(
      {
        admin,
        body: {
          title: 'Expired Promo',
          message: 'Old promo.',
          startAt: pastStart,
          expiresAt: pastExpiry,
          status: 'ACTIVE',
        },
      },
      resExp,
      jest.fn()
    );
    expect(resExp.json.mock.calls[0][0].data.effectiveStatus).toBe('EXPIRED');

    // 4. Create Targeted announcement for SELECTED_RETAILERS (retailer1 only)
    const resTarget = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await createAnnouncement(
      {
        admin,
        body: {
          title: 'VIP Retailer Notice',
          message: 'Special notice for retailer1.',
          targetAudience: 'SELECTED_RETAILERS',
          targetRetailers: [String(retailer1._id)],
          priority: 'CRITICAL',
          status: 'ACTIVE',
        },
      },
      resTarget,
      jest.fn()
    );

    // 5. Admin list returns accurate summary stats
    const resList = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await getAnnouncements({ query: {} }, resList, jest.fn());
    expect(resList.json.mock.calls[0][0].stats).toMatchObject({
      total: 4,
      active: 2,
      scheduled: 1,
      expired: 1,
      draft: 0,
    });

    // 6. Retailer1 sees both VIP + Jio (sorted CRITICAL first), Retailer2 sees only Jio (never scheduled or expired!)
    const resRet1 = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await getActiveRetailerAnnouncements({ user: retailer1 }, resRet1, jest.fn());
    expect(resRet1.json.mock.calls[0][0].data.map((a) => a.title)).toEqual([
      'VIP Retailer Notice',
      'Jio Recharge Update',
    ]);

    const resRet2 = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await getActiveRetailerAnnouncements({ user: retailer2 }, resRet2, jest.fn());
    expect(resRet2.json.mock.calls[0][0].data.map((a) => a.title)).toEqual(['Jio Recharge Update']);

    // 7. Retailer2 dismisses UNTIL_DISMISSED announcement -> no longer delivered to Retailer2
    const resDismiss = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await dismissAnnouncement({ user: retailer2, params: { id: jioAnn._id } }, resDismiss, jest.fn());
    const resRet2After = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await getActiveRetailerAnnouncements({ user: retailer2 }, resRet2After, jest.fn());
    expect(resRet2After.json.mock.calls[0][0].data).toEqual([]);

    // 8. Edit, Deactivate, Activate, Duplicate, Delete
    const resEdit = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await updateAnnouncement({ admin, params: { id: jioAnn._id }, body: { title: 'Jio Recharge Update v2' } }, resEdit, jest.fn());
    expect(resEdit.json.mock.calls[0][0].data.title).toBe('Jio Recharge Update v2');

    const resDeact = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await toggleAnnouncementStatus({ admin, params: { id: jioAnn._id }, body: { status: 'INACTIVE' } }, resDeact, jest.fn());
    expect(resDeact.json.mock.calls[0][0].data.effectiveStatus).toBe('INACTIVE');

    const resDup = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await duplicateAnnouncement({ admin, params: { id: jioAnn._id } }, resDup, jest.fn());
    expect(resDup.json.mock.calls[0][0].data.effectiveStatus).toBe('DRAFT');

    const resDel = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await deleteAnnouncement({ admin, params: { id: jioAnn._id } }, resDel, jest.fn());
    expect(resDel.status).toHaveBeenCalledWith(200);
    expect(logAudit).toHaveBeenCalledWith(admin, 'ANNOUNCEMENT_DELETED', 'ANNOUNCEMENT', expect.any(Object), null, expect.any(Object), jioAnn._id);
  });
});
