const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { signToken } = require('../middleware/auth');
const { ROLES } = require('../config/constants');

const authResponse = (user) => ({ token: signToken(user), user: user.toJSON() });

async function register(req, res) {
  const { name, email, password } = req.body;
  if (await User.exists({ email })) {
    throw ApiError.conflict('An account with this email already exists');
  }
  // Public sign-up always creates a student; staff/admin accounts are created by an admin.
  const user = await User.create({ name, email, password, role: ROLES.STUDENT });
  res.status(201).json(authResponse(user));
}

async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');
  // Same message for "no such user" and "wrong password" so emails can't be probed.
  if (!user || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Incorrect email or password');
  }
  res.json(authResponse(user));
}

function me(req, res) {
  res.json({ user: req.user.toJSON() });
}

module.exports = { register, login, me };
