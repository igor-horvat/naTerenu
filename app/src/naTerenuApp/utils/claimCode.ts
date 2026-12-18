import { formatClaimCode, isClaimCode } from '@library/services/membersService';

/**
 * A claim code out of what was scanned, typed or opened (task 10): the letter's QR is a link
 * ending in /p/<code> (the app host's, or the app's scheme), a person may also type or paste the
 * bare code. Returns it as printed, 'K7M2P-XQ4RT', or null when the text holds no code.
 */
export const claimCodeFrom = (text: string | null | undefined): string | null => {
    const s = String(text ?? '').trim();
    if (!s) return null;
    const link = /\/p\/([^/?#\s]+)/i.exec(s);
    let raw = link ? link[1] : s;
    if (link) { try { raw = decodeURIComponent(raw); } catch { return null; } }
    return isClaimCode(raw) ? formatClaimCode(raw) : null;
};

/** 'K7M2P-XQ4RT' -> 'K7M2PXQ4RT': the code as the address and the store keep it apart from its dash. */
export const bareClaimCode = (code: string): string => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
