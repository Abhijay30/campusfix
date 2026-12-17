const express = require('express');
const controller = require('../controllers/ticket.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES } = require('../config/constants');
const { idParams } = require('../validators/common');
const v = require('../validators/ticket.validators');

const router = express.Router();
const withId = (body) => validate(body ? { params: idParams, body } : { params: idParams });

router.use(requireAuth);

router
  .route('/')
  .get(validate({ query: v.listTicketsQuery }), asyncHandler(controller.list))
  .post(
    requireRole(ROLES.STUDENT, ROLES.ADMIN),
    validate({ body: v.createTicketSchema }),
    asyncHandler(controller.create)
  );

// Must be declared before "/:id" so "stats" isn't treated as an id.
router.get('/stats', asyncHandler(controller.stats));

router
  .route('/:id')
  .get(withId(), asyncHandler(controller.getOne))
  .patch(withId(v.updateTicketSchema), asyncHandler(controller.update))
  .delete(withId(), asyncHandler(controller.remove));

router.patch('/:id/status', withId(v.updateStatusSchema), asyncHandler(controller.updateStatus));
router.patch('/:id/assign', withId(v.assignSchema), asyncHandler(controller.assign));
router.patch('/:id/priority', withId(v.prioritySchema), asyncHandler(controller.updatePriority));
router.post('/:id/comments', withId(v.commentSchema), asyncHandler(controller.addComment));

module.exports = router;
