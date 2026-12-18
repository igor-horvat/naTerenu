// The data export (GET /user/export/me, POST /user/export/me/email,
// GET /user/admin/:UserID/export) -- busLine's design.
//
// The pure pieces live here so they are unit-tested on their own
// (dataExport.spec.ts): what the file says about itself, how it is named, and how
// often a mailed copy may be asked for.

/**
 * What the file says about itself. Kept in step with the header of
 * UserDataExportGet, which is the authority on what is in and what is out, and why:
 * a false statement here is a false statement in the one document whose whole job
 * is to be accurate.
 */
export const DATA_EXPORT_NOTE =
    'Everything the Na Terenu database holds about this account: your profile (with your phone number, if you '
    + 'gave one) and settings, devices and sign-ins, the documents you agreed to, your own person and the '
    + 'children you are tied to (with your relation and level for each), your roles in clubs, '
    + 'the clubs\' member records of you and of your children as you may see them, the consents you signed, the charges and '
    + 'payments of your children, the answers you gave for training and matches, the messages you wrote, the club '
    + 'announcements that reached you and when you opened them, the polls asked of you (your choice only in a named poll), who '
    + 'looked at your and your children\'s health and criminal-record data (the sensitive-data log), the club exports and '
    + 'closing requests you made, '
    + 'the invitations sent to you or by you (never the other person\'s address), the e-mails we sent you, your '
    + 'alerts, your deletion requests and what our staff did about your account. '
    + 'Where your picture is is listed under "photos"; the image file itself is not attached. Excluded, '
    + 'because they are credentials rather than information about you: the password hash, the secret in '
    + 'password-reset, verification and invitation links, and the full value of push-notification tokens '
    + '(shown shortened). Also left out: which member of our staff did something -- '
    + 'where our staff acted, the file says so (TriggeredByStaff, FromStaff or ManagedByStaff = 1 with the '
    + 'user id left empty, and "[staff]" in notes) without saying who. Short-lived server log files and '
    + 'backups are not included.';

/** One mailed copy per account in this window (busLine's owner decision, 2026-10-06). */
export const DATA_EXPORT_REQUEST_WINDOW_MS = 10 * 60 * 1000;

/** `naterenu-export-<UserID>-<YYYY-MM-DD>.json` -- named for the person, not a uuid. */
export function dataExportFileName(userID: number, at: Date = new Date()): string {
    const pad = (n: number): string => String(n).padStart(2, '0');
    const day = `${String(at.getFullYear())}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
    return `naterenu-export-${String(userID)}-${day}.json`;
}

/**
 * One mailed copy per key per window, in memory. A slot is taken BEFORE the export
 * is built (that is the expensive part) and handed back with release() when no mail
 * went out, so a failure on our side never costs the person their next 10 minutes.
 * One process is enough: the API runs as a single instance.
 */
export class DataExportRequestLimiter {
    private readonly takenAt = new Map<string, number>();

    constructor(
        private readonly windowMs: number = DATA_EXPORT_REQUEST_WINDOW_MS,
        private readonly now: () => number = Date.now,
    ) { }

    /** Takes the slot for `key` and returns true, or returns false while it is still taken. */
    public tryAcquire(key: string): boolean {
        const t = this.now();
        if (this.takenAt.size > 256) this.prune(t);
        const last = this.takenAt.get(key);
        if (last !== undefined && t - last < this.windowMs) return false;
        this.takenAt.set(key, t);
        return true;
    }

    /** Gives the slot back -- the request it was taken for did not deliver a copy. */
    public release(key: string): void {
        this.takenAt.delete(key);
    }

    private prune(t: number): void {
        for (const [key, at] of this.takenAt) {
            if (t - at >= this.windowMs) this.takenAt.delete(key);
        }
    }
}
