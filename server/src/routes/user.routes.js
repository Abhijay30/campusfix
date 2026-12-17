const express = require('express');
const controller = require('../controllers/user.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES } = require('../config/constants');
const { createUserSchema, listUsersQuery } = require('../validators/user.validators');

const router = express.Router();

router.use(requireAuth, requireRole(ROLES.ADMIN));

router.get('/', validate({ query: listUsersQuery }), asyncHandler(controller.list));
router.post('/', validate({ body: createUserSchema }), asyncHandler(controller.create));

module.exports = router;
