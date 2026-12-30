import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
    BOOKKEEPING, CLUB_FEATURES, LEGAL_FORMS, REQUEST_ROLES, SPORT_KINDS, clubFeatures, offeredBy, taxSwitches, type ClubRole, type Sport,
} from '@library/services/clubsService';
import * as apiRules from '../../../../../api/src/modules/core/clubs/clubRules';
import type { RnoLookup } from '@library/services/clubRequestsService';
import {
    EMAIL_RE, FEATURE_GROUP, FEATURE_GROUP_KEY, MAX_SPORTS, createBody, crBlocked, crStatusHint, crStepReason, crSteps, crTone, crWaiting, crWhatIs,
    emptyCrForm, nextCrStep, otherChosen, sportChosen, sportsLines, switchNote, toggleSport, type CrForm,
} from '../clubRequestView';

/**
 * Task 60 (docs/LAYOUT-ONE-HAND.md §2 "Prijava kluba", Appendix A.27 items 257–262): Prijava kluba as utils/clubRequestView.ts works
 * it out, held against THE OLD SCREEN (screens/ClubRequestScreen before task 60, its rules copied below): **WHAT IS SENT = THE OLD
 * `create` BODY** and the old refusals, each now on its step, for random forms; the form from the lookup the old one but with NO
 * ROLE PRESELECTED; the live note the old `taxSwitches`. And the sources: one question per screen, the cr-* testIDs
 * e2eTask07ui drives, a failed requests' read said. TASK 69: the step Koji sport? after Godina osnivanja (one or more, Ostalo with
 * its typed name), the body the old one WITH `Sports`, the live line from the library's `offeredBy`, and the library's features twin
 * held to the API's own clubRules.ts (imported: one truth) for every mix of kinds and switches.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);

let seed = 6000;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];

// ── the old screen's rules, copied (screens/ClubRequestScreen before task 60) ───────────────────────────────────────────
interface OldForm {
    legalName: string; shortName: string; address: string; postalCode: string; city: string; rnoNumber: string;
    legalForm: CrForm['legalForm']; inVat: boolean; profitTax: boolean; bookkeeping: CrForm['bookkeeping']; founded: string;
    role: ClubRole; presidentEmail: string; presidentName: string; note: string;
}
const oldEmptyForm = (l: RnoLookup | null): OldForm => ({
    legalName: l?.Name ?? '', shortName: '', address: l?.Address ?? '', postalCode: l?.PostalCode ?? '', city: l?.City ?? '',
    rnoNumber: l?.RnoNumber ?? '', legalForm: l?.LegalFormKey ?? 'udruga', inVat: false, profitTax: false, bookkeeping: 'single',
    founded: '', role: 'president', presidentEmail: '', presidentName: '', note: '',
});
const oldSend = (cleanOib: string, form: OldForm) => {
    const year = Number(form?.founded ?? 0);
    const blocked = !form.legalName.trim() ? 'app:clubRequest.needName'
        : !/^(\d{5})?$/.test(form.postalCode.trim()) ? 'app:clubRequest.badPostal'
            : !(Number.isInteger(year) && year >= 1800 && year <= new Date().getFullYear()) ? 'app:clubRequest.badYear'
                : form.role !== 'president' && !EMAIL_RE.test(form.presidentEmail.trim()) ? 'app:clubRequest.needPresident' : null;
    if (blocked) return { error: blocked };
    return {
        body: {
            Oib: cleanOib, LegalName: form.legalName.trim(), ShortName: form.shortName.trim() || undefined, Address: form.address.trim(),
            PostalCode: form.postalCode.trim(), City: form.city.trim(), RnoNumber: form.rnoNumber.trim(), LegalForm: form.legalForm,
            InVat: form.inVat ? 1 : 0, ProfitTaxPayer: form.profitTax ? 1 : 0, Bookkeeping: form.bookkeeping, FoundedYear: year,
            RoleClaimed: form.role,
            PresidentEmail: form.role === 'president' ? undefined : form.presidentEmail.trim().toLowerCase(),
            PresidentName: form.role === 'president' ? undefined : form.presidentName.trim(),
            Note: form.note.trim() || undefined,
        },
    };
};

// The sports list as GET /clubs/sports sends it (a part of the seed: one of each kind).
const SPORTS: Sport[] = [
    { SportID: 1, Code: 'nogomet', NameHr: 'Nogomet', NameEn: 'Football', Kind: 'team', MedicalMonths: 12, SortOrder: 10 },
    { SportID: 7, Code: 'tenis', NameHr: 'Tenis', NameEn: 'Tennis', Kind: 'racket', MedicalMonths: 12, SortOrder: 110 },
    { SportID: 12, Code: 'atletika', NameHr: 'Atletika', NameEn: 'Athletics', Kind: 'individual', MedicalMonths: 12, SortOrder: 210 },
    { SportID: 17, Code: 'ostalo', NameHr: 'Ostalo', NameEn: 'Other', Kind: 'other', MedicalMonths: 12, SortOrder: 900 },
];
const randomSports = (): Pick<CrForm, 'sports' | 'otherName'> => {
    const sports = SPORTS.filter(() => rnd() < 0.35).map(({ SportID, Kind, NameHr, NameEn }) => ({ SportID, Kind, NameHr, NameEn }));
    return { sports, otherName: pick(['', ' ', 'Š', ' Šah ', 'Kuglanje']) };
};
/** The new step's refusal, written out: none chosen, then Ostalo's name of two characters at the least. */
const sportsReason = (f: Pick<CrForm, 'sports' | 'otherName'>): string | null =>
    f.sports.length === 0 ? 'app:clubRequest.needSport'
        : f.sports.some((x) => x.Kind === 'other') && f.otherName.trim().length < 2 ? 'app:clubRequest.needOtherName' : null;

const randomForm = (): OldForm => ({
    legalName: pick(['', ' ', 'Odbojkaški klub', ' NK Primjer ']), shortName: pick(['', ' ', 'OK X', ' NK ']), address: pick(['', 'Ulica 1', ' Trg 2 ']),
    postalCode: pick(['', '10000', ' 21000 ', '1000', 'abcde', '100000']), city: pick(['', 'Split', ' Zagreb ']), rnoNumber: pick(['', '12345', ' 9 ']),
    legalForm: pick(LEGAL_FORMS), inVat: rnd() < 0.5, profitTax: rnd() < 0.5, bookkeeping: pick(BOOKKEEPING),
    founded: pick(['', '1998', '1799', '1800', String(new Date().getFullYear()), String(new Date().getFullYear() + 1), '19.5', 'abcd', ' 2001', '0']),
    role: pick(REQUEST_ROLES), presidentEmail: pick(['', 'bad', 'pred@klub.hr', ' A@B.HR ']), presidentName: pick(['', ' Nada ', 'Ivo']), note: pick(['', ' ', 'Hvala '])
});

describe('what is sent: THE OLD create BODY, the old refusals each on its step', () => {
    it('5 000 random forms: refused where the old send refused, with its words; otherwise the body field for field', () => {
        for (let i = 0; i < 5000; i++) {
            const old = randomForm();
            const picked = randomSports();
            const form: CrForm = { ...old, ...picked };
            const was = oldSend('12345678903', old);
            const blocked = crBlocked(form);
            const body = createBody('12345678903', form);
            // Koji sport? comes after the year and before the role: its refusal after the old three, before the president's.
            const oldError = 'error' in was ? was.error : null;
            const expected = oldError && oldError !== 'app:clubRequest.needPresident' ? oldError : sportsReason(picked) ?? oldError;
            if (expected) {
                assert.equal(blocked, expected);
                assert.equal(body, null);
                // The refusal is on the step it belongs to: the step that says it, and no step before it.
                const steps = crSteps(form.role);
                const first = steps.find((s) => crStepReason(s, form));
                assert.equal(first ? crStepReason(first, form) : null, expected);
                continue;
            }
            assert.equal(blocked, null);
            assert.ok(!('error' in was));
            assert.deepEqual(body, {
                ...was.body,
                Sports: picked.sports.map((x) => (x.Kind === 'other' ? { SportID: x.SportID, Name: picked.otherName.trim() } : { SportID: x.SportID })),
            });
        }
    });

    it('the role: none until I choose one (Predsjednik was preselected); then the old body', () => {
        const l: RnoLookup = { Oib: '1', Found: 1, Name: 'Klub', RnoNumber: '7', Address: 'A', PostalCode: '10000', City: 'Zagreb', LegalForm: 'Udruga', LegalFormKey: null, LoadedAt: null };
        for (const look of [l, { ...l, LegalFormKey: 'doo' as const }, null]) {
            const { sports, otherName, ...f } = emptyCrForm(look);
            assert.equal(f.role, null);
            assert.deepEqual(sports, [], 'no sport preselected');
            assert.equal(otherName, '');
            assert.deepEqual({ ...f, role: 'president' }, oldEmptyForm(look), 'everything else as the old form');
        }
        const f = { ...emptyCrForm(l), founded: '1998', sports: [{ SportID: 7, Kind: 'racket' as const, NameHr: 'Tenis', NameEn: 'Tennis' }] };
        assert.equal(crStepReason('role', f), 'app:clubRequest.needRole');
        assert.equal(createBody('1', f), null, 'nothing is sent without a role');
        assert.deepEqual(createBody('1', { ...f, role: 'president' }), { ...oldSend('1', { ...f, role: 'president' }).body, Sports: [{ SportID: 7 }] });
    });
});

describe('one question per screen', () => {
    it('the steps: the data, the four tax questions, the year, Koji sport? (task 69), the role, the president only when I am not, the note', () => {
        assert.deepEqual(crSteps(null), ['data', 'legalForm', 'vat', 'profit', 'books', 'founded', 'sports', 'role', 'note']);
        assert.deepEqual(crSteps('president'), ['data', 'legalForm', 'vat', 'profit', 'books', 'founded', 'sports', 'role', 'note']);
        for (const r of ['treasurer', 'secretary'] as const) assert.deepEqual(crSteps(r), ['data', 'legalForm', 'vat', 'profit', 'books', 'founded', 'sports', 'role', 'president', 'note']);
        assert.equal(nextCrStep(null, 'founded'), 'sports');
        assert.equal(nextCrStep(null, 'sports'), 'role');
        assert.equal(nextCrStep('treasurer', 'role'), 'president');
        assert.equal(nextCrStep('president', 'role'), 'note');
        assert.equal(nextCrStep('president', 'note'), null);
    });

    it('the live note under the tax questions is the old one (taxSwitches), for every profile', () => {
        for (const legalForm of LEGAL_FORMS) for (const inVat of [false, true]) for (const profitTax of [false, true]) for (const bookkeeping of BOOKKEEPING) {
            const sw = taxSwitches({ LegalForm: legalForm, InVat: inVat ? 1 : 0, ProfitTaxPayer: profitTax ? 1 : 0, Bookkeeping: bookkeeping });
            assert.deepEqual(switchNote({ legalForm, inVat, profitTax, bookkeeping }), [
                sw.plainCase ? 'app:clubRequest.switch.plain' : 'app:clubRequest.switch.notPlain',
                sw.offersBooks ? 'app:clubRequest.switch.books' : 'app:clubRequest.switch.noBooks',
            ]);
        }
    });
});

describe('Koji sport? (task 69): chosen rows, Ostalo\'s typed name, the live line', () => {
    const tennis = SPORTS[1]; const other = SPORTS[3]; const football = SPORTS[0];
    it('a tap chooses a sport and a second tap takes it back, in the order tapped, at most 10', () => {
        let f = emptyCrForm(null);
        f = toggleSport(f, tennis);
        f = toggleSport(f, football);
        assert.deepEqual(f.sports.map((x) => x.SportID), [7, 1]);
        assert.ok(sportChosen(f, 7) && !sportChosen(f, 12));
        f = toggleSport(f, tennis);
        assert.deepEqual(f.sports.map((x) => x.SportID), [1]);
        let many = emptyCrForm(null);
        for (let id = 100; id < 115; id++) many = toggleSport(many, { ...football, SportID: id });
        assert.equal(many.sports.length, MAX_SPORTS);
    });
    it('Ostalo opens its typed name: two characters at the least; nothing chosen says so', () => {
        let f = emptyCrForm(null);
        assert.equal(crStepReason('sports', f), 'app:clubRequest.needSport');
        f = toggleSport(f, other);
        assert.ok(otherChosen(f));
        assert.equal(crStepReason('sports', f), 'app:clubRequest.needOtherName');
        assert.equal(crStepReason('sports', { ...f, otherName: ' Š ' }), 'app:clubRequest.needOtherName');
        assert.equal(crStepReason('sports', { ...f, otherName: 'Šah' }), null);
    });
    it('the live line: "Tenis: tereni i rezervacije, privatni sati, rang-lista i turniri"; a team sport its matches (task 79); another the basic line; in the reader\'s language', () => {
        const f = { ...toggleSport(toggleSport(toggleSport(emptyCrForm(null), tennis), football), other), otherName: 'Šah' };
        assert.deepEqual(sportsLines(f, 'hr'), [
            { name: 'Tenis', groups: ['courts', 'lessons', 'competition'] }, { name: 'Nogomet', groups: ['matches'] }, { name: 'Šah', groups: [] },
        ]);
        for (const k of offeredBy(['team'])) assert.ok(FEATURE_GROUP[k], k);
        assert.deepEqual(sportsLines(f, 'en').map((x) => x.name), ['Tennis', 'Football', 'Šah']);
        for (const k of offeredBy(['racket'])) assert.ok(FEATURE_GROUP[k], k);
        for (const lang of ['HR', 'EN'] as const) {
            for (const key of [...Object.values(FEATURE_GROUP_KEY), 'app:clubRequest.sportsQuestion', 'app:clubRequest.sportsHint', 'app:clubRequest.sportLine',
                'app:clubRequest.sportBasic', 'app:clubRequest.otherName', 'app:clubRequest.needSport', 'app:clubRequest.needOtherName', 'app:clubRequest.sportsLoadFailed']) {
                const v = lookup(locale(lang), key.replace(/^app:/, ''));
                assert.ok(typeof v === 'string' && v.trim() !== '', `${lang} ${key}`);
            }
        }
        assert.equal(lookup(locale('HR'), 'clubRequest.featureGroup.courts'), 'tereni i rezervacije');
        assert.equal(lookup(locale('HR'), 'clubRequest.featureGroup.lessons'), 'privatni sati');
        assert.equal(lookup(locale('HR'), 'clubRequest.featureGroup.competition'), 'rang-lista i turniri');
        assert.equal(lookup(locale('HR'), 'clubRequest.featureGroup.matches'), 'utakmice, sastavi i rezultati');
    });
    it('THE TWIN: the library\'s CLUB_FEATURES and clubFeatures() are the API\'s clubRules.ts, for every mix of kinds and switches', () => {
        assert.deepEqual(CLUB_FEATURES.map((f) => ({ ...f, kinds: [...f.kinds] })), apiRules.CLUB_FEATURES.map((f) => ({ ...f, kinds: [...f.kinds] })));
        assert.deepEqual([...SPORT_KINDS], [...apiRules.SPORT_KINDS]);
        const keys = CLUB_FEATURES.map((f) => f.key);
        for (let mask = 0; mask < 1 << SPORT_KINDS.length; mask++) {
            const kinds = SPORT_KINDS.filter((_, i) => mask & (1 << i));
            for (let off = 0; off < 1 << keys.length; off += 7) {
                const offKeys = keys.filter((_, i) => off & (1 << i));
                assert.deepEqual(clubFeatures({ kinds, off: offKeys }), apiRules.clubFeatures({ kinds, off: offKeys }), `${kinds.join('+')} off ${offKeys.join(',')}`);
            }
        }
    });
});

describe('Moji zahtjevi (A 262): the status in words with its colour, the hints, the waiting note', () => {
    it('refused bad (it was red), approved good, the rest no colour; the old hints', () => {
        assert.equal(crTone('refused'), 'bad');
        assert.equal(crTone('approved'), 'good');
        assert.equal(crTone('open'), null);
        assert.equal(crTone('withdrawn'), null);
        assert.equal(crStatusHint('open'), 'app:clubRequest.statusHint.open');
        assert.equal(crStatusHint('approved'), 'app:clubRequest.statusHint.approved');
        assert.equal(crStatusHint('refused'), null);
        assert.equal(crWaiting(null), false);
        assert.equal(crWaiting([{ Status: 'approved' }, { Status: 'open' }]), true);
        assert.deepEqual(crWhatIs([{ Status: 'open' }]), ['app:clubRequest.lead', 'app:clubRequest.waitingNote']);
        assert.deepEqual(crWhatIs([]), ['app:clubRequest.lead']);
    });
});

describe('the sources: the screen, its testIDs, its words', () => {
    const screen = code('screens/ClubRequestScreen/index.tsx');

    it('one call sends the body createBody made; no other form of it', () => {
        assert.equal((screen.match(/svc\.create\(/g) ?? []).length, 1);
        assert.match(screen, /const body = createBody\(cleanOib, form\);[^]*const r = await svc\.create\(body\);/);
        assert.doesNotMatch(screen, /TouchableOpacity|appAlert|fontSize|height:/);
        assert.match(screen, /setForm\(emptyCrForm\(r\.data\)\);/);
    });

    it('the cr-* testIDs e2eTask07ui drives, the old ones on what does the same', () => {
        for (const id of ['club-request-screen', 'cr-oib', 'cr-find', 'cr-error', 'cr-sent', 'cr-form', 'cr-found', 'cr-switches', 'cr-send', 'cr-requests-error', 'cr-requests-none',
            'cr-step-sports', 'cr-sports-line', 'cr-sports-failed']) {
            assert.ok(screen.includes(`'${id}'`) || screen.includes(`"${id}"`), id);
        }
        for (const id of ['cr-request-${String(q.RequestID)}', 'cr-status-${String(q.RequestID)}', 'cr-open-clubs-${String(q.RequestID)}', 'cr-role-${r}', 'cr-books-${b}',
            'cr-form-${f}', 'cr-next-${s}', 'cr-row-${k}', 'cr-field-done-${k}', 'cr-${k}', 'cr-${key}-no', 'cr-${key}-yes', 'cr-sport-${sp.Code}']) {
            assert.ok(screen.includes(`\`${id}\``), id);
        }
        // Ostalo's typed name is the form's field `otherName` (testID cr-otherName), opened only while Ostalo is chosen.
        assert.match(screen, /\{otherChosen\(form\) \? field\('otherName', /);
        const script = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask07ui.sh'), 'utf8');
        for (const id of ['cr-next-data', 'cr-row-shortName', 'cr-next-books', 'cr-next-founded', 'cr-sport-tenis', 'cr-next-sports', 'cr-role-president', 'cr-status-$RQ']) assert.ok(script.includes(id), id);
    });

    it('every new word in HR and EN', () => {
        for (const k of ['clubRequest.mineFailed', 'clubRequest.dataQuestion', 'clubRequest.correct', 'clubRequest.foundedRequired', 'clubRequest.needRole',
            'clubRequest.presidentQuestion']) {
            for (const lang of ['HR', 'EN'] as const) {
                const v = lookup(locale(lang), k);
                assert.ok(typeof v === 'string' && v.trim() !== '', `${lang} ${k}`);
            }
        }
    });
});
