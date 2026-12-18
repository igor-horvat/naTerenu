import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';

/**
 * Phone numbers, stored in E.164 (`+38591…`) and nothing else.
 *
 * Na Terenu takes an optional phone at sign-up and on the profile, and a club's contact phone. It
 * is NOT verified (no SMS), so it is never a login, never unique, and NEVER MATCHED to an
 * account: anybody could type somebody else's number. Invitations are by e-mail only
 * (PLAN §3.2: never by phone).
 *
 * Numbers are typed the way they are said, so this accepts the usual Croatian ways
 * and turns them into E.164 before validation:
 *   +385 91 234 5678   00385 91 234 5678   (091) 234-5678   091/234-5678   → +385912345678
 * A leading single 0 is the Croatian national prefix (the app is for Croatia first);
 * a foreign number is written with + or 00.
 */
export const E164 = /^\+[1-9]\d{6,14}$/;

/** Croatian numbers: +385, then 8 or 9 digits that do not start with 0. */
const CROATIAN = /^\+385[1-9]\d{7,8}$/;

/**
 * The number in E.164, or null when it cannot be one. Never throws: the DTO turns
 * null into its error code.
 */
export function normalisePhone(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    let s = raw.trim();
    if (s === '' || s.length > 30) return null;
    // Separators people type: spaces (also non-breaking), dashes, dots, slashes, brackets.
    s = s.replace(/[\s\u00A0\-./()]/g, '');
    if (s.startsWith('00')) {
        s = '+' + s.slice(2);
    } else if (/^0[1-9]/.test(s)) {
        s = '+385' + s.slice(1);
    }
    if (!E164.test(s)) return null;
    // "+385 0 91 ..." -- the national 0 kept after the country code.
    if (s.startsWith('+3850')) s = '+385' + s.slice(5);
    if (s.startsWith('+385') && !CROATIAN.test(s)) return null;
    return s;
}

/**
 * DTO decorator: normalise the value to E.164, then refuse it (with `message`, an error
 * code) when it is not a phone number. Written `{ message: 'NNNNN' }` like every
 * class-validator decorator, so bin/CheckErrorCodes.sh finds the code. Needs the global
 * ValidationPipe's `transform: true` (_globals/globals.controller.ts), so the handler
 * receives the E.164 form.
 */
export function IsPhone(options: { message: string }): PropertyDecorator {
    const transform = Transform(({ value }: { value: unknown }) => normalisePhone(value) ?? value);
    const validate = Matches(E164, { message: options.message });
    return (target: object, key: string | symbol) => {
        transform(target, key);
        validate(target, key);
    };
}
