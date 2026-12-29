const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getActiveRetailerAnnouncements,
  markAnnouncementRead,
  dismissAnnouncement,
} = require('../controllers/admin/announcementController');

router.use(protect);

router.get('/active', getActiveRetailerAnnouncements);
router.post('/:id/read', markAnnouncementRead);
router.post('/:id/dismiss', dismissAnnouncement);

module.exports = router;
