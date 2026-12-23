// Shared checks for the signup form (client hints) and the signup action.

/** Phone as Indian agents type it: "+91 98470 12345", "098470-12345", "(0484) 255 5019". */
export function isPhoneNumber(raw: string): boolean {
  const v = raw.trim();
  if (!/^\+?[\d\s().-]+$/.test(v)) return false;
  const digits = v.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

// The passwords most often tried first by anyone guessing. Not a full policy,
// just enough that "12345678" or "password" can't guard an agency's client data.
const COMMON = new Set([
  "12345678", "123456789", "1234567890", "87654321", "11111111", "00000000", "12341234",
  "password", "password1", "password@123", "password123", "passw0rd", "qwerty123", "qwertyuiop",
  "iloveyou", "abcd1234", "abc12345", "abcdefgh", "admin123", "welcome1", "welcome@123",
  "india123", "india@123", "travel123", "travel@123", "tripos123",
]);

export function isCommonPassword(raw: string): boolean {
  const p = raw.trim().toLowerCase();
  if (COMMON.has(p)) return true;
  // One character repeated ("aaaaaaaa").
  return /^(.)\1+$/.test(p);
}
