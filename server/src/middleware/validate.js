const ApiError = require('../utils/ApiError');

/**
 * Validates and normalises request input with zod schemas.
 * Usage: validate({ body: schema, query: schema, params: schema })
 * On success the parsed (trimmed, coerced, defaulted) values replace the raw ones.
 * On failure it responds 400 with a per-field list of problems.
 */
const validate = (schemas) => (req, res, next) => {
  const details = [];

  for (const [part, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[part] ?? {});
    if (result.success) {
      req[part] = result.data;
    } else {
      result.error.issues.forEach((issue) => {
        details.push({
          field: issue.path.join('.') || part,
          message:
            issue.code === 'unrecognized_keys'
              ? `Unknown field(s): ${issue.keys.join(', ')}`
              : issue.message,
        });
      });
    }
  }

  if (details.length) return next(ApiError.badRequest('Validation failed', details));
  return next();
};

module.exports = validate;
