const express = require('express');
const router = express.Router();
const { authorize } = require('../middleware/adminAuth');
const idempotency = require('../middleware/idempotency');
const {
  createAnnouncement,
  getAnnouncements,
  getAnnouncementById,
  updateAnnouncement,
  toggleAnnouncementStatus,
  duplicateAnnouncement,
  deleteAnnouncement,
} = require('../controllers/admin/announcementController');

router
  .route('/')
  .get(authorize('SUPER_ADMIN', 'ADMIN', 'SUPPORT'), getAnnouncements)
  .post(authorize('SUPER_ADMIN', 'ADMIN'), idempotency, createAnnouncement);

router
  .route('/:id')
  .get(authorize('SUPER_ADMIN', 'ADMIN', 'SUPPORT'), getAnnouncementById)
  .put(authorize('SUPER_ADMIN', 'ADMIN'), updateAnnouncement)
  .delete(authorize('SUPER_ADMIN', 'ADMIN'), deleteAnnouncement);

router.patch('/:id/status', authorize('SUPER_ADMIN', 'ADMIN'), toggleAnnouncementStatus);
router.post('/:id/duplicate', authorize('SUPER_ADMIN', 'ADMIN'), idempotency, duplicateAnnouncement);

module.exports = router;
