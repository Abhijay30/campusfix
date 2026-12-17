// Client-side checks mirror the server's zod schemas so users get instant
// feedback. The server still validates everything — this is only for UX.

const EMAIL = /^\S+@\S+\.\S+$/;

export function validateTicket({ title, description, category, location }) {
  const errors = {};
  if (title.trim().length < 5) errors.title = 'Title must be at least 5 characters';
  if (title.trim().length > 120) errors.title = 'Title must be at most 120 characters';
  if (description.trim().length < 10)
    errors.description = 'Describe the problem in at least 10 characters';
  if (!category) errors.category = 'Choose a category';
  if (!location.building.trim()) errors['location.building'] = 'Building is required';
  return errors;
}

export function validatePassword(password) {
  if (password.length < 8) return 'Password must be at least 8 characters';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password))
    return 'Use at least one letter and one number';
  return null;
}

export function validateAccount({ name, email, password }) {
  const errors = {};
  if (name.trim().length < 2) errors.name = 'Name must be at least 2 characters';
  if (!EMAIL.test(email.trim())) errors.email = 'Enter a valid email address';
  const passwordError = validatePassword(password);
  if (passwordError) errors.password = passwordError;
  return errors;
}
