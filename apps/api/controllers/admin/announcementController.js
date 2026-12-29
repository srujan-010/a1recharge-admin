const mongoose = require('mongoose');
const Announcement = require('../../models/Announcement');
const { logAudit } = require('../../utils/auditHelper');

const VALID_AUDIENCES = ['ALL_RETAILERS', 'SELECTED_RETAILERS', 'SELECTED_GROUPS'];
const VALID_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const VALID_FREQUENCIES = ['ONCE_PER_SESSION', 'ONCE_PER_DAY', 'EVERY_APP_LAUNCH', 'UNTIL_DISMISSED'];
const VALID_STATUSES = ['DRAFT', 'SCHEDULED', 'ACTIVE', 'INACTIVE', 'EXPIRED'];

const PRIORITY_WEIGHT = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

function serializeAnnouncement(doc, now = new Date()) {
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  const effectiveStatus = Announcement.computeEffectiveStatus(plain, now);
  return {
    ...plain,
    effectiveStatus,
  };
}

function validateAndBuildPayload(body, isCreate = false) {
  const {
    title,
    message,
    category,
    targetAudience,
    targetRetailers,
    targetGroups,
    operator,
    priority,
    imageUrl,
    actionLabel,
    actionDestination,
    displayFrequency,
    isMandatory,
    isBlockingEmergency,
    status,
    startAt,
    expiresAt,
  } = body || {};

  if (isCreate || title !== undefined) {
    if (!title || String(title).trim().length === 0) {
      const err = new Error('Announcement title is required.');
      err.statusCode = 400;
      throw err;
    }
  }

  if (isCreate || message !== undefined) {
    if (!message || String(message).trim().length === 0) {
      const err = new Error('Announcement description is required.');
      err.statusCode = 400;
      throw err;
    }
  }

  const parsedStartAt = startAt ? new Date(startAt) : isCreate ? new Date() : undefined;
  if (parsedStartAt !== undefined && isNaN(parsedStartAt.getTime())) {
    const err = new Error('Invalid startAt date.');
    err.statusCode = 400;
    throw err;
  }

  let parsedExpiresAt;
  if (expiresAt === null || expiresAt === '') {
    parsedExpiresAt = null;
  } else if (expiresAt !== undefined) {
    parsedExpiresAt = new Date(expiresAt);
    if (isNaN(parsedExpiresAt.getTime())) {
      const err = new Error('Invalid expiresAt date.');
      err.statusCode = 400;
      throw err;
    }
  }

  if (parsedStartAt && parsedExpiresAt && parsedExpiresAt <= parsedStartAt) {
    const err = new Error('Expiry date must be later than start date.');
    err.statusCode = 400;
    throw err;
  }

  const normAudience = targetAudience ? String(targetAudience).toUpperCase() : isCreate ? 'ALL_RETAILERS' : undefined;
  if (normAudience && !VALID_AUDIENCES.includes(normAudience)) {
    const err = new Error(`Invalid targetAudience. Allowed: ${VALID_AUDIENCES.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }

  const normPriority = priority ? String(priority).toUpperCase() : isCreate ? 'MEDIUM' : undefined;
  if (normPriority && !VALID_PRIORITIES.includes(normPriority)) {
    const err = new Error(`Invalid priority. Allowed: ${VALID_PRIORITIES.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }

  const normFreq = displayFrequency ? String(displayFrequency).toUpperCase() : isCreate ? 'ONCE_PER_DAY' : undefined;
  if (normFreq && !VALID_FREQUENCIES.includes(normFreq)) {
    const err = new Error(`Invalid displayFrequency. Allowed: ${VALID_FREQUENCIES.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }

  let normStatus = status ? String(status).toUpperCase() : isCreate ? 'ACTIVE' : undefined;
  if (normStatus && !VALID_STATUSES.includes(normStatus)) {
    const err = new Error(`Invalid status. Allowed: ${VALID_STATUSES.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }

  // If scheduled for future start and user selected ACTIVE, store as SCHEDULED (effectiveStatus will also auto-activate at startAt)
  const now = new Date();
  if (normStatus === 'ACTIVE' && parsedStartAt && parsedStartAt > now) {
    normStatus = 'SCHEDULED';
  }

  const payload = {};
  if (title !== undefined) payload.title = String(title).trim();
  if (message !== undefined) payload.message = String(message).trim();
  if (category !== undefined) payload.category = String(category).trim() || 'General Announcement';
  if (normAudience !== undefined) payload.targetAudience = normAudience;
  if (targetRetailers !== undefined) {
    payload.targetRetailers = Array.isArray(targetRetailers)
      ? targetRetailers.filter((id) => mongoose.Types.ObjectId.isValid(id))
      : [];
  }
  if (targetGroups !== undefined) {
    payload.targetGroups = Array.isArray(targetGroups)
      ? targetGroups.map((g) => String(g).trim()).filter(Boolean)
      : [];
  }
  if (operator !== undefined) payload.operator = String(operator).trim() || 'All Operators';
  if (normPriority !== undefined) payload.priority = normPriority;
  if (imageUrl !== undefined) payload.imageUrl = String(imageUrl || '').trim();
  if (actionLabel !== undefined) payload.actionLabel = String(actionLabel || '').trim();
  if (actionDestination !== undefined) payload.actionDestination = String(actionDestination || '').trim();
  if (normFreq !== undefined) payload.displayFrequency = normFreq;
  if (isMandatory !== undefined) payload.isMandatory = Boolean(isMandatory);
  if (isBlockingEmergency !== undefined) payload.isBlockingEmergency = Boolean(isBlockingEmergency);
  if (normStatus !== undefined) payload.status = normStatus;
  if (parsedStartAt !== undefined) payload.startAt = parsedStartAt;
  if (parsedExpiresAt !== undefined) payload.expiresAt = parsedExpiresAt;

  return payload;
}

// @desc    Create Announcement
// @route   POST /api/admin/announcements
// @access  Private (Super Admin / Admin)
const createAnnouncement = async (req, res, next) => {
  try {
    const payload = validateAndBuildPayload(req.body, true);
    const adminName = req.admin?.name || req.admin?.email || 'Super Admin';

    const created = await Announcement.create({
      ...payload,
      createdBy: req.admin._id,
      createdByName: adminName,
      updatedBy: req.admin._id,
      updatedByName: adminName,
    });

    const data = serializeAnnouncement(created);

    await logAudit(
      req.admin,
      'ANNOUNCEMENT_CREATED',
      'ANNOUNCEMENT',
      null,
      {
        title: data.title,
        category: data.category,
        operator: data.operator,
        priority: data.priority,
        status: data.effectiveStatus,
        startAt: data.startAt,
        expiresAt: data.expiresAt,
      },
      req,
      created._id
    );

    res.status(201).json({
      success: true,
      message: 'Announcement created successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    List Announcements with Summary Stats & Filters
// @route   GET /api/admin/announcements
// @access  Private (Super Admin / Admin / Support)
const getAnnouncements = async (req, res, next) => {
  try {
    const now = new Date();
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.max(parseInt(req.query.limit, 10) || 20, 1);
    const { search, status, category, operator, priority } = req.query;

    const allDocs = await Announcement.find({})
      .populate('createdBy', 'name email role')
      .populate('updatedBy', 'name email role')
      .populate('targetRetailers', 'name retailerId phone shopName')
      .sort({ createdAt: -1 })
      .lean();

    const withEffective = allDocs.map((doc) => serializeAnnouncement(doc, now));

    const stats = {
      total: withEffective.length,
      active: withEffective.filter((d) => d.effectiveStatus === 'ACTIVE').length,
      scheduled: withEffective.filter((d) => d.effectiveStatus === 'SCHEDULED').length,
      expired: withEffective.filter((d) => d.effectiveStatus === 'EXPIRED').length,
      draft: withEffective.filter((d) => d.effectiveStatus === 'DRAFT').length,
      inactive: withEffective.filter((d) => d.effectiveStatus === 'INACTIVE').length,
    };

    const filtered = withEffective.filter((item) => {
      if (status && status !== 'all' && item.effectiveStatus !== String(status).toUpperCase()) {
        return false;
      }
      if (category && category !== 'all' && item.category.toLowerCase() !== String(category).toLowerCase()) {
        return false;
      }
      if (operator && operator !== 'all' && item.operator.toLowerCase() !== String(operator).toLowerCase()) {
        return false;
      }
      if (priority && priority !== 'all' && item.priority !== String(priority).toUpperCase()) {
        return false;
      }
      if (search && String(search).trim()) {
        const q = String(search).trim().toLowerCase();
        const match =
          (item.title || '').toLowerCase().includes(q) ||
          (item.message || '').toLowerCase().includes(q) ||
          (item.operator || '').toLowerCase().includes(q) ||
          (item.category || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    const total = filtered.length;
    const startIndex = (page - 1) * limit;
    const paginated = filtered.slice(startIndex, startIndex + limit);

    res.status(200).json({
      success: true,
      data: paginated,
      stats,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get Announcement Details
// @route   GET /api/admin/announcements/:id
// @access  Private (Super Admin / Admin / Support)
const getAnnouncementById = async (req, res, next) => {
  try {
    const doc = await Announcement.findById(req.params.id)
      .populate('createdBy', 'name email role')
      .populate('updatedBy', 'name email role')
      .populate('targetRetailers', 'name retailerId phone shopName')
      .lean();

    if (!doc) {
      res.status(404);
      throw new Error('Announcement not found.');
    }

    res.status(200).json({
      success: true,
      data: serializeAnnouncement(doc),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update Announcement
// @route   PUT /api/admin/announcements/:id
// @access  Private (Super Admin / Admin)
const updateAnnouncement = async (req, res, next) => {
  try {
    const existing = await Announcement.findById(req.params.id).lean();
    if (!existing) {
      res.status(404);
      throw new Error('Announcement not found.');
    }

    const payload = validateAndBuildPayload(req.body, false);
    const adminName = req.admin?.name || req.admin?.email || 'Super Admin';

    const updated = await Announcement.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          ...payload,
          updatedBy: req.admin._id,
          updatedByName: adminName,
        },
      },
      { returnDocument: 'after', runValidators: true }
    )
      .populate('createdBy', 'name email role')
      .populate('updatedBy', 'name email role')
      .populate('targetRetailers', 'name retailerId phone shopName')
      .lean();

    const data = serializeAnnouncement(updated);

    await logAudit(
      req.admin,
      'ANNOUNCEMENT_UPDATED',
      'ANNOUNCEMENT',
      {
        title: existing.title,
        status: existing.status,
        priority: existing.priority,
        operator: existing.operator,
      },
      {
        title: data.title,
        status: data.effectiveStatus,
        priority: data.priority,
        operator: data.operator,
      },
      req,
      updated._id
    );

    res.status(200).json({
      success: true,
      message: 'Announcement updated successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Activate or Deactivate Announcement
// @route   PATCH /api/admin/announcements/:id/status
// @access  Private (Super Admin / Admin)
const toggleAnnouncementStatus = async (req, res, next) => {
  try {
    const existing = await Announcement.findById(req.params.id).lean();
    if (!existing) {
      res.status(404);
      throw new Error('Announcement not found.');
    }

    const targetStatus = String(req.body?.status || '').toUpperCase();
    if (!['ACTIVE', 'INACTIVE'].includes(targetStatus)) {
      res.status(400);
      throw new Error('Status must be ACTIVE or INACTIVE.');
    }

    const now = new Date();
    if (targetStatus === 'ACTIVE' && existing.expiresAt && new Date(existing.expiresAt) <= now) {
      res.status(400);
      throw new Error('Cannot activate an expired announcement. Please extend the expiry date first.');
    }

    const adminName = req.admin?.name || req.admin?.email || 'Super Admin';
    const nextDbStatus =
      targetStatus === 'ACTIVE' && existing.startAt && new Date(existing.startAt) > now
        ? 'SCHEDULED'
        : targetStatus;

    const updated = await Announcement.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status: nextDbStatus,
          updatedBy: req.admin._id,
          updatedByName: adminName,
        },
      },
      { returnDocument: 'after' }
    )
      .populate('createdBy', 'name email role')
      .populate('updatedBy', 'name email role')
      .lean();

    const data = serializeAnnouncement(updated, now);

    await logAudit(
      req.admin,
      targetStatus === 'ACTIVE' ? 'ANNOUNCEMENT_ACTIVATED' : 'ANNOUNCEMENT_DEACTIVATED',
      'ANNOUNCEMENT',
      { status: existing.status },
      { status: data.effectiveStatus, title: data.title },
      req,
      updated._id
    );

    res.status(200).json({
      success: true,
      message:
        targetStatus === 'ACTIVE'
          ? 'Announcement activated successfully.'
          : 'Announcement deactivated successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Duplicate Announcement
// @route   POST /api/admin/announcements/:id/duplicate
// @access  Private (Super Admin / Admin)
const duplicateAnnouncement = async (req, res, next) => {
  try {
    const existing = await Announcement.findById(req.params.id).lean();
    if (!existing) {
      res.status(404);
      throw new Error('Announcement not found.');
    }

    const adminName = req.admin?.name || req.admin?.email || 'Super Admin';
    const duplicated = await Announcement.create({
      title: `${existing.title} (Copy)`.slice(0, 160),
      message: existing.message,
      category: existing.category,
      targetAudience: existing.targetAudience,
      targetRetailers: existing.targetRetailers || [],
      targetGroups: existing.targetGroups || [],
      operator: existing.operator,
      priority: existing.priority,
      imageUrl: existing.imageUrl || '',
      actionLabel: existing.actionLabel || '',
      actionDestination: existing.actionDestination || '',
      displayFrequency: existing.displayFrequency,
      isMandatory: existing.isMandatory,
      isBlockingEmergency: existing.isBlockingEmergency,
      status: 'DRAFT',
      startAt: new Date(),
      expiresAt: existing.expiresAt && new Date(existing.expiresAt) > new Date() ? existing.expiresAt : null,
      createdBy: req.admin._id,
      createdByName: adminName,
      updatedBy: req.admin._id,
      updatedByName: adminName,
    });

    const data = serializeAnnouncement(duplicated);

    await logAudit(
      req.admin,
      'ANNOUNCEMENT_DUPLICATED',
      'ANNOUNCEMENT',
      { sourceId: existing._id, sourceTitle: existing.title },
      { duplicatedId: duplicated._id, title: data.title, status: 'DRAFT' },
      req,
      duplicated._id
    );

    res.status(201).json({
      success: true,
      message: 'Announcement duplicated as draft.',
      data,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete Announcement
// @route   DELETE /api/admin/announcements/:id
// @access  Private (Super Admin / Admin)
const deleteAnnouncement = async (req, res, next) => {
  try {
    const existing = await Announcement.findByIdAndDelete(req.params.id).lean();
    if (!existing) {
      res.status(404);
      throw new Error('Announcement not found.');
    }

    await logAudit(
      req.admin,
      'ANNOUNCEMENT_DELETED',
      'ANNOUNCEMENT',
      { title: existing.title, category: existing.category, status: existing.status },
      null,
      req,
      existing._id
    );

    res.status(200).json({
      success: true,
      message: 'Announcement deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Fetch Active Announcements for Authenticated Retailer
// @route   GET /api/announcements/active
// @access  Private (Retailer)
const getActiveRetailerAnnouncements = async (req, res, next) => {
  try {
    const now = new Date();
    const userId = req.user?._id;
    const userAccountType = String(req.user?.accountType || 'PERSONAL').toUpperCase();
    const userRole = String(req.user?.role || 'retailer').toUpperCase();

    const candidates = await Announcement.find({
      status: { $in: ['ACTIVE', 'SCHEDULED'] },
      startAt: { $lte: now },
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
      .sort({ createdAt: -1 })
      .lean();

    const activeForRetailer = candidates
      .filter((doc) => {
        // Double-check effective status
        if (Announcement.computeEffectiveStatus(doc, now) !== 'ACTIVE') return false;

        // Audience targeting
        if (doc.targetAudience === 'SELECTED_RETAILERS') {
          const allowedIds = (doc.targetRetailers || []).map((id) => String(id));
          if (!userId || !allowedIds.includes(String(userId))) return false;
        } else if (doc.targetAudience === 'SELECTED_GROUPS') {
          const allowedGroups = (doc.targetGroups || []).map((g) => String(g).toUpperCase());
          if (!allowedGroups.includes(userAccountType) && !allowedGroups.includes(userRole)) {
            return false;
          }
        }

        // Until-dismissed frequency check
        if (doc.displayFrequency === 'UNTIL_DISMISSED' && userId) {
          const isDismissed = (doc.dismissedBy || []).some(
            (entry) => String(entry.userId) === String(userId)
          );
          if (isDismissed) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const diff = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
        if (diff !== 0) return diff;
        return new Date(b.createdAt) - new Date(a.createdAt);
      })
      .map((doc) => ({
        _id: doc._id,
        title: doc.title,
        message: doc.message,
        category: doc.category,
        operator: doc.operator,
        priority: doc.priority,
        imageUrl: doc.imageUrl || '',
        actionLabel: doc.actionLabel || '',
        actionDestination: doc.actionDestination || '',
        displayFrequency: doc.displayFrequency,
        isMandatory: Boolean(doc.isMandatory),
        isBlockingEmergency: Boolean(doc.isBlockingEmergency),
        startAt: doc.startAt,
        expiresAt: doc.expiresAt,
        updatedAt: doc.updatedAt,
      }));

    res.status(200).json({
      success: true,
      data: activeForRetailer,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Mark Announcement as Read
// @route   POST /api/announcements/:id/read
// @access  Private (Retailer)
const markAnnouncementRead = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const now = new Date();

    const updated = await Announcement.findOneAndUpdate(
      { _id: req.params.id, 'readBy.userId': { $ne: userId } },
      { $push: { readBy: { userId, readAt: now } } },
      { returnDocument: 'after' }
    ).lean();

    res.status(200).json({
      success: true,
      message: 'Announcement marked as read.',
      data: { announcementId: req.params.id, alreadyRecorded: !updated },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Dismiss Announcement
// @route   POST /api/announcements/:id/dismiss
// @access  Private (Retailer)
const dismissAnnouncement = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const now = new Date();

    await Announcement.findOneAndUpdate(
      { _id: req.params.id, 'dismissedBy.userId': { $ne: userId } },
      { $push: { dismissedBy: { userId, dismissedAt: now } } },
      { returnDocument: 'after' }
    ).lean();

    res.status(200).json({
      success: true,
      message: 'Announcement dismissed.',
      data: { announcementId: req.params.id },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createAnnouncement,
  getAnnouncements,
  getAnnouncementById,
  updateAnnouncement,
  toggleAnnouncementStatus,
  duplicateAnnouncement,
  deleteAnnouncement,
  getActiveRetailerAnnouncements,
  markAnnouncementRead,
  dismissAnnouncement,
};
