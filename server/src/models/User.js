const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { ROLES, CATEGORIES } = require('../config/constants');
const toJSONPlugin = require('./plugins/toJSON');

const SALT_ROUNDS = 10;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email address'],
    },
    password: { type: String, required: true, minlength: 8, select: false },
    role: { type: String, enum: Object.values(ROLES), default: ROLES.STUDENT },
    // Staff only: the kind of work this person handles (used to suggest assignees).
    specialization: { type: String, enum: [...CATEGORIES, null], default: null },
  },
  { timestamps: true }
);

userSchema.plugin(toJSONPlugin, { hidden: ['password'] });

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

module.exports = mongoose.model('User', userSchema);
