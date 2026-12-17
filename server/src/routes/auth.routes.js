const express = require('express');
const { rateLimit } = require('express-rate-limit');
const config = require('../config/env');
const controller = require('../controllers/auth.controller');
const { requireAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const { registerSchema, loginSchema } = require('../validators/auth.validators');

const router = express.Router();

// Slows down password guessing. Disabled in tests so suites can log in freely.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => config.isTest,
  message: { error: { message: 'Too many attempts, please try again in a few minutes' } },
});

router.post(
  '/register',
  authLimiter,
  validate({ body: registerSchema }),
  asyncHandler(controller.register)
);
router.post('/login', authLimiter, validate({ body: loginSchema }), asyncHandler(controller.login));
router.get('/me', requireAuth, controller.me);

module.exports = router;
