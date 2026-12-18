import { createHash, randomUUID } from 'crypto';

/**
 * Invitation tokens (Invites and GuardianInvites; iZgrada's buildings/inviteToken.ts): a random UUIDv4 (122 bits)
 * the API makes, mails ONCE (<web>/invite/<token>), and never stores. The tables and every proc
 * hold only its SHA-256, so a database dump holds no working link. The access log and the mail
 * log strip the token (startEnd.middleware, mailLog.ts / MailLogAdd).
 */
export const INVITE_EXPIRES_DAYS = 14;

/** A new token and the hash the procs take. */
export const newInviteToken = (): { token: string; hash: string } => {
    const token = randomUUID();
    return { token, hash: inviteTokenHash(token) };
};

/** SHA-256, hex, of the token as it appears in the link (lower case). */
export const inviteTokenHash = (token: string): string =>
    createHash('sha256').update(String(token).trim().toLowerCase()).digest('hex');
