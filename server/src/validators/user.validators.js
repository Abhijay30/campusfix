const { z } = require('zod');
const { ROLES, CATEGORIES } = require('../config/constants');
const { email, password, name } = require('./auth.validators');

// Students self-register; admins create staff and other admin accounts.
const createUserSchema = z
  .object({
    name,
    email,
    password,
    role: z.enum([ROLES.STAFF, ROLES.ADMIN]),
    specialization: z.enum(CATEGORIES).nullable().optional(),
  })
  .strict();

const listUsersQuery = z.object({
  role: z.enum(Object.values(ROLES)).optional(),
});

module.exports = { createUserSchema, listUsersQuery };
