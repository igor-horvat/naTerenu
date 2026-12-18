/**
 * Poziv na broj (PLAN §4.4 step 1, §9 question 21 -- the plan's recommendation; task 12): a charge's payment
 * reference, model HR01, and its check digit. Ported from iZgrada's finance/reserveReference.ts.
 *
 * The Croatian rules (FINA, "Jedinstveni pregled osnovnih modela poziva na broj, s opisom modela, sadržajem i
 * objašnjenjem za njihovu primjenu te načinom izračuna kontrolnog broja"):
 *   - the model (HR + two digits) goes in the "model" field; the content -- P1-P2-P3, parts split by hyphens -- in the
 *     reference field: at most 22 characters with the hyphens; each part at most 12 digits; three parts at most 20
 *     digits and two hyphens;
 *   - HR01 = "(P1 - P2 - P3)K": ONE check digit for the whole content, computed over all the digits of P1, P2 and P3
 *     without the hyphens, appended as the LAST DIGIT of the last part;
 *   - its algorithm is MOD11INI ("za inicijalne modele"): weigh the digits from the right with 2, 3, 4, ... (the weight
 *     keeps growing), sum the products, divide by 11; remainder 0 or 1 -> K = 0, else K = 11 - remainder.
 *     FINA's examples: 10230578901 -> 6 (written "HR01 102 - 3057 - 89016"), 33444555666 -> 9.
 *
 * OURS: P1 = the member number (the club's own, never reused), P2 = the period YYYYMM (a one-off and an opening
 * balance: the month it is due), P3 = the fee plan's number in the club + K -- member 1042, March 2027, plan 3 =
 * "HR01 1042-202703-36". Plan number 0 is the opening balance. ONE LIVE CHARGE PER (member, plan, period), so the
 * reference finds the charge, and P1 alone still finds the member when the rest is mistyped (task 14's matching).
 * The procs compute it (mysql/proc/Fees/FeeReference.sql); this file is the same algorithm for the API (task 13's slip
 * and barcode, task 14's typed references) -- jest checks both against FINA's examples and against each other.
 */

export const REFERENCE_MODEL = 'HR01';
/** What fits: 9 + 6 + 4 + 1 digits and two hyphens = 22 characters. */
export const MAX_MEMBER_NO = 999_999_999;
export const MAX_PLAN_NO = 9999;
/** P3's plan number of an opening balance. */
export const OPENING_PLAN_NO = 0;

/** MOD11INI check digit of a string of digits (FINA's "MOD11INI za inicijalne modele"). */
export function mod11ini(digits: string): number {
    if (!/^\d+$/.test(digits)) throw new Error('mod11ini: digits only');
    let sum = 0;
    let weight = 2;
    for (let i = digits.length - 1; i >= 0; i--) {
        sum += Number(digits[i]) * weight;
        weight += 1;
    }
    const rest = sum % 11;
    return rest <= 1 ? 0 : 11 - rest;
}

/** Is this HR01 content (P1-P2-P3, hyphens optional between parts) right: the lengths and the check digit? */
export function isValidHr01(content: string): boolean {
    const c = content.replace(/\s/g, '');
    if (c.length === 0 || c.length > 22 || !/^\d{1,12}(-\d{1,12}){0,2}$/.test(c)) return false;
    const digits = c.replace(/-/g, '');
    if (digits.length < 2) return false;
    if (c.split('-').length === 3 && digits.length > 20) return false;
    return mod11ini(digits.slice(0, -1)) === Number(digits.slice(-1));
}

/** 'YYYYMM' of a real month from 2000 on. */
export const isPeriod = (p: unknown): p is string => typeof p === 'string' && /^20\d{2}(0[1-9]|1[0-2])$/.test(p);

/** A charge's reference (without the model): "<MemberNo>-<YYYYMM>-<PlanNo><K>"; null when the parts do not fit. */
export function feeReference(memberNo: number, period: string, planNo: number): string | null {
    if (!Number.isInteger(memberNo) || memberNo < 1 || memberNo > MAX_MEMBER_NO) return null;
    if (!Number.isInteger(planNo) || planNo < 0 || planNo > MAX_PLAN_NO) return null;
    if (!isPeriod(period)) return null;
    return `${String(memberNo)}-${period}-${String(planNo)}${String(mod11ini(`${String(memberNo)}${period}${String(planNo)}`))}`;
}

/** As a person reads it: "HR01 1042-202703-36". */
export const formatReference = (reference: string): string => (reference ? `${REFERENCE_MODEL} ${reference}` : '');

/** One of our references, as typed ("HR01 1042-202703-36", "hr01 1042 - 202703 - 36"): its parts, or null. */
export function parseFeeReference(raw: string): { memberNo: number; period: string; planNo: number } | null {
    let c = raw.replace(/\s/g, '').toUpperCase();
    if (c.startsWith(REFERENCE_MODEL)) c = c.slice(REFERENCE_MODEL.length);
    const m = /^(\d{1,9})-(\d{6})-(\d{1,4})(\d)$/.exec(c);
    if (!m || !isValidHr01(c) || !isPeriod(m[2])) return null;
    // "0" + K is the opening balance; a plan number never starts with a zero otherwise.
    if (m[3].length > 1 && m[3].startsWith('0')) return null;
    return { memberNo: Number(m[1]), period: m[2], planNo: Number(m[3]) };
}
