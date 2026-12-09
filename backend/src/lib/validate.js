/*
  Rules for user names, emails and passwords.
  The frontend has a copy of these in frontend/src/lib/validate.js: change both together.
  Each function returns an error message, or null when the value is fine.
*/

const NAME_MIN = 2;
const NAME_MAX = 50;
const EMAIL_MAX = 100;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 64;

// Starts with a letter; then only letters, spaces, dots, apostrophes and hyphens.
const NAME_RE = /^[A-Za-z][A-Za-z .'-]*$/;

// local part: letters, digits and . _ % + -  (no dot at the start or end, no ".."),
// one @, then domain labels of letters/digits/hyphens (not starting or ending with a hyphen),
// ending in a letters-only top-level domain of 2+ characters, e.g. name.surname@company.com.pk
const EMAIL_RE = /^(?!\.)(?!.*\.\.)[A-Za-z0-9._%+-]+(?<!\.)@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

function checkName(name) {
  const v = String(name ?? '').trim();
  if (!v) return 'Name is required';
  if (v.length < NAME_MIN || v.length > NAME_MAX) return `Name must be ${NAME_MIN} to ${NAME_MAX} characters long`;
  if (!/^[A-Za-z]/.test(v)) return 'Name must start with a letter';
  if (!NAME_RE.test(v)) return "Name can only contain letters, spaces, dots (.), apostrophes (') and hyphens (-)";
  return null;
}

function checkEmail(email) {
  const v = String(email ?? '').trim();
  if (!v) return 'Email is required';
  if (v.length > EMAIL_MAX) return `Email must be at most ${EMAIL_MAX} characters long`;
  if (!EMAIL_RE.test(v)) return 'Enter a valid email, like name@company.com';
  return null;
}

/* `email` is the account's email, so the password cannot be the same as it. */
function checkPassword(password, email) {
  const v = String(password ?? '');
  if (!v) return 'Password is required';
  if (v.length < PASSWORD_MIN || v.length > PASSWORD_MAX) return `Password must be ${PASSWORD_MIN} to ${PASSWORD_MAX} characters long`;
  if (/\s/.test(v)) return 'Password cannot contain spaces';
  if (!/[A-Z]/.test(v)) return 'Password must contain at least one uppercase letter (A-Z)';
  if (!/[a-z]/.test(v)) return 'Password must contain at least one lowercase letter (a-z)';
  if (!/[0-9]/.test(v)) return 'Password must contain at least one number (0-9)';
  if (!/[^A-Za-z0-9]/.test(v)) return 'Password must contain at least one symbol, like ! @ # $ %';
  if (email && v.toLowerCase() === String(email).trim().toLowerCase()) return 'Password cannot be the same as the email';
  return null;
}

module.exports = { checkName, checkEmail, checkPassword, NAME_MIN, NAME_MAX, EMAIL_MAX, PASSWORD_MIN, PASSWORD_MAX };
