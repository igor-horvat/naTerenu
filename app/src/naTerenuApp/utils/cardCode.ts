import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha2';
import QRCode from 'qrcode';

/**
 * THE MEMBERSHIP CARD'S CODE ON THE PHONE (PLAN §4.23 step 2; task 78) -- the twin of the API's
 * api/src/modules/core/cards/cardRules.ts, word for word in what it makes and accepts; utils/__tests__/cardCode.test.ts holds
 * the two to each other both ways (it imports the API's file). Pure JavaScript (@noble/hashes, no crypto module: no new native
 * module), so the holder's phone makes the code and the coach's phone checks it WITH NO SIGNAL.
 *
 *   app card   NT1A.<REF>.<T>.<F>.<MAC>   T the 30-second window (base 36), F N (refreshed in this opening) | O (the phone's
 *                                         copy, no connection), MAC 10 bytes of HMAC-SHA-256 with the card's key, base32
 *   printed    NT1P.<REF>.<MAC>            fixed
 * Letters, digits and dots only: a stranger's camera shows a line of letters and opens nothing (not a link). A code older than
 * 2 minutes is refused ('expired': a screenshot), one more than 1 minute ahead too ('clock').
 */
export const WINDOW_SECONDS = 30;
export const PAST_WINDOWS = 4;
export const FUTURE_WINDOWS = 2;
export const MAC_BYTES = 10;
export const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const APP_RE = /^NT1A\.([0-9A-HJKMNP-TV-Z]{16})\.([0-9A-Z]{1,8})\.([NO])\.([0-9A-HJKMNP-TV-Z]{16})$/;
const PRINT_RE = /^NT1P\.([0-9A-HJKMNP-TV-Z]{16})\.([0-9A-HJKMNP-TV-Z]{16})$/;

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

const ascii = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0x7f);
const hexBytes = (hex: string): Uint8Array => {
    const out = new Uint8Array(hex.length >> 1);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(2 * i, 2 * i + 2), 16);
    return out;
};
const mac = (keyHex: string, text: string): string => base32(hmac(sha256, hexBytes(keyHex), ascii(text)).subarray(0, MAC_BYTES));

export const windowOf = (ms: number): number => Math.floor(ms / 1000 / WINDOW_SECONDS);
/** How long the code on the screen still stands (ms): the card's one-shot timer waits this long, then draws the next. */
export const msToNextWindow = (ms: number): number => WINDOW_SECONDS * 1000 - (ms % (WINDOW_SECONDS * 1000));

export function appCode(ref: string, keyHex: string, ms: number, offline: boolean): string {
    const body = `NT1A.${ref}.${windowOf(ms).toString(36).toUpperCase()}.${offline ? 'O' : 'N'}`;
    return `${body}.${mac(keyHex, body)}`;
}

export function printCode(ref: string, keyHex: string): string {
    const body = `NT1P.${ref}`;
    return `${body}.${mac(keyHex, body)}`;
}

export type ParsedCode =
    | { kind: 'app'; ref: string; window: number; offline: boolean; body: string; mac: string }
    | { kind: 'print'; ref: string; body: string; mac: string };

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
export type CodeWhy = 'notOurs' | 'unknown' | 'cancelled' | 'forged' | 'expired' | 'clock';
export type CodeVerdict = { ok: true; card: KnownCard; offline: boolean } | { ok: false; why: CodeWhy; memberID?: number };

/** A constant-time compare is not needed on the coach's own phone (nothing secret is learnt from the time it takes). */
export function verifyCode(text: string, cards: readonly KnownCard[], cancelled: readonly { Ref: string; MemberID: number }[], ms: number): CodeVerdict {
    const p = parseCode(text);
    if (!p) return { ok: false, why: 'notOurs' };
    const gone = cancelled.find((c) => c.Ref === p.ref);
    const card = cards.find((c) => c.Ref === p.ref);
    if (!card) return gone ? { ok: false, why: 'cancelled', memberID: gone.MemberID } : { ok: false, why: 'unknown' };
    if (card.Kind !== p.kind || mac(card.Key, p.body) !== p.mac) return { ok: false, why: 'forged' };
    if (p.kind === 'app') {
        const now = windowOf(ms);
        if (p.window < now - PAST_WINDOWS) return { ok: false, why: 'expired', memberID: card.MemberID };
        if (p.window > now + FUTURE_WINDOWS) return { ok: false, why: 'clock', memberID: card.MemberID };
        return { ok: true, card, offline: p.offline };
    }
    return { ok: true, card, offline: false };
}

/** The QR's modules as ONE SVG path (a run of dark modules a rectangle), in a viewBox of size + 2 × 4 (the quiet zone). */
export const QR_MARGIN = 4;
export function qrPath(text: string): { size: number; view: number; d: string } {
    const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
    const size = qr.modules.size;
    const dark = (r: number, c: number): boolean => !!qr.modules.data[r * size + c];
    let d = '';
    for (let r = 0; r < size; r++) {
        let c = 0;
        while (c < size) {
            if (!dark(r, c)) { c++; continue; }
            const start = c;
            while (c < size && dark(r, c)) c++;
            d += `M${String(start + QR_MARGIN)} ${String(r + QR_MARGIN)}h${String(c - start)}v1h-${String(c - start)}z`;
        }
    }
    return { size, view: size + 2 * QR_MARGIN, d };
}
