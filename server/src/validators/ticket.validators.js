const { z } = require('zod');
const { CATEGORIES, PRIORITIES, STATUS_LIST } = require('../config/constants');
const { objectId } = require('./common');

// Field rules shared by "create" and "edit", so the two can never drift apart.
const ticketFields = {
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(120),
  description: z
    .string()
    .trim()
    .min(10, 'Describe the problem in at least 10 characters')
    .max(2000),
  category: z.enum(CATEGORIES, { message: 'Choose a valid category' }),
  priority: z.enum(PRIORITIES),
  location: z
    .object({
      building: z.string().trim().min(1, 'Building is required').max(80),
      room: z.string().trim().max(40).optional().default(''),
    })
    .strict(),
};

const createTicketSchema = z
  .object({ ...ticketFields, priority: ticketFields.priority.default('medium') })
  .strict();

/** Edit: any subset of the same fields, but at least one. */
const updateTicketSchema = z
  .object(ticketFields)
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: 'Nothing to update' });

const SORTS = ['newest', 'oldest', 'priority', 'due'];

const listTicketsQuery = z.object({
  status: z.enum(STATUS_LIST).optional(),
  category: z.enum(CATEGORIES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  q: z.string().trim().max(100).optional(),
  overdue: z.enum(['true', 'false']).optional(),
  // active=true → only tickets still needing work (not resolved/closed)
  active: z.enum(['true']).optional(),
  sort: z.enum(SORTS).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

const updateStatusSchema = z
  .object({
    status: z.enum(STATUS_LIST, { message: 'Invalid status' }),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

const assignSchema = z.object({ assigneeId: objectId }).strict();

const prioritySchema = z.object({ priority: z.enum(PRIORITIES) }).strict();

const commentSchema = z
  .object({ body: z.string().trim().min(1, 'Comment cannot be empty').max(1000) })
  .strict();

module.exports = {
  createTicketSchema,
  updateTicketSchema,
  listTicketsQuery,
  updateStatusSchema,
  assignSchema,
  prioritySchema,
  commentSchema,
  SORTS,
};
