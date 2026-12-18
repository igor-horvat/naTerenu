/**
 * Članstvo and Popis članova for one hand (task 59; docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova", Appendix A.26
 * items 243–256), worked out here so screens/MembershipScreen and screens/MembersListScreen only draw it:
 *   * THE ANSWER (A 244): the name, "članstvo vašeg djeteta · NK Primjer" (· "bivši član"); `Facts` for each field THE API SENT
 *     (own / full: the number, the category, the dates, the address, "OIB: klub ga ima | klub ga nema" -- never the number; a
 *     helper: the club only, and the helper's note);
 *   * ROWS → PAGES (A 245–255), each for exactly whom it showed before: Grupe and Dolasci (everyone the API answers: own, full,
 *     helper), Liječnička svjedodžba (own / full, never a helper), Odrasle osobe and Tko plaća članarinu (own / full with adults;
 *     the payer not once the member left), Moji kontakt podaci and Ispravak podataka (own / full, not left), Moji zahtjevi (own /
 *     full with requests), Pristup roditelja (my own record with adults tied to me: a switch row, off of age asking on the page),
 *     Popis članova (the membership row's `CanSeeList`), Istupanje iz kluba (own / full, not left; asking on the page);
 *   * ISPRAVAK PODATAKA one question per screen: Što ispravljate? (chosen rows) → each chosen value → Napomena → Pošaljite
 *     ispravak tajniku -- the same call as before with only the changed fields (`correctionsOf`);
 *   * MOJI KONTAKT PODACI: only the changes, as before (`contactPatch`).
 * Tested in utils/__tests__/membershipView.test.ts.
 */
import type { CorrectionField, MyContactInput, MyMemberAdult, MyMemberRecord, MyMemberReturn, MyMembership } from '@library/services/membersService';
import { CORRECTION_FIELDS } from '@library/services/membersService';
import type { ToneKind } from './tone';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Own or full: the whole record; a helper: name, club, groups, attendance (A 244). */
export const wholeRecord = (m: Pick<MyMemberRecord, 'Level'> | null): boolean => !!m && m.Level !== 'helper';
export const hasLeft = (m: Pick<MyMemberRecord, 'HasLeft'> | null): boolean => !!m && Number(m.HasLeft) === 1;

/** The rows of Članstvo, in their order, each for whom it showed before (A 245–255). */
export type MembershipRow = 'groups' | 'attendance' | 'medical' | 'adults' | 'payer' | 'contact' | 'correction' | 'requests' | 'keep' | 'list' | 'leave';
export interface RowsInput {
    member: Pick<MyMemberRecord, 'Level' | 'HasLeft'> | null;
    adults: readonly MyMemberAdult[];
    requests: number;
    /** My own person's adults (the rule at 18): `me.Adults`. */
    myAdults: number;
    /** The membership row's `CanSeeList` (the list of my memberships). */
    canSeeList: boolean;
}
export function membershipRows(i: RowsInput): MembershipRow[] {
    const m = i.member;
    if (!m) return [];
    const whole = wholeRecord(m);
    const left = hasLeft(m);
    const rows: MembershipRow[] = ['groups', 'attendance'];
    if (whole) rows.push('medical');
    if (whole && i.adults.length > 0) {
        rows.push('adults');
        if (!left && payableAdults(i.adults).length > 0) rows.push('payer');
    }
    if (whole && !left) rows.push('contact', 'correction');
    if (whole && i.requests > 0) rows.push('requests');
    if (m.Level === 'own' && i.myAdults > 0) rows.push('keep');
    if (i.canSeeList) rows.push('list');
    if (whole && !left) rows.push('leave');
    return rows;
}

/** The answer's line (A 244): "članstvo vašeg djeteta · NK Primjer" (· "bivši član"). */
export const answerLine = (m: Pick<MyMemberRecord, 'ClubName' | 'HasLeft'>, levelWords: string, t: Tr): string =>
    [levelWords, m.ClubName, hasLeft(m) ? t('app:member.former') : ''].filter(Boolean).join(' · ');

/** The record's facts (A 244): only what the API sent; never an OIB, only whether the club has one. */
export interface FactsWords {
    day: (d: string | null | undefined) => string;
    category: (c: string) => string;
}
export function recordFacts(m: MyMemberRecord, t: Tr, w: FactsWords): Array<readonly [string, string, null, string | undefined]> {
    const out: Array<readonly [string, string, null, string | undefined]> = [[t('app:memberships.club'), m.ClubName, null, undefined]];
    if (!wholeRecord(m)) return out;
    if (m.MemberNo !== undefined) out.push([t('app:memberships.number'), String(m.MemberNo), null, undefined]);
    if (m.Category !== undefined) out.push([t('app:member.category'), w.category(m.Category), null, undefined]);
    if (m.BirthDate !== undefined) out.push([t('app:member.birth'), w.day(m.BirthDate) || t('app:member.notSet'), null, undefined]);
    if (m.JoinedDate !== undefined) out.push([t('app:member.joined'), w.day(m.JoinedDate) || t('app:member.notSet'), null, undefined]);
    if (m.LeftDate) out.push([t('app:member.left'), w.day(m.LeftDate), null, undefined]);
    if (m.Address !== undefined) {
        const where = [m.Address, [m.PostalCode, m.City].filter(Boolean).join(' ')].filter(Boolean).join(', ');
        out.push([t('app:member.address'), where || t('app:member.notSet'), null, undefined]);
    }
    if (m.HasOib !== undefined) out.push([t('app:member.oib'), m.HasOib === 1 ? t('app:memberships.oibHas') : t('app:memberships.oibHasNot'), null, 'membership-oib']);
    return out;
}

// ── who pays (A 250) ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The adults that may be named (a real link: GuardianID > 0), as before. */
export const payableAdults = (adults: readonly MyMemberAdult[]): MyMemberAdult[] => adults.filter((a) => Number(a.GuardianID) > 0);
/** 0 = every guardian; else the one adult named. */
export const namedPayer = (adults: readonly MyMemberAdult[]): number => adults.find((a) => Number(a.IsNamedPayer) === 1)?.GuardianID ?? 0;
/** The row's value: "Svi roditelji / skrbnici" or the named adult. */
export const payerValue = (adults: readonly MyMemberAdult[], t: Tr, name: (a: MyMemberAdult) => string): string => {
    const id = namedPayer(adults);
    const a = adults.find((x) => x.GuardianID === id);
    return id === 0 || !a ? t('app:membership.payerAll') : name(a);
};

// ── my contact (A 251) ───────────────────────────────────────────────────────────────────────────────────────────────────────

export interface ContactDraft { phone: string; email: string; address: string; postalCode: string; city: string }
export const contactDraftOf = (d: Pick<MyMemberReturn, 'myContact' | 'member'>): ContactDraft => ({
    phone: d.myContact?.Phone ?? '', email: d.myContact?.Email ?? '',
    address: d.member?.Address ?? '', postalCode: d.member?.PostalCode ?? '', city: d.member?.City ?? '',
});
/** ONLY THE CHANGES, as before; a refusal's key, or the patch. */
export function contactPatch(c: ContactDraft, d: Pick<MyMemberReturn, 'myContact' | 'member'>): { error: string } | { patch: MyContactInput } {
    const m = d.member;
    const mail = c.email.trim().toLowerCase();
    if (mail && !EMAIL.test(mail)) return { error: 'app:membership.errEmail' };
    const patch: MyContactInput = {};
    if (c.phone.trim() !== (d.myContact?.Phone ?? '')) patch.Phone = c.phone.trim();
    if (mail !== (d.myContact?.Email ?? '').toLowerCase()) patch.Email = mail;
    if (c.address.trim() !== (m?.Address ?? '')) patch.Address = c.address.trim();
    if (c.postalCode.trim() !== (m?.PostalCode ?? '')) patch.PostalCode = c.postalCode.trim();
    if (c.city.trim() !== (m?.City ?? '')) patch.City = c.city.trim();
    if (Object.keys(patch).length === 0) return { error: 'app:membership.nothingChanged' };
    return { patch };
}

// ── a correction, one question per screen (A 252) ───────────────────────────────────────────────────────────────────────────

/** '2015-03-04…' → '04.03.2015.': a birth date as it is typed here (utils/birthDate parses it back). */
export const typedDay = (value: string | null | undefined): string => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ''));
    return m ? `${m[3]}.${m[2]}.${m[1]}.` : '';
};
export interface CorrectionDraft { fields: CorrectionField[]; Name: string; Surname: string; Oib: string; BirthDate: string; note: string }
/** Prefilled as before: the name, the surname, the birth date; the OIB empty ("upišite samo ako ga treba ispraviti"). */
export const correctionDraftOf = (m: Pick<MyMemberRecord, 'Name' | 'Surname' | 'BirthDate'>): CorrectionDraft =>
    ({ fields: [], Name: m.Name ?? '', Surname: m.Surname ?? '', Oib: '', BirthDate: typedDay(m.BirthDate), note: '' });
/** Što ispravljate?: a field chosen or not, in the form's order. */
export const toggleField = (d: CorrectionDraft, f: CorrectionField): CorrectionDraft =>
    ({ ...d, fields: CORRECTION_FIELDS.filter((x) => (x === f ? !d.fields.includes(f) : d.fields.includes(x))) });
/** The steps: the choice, each chosen field, the note. */
export type CorrectionStep = { kind: 'which' } | { kind: 'value'; field: CorrectionField } | { kind: 'note' };
export const correctionSteps = (d: Pick<CorrectionDraft, 'fields'>): CorrectionStep[] =>
    [{ kind: 'which' }, ...d.fields.map((field) => ({ kind: 'value', field }) as const), { kind: 'note' }];
/** Why a step cannot go on: today's sentences (an empty name, a bad OIB, a bad date), and (new) nothing chosen. */
export function correctionReason(s: CorrectionStep, d: CorrectionDraft, isValidOib: (o: string) => boolean, parse: (s: string) => string | null): string | null {
    if (s.kind === 'which') return d.fields.length > 0 ? null : 'app:membership.errPickField';
    if (s.kind !== 'value') return null;
    if (s.field === 'Name') return d.Name.trim() ? null : 'app:membership.errName';
    if (s.field === 'Oib') { const o = d.Oib.replace(/\s/g, ''); return o && isValidOib(o) ? null : 'app:membership.errOib'; }
    if (s.field === 'BirthDate') return parse(d.BirthDate) ? null : 'app:membership.errBirth';
    return null;
}
/**
 * WHAT IS SENT: only the chosen fields that changed, as before (the name, the surname, the date compared with the record; an OIB
 * typed is always a change: it is never shown). A refusal's key, or the corrections.
 */
export function correctionsOf(d: CorrectionDraft, m: Pick<MyMemberRecord, 'Name' | 'Surname' | 'BirthDate'>, isValidOib: (o: string) => boolean, parse: (s: string) => string | null):
    { error: string } | { corrections: Array<{ Field: CorrectionField; Value: string }> } {
    const out: Array<{ Field: CorrectionField; Value: string }> = [];
    const on = (f: CorrectionField) => d.fields.includes(f);
    if (on('Name')) {
        if (!d.Name.trim()) return { error: 'app:membership.errName' };
        if (d.Name.trim() !== (m.Name ?? '')) out.push({ Field: 'Name', Value: d.Name.trim() });
    }
    if (on('Surname') && d.Surname.trim() !== (m.Surname ?? '')) out.push({ Field: 'Surname', Value: d.Surname.trim() });
    if (on('Oib')) {
        const oib = d.Oib.replace(/\s/g, '');
        if (oib) {
            if (!isValidOib(oib)) return { error: 'app:membership.errOib' };
            out.push({ Field: 'Oib', Value: oib });
        }
    }
    if (on('BirthDate') && d.BirthDate.trim() !== typedDay(m.BirthDate)) {
        const day = parse(d.BirthDate);
        if (!day) return { error: 'app:membership.errBirth' };
        if (day !== String(m.BirthDate ?? '').slice(0, 10)) out.push({ Field: 'BirthDate', Value: day });
    }
    if (out.length === 0) return { error: 'app:membership.nothingChanged' };
    return { corrections: out };
}

// ── my requests (A 253), the rule at 18 (A 254), leaving (A 255) ──────────────────────────────────────────────────────────────

/** A request's state in its tone, with its word (R10): accepted good, refused bad, the rest plain. */
export const requestTone = (status: string): ToneKind | null => (status === 'accepted' ? 'good' : status === 'refused' ? 'bad' : null);
/** An open request to leave: the page says it waits, and offers no second one. */
export const leaveWaiting = (requests: readonly { Kind: string; Status: string }[]): boolean => requests.some((r) => r.Kind === 'leave' && r.Status === 'open');
/** Turning the keep switch OFF once of full age ends the parents' access now: it asks on the page (as the alert did). */
export const keepOffAsks = (keep: boolean, m: Pick<MyMemberRecord, 'IsMinor'> | null): boolean => !keep && !!m && Number(m.IsMinor) === 0;

/** The memberships' row: `CanSeeList` (my own record, of full age, still a member), as before. */
export const canSeeList = (row: Pick<MyMembership, 'CanSeeList'> | null): boolean => row?.CanSeeList === 1;

/** Članstvo's Što je ovo?: the record's footnote (own / full and helper's own words), the adults' note and the keep switch's hint when they show. */
export const membershipWhatIs = (whole: boolean, adults: boolean, keep = false): string[] =>
    [whole ? 'app:membership.recordNote' : 'app:memberships.recordNote', adults ? 'app:membership.adultsNote' : null, keep ? 'app:membership.keepHint' : null]
        .filter((x): x is string => !!x);

// ── Popis članova (A 256) ───────────────────────────────────────────────────────────────────────────────────────────────────

/** The answer: open = the club and "Članova: 214"; closed = THE SENTENCE (it is the answer) and the club. */
export const membersListAnswer = (d: { ClubName: string; Open: number; members: readonly unknown[] }, t: Tr): { value: string; line: string } => (Number(d.Open) === 1
    ? { value: d.ClubName, line: t('app:membersList.count', { n: d.members.length }) }
    : { value: t('app:membersList.closed'), line: d.ClubName });
