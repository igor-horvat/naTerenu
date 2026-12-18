import type { ContactRelation, MemberCategory, MemberChange, MissingKind } from '@library/services/membersService';
import { dateLocale } from '@/i18n';
import { dayOf } from './clubUi';

/**
 * What Članovi, a member's page and Grupe i sezone share (task 08): the i18n keys of categories, relations, missing
 * data and logged fields -- spelled out, so the code scan sees every one -- and calendar days.
 */
export const CATEGORY_KEY: Record<MemberCategory, string> = {
    active: 'members.category.active', supporting: 'members.category.supporting',
    honorary: 'members.category.honorary', executive: 'members.category.executive',
};
export const RELATION_KEY: Record<ContactRelation, string> = {
    mother: 'members.relation.mother', father: 'members.relation.father', legal_guardian: 'members.relation.legal_guardian',
    grandmother: 'members.relation.grandmother', grandfather: 'members.relation.grandfather', other: 'members.relation.other',
    self: 'members.relation.self',
};
/** The filter's choices ("bez OIB-a"). */
export const MISSING_KEY: Record<MissingKind, string> = {
    oib: 'members.missing.oib', birthDate: 'members.missing.birthDate', joined: 'members.missing.joined',
    address: 'members.missing.address', group: 'members.missing.group', contact: 'members.missing.contact',
};
/** The counts above the list ("Bez OIB-a: {{n}}"). */
export const MISSING_COUNT_TEXT: Record<MissingKind, string> = {
    oib: 'members.missingCount.oib', birthDate: 'members.missingCount.birthDate', joined: 'members.missingCount.joined',
    address: 'members.missingCount.address', group: 'members.missingCount.group', contact: 'members.missingCount.contact',
};
/** A logged change's field (ClubMemberChanges.Field). */
export const CHANGE_FIELD_KEY: Record<MemberChange['Field'], string> = {
    Name: 'members.field.name', Surname: 'members.field.surname', Oib: 'members.field.oib', BirthDate: 'members.field.birthDate',
    JoinedDate: 'members.field.joinedDate', Category: 'members.field.category', LeftDate: 'members.field.leftDate',
};
export const SEX_KEY: Record<string, string> = { m: 'members.sex.m', f: 'members.sex.f' };

const pad = (n: number): string => String(n).padStart(2, '0');

/** Today here, as 'YYYY-MM-DD' (a calendar day, never an instant). */
export const today = (): string => {
    const d = new Date();
    return `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * A 'YYYY-MM-DD' day as the console's language writes it (12. 03. 1964.). Not `formatDate`: that one hides every year
 * up to 1970 as "never", and members are born before it.
 */
export const formatDay = (value: unknown): string => {
    const s = dayOf(value);
    if (!s) return '—';
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(dateLocale(), { year: 'numeric', month: '2-digit', day: '2-digit' });
};

/** The same day `years` later ('2027-07-31' -> '2028-07-31'; 29 Feb becomes 28 Feb). */
export const addYears = (day: string, years: number): string => {
    const s = dayOf(day);
    if (!s) return '';
    const y = Number(s.slice(0, 4)) + years;
    const rest = s.slice(4);
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return `${String(y)}${rest === '-02-29' && !leap ? '-02-28' : rest}`;
};

/** The next season's name: '2026/27' -> '2027/28', '2026/2027' -> '2027/2028', '2026' -> '2027'; '' when it is no such name. */
export const nextSeasonName = (name: string): string => {
    const n = name.trim();
    let m = /^(\d{4})\s*\/\s*(\d{2})$/.exec(n);
    if (m) return `${String(Number(m[1]) + 1)}/${pad((Number(m[2]) + 1) % 100)}`;
    m = /^(\d{4})\s*\/\s*(\d{4})$/.exec(n);
    if (m) return `${String(Number(m[1]) + 1)}/${String(Number(m[2]) + 1)}`;
    m = /^(\d{4})\.?$/.exec(n);
    if (m) return String(Number(m[1]) + 1);
    return '';
};

/** "Ana Anić". */
export const fullName = (p: { Name?: string | null; Surname?: string | null }): string => [p.Name, p.Surname].filter(Boolean).join(' ');

/**
 * A group's age limits for a table: the birth YEARS when the limits are whole years ("2016.–2017."), the days
 * otherwise; '—' for none.
 */
export const bornText = (from: string | null, to: string | null): string => {
    const f = dayOf(from);
    const tt = dayOf(to);
    if (!f && !tt) return '—';
    const wholeYears = (!f || f.endsWith('-01-01')) && (!tt || tt.endsWith('-12-31'));
    if (wholeYears) {
        if (f && tt) return f.slice(0, 4) === tt.slice(0, 4) ? `${f.slice(0, 4)}.` : `${f.slice(0, 4)}.–${tt.slice(0, 4)}.`;
        return f ? `${f.slice(0, 4)}. →` : `→ ${tt.slice(0, 4)}.`;
    }
    return `${f ? formatDay(f) : '…'} – ${tt ? formatDay(tt) : '…'}`;
};
