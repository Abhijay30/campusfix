/**
 * Mongoose plugin: clean JSON output for API responses.
 * - exposes `id` instead of `_id`
 * - removes `__v`
 * - removes any path listed in `hidden` (e.g. password)
 */
function toJSONPlugin(schema, { hidden = [] } = {}) {
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform(doc, ret) {
      ret.id = ret._id?.toString();
      delete ret._id;
      hidden.forEach((field) => delete ret[field]);
      return ret;
    },
  });
}

module.exports = toJSONPlugin;
