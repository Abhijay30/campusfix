const { z } = require('zod');
const mongoose = require('mongoose');

const objectId = z
  .string()
  .refine((value) => mongoose.isValidObjectId(value), { message: 'Invalid id' });

const idParams = z.object({ id: objectId });

module.exports = { objectId, idParams };
