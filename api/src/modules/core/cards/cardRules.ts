import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

/**
 * THE MEMBERSHIP CARD'S CODE (PLAN §4.23 step 2; task 78) -- pure, one place for the API. The app makes and checks the same
 * codes in its own twin, app/src/naTerenuApp/utils/cardCode.ts (on @noble/hashes: no crypto module on the phone), and its
 * test holds the two to each other in both directions (utils/__tests__/cardCode.test.ts imports this file).
 *
 * WHAT A CODE IS. Not a link and nothing a stranger can read: a phone's camera shows a line of letters and opens nothing.
 *   app card    NT1A.<REF>.<T>.<F>.<MAC>   changes every WINDOW_SECONDS on the holder's phone, with no signal too
 *                 REF  the card's random 16 characters (Crockford base32, 80 bits): MemberCards.Ref -- no name, no member
 *                      number, no OIB, no date of birth, nothing about health or money
 *                 T    the 30-second window it was made in (unix seconds / 30, base 36)
 *                 F    N the card was refreshed from the API when it was opened, O it was opened FROM THE PHONE'S COPY
 *                      with no connection ("accepted with a mark": the coach sees it, the mark goes with the attendance)
 *                 MAC  the first 10 bytes of HMAC-SHA-256 over 'NT1A.<REF>.<T>.<F>' with the card's 32-byte key, base32
 *   printed     NT1P.<REF>.<MAC>            fixed (paper does not change): MAC over 'NT1P.<REF>'; it works until the card is
 *                                           cancelled, so a lost card is cancelled and printed again
 * Only the characters of a QR code's alphanumeric mode (0-9, A-Z, '.'): the code is a big, easy symbol (version 3, level M).
 *
 * WHAT IT HOLDS AGAINST, AND WHAT NOT (written into the plan):
 *   * a SCREENSHOT stops working: a code older than PAST_WINDOWS windows (2 minutes) is refused ('expired'); one from more
 *     than FUTURE_WINDOWS ahead too ('clock': the phone's clock is wrong). Inside those 2 minutes it still works: the coach
 *     sees the name on the screen, and the same card twice is "Već upisan".
 *   * a code MADE UP or changed: the MAC is wrong ('forged'). A MAC, NOT A PUBLIC-KEY SIGNATURE: the coach's phone holds the
 *     keys of its own sheet's members (AttendanceCardsGet), so it checks with no signal; a coach could make his own
 *     players' codes -- he may tick them by hand anyway. The keys are never anybody else's to hold.
 *   * a CANCELLED card: 'cancelled' -- as soon as the coach's list was read after the cancelling. A phone that read its list
 *     before and has had no signal since still accepts it (a limit; the list is read again whenever there is a signal).
 */
export const CARD_APP_PREFIX = 'NT1A';
export const CARD_PRINT_PREFIX = 'NT1P';
export const WINDOW_SECONDS = 30;
/** A code this many windows old still counts (2 minutes): two phones' clocks differ, a queue moves slowly. */
export const PAST_WINDOWS = 4;
/** ... and this many ahead (1 minute): a phone whose clock runs fast. */
export const FUTURE_WINDOWS = 2;
export const REF_LENGTH = 16;
export const MAC_BYTES = 10;
/** Crockford's base32: no I, L, O, U (nothing to misread). */
export const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const REF_RE = /^[0-9A-HJKMNP-TV-Z]{16}$/;
const APP_RE = /^NT1A\.([0-9A-HJKMNP-TV-Z]{16})\.([0-9A-Z]{1,8})\.([NO])\.([0-9A-HJKMNP-TV-Z]{16})$/;
const PRINT_RE = /^NT1P\.([0-9A-HJKMNP-TV-Z]{16})\.([0-9A-HJKMNP-TV-Z]{16})$/;

/** Bytes -> Crockford base32 (5 bits a character, the last one padded with zeros). */
export function base32(bytes: Uint8Array): string {
    let out = '';
    let bits = 0;
    let value = 0;
    for (const b of bytes) {
        value = (value << 8) | b;
        bits += 8;
        while (bits >= 5) {
            out += B32[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
        value &= (1 << bits) - 1;
    }
    if (bits > 0) out += B32[(value << (5 - bits)) & 31];
    return out;
}

export const isRef = (s: unknown): s is string => typeof s === 'string' && REF_RE.test(s);

/** A new card's Ref: 10 random bytes = 16 characters. */
export const newRef = (): string => base32(randomBytes(MAC_BYTES));
/** A new card's key: 32 random bytes, as 64 hex characters (what the API stores encrypted and hands to its holders). */
export const newKeyHex = (): string => randomBytes(32).toString('hex');

/** The window a moment falls in. */
export const windowOf = (ms: number): number => Math.floor(ms / 1000 / WINDOW_SECONDS);

function mac(keyHex: string, text: string): string {
    return base32(createHmac('sha256', Buffer.from(keyHex, 'hex')).update(text, 'ascii').digest().subarray(0, MAC_BYTES));
}

/** The app card's code at a moment; `offline` = shown from the phone's copy (F = O). */
export function appCode(ref: string, keyHex: string, ms: number, offline: boolean): string {
    const body = `${CARD_APP_PREFIX}.${ref}.${windowOf(ms).toString(36).toUpperCase()}.${offline ? 'O' : 'N'}`;
    return `${body}.${mac(keyHex, body)}`;
}

/** A printed card's code (fixed). */
export function printCode(ref: string, keyHex: string): string {
    const body = `${CARD_PRINT_PREFIX}.${ref}`;
    return `${body}.${mac(keyHex, body)}`;
}

export type ParsedCode =
    | { kind: 'app'; ref: string; window: number; offline: boolean; body: string; mac: string }
    | { kind: 'print'; ref: string; body: string; mac: string };

/** A scanned text -> its parts, or null when it is not a Na Terenu card at all (a link, a ticket, anything else). */
export function parseCode(text: string): ParsedCode | null {
    const s = (text ?? '').trim().toUpperCase();
    let m = APP_RE.exec(s);
    if (m) {
        const window = parseInt(m[2], 36);
        if (!Number.isFinite(window)) return null;
        return { kind: 'app', ref: m[1], window, offline: m[3] === 'O', body: s.slice(0, s.lastIndexOf('.')), mac: m[4] };
    }
    m = PRINT_RE.exec(s);
    if (m) return { kind: 'print', ref: m[1], body: s.slice(0, s.lastIndexOf('.')), mac: m[2] };
    return null;
}

export interface KnownCard { CardID: number; MemberID: number; Kind: 'app' | 'print'; Ref: string; Key: string }
export type CodeVerdict =
    | { ok: true; card: KnownCard; offline: boolean }
    | { ok: false; why: 'notOurs' | 'unknown' | 'cancelled' | 'forged' | 'expired' | 'clock'; memberID?: number };

const sameMac = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * IS THIS CODE A CARD OF THIS SHEET, NOW? In this order: not a card at all -> notOurs; a cancelled card's Ref -> cancelled;
 * a Ref the list does not have -> unknown ("not on this sheet": a guest is added by hand); the wrong kind or MAC -> forged;
 * an app code out of its windows -> expired / clock. Else ok (offline = F was O).
 */
export function verifyCode(text: string, cards: readonly KnownCard[], cancelled: readonly { Ref: string; MemberID: number }[], ms: number): CodeVerdict {
    const p = parseCode(text);
    if (!p) return { ok: false, why: 'notOurs' };
    const gone = cancelled.find((c) => c.Ref === p.ref);
    const card = cards.find((c) => c.Ref === p.ref);
    if (!card) return gone ? { ok: false, why: 'cancelled', memberID: gone.MemberID } : { ok: false, why: 'unknown' };
    if (card.Kind !== p.kind || !sameMac(mac(card.Key, p.body), p.mac)) return { ok: false, why: 'forged' };
    if (p.kind === 'app') {
        const now = windowOf(ms);
        if (p.window < now - PAST_WINDOWS) return { ok: false, why: 'expired', memberID: card.MemberID };
        if (p.window > now + FUTURE_WINDOWS) return { ok: false, why: 'clock', memberID: card.MemberID };
        return { ok: true, card, offline: p.offline };
    }
    return { ok: true, card, offline: false };
}

/** The encryption context of a card's key (common/crypto/fieldCrypto.ts): its own Ref, so a key copied to another card's row does not open. */
export const cardKeyContext = (ref: string): string => `card:${ref}`;

/** What a printed card says of its holder: the first name and the surname's first letter ("Luka H."), nothing more. */
export function printedName(name: string, surname: string): string {
    const first = (name ?? '').trim();
    const initial = (surname ?? '').trim().charAt(0).toLocaleUpperCase('hr');
    return initial ? `${first} ${initial}.` : first;
}

/** The member's category in words, hr and en (ClubMembers.Category). */
export const CATEGORY_WORDS: Record<string, { hr: string; en: string }> = {
    active: { hr: 'Aktivni član', en: 'Active member' },
    supporting: { hr: 'Podupirući član', en: 'Supporting member' },
    honorary: { hr: 'Počasni član', en: 'Honorary member' },
    executive: { hr: 'Izvršni član', en: 'Executive member' },
};
