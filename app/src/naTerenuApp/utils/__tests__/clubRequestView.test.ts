import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { BOOKKEEPING, LEGAL_FORMS, REQUEST_ROLES, taxSwitches, type ClubRole } from '@library/services/clubsService';
import type { RnoLookup } from '@library/services/clubRequestsService';
import {
    EMAIL_RE, createBody, crBlocked, crStatusHint, crStepReason, crSteps, crTone, crWaiting, crWhatIs, emptyCrForm, nextCrStep, switchNote, type CrForm,
} from '../clubRequestView';

/**
 * Task 60 (docs/LAYOUT-ONE-HAND.md §2 "Prijava kluba", Appendix A.27 items 257–262): Prijava kluba as utils/clubRequestView.ts works
 * it out, held against THE OLD SCREEN (screens/ClubRequestScreen before task 60, its rules copied below): **WHAT IS SENT = THE OLD
 * `create` BODY** and the old refusals, each now on its step, for random forms; the form from the lookup the old one but with NO
 * ROLE PRESELECTED; the live note the old `taxSwitches`. And the sources: one question per screen, the cr-* testIDs
 * e2eTask07ui drives, a failed requests' read said.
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
            const form: CrForm = { ...old };
            const was = oldSend('12345678903', old);
            const blocked = crBlocked(form);
            const body = createBody('12345678903', form);
            if ('error' in was) {
                assert.equal(blocked, was.error);
                assert.equal(body, null);
                // The refusal is on the step it belongs to: the step that says it, and no step before it.
                const steps = crSteps(form.role);
                const first = steps.find((s) => crStepReason(s, form));
                assert.equal(first ? crStepReason(first, form) : null, was.error);
                continue;
            }
            assert.equal(blocked, null);
            assert.deepEqual(body, was.body);
        }
    });

    it('the role: none until I choose one (Predsjednik was preselected); then the old body', () => {
        const l: RnoLookup = { Oib: '1', Found: 1, Name: 'Klub', RnoNumber: '7', Address: 'A', PostalCode: '10000', City: 'Zagreb', LegalForm: 'Udruga', LegalFormKey: null, LoadedAt: null };
        for (const look of [l, { ...l, LegalFormKey: 'doo' as const }, null]) {
            const f = emptyCrForm(look);
            assert.equal(f.role, null);
            assert.deepEqual({ ...f, role: 'president' }, oldEmptyForm(look), 'everything else as the old form');
        }
        const f = { ...emptyCrForm(l), founded: '1998' };
        assert.equal(crStepReason('role', f), 'app:clubRequest.needRole');
        assert.equal(createBody('1', f), null, 'nothing is sent without a role');
        assert.deepEqual(createBody('1', { ...f, role: 'president' }), oldSend('1', { ...f, role: 'president' }).body);
    });
});

describe('one question per screen', () => {
    it('the steps: the data, the four tax questions, the year, the role, the president only when I am not, the note', () => {
        assert.deepEqual(crSteps(null), ['data', 'legalForm', 'vat', 'profit', 'books', 'founded', 'role', 'note']);
        assert.deepEqual(crSteps('president'), ['data', 'legalForm', 'vat', 'profit', 'books', 'founded', 'role', 'note']);
        for (const r of ['treasurer', 'secretary'] as const) assert.deepEqual(crSteps(r), ['data', 'legalForm', 'vat', 'profit', 'books', 'founded', 'role', 'president', 'note']);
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
        for (const id of ['club-request-screen', 'cr-oib', 'cr-find', 'cr-error', 'cr-sent', 'cr-form', 'cr-found', 'cr-switches', 'cr-send', 'cr-requests-error', 'cr-requests-none']) {
            assert.ok(screen.includes(`'${id}'`) || screen.includes(`"${id}"`), id);
        }
        for (const id of ['cr-request-${String(q.RequestID)}', 'cr-status-${String(q.RequestID)}', 'cr-open-clubs-${String(q.RequestID)}', 'cr-role-${r}', 'cr-books-${b}',
            'cr-form-${f}', 'cr-next-${s}', 'cr-row-${k}', 'cr-field-done-${k}', 'cr-${k}', 'cr-${key}-no', 'cr-${key}-yes']) {
            assert.ok(screen.includes(`\`${id}\``), id);
        }
        const script = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask07ui.sh'), 'utf8');
        for (const id of ['cr-next-data', 'cr-row-shortName', 'cr-next-books', 'cr-next-founded', 'cr-role-president', 'cr-status-$RQ']) assert.ok(script.includes(id), id);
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
