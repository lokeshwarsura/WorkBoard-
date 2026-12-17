const express = require('express');
const analyticsController = require('../controllers/analytics.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validateRequest } = require('../middleware/validate.middleware');
const { dateRangeQueryValidator } = require('../validators/analytics.validator');

const router = express.Router();

router.use(authenticate);

router.get(
  '/overview',
  dateRangeQueryValidator,
  validateRequest,
  analyticsController.getDashboardOverview
);

module.exports = router;
