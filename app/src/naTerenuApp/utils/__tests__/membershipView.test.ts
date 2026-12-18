import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { isValidOib } from '@library/services/clubRequestsService';
import { CORRECTION_FIELDS, type CorrectionField, type MyMemberAdult, type MyMemberRecord, type MyMemberReturn } from '@library/services/membersService';
import { parseBirthDate } from '../birthDate';
import {
    contactPatch, correctionDraftOf, correctionReason, correctionSteps, correctionsOf, keepOffAsks, leaveWaiting, membersListAnswer, membershipRows, membershipWhatIs,
    namedPayer, payableAdults, payerValue, recordFacts, requestTone, toggleField, typedDay, type ContactDraft, type CorrectionDraft,
} from '../membershipView';

/**
 * Task 59 (docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova", Appendix A.26 items 243–256): Članstvo as
 * utils/membershipView.ts works it out, held against THE OLD SCREEN (screens/MembershipScreen before task 59, its rules copied
 * below): EACH ROW FOR EXACTLY WHOM ITS SECTION SHOWED (own, full, helper; left or not; adults, requests, the rule at 18, the
 * list), the record's facts (never an OIB), **WHAT "SPREMITE KONTAKT PODATKE" AND THE CORRECTION SEND = THE OLD CALLS** (random
 * drafts), the keep switch asking only where the alert asked. And the sources.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const tr = (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(HR, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};

let seed = 59;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ── the old screen's rules, copied (screens/MembershipScreen before task 59) ─────────────────────────────────────────────
type Sections = Record<string, boolean>;
const oldSections = (m: { Level: string; HasLeft: number }, adults: MyMemberAdult[], requests: number, meAdults: number, canSeeList: boolean): Sections => {
    const whole = m.Level !== 'helper';
    const left = m.HasLeft === 1;
    const payable = adults.filter((a) => Number(a.GuardianID) > 0);
    return {
        groups: true, attendance: true, medical: m.Level !== 'helper',
        adults: whole && adults.length > 0, payer: whole && adults.length > 0 && !left && payable.length > 0,
        contact: whole && !left, correction: whole && !left, requests: whole && requests > 0,
        keep: m.Level === 'own' && meAdults > 0, list: canSeeList, leave: whole && !left,
    };
};
const oldContact = (c: ContactDraft, d: Pick<MyMemberReturn, 'myContact' | 'member'>) => {
    const m = d.member!;
    const mail = c.email.trim().toLowerCase();
    if (mail && !EMAIL.test(mail)) return { error: 'app:membership.errEmail' };
    const patch: Record<string, string> = {};
    if (c.phone.trim() !== (d.myContact?.Phone ?? '')) patch.Phone = c.phone.trim();
    if (mail !== (d.myContact?.Email ?? '').toLowerCase()) patch.Email = mail;
    if (c.address.trim() !== (m.Address ?? '')) patch.Address = c.address.trim();
    if (c.postalCode.trim() !== (m.PostalCode ?? '')) patch.PostalCode = c.postalCode.trim();
    if (c.city.trim() !== (m.City ?? '')) patch.City = c.city.trim();
    if (Object.keys(patch).length === 0) return { error: 'app:membership.nothingChanged' };
    return { patch };
};
/** The old form showed all four fields at once: the old call = every field "chosen". */
const oldCorrection = (fixName: string, fixSurname: string, fixOib: string, fixBirth: string, m: { Name: string; Surname: string; BirthDate: string | null }) => {
    const corrections: Array<{ Field: CorrectionField; Value: string }> = [];
    if (!fixName.trim()) return { error: 'app:membership.errName' };
    if (fixName.trim() !== (m.Name ?? '')) corrections.push({ Field: 'Name', Value: fixName.trim() });
    if (fixSurname.trim() !== (m.Surname ?? '')) corrections.push({ Field: 'Surname', Value: fixSurname.trim() });
    const oib = fixOib.replace(/\s/g, '');
    if (oib) {
        if (!isValidOib(oib)) return { error: 'app:membership.errOib' };
        corrections.push({ Field: 'Oib', Value: oib });
    }
    if (fixBirth.trim() !== typedDay(m.BirthDate)) {
        const day = parseBirthDate(fixBirth);
        if (!day) return { error: 'app:membership.errBirth' };
        if (day !== String(m.BirthDate ?? '').slice(0, 10)) corrections.push({ Field: 'BirthDate', Value: day });
    }
    if (corrections.length === 0) return { error: 'app:membership.nothingChanged' };
    return { corrections };
};

const adult = (GuardianID: number, extra: Partial<MyMemberAdult> = {}): MyMemberAdult =>
    ({ GuardianID, Name: `A${GuardianID}`, Surname: 'H', Relation: 'mother', Level: 'full', IsMe: 0, IsPayer: 0, IsNamedPayer: 0, ...extra });

describe('Članstvo\'s rows: each for exactly whom its section showed', () => {
    it('every level, left or not, adults, requests, the rule at 18 and CanSeeList (3 000 random members)', () => {
        for (let i = 0; i < 3000; i++) {
            const m = { Level: pick(['own', 'full', 'helper'] as const), HasLeft: pick([0, 1]) };
            const adults = Array.from({ length: Math.floor(rnd() * 3) }, (_, k) => adult(pick([0, 3, 4 + k])));
            const requests = pick([0, 0, 2]);
            const meAdults = pick([0, 1]);
            const list = rnd() < 0.3;
            const rows = membershipRows({ member: m as unknown as MyMemberRecord, adults, requests, myAdults: meAdults, canSeeList: list });
            const old = oldSections(m, adults, requests, meAdults, list);
            for (const [k, shown] of Object.entries(old)) assert.equal(rows.includes(k as never), shown, `${k} ${JSON.stringify(m)} adults ${adults.length}`);
            assert.equal(rows.length, Object.values(old).filter(Boolean).length);
        }
        assert.deepEqual(membershipRows({ member: null, adults: [], requests: 0, myAdults: 0, canSeeList: true }), []);
    });
    it('the record\'s facts: only what arrived, never an OIB (only "klub ga ima"); a helper the club only', () => {
        const w = { day: (d: string | null | undefined) => (d ? `d:${d}` : ''), category: (c: string) => `c:${c}` };
        const own = { ClubName: 'NK Primjer', Level: 'own', MemberNo: 12, Category: 'active', BirthDate: '2015-03-04', JoinedDate: null, LeftDate: null, Address: 'Ilica 1', PostalCode: '10000', City: 'Zagreb', HasOib: 1 } as unknown as MyMemberRecord;
        const f = recordFacts(own, tr, w);
        assert.deepEqual(f.map((x) => x[0]), ['Klub', 'Članski broj', tr('app:member.category'), tr('app:member.birth'), tr('app:member.joined'), tr('app:member.address'), tr('app:member.oib')]);
        assert.deepEqual(f[f.length - 1], [tr('app:member.oib'), 'klub ga ima', null, 'membership-oib']);
        assert.ok(!f.some((x) => /\d{11}/.test(x[1])));
        assert.deepEqual(recordFacts({ ...own, Level: 'helper' }, tr, w).map((x) => x[0]), ['Klub']);
    });
});

describe('the writes: the same calls as before', () => {
    it('Moji kontakt podaci: only the changes, the same refusals (2 000 random drafts)', () => {
        const values = ['', ' 091 111 ', '091111', 'a@b.hr', ' A@B.HR ', 'bad@', 'Ilica 1', '10000', 'Zagreb'];
        for (let i = 0; i < 2000; i++) {
            const d = { myContact: rnd() < 0.8 ? { ContactID: 1, Phone: pick(values), Email: pick(['', 'a@b.hr']) } : null, member: { Address: pick(['', 'Ilica 1']), PostalCode: '', City: pick(['', 'Zagreb']) } } as unknown as MyMemberReturn;
            const c: ContactDraft = { phone: pick(values), email: pick(values), address: pick(values), postalCode: pick(values), city: pick(values) };
            assert.deepEqual(contactPatch(c, d), oldContact(c, d));
        }
    });
    it('Ispravak podataka with every field chosen sends what the old form sent (3 000 random drafts)', () => {
        const m = { Name: 'Luka', Surname: 'Horvat', BirthDate: '2015-03-04' };
        const nameV = ['', 'Luka', ' Luka ', 'Lukas'];
        const surV = ['', 'Horvat', 'Horvatić'];
        const oibV = ['', '12345678903', '94577403194', '1234', ' 945 774 031 94 '];
        const birthV = ['04.03.2015.', '4.3.2015', '5.3.2015', 'x', ''];
        for (let i = 0; i < 3000; i++) {
            const d: CorrectionDraft = { fields: [...CORRECTION_FIELDS], Name: pick(nameV), Surname: pick(surV), Oib: pick(oibV), BirthDate: pick(birthV), note: '' };
            const got = correctionsOf(d, m, isValidOib, parseBirthDate);
            const old = oldCorrection(d.Name, d.Surname, d.Oib, d.BirthDate, m);
            assert.deepEqual(got, old, JSON.stringify(d));
        }
    });
    it('one question per screen: Što ispravljate? → each chosen value → Napomena; a field not chosen is not sent', () => {
        const m = { Name: 'Luka', Surname: 'Horvat', BirthDate: '2015-03-04' };
        let d = correctionDraftOf(m);
        assert.deepEqual(d, { fields: [], Name: 'Luka', Surname: 'Horvat', Oib: '', BirthDate: '04.03.2015.', note: '' });
        assert.equal(correctionReason({ kind: 'which' }, d, isValidOib, parseBirthDate), 'app:membership.errPickField');
        d = toggleField(toggleField(d, 'BirthDate'), 'Surname');
        assert.deepEqual(d.fields, ['Surname', 'BirthDate'], 'in the form\'s order');
        assert.deepEqual(correctionSteps(d).map((s) => (s.kind === 'value' ? s.field : s.kind)), ['which', 'Surname', 'BirthDate', 'note']);
        assert.equal(correctionReason({ kind: 'value', field: 'BirthDate' }, { ...d, BirthDate: 'x' }, isValidOib, parseBirthDate), 'app:membership.errBirth');
        assert.equal(correctionReason({ kind: 'value', field: 'Oib' }, { ...d, Oib: '' }, isValidOib, parseBirthDate), 'app:membership.errOib');
        assert.deepEqual(correctionsOf({ ...d, Name: 'Ivo', Surname: 'Kovač' }, m, isValidOib, parseBirthDate), { corrections: [{ Field: 'Surname', Value: 'Kovač' }] });
    });
    it('who pays: every guardian or the one named; the row says which', () => {
        const adults = [adult(0, { Relation: 'self' }), adult(3), adult(4, { IsNamedPayer: 1, Name: 'Baka' })];
        assert.deepEqual(payableAdults(adults).map((a) => a.GuardianID), [3, 4]);
        assert.equal(namedPayer(adults), 4);
        assert.equal(payerValue(adults, tr, (a) => a.Name), 'Baka');
        assert.equal(payerValue([adult(3)], tr, (a) => a.Name), HR.membership.payerAll);
    });
    it('the keep switch asks only where the alert asked (off, of full age); a leave waits; the requests\' tones', () => {
        assert.equal(keepOffAsks(false, { IsMinor: 0 } as MyMemberRecord), true);
        assert.equal(keepOffAsks(false, { IsMinor: 1 } as MyMemberRecord), false);
        assert.equal(keepOffAsks(true, { IsMinor: 0 } as MyMemberRecord), false);
        assert.equal(leaveWaiting([{ Kind: 'leave', Status: 'open' }]), true);
        assert.equal(leaveWaiting([{ Kind: 'leave', Status: 'refused' }, { Kind: 'correction', Status: 'open' }]), false);
        assert.deepEqual(['accepted', 'refused', 'open', 'withdrawn'].map(requestTone), ['good', 'bad', null, null]);
        // Every hint of the old page keeps a home: the record's footnote, the adults' note and the keep switch's hint in Što je ovo?
        // (the payer's, the contact's, the correction's and the leave's lead are on their own pages).
        assert.deepEqual(membershipWhatIs(true, true, true), ['app:membership.recordNote', 'app:membership.adultsNote', 'app:membership.keepHint']);
        assert.deepEqual(membershipWhatIs(false, false), ['app:memberships.recordNote']);
        const screen = code('screens/MembershipScreen/index.tsx');
        for (const k of ['payerHint', 'contactHint', 'correctionLead', 'leaveLead', 'adultsNote']) assert.match(screen, new RegExp(`t\\('membership\\.${k}'\\)`), k);
    });
    it('Popis članova: the club and the count; closed, its sentence is the answer', () => {
        assert.deepEqual(membersListAnswer({ ClubName: 'NK Primjer', Open: 1, members: [1, 2] }, tr), { value: 'NK Primjer', line: 'Članova: 2' });
        assert.deepEqual(membersListAnswer({ ClubName: 'NK Primjer', Open: 0, members: [] }, tr), { value: HR.membersList.closed, line: 'NK Primjer' });
    });
});

describe('the sources: the reads as before, the asking pages, the testIDs', () => {
    const screen = code('screens/MembershipScreen/index.tsx');
    const list = code('screens/MembersListScreen/index.tsx');
    it('the certificate is read AT ONCE, once, for own / full only (never a helper); the attendance as before', () => {
        assert.equal((screen.match(/useMemberMedical\(/g) ?? []).length, 1);
        assert.match(screen, /const medical = useMemberMedical\(memberID, !!m && m\.Level !== 'helper'\);/);
        assert.match(screen, /const attendance = useMemberAttendance\(memberID, !!data\);/);
        assert.match(screen, /kept=\{\{ data: medical\.data, keep: medical\.set \}\}/);
        assert.doesNotMatch(screen, /medical\.retry\(\)|useOnTopAgain|setInterval/);
    });
    it('the writes go through the module; the alerts that asked are asked on the page', () => {
        assert.match(screen, /const r = contactPatch\(contact, data\);/);
        assert.match(screen, /const r = correctionsOf\(fix, m, isValidOib, parseBirthDate\);/);
        assert.match(screen, /question=\{t\('membership\.keepOffTitle'\)\} body=\{t\('membership\.keepOffBody'\)\}/);
        assert.match(screen, /question=\{t\('membership\.leaveConfirmTitle'\)\} body=\{t\('membership\.leaveConfirmBody', \{ name, club: m\.ClubName \}\)\}/);
        assert.doesNotMatch(screen, /appAlert|TouchableOpacity|<Switch|ChildrenScreen\/styles/);
        assert.match(list, /membersListAnswer\(data, t\)/);
        assert.doesNotMatch(list, /ListRow/);
    });
    it('the testIDs the scripts drive stay on what does the same', () => {
        // The OIB's line keeps its testID through recordFacts (asserted above); the rest are the screen's.
        for (const id of ['membership-screen', 'membership-error', 'membership-record', 'membership-helper-note', 'membership-helper-payer',
            'membership-row-attendance', 'membership-attendance', 'membership-medical', 'membership-keep-switch', 'membership-list',
            'membership-correction-open', 'membership-correction-send', 'membership-contact-save', 'membership-leave-send', 'membership-leave-open',
            'membership-phone', 'membership-email', 'membership-fix-note', 'membership-payer-0']) {
            assert.ok(screen.includes(`'${id}'`) || screen.includes(`"${id}"`), id);
        }
        for (const id of ['members-list-screen', 'members-list-error', 'members-list-open', 'members-list-closed']) assert.ok(list.includes(`'${id}'`) || list.includes(`"${id}"`), id);
    });
    it('the new words exist in both languages', () => {
        for (const k of ['errPickField', 'correctionWhich', 'correctionValueLine']) {
            assert.equal(typeof HR.membership[k], 'string', k);
            assert.equal(typeof EN.membership[k], 'string', k);
        }
    });
});
