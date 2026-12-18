/**
 * The API's password rule (api/src/common/validation/password.validation.ts): 8+ characters with
 * a lower-case letter, an upper-case letter and a digit. Checked here so a weak password is told
 * before the round trip; the API still decides (40102).
 */
export const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[A-Za-z\d!@#$%^&*()_+-={}"':;?/>.<,[\]\\]{8,}$/;

/** A UUID as the API mails it (verify, new password, invitation). */
export const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
