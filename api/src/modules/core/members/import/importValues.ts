import { isValidOib } from '../../../../common/validation/oib';
import { normalisePhone } from '../../../../common/validation/phone';
import { MemberCategory } from '../memberRules';
import { normHeader } from './importColumns';

/**
 * A CELL INTO A VALUE (task 09): the forms a club's Excel really holds. Every reader answers null for an empty cell
 * and says "bad" its own way, so the dry run can name the reason; nothing here throws.
 */

const pad2 = (n: number): string => String(n).padStart(2, '0');
const isoDay = (y: number, m: number, d: number): string | null => {
    if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null;
    const dt = new Date(Date.UTC(y, m - 1, d));
    // 31.2.2015 rolls over into March: an impossible date.
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return `${String(y)}-${pad2(m)}-${pad2(d)}`;
};

/** Croatian month names, folded, by their first three letters ("ožujka", "ožu", "lis."). */
const MONTHS: Record<string, number> = { sij: 1, vel: 2, ozu: 3, tra: 4, svi: 5, lip: 6, srp: 7, kol: 8, ruj: 9, lis: 10, stu: 11, pro: 12 };

export type DayResult = { day: string } | { yearOnly: number } | { bad: true } | null;

/**
 * A day in the Croatian forms: 1.3.2015. / 01.03.2015 / 1. 3. 2015. / 1/3/2015 / 1-3-2015 (day first), 2015-03-01,
 * "1. ožujka 2015.", a two-digit year (a year after this one is the last century's), and EXCEL'S SERIAL NUMBER (a date
 * cell that lost its format: 42064 = 1.3.2015). A bare year ("godište": 2015) is not a day: `yearOnly`.
 */
export function parseDay(raw: string, thisYear = new Date().getFullYear()): DayResult {
    const s = raw.trim().replace(/\s+/g, ' ');
    if (s === '') return null;
    const ok = (day: string | null): DayResult => (day ? { day } : { bad: true });
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s) ?? /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(s);
    if (m) return ok(isoDay(Number(m[1]), Number(m[2]), Number(m[3])));
    m = /^(\d{1,2})\s?[./-]\s?(\d{1,2})\s?[./-]\s?(\d{4}|\d{2})\.?$/.exec(s);
    if (m) {
        let y = Number(m[3]);
        if (m[3].length === 2) y += 2000 + y > thisYear ? 1900 : 2000;
        return ok(isoDay(y, Number(m[2]), Number(m[1])));
    }
    m = /^(\d{1,2})\.? ([a-zčćđšž]{3,})\.? (\d{4})\.?$/i.exec(s);
    if (m) {
        const month = MONTHS[normHeader(m[2]).slice(0, 3)];
        return month ? ok(isoDay(Number(m[3]), month, Number(m[1]))) : { bad: true };
    }
    m = /^(\d{1,6})(?:,\d+)?$/.exec(s);
    if (m) {
        const n = Number(m[1]);
        if (n >= 1900 && n <= 2100 && !s.includes(',')) return { yearOnly: n };
        // Excel's day 1 is 1.1.1900 and it counts a 29.2.1900 that never was: from 1.3.1900 a serial is days since 30.12.1899.
        if (n >= 3654 && n <= 73050) {
            const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
            return ok(isoDay(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()));
        }
    }
    return { bad: true };
}

/** An OIB as typed: spaces and separators dropped; a number cell that lost its leading zero gets it back. */
export function parseOib(raw: string): { oib: string } | { bad: true } | null {
    const s = raw.replace(/[\s.\-/]/g, '').replace(/^(HR|hr)/, '');
    if (s === '') return null;
    if (!/^\d{9,11}$/.test(s)) return { bad: true };
    const oib = s.padStart(11, '0');
    return isValidOib(oib) ? { oib } : { bad: true };
}

/** M / Ž and the words around them; undefined = a word nobody knows. */
export function parseSex(raw: string): 'm' | 'f' | null | undefined {
    const h = normHeader(raw);
    if (h === '') return null;
    if (['m', 'musko', 'muski', 'muskarac', 'male', 'djecak', 'decko', 'decki', 'boy'].includes(h)) return 'm';
    if (['z', 'zensko', 'zenski', 'zena', 'f', 'female', 'djevojcica', 'cura', 'girl'].includes(h)) return 'f';
    return undefined;
}

/** The membership category in the words of a statute; undefined = not one of them (maybe a group's name). */
export function parseCategory(raw: string): MemberCategory | null | undefined {
    const h = normHeader(raw);
    if (h === '') return null;
    if (['redovni', 'redovan', 'redovna', 'redoviti', 'redovito', 'redovni clan', 'aktivan', 'aktivni', 'aktivna', 'active', 'r'].includes(h)) return 'active';
    if (['podupiruci', 'podupiruci clan', 'podupiruca', 'pomazuci', 'supporting', 'p'].includes(h)) return 'supporting';
    if (['pocasni', 'pocasni clan', 'pocasna', 'honorary'].includes(h)) return 'honorary';
    if (['clan tijela', 'tijelo', 'clan uprave', 'uprava', 'izvrsni', 'clan izvrsnog odbora', 'izvrsni odbor', 'clan skupstine', 'executive'].includes(h)) return 'executive';
    return undefined;
}

/**
 * One "ime i prezime" cell into the two: the LAST word is the surname ("Ana Marija Horvat"), or the FIRST when the
 * column is "prezime i ime"; "Horvat, Ivan" always reads as surname, name. A two-word surname comes out split wrong
 * ("Ivan Horvat Kiš" -> Ivan Horvat | Kiš): the dry run shows it, and matching ignores the split (nameKey).
 */
export function splitFullName(raw: string, surnameFirst: boolean): { name: string; surname: string } {
    const s = raw.replace(/\s+/g, ' ').trim();
    const comma = s.indexOf(',');
    if (comma > 0) return { surname: s.slice(0, comma).trim(), name: s.slice(comma + 1).trim() };
    const words = s.split(' ').filter(Boolean);
    if (words.length <= 1) return { name: s, surname: '' };
    return surnameFirst
        ? { surname: words[0], name: words.slice(1).join(' ') }
        : { name: words.slice(0, -1).join(' '), surname: words[words.length - 1] };
}

/** A person's name for comparing: folded (č = c, case), its words sorted, so "Horvat Ivan" is "Ivan Horvat". */
export const nameKey = (name: string, surname: string): string =>
    normHeader(`${name} ${surname}`).split(' ').filter(Boolean).sort().join(' ');

/** A group's name for comparing: "U-11" = "u11" = "U 11". */
export const groupKey = (name: string): string => normHeader(name).replace(/ /g, '');

/**
 * A phone in E.164, or undefined when it cannot be one. Without a country code it is Croatian; Excel's "912345678"
 * (the leading 0 lost in a number cell) and "385912345678" (the + lost) are read too.
 */
export function parseImportPhone(raw: string): string | null | undefined {
    const s = raw.trim();
    if (s === '') return null;
    const direct = normalisePhone(s);
    if (direct) return direct;
    const digits = s.replace(/[\s\u00a0\-./()]/g, '');
    if (/^385[1-9]\d{7,8}$/.test(digits)) return normalisePhone(`+${digits}`) ?? undefined;
    if (/^[1-9]\d{7,8}$/.test(digits)) return normalisePhone(`0${digits}`) ?? undefined;
    return undefined;
}

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/;
export function parseEmail(raw: string): string | null | undefined {
    const s = raw.trim().toLowerCase();
    if (s === '') return null;
    return EMAIL.test(s) && s.length <= 100 ? s : undefined;
}

/** A member number: a whole number from 1; "12." and "12,0" too. undefined = not a number. */
export function parseMemberNo(raw: string): number | null | undefined {
    const s = raw.trim();
    if (s === '') return null;
    const m = /^0*(\d{1,9})(?:[.,]0*)?$/.exec(s);
    if (!m) return undefined;
    const n = Number(m[1]);
    return n >= 1 ? n : undefined;
}

/** "Ilica 5, 10000 Zagreb" in one cell: the street, the postal code, the place. No pattern = the whole text is the address. */
export function splitAddress(raw: string): { address: string; postalCode: string; city: string } {
    const s = raw.replace(/\s+/g, ' ').trim();
    const m = /^(.*?)[,;]\s*(?:HR-?)?(\d{5})\s+(.+)$/.exec(s);
    return m ? { address: m[1].trim(), postalCode: m[2], city: m[3].trim() } : { address: s, postalCode: '', city: '' };
}

/** Several groups in one cell: "U9, U11" or "U9; U11". */
export const splitGroups = (raw: string): string[] => raw.split(/[,;]/).map((g) => g.trim()).filter(Boolean);

/** Full age on a day by 'YYYY-MM-DD' strings. */
export function isAdultOn(birth: string | null, today: string): boolean {
    if (!birth) return false;
    return `${String(Number(birth.slice(0, 4)) + 18)}${birth.slice(4)}` <= today;
}
