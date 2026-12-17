const mongoose = require('mongoose');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');

/** 404 for any /api route that doesn't exist. */
function notFound(req, res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

/** Converts known library errors into ApiErrors with sensible status codes. */
function normalise(err) {
  if (err instanceof ApiError) return err;

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return ApiError.badRequest('Validation failed', details);
  }
  if (err instanceof mongoose.Error.VersionError) {
    return ApiError.conflict('This record was changed by someone else. Refresh and try again.');
  }
  if (err instanceof mongoose.Error.CastError) {
    return ApiError.badRequest(`Invalid value for ${err.path}`);
  }
  if (err?.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return ApiError.conflict(`A record with this ${field} already exists`);
  }
  if (err?.type === 'entity.parse.failed') {
    return ApiError.badRequest('Request body is not valid JSON');
  }
  if (err?.type === 'entity.too.large') {
    return new ApiError(413, 'Request body is too large');
  }
  return null;
}

/**
 * Single place where errors become HTTP responses.
 * Response shape: { error: { message, details? } }
 * Unexpected errors are logged and returned as a generic 500 so internals
 * (stack traces, query details) never leak to the client.
 * Express recognises error middleware by its 4 parameters, so `next` must stay.
 */
function errorHandler(err, req, res, next) {
  const apiError = normalise(err);

  if (!apiError) {
    if (!config.isTest) console.error('[unhandled]', err);
    return res.status(500).json({ error: { message: 'Something went wrong on our side' } });
  }

  const body = { error: { message: apiError.message } };
  if (apiError.details) body.error.details = apiError.details;
  return res.status(apiError.statusCode).json(body);
}

module.exports = { notFound, errorHandler };
