import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { ConsentPurpose } from '@library/legal/consentPurposes';
import { isValidOib } from '@library/services/clubRequestsService';
import {
    MAX_SIGNUP_CONTACTS, SIGNUP_CONTACT_RELATIONS, groupsForBirth, type ConsentText, type SignupContactRelation, type SignupGroup, type SignupQuestion,
    type SignupRelation, type SignupRequestInput,
} from '@library/services/signupService';
import { parseBirthDate } from '../birthDate';
import {
    EMPTY_SIGNUP_DRAFT, SIGNUP_DRAFT_VERSION, SIGNUP_WHAT_IS, birthOf, childrenToPick, choiceAnswer, contactBlank, contactProblem, firstProblem,
    fromSummary, groupChoices, groupLabel, groupsHintKey, liveStack, mayAddContact, migrateSignupDrafts, optionalHintKey, pickedChild, signNoteKey,
    signupBody, signupSteps, stackAfter, stackBack, stepNumber, stepProblem, stepTestKey, summaryRows, whoPatch, withContact, withoutContact,
    type MineChild, type SignupContext, type SignupDraft, type SignupDraftContact,
} from '../signupSteps';

/**
 * Task 61 (docs/LAYOUT-ONE-HAND.md §2 "Upis u klub", Appendix A.22 items 214–223): the sign-up form one question per screen, as
 * utils/signupSteps.ts works it out, held against THE OLD SCREEN (screens/SignupScreen before task 61: its `problem()` and its
 * `send()`'s body, copied below). **THE BODY SENT IS THE OLD ONE** for the same answers (3 000 random forms), and each old check
 * is said on the step it belongs to; which steps show for "Moje dijete" / "Ja", a picked or a typed child, the groups by the
 * birth year, the club's questions one per step, the consents; the step path in the draft (version 3: an older draft keeps its
 * answers); the summary's rows. And the sources: the screen draws the blocks, sends once through `signupBody`, keeps the
 * `signup-*` testIDs the UI scripts drive, and reads my requests only signed in, as the old card.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const raw = (rel: string) => readFileSync(join(root, rel), 'utf8');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
/** A `t` that says which key and which values: what the screens show is the key's text with them. */
const tr = (key: string, p?: Record<string, unknown>) => (p ? `${key}|${JSON.stringify(p)}` : key);

let seed = 6100;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const coin = (p = 0.5) => rnd() < p;
const goodOib = (): string => {
    let f = ''; for (let i = 0; i < 10; i++) f += String(Math.floor(rnd() * 10));
    let a = 10; for (const c of f) { a = (a + Number(c)) % 10; if (a === 0) a = 10; a = (a * 2) % 11; }
    return f + String((11 - a) % 10);
};

// ── the club's form ─────────────────────────────────────────────────────────────────────────────────────────────────────
const G9: SignupGroup = { GroupID: 9, Name: 'U9', Sport: 'Nogomet', BornFrom: '2017-01-01', BornTo: '2018-12-31' };
const G11: SignupGroup = { GroupID: 11, Name: 'U11', Sport: 'Nogomet', BornFrom: '2015-01-01', BornTo: '2016-12-31' };
const GS: SignupGroup = { GroupID: 30, Name: 'Seniori', Sport: 'Nogomet', BornFrom: null, BornTo: '2008-12-31' };
const Q_CHOICE: SignupQuestion = { QuestionID: 4, Kind: 'choice', Label: 'Veličina dresa', Options: ['S', 'M', 'L'], Required: 1 };
const Q_TEXT: SignupQuestion = { QuestionID: 5, Kind: 'text', Label: 'Prethodni klub', Options: [], Required: 0 };
const Q_YESNO: SignupQuestion = { QuestionID: 6, Kind: 'yesno', Label: 'Pliva?', Options: [], Required: 1 };
const text = (Purpose: ConsentText['Purpose'], Required: 0 | 1): ConsentText => ({ Purpose, Version: '2026-11-11', Title: `T ${Purpose}`, Body: ['…'], Required });
const CONSENTS: ConsentText[] = [text('notice', 1), text('rules', 1), text('photos_internal', 0), text('social_media', 0)];
const FORM = { questions: [Q_CHOICE, Q_TEXT, Q_YESNO], groups: [G9, G11, GS], consents: CONSENTS };
const LUKA: MineChild = { PersonID: 70, Name: 'Luka', Surname: 'Horvat', BirthDate: '2015-06-01T00:00:00.000Z' };
const ANA: MineChild = { PersonID: 71, Name: 'Ana', Surname: 'Horvat', BirthDate: '2017-02-03' };
const ctxOf = (mine: readonly MineChild[] = [], form: SignupContext['form'] = FORM): SignupContext => ({ form, mine });
const draftOf = (patch: Partial<SignupDraft> = {}): SignupDraft => ({ ...EMPTY_SIGNUP_DRAFT, ...patch });

// ── the old screen's rules, copied (screens/SignupScreen before task 61) ──────────────────────────────────────────────────
const OLD_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OLD_PHONE_RE = /^\+?[0-9 ()/-]{6,20}$/;
interface OldDraft extends Omit<SignupDraft, 'who' | 'contacts' | 'stack'> { who: 'child' | 'self'; contacts: Array<Omit<SignupDraftContact, 'relation'> & { relation: SignupContactRelation }> }
const oldPicked = (d: OldDraft, mine: readonly MineChild[]) => (d.who === 'child' && d.personID > 0 ? mine.find((c) => c.PersonID === d.personID) ?? null : null);
const oldProblem = (d: OldDraft, mine: readonly MineChild[], form: typeof FORM): string | null => {
    const picked = oldPicked(d, mine);
    const birth = picked ? (picked.BirthDate ?? '').slice(0, 10) : parseBirthDate(d.birthDate);
    if (d.who === 'child' && !picked) {
        if (!d.name.trim()) return tr('app:signup.errName');
        if (!birth) return tr('app:signup.errBirth');
        if (!d.relation) return tr('app:signup.errRelation');
    }
    if (d.who === 'self') {
        if (!d.name.trim()) return tr('app:signup.errName');
        if (!birth) return tr('app:signup.errBirth');
    }
    if (d.oib.trim() && !isValidOib(d.oib.replace(/[\s.\-/]/g, ''))) return tr('app:signup.errOib');
    if (d.phone.trim() && !OLD_PHONE_RE.test(d.phone.trim())) return tr('app:signup.errPhone');
    for (const c of d.contacts) {
        if (!c.name.trim()) return tr('app:signup.errContactName');
        if (c.email.trim() && !OLD_EMAIL_RE.test(c.email.trim())) return tr('app:signup.errContactEmail');
        if (c.phone.trim() && !OLD_PHONE_RE.test(c.phone.trim())) return tr('app:signup.errPhone');
    }
    for (const q of form.questions) {
        if (Number(q.Required) === 1 && !(d.answers[String(q.QuestionID)] ?? '').trim()) return tr('app:signup.errRequired', { question: q.Label });
    }
    if (!d.notice || !d.rules) return tr('app:signup.errConsents');
    return null;
};
const oldBody = (d: OldDraft, mine: readonly MineChild[], form: typeof FORM, lang: string): SignupRequestInput => {
    const picked = oldPicked(d, mine);
    const birth = picked ? (picked.BirthDate ?? '').slice(0, 10) : parseBirthDate(d.birthDate);
    const optional = form.consents.filter((c) => c.Required === 0);
    const purposes: Partial<Record<ConsentPurpose, 0 | 1>> = {};
    for (const c of optional) purposes[c.Purpose as ConsentPurpose] = d.purposes[c.Purpose] ? 1 : 0;
    return {
        Who: d.who,
        ...(picked ? { PersonID: picked.PersonID } : {
            Name: d.name.trim(), Surname: d.surname.trim(), BirthDate: birth ?? undefined,
            ...(d.who === 'child' && d.relation ? { Relation: d.relation } : {}),
        }),
        Sex: d.sex, Oib: d.oib.trim() || undefined, Address: d.address.trim(), PostalCode: d.postalCode.trim(), City: d.city.trim(),
        GroupID: d.groupID || undefined, Phone: d.phone.trim() || undefined,
        Contacts: d.who === 'child' ? d.contacts.map((c) => ({ Name: c.name.trim(), Relation: c.relation, Email: c.email.trim() || undefined, Phone: c.phone.trim() || undefined })) : [],
        Answers: form.questions.map((q) => ({ QuestionID: q.QuestionID, Value: (d.answers[String(q.QuestionID)] ?? '').trim() })).filter((a) => a.Value !== ''),
        Consents: { Notice: d.notice ? 1 : 0, Rules: d.rules ? 1 : 0, Purposes: purposes },
        Note: d.note.trim() || undefined, AppName: 'naterenu', Locale: lang,
    };
};

/** A random form the old screen could hold (every relation chosen: the old one preselected it), each optional purpose answered. */
const or = <T>(good: readonly T[], bad: readonly T[]): T => (coin(0.85) ? pick(good) : pick(bad));
const randomOld = (): OldDraft => ({
    who: pick(['child', 'child', 'self']),
    personID: pick([0, 0, 70, 71, 99]),
    relation: or<SignupRelation | ''>(['mother', 'father', 'legal_guardian'], ['']),
    name: or(['Luka', ' Ema '], ['', ' ']), surname: pick(['', 'Horvat', ' Babić ']),
    birthDate: or(['5.5.2016.', '05.05.2016', '2016-05-05', '3.4.2018.', '1.1.1990.'], ['', '31.2.2016.', 'jučer']),
    sex: pick<'' | 'm' | 'f'>(['', 'm', 'f']),
    oib: or(['', '', ' '], ['12345678901', '1234', 'abc']) || (coin(0.3) ? goodOib() : ''),
    address: pick(['', 'Ulica 1', ' Trg 2 ']), postalCode: pick(['', '10000', ' 42000 ']), city: pick(['', 'Zagreb', ' Varaždin ']),
    groupID: pick([0, 0, 9, 11, 30]),
    phone: or(['', '+385 91 234 5678', '091/234-567'], ['12', 'abc']),
    contacts: Array.from({ length: pick([0, 0, 1, 2, 3]) }, () => ({
        name: or(['Ivo Horvat', ' Ana '], ['', ' ']), relation: pick(SIGNUP_CONTACT_RELATIONS),
        email: or(['', 'ivo@example.com', ' a@b.hr '], ['ivo@']), phone: or(['', '091 234 567', '+385 98 1234'], ['x']),
    })),
    answers: Object.fromEntries([Q_CHOICE, Q_TEXT, Q_YESNO].filter((q) => coin(q.Required ? 0.93 : 0.5)).map((q) => [String(q.QuestionID),
        q.Kind === 'choice' ? or(['S', 'M', 'L'], ['']) : q.Kind === 'yesno' ? or(['yes', 'no'], ['']) : pick(['', ' ', 'NK Stari'])])),
    notice: coin(0.92), rules: coin(0.92),
    purposes: { photos_internal: coin(), social_media: coin() },
    note: pick(['', ' ', 'Hvala!']),
});
const asNew = (d: OldDraft): SignupDraft => ({ ...d, stack: [] });

describe('the body sent is the old one, and each old check is said on its step', () => {
    it('3 000 random forms: sendable exactly when the old form was, with THE SAME BODY; the old first problem on its step', () => {
        let sent = 0;
        for (let n = 0; n < 3000; n++) {
            const d = randomOld();
            const mine = pick([[], [LUKA], [LUKA, ANA]]);
            const ctx = ctxOf(mine);
            // "Ja" with contacts left from "Moje dijete": the old screen checked them though it showed none and sent none (its refusal
            // named a field not on screen); the steps do not walk them for "Ja" (Fixed).
            const was = oldProblem(d.who === 'self' ? { ...d, contacts: [] } : d, mine, FORM);
            const now = firstProblem(asNew(d), ctx);
            const body = signupBody(asNew(d), ctx, 'hr');
            if (was === null) {
                assert.equal(now, null, JSON.stringify(d));
                assert.deepEqual(body, oldBody(d, mine, FORM, 'hr'));
                sent++;
            } else {
                assert.notEqual(now, null, `${was} ${JSON.stringify(d)}`);
                assert.equal(body, null);
                // The old first problem is said, word for word, on one of the steps the form walks.
                const said = signupSteps(asNew(d), ctx).map((s) => stepProblem(s, asNew(d), ctx)).filter(Boolean).map((p) => tr(p!.key, p!.params));
                assert.ok(said.includes(was), `${was} not on a step: ${said.join(' / ')}`);
            }
        }
        assert.ok(sent > 300, `only ${sent} sendable`);
    });

    it('one problem alone: the same words as the old button said, on the step it belongs to', () => {
        const ok = (): OldDraft => ({
            ...randomOld(), who: 'child', personID: 0, relation: 'mother', name: 'Luka', birthDate: '5.5.2016.', oib: '', phone: '', contacts: [],
            answers: { 4: 'M', 6: 'yes' }, notice: true, rules: true,
        });
        const cases: Array<[Partial<OldDraft>, string, string]> = [
            [{ name: ' ' }, 'name', 'app:signup.errName'],
            [{ birthDate: '31.2.2016.' }, 'birth', 'app:signup.errBirth'],
            [{ relation: '' }, 'relation', 'app:signup.errRelation'],
            [{ oib: '12345678901' }, 'oib', 'app:signup.errOib'],
            [{ phone: '12' }, 'phone', 'app:signup.errPhone'],
            [{ contacts: [{ name: '', relation: 'father', email: '', phone: '' }] }, 'contacts', 'app:signup.errContactName'],
            [{ contacts: [{ name: 'Ivo', relation: 'father', email: 'ivo@', phone: '' }] }, 'contacts', 'app:signup.errContactEmail'],
            [{ contacts: [{ name: 'Ivo', relation: 'father', email: '', phone: 'x' }] }, 'contacts', 'app:signup.errPhone'],
            [{ answers: { 6: 'yes' } }, 'q:4', tr('app:signup.errRequired', { question: 'Veličina dresa' })],
            [{ answers: { 4: 'S', 6: ' ' } }, 'q:6', tr('app:signup.errRequired', { question: 'Pliva?' })],
            [{ notice: false }, 'notice', 'app:signup.errConsents'],
            [{ rules: false }, 'rules', 'app:signup.errConsents'],
        ];
        for (const [patch, step, words] of cases) {
            const d = { ...ok(), ...patch } as OldDraft;
            assert.equal(oldProblem(d, [], FORM), words, step);
            const p = firstProblem(asNew(d), ctxOf());
            assert.equal(p?.step, step, JSON.stringify(patch));
            assert.equal(tr(p!.problem.key, p!.problem.params), words);
        }
        // "Ja": the name and the date are asked, no relation, no contacts.
        const self = { ...ok(), who: 'self', relation: '', name: '', contacts: [{ name: '', relation: 'father', email: '', phone: '' }] } as OldDraft;
        assert.equal(firstProblem(asNew(self), ctxOf())?.step, 'name');
        assert.equal(stepProblem('contacts', asNew(self), ctxOf()), null);
    });

    it('what is new: who is chosen first, a new contact\'s relation is chosen (it was "tata"), each optional purpose is answered', () => {
        assert.deepEqual(stepProblem('who', draftOf(), ctxOf()), { key: 'app:signup.errWho' });
        assert.equal(signupBody(draftOf(), ctxOf(), 'hr'), null);
        assert.deepEqual(contactProblem({ name: 'Ivo', relation: '', email: '', phone: '' }), { key: 'app:signup.errContactRelation' });
        const d = draftOf({ who: 'self', name: 'Ana', birthDate: '1.1.1990.', notice: true, rules: true, answers: { 4: 'M', 6: 'no' }, purposes: { photos_internal: false } });
        assert.deepEqual(firstProblem(d, ctxOf()), { step: 'purpose:social_media', problem: { key: 'app:signup.errPurpose' } });
        // Answered "Ne pristajem": sent as a "no", as a switch left off was.
        const body = signupBody({ ...d, purposes: { photos_internal: false, social_media: true } }, ctxOf(), 'en');
        assert.deepEqual(body?.Consents, { Notice: 1, Rules: 1, Purposes: { photos_internal: 0, social_media: 1 } });
        assert.equal(body?.Locale, 'en');
        assert.equal(body?.AppName, 'naterenu');
    });
});

describe('which steps show', () => {
    const base = { notice: true, rules: true } as const;
    it('nothing past Tko se upisuje? until it is answered', () => {
        assert.deepEqual(signupSteps(draftOf(), ctxOf([LUKA])), ['who']);
    });
    it('"Moje dijete", typed, signed out: the child\'s data, the relation, the contacts, the questions one per step, the consents', () => {
        assert.deepEqual(signupSteps(draftOf({ ...base, who: 'child' }), ctxOf()), [
            'who', 'name', 'birth', 'sex', 'oib', 'address', 'relation', 'group', 'phone', 'contacts', 'q:4', 'q:5', 'q:6',
            'notice', 'rules', 'purpose:photos_internal', 'purpose:social_media', 'note', 'summary',
        ]);
    });
    it('my full-level children: Koje dijete? first; a picked child has no name, date or relation to type (they come from Moja djeca)', () => {
        const typed = signupSteps(draftOf({ who: 'child' }), ctxOf([LUKA]));
        assert.deepEqual(typed.slice(0, 4), ['who', 'child', 'name', 'birth']);
        assert.ok(typed.includes('relation'));
        const picked = signupSteps(draftOf({ who: 'child', personID: 70 }), ctxOf([LUKA]));
        assert.deepEqual(picked.slice(0, 6), ['who', 'child', 'sex', 'oib', 'address', 'group']);
        assert.ok(!picked.includes('name') && !picked.includes('birth') && !picked.includes('relation'));
        assert.ok(picked.includes('contacts'));
    });
    it('"Ja": the name and the date, no child, no relation, no contacts (as before)', () => {
        const s = signupSteps(draftOf({ who: 'self', personID: 70 }), ctxOf([LUKA]));
        assert.deepEqual(s.slice(0, 3), ['who', 'name', 'birth']);
        for (const x of ['child', 'relation', 'contacts']) assert.ok(!s.includes(x), x);
        assert.deepEqual(whoPatch('self'), { who: 'self', personID: 0 });
        assert.deepEqual(whoPatch('child'), { who: 'child' });
    });
    it('the children to pick are my FULL-LEVEL ones, signed in only (a helper picks none)', () => {
        const kids = [{ ...LUKA, Level: 'full' }, { ...ANA, Level: 'helper' }];
        assert.deepEqual(childrenToPick(true, kids).map((c) => c.PersonID), [70]);
        assert.deepEqual(childrenToPick(false, kids), []);
        // A picked child that is not mine (another account): typed.
        assert.equal(pickedChild({ who: 'child', personID: 71 }, [LUKA]), null);
        assert.equal(pickedChild({ who: 'self', personID: 70 }, [LUKA]), null);
    });
    it('the groups by the birth year: the API\'s own filter, the old chip\'s label and hint', () => {
        const ctx = ctxOf([LUKA]);
        assert.deepEqual(groupChoices(draftOf({ who: 'child', birthDate: '5.5.2016.' }), ctx).map((g) => g.GroupID), [11]);
        assert.deepEqual(groupChoices(draftOf({ who: 'child', birthDate: '3.4.2018.' }), ctx).map((g) => g.GroupID), [9]);
        assert.deepEqual(groupChoices(draftOf({ who: 'child', personID: 70 }), ctx).map((g) => g.GroupID), [11]);
        assert.deepEqual(groupChoices(draftOf({ who: 'self', birthDate: '1.1.1990.' }), ctx).map((g) => g.GroupID), [30]);
        assert.deepEqual(groupChoices(draftOf({ who: 'child' }), ctx).map((g) => g.GroupID), [9, 11, 30]);
        for (const b of ['', '5.5.2016.', '2018-04-03', '1.1.1990.']) {
            const d = draftOf({ who: 'child', birthDate: b });
            assert.deepEqual(groupChoices(d, ctx), groupsForBirth(FORM.groups, parseBirthDate(b)));
        }
        assert.equal(groupsHintKey(draftOf({ who: 'child' }), ctx), 'app:signup.groupsNoBirth');
        assert.equal(groupsHintKey(draftOf({ who: 'child', birthDate: '5.5.2016.' }), ctx), 'app:signup.groupsFiltered');
        assert.equal(groupsHintKey(draftOf({ who: 'child', birthDate: '5.5.2016.' }), ctxOf([], { ...FORM, groups: [G11] })), 'app:signup.groupsAll');
        assert.equal(groupLabel(G11), 'U11 (2015.–2016.)');
        assert.equal(groupLabel({ Name: 'Mix', BornFrom: null, BornTo: null }), 'Mix');
        assert.equal(birthOf(draftOf({ who: 'child', personID: 70 }), [LUKA]), '2015-06-01');
    });
    it('a club with no questions and no optional purpose: straight from the contact to the notice, the rules and the note', () => {
        const s = signupSteps(draftOf({ who: 'child' }), ctxOf([], { questions: [], groups: [], consents: CONSENTS.slice(0, 2) }));
        assert.deepEqual(s.slice(s.indexOf('contacts')), ['contacts', 'notice', 'rules', 'note', 'summary']);
    });
});

describe('the walk and the draft\'s step path', () => {
    const ctx = ctxOf();
    const d = draftOf({ who: 'child' });
    const steps = signupSteps(d, ctx);
    it('a Choice or Dalje goes to the next step; one opened from the summary goes back there; Natrag one step at a time', () => {
        assert.deepEqual(stackAfter([], steps), ['name']);
        assert.deepEqual(stackAfter(['name', 'birth'], steps), ['name', 'birth', 'sex']);
        const atSummary = steps.slice(1);
        assert.equal(atSummary[atSummary.length - 1], 'summary');
        assert.deepEqual(stackAfter(atSummary, steps), atSummary, 'the summary has no next');
        assert.ok(fromSummary([...atSummary, 'oib']));
        assert.ok(!fromSummary(atSummary));
        assert.deepEqual(stackAfter([...atSummary, 'oib'], steps), atSummary);
        assert.deepEqual(stackBack(['name', 'birth']), ['name']);
        assert.equal(stackBack([]), 'close');
        assert.deepEqual(stepNumber('birth', steps), { i: 3, n: steps.length - 1 });
        assert.equal(stepNumber('summary', steps), null);
        assert.equal(stepTestKey('q:12'), 'q-12');
        assert.equal(stepTestKey('purpose:social_media'), 'purpose-social_media');
    });
    it('the stored path is shown only as far as these answers have it (a picked child, another account, a gone contact)', () => {
        const stored = ['child', 'name', 'birth', 'sex', 'relation', 'contacts', 'contact:1', 'summary'];
        assert.deepEqual(liveStack(stored, draftOf({ who: 'child', personID: 70 }), ctxOf([LUKA])), ['child', 'sex', 'contacts', 'summary']);
        assert.deepEqual(liveStack(stored, draftOf({ who: 'child', contacts: [{ ...withContact({ contacts: [] })[0] }, { name: 'X', relation: 'other', email: '', phone: '' }] }), ctx),
            ['name', 'birth', 'sex', 'relation', 'contacts', 'contact:1', 'summary']);
        assert.deepEqual(liveStack(undefined, d, ctx), []);
        assert.deepEqual(liveStack(['who', 'summary', 'who'], d, ctx), ['who', 'summary', 'who']);
    });
    it('contacts: at most three, a new one with nothing chosen, removed by its page, a blank one goes when its page is left', () => {
        let c: SignupDraftContact[] = [];
        for (let i = 0; i < 5; i++) c = withContact({ contacts: c });
        assert.equal(c.length, MAX_SIGNUP_CONTACTS);
        assert.ok(!mayAddContact({ contacts: c }));
        assert.deepEqual(c[0], { name: '', relation: '', email: '', phone: '' });
        assert.ok(contactBlank(c[0]));
        assert.ok(!contactBlank({ ...c[0], relation: 'mother' }));
        assert.equal(withoutContact({ contacts: [{ ...c[0], name: 'A' }, { ...c[0], name: 'B' }] }, 0)[0].name, 'B');
    });
    it('a question\'s choice tapped again is taken back (the old chip)', () => {
        assert.equal(choiceAnswer('M', 'M'), '');
        assert.equal(choiceAnswer('S', 'M'), 'M');
    });
    it('version 3 keeps a version-2 draft\'s answers and starts it at the first step; older drafts are dropped', () => {
        assert.equal(SIGNUP_DRAFT_VERSION, 3);
        const v2 = { name: 'Luka', who: 'child', birthDate: '5.5.2016.', contacts: [{ name: 'Ivo', relation: 'father', email: '', phone: '' }], purposes: { social_media: true } };
        const m = migrateSignupDrafts({ drafts: { 'nk-primjer': v2 } }, 2);
        assert.deepEqual(m.drafts['nk-primjer'], { ...EMPTY_SIGNUP_DRAFT, ...v2, stack: [] });
        assert.deepEqual(migrateSignupDrafts({ drafts: { x: { name: 'A' } } }, 1), { drafts: {} });
        assert.deepEqual(migrateSignupDrafts(null, 2), { drafts: {} });
        assert.deepEqual(migrateSignupDrafts({ drafts: { x: null } }, 2), { drafts: {} });
        assert.deepEqual(EMPTY_SIGNUP_DRAFT.stack, []);
        assert.equal(EMPTY_SIGNUP_DRAFT.who, '');
    });
});

describe('the summary', () => {
    it('a row per step walked, in its order, each with its answer in words or its problem', () => {
        const d = draftOf({
            who: 'child', name: 'Luka', surname: 'Horvatić', birthDate: '5.5.2016.', relation: 'mother', groupID: 11, phone: '091 234 567',
            contacts: [{ name: 'Ivo', relation: 'father', email: '', phone: '' }], answers: { 4: 'M', 6: 'no' }, notice: true, rules: false,
            purposes: { photos_internal: true },
        });
        const rows = summaryRows(d, ctxOf(), tr);
        assert.deepEqual(rows.map((r) => r.step), signupSteps(d, ctxOf()).filter((s) => s !== 'summary'));
        const row = (s: string) => rows.find((r) => r.step === s)!;
        assert.equal(row('who').line, 'app:signup.whoChild');
        assert.equal(row('name').line, 'Luka Horvatić');
        assert.equal(row('relation').line, 'app:relation.mother');
        assert.equal(row('group').line, 'U11 (2015.–2016.)');
        assert.equal(row('sex').line, 'app:signup.sexNone');
        assert.equal(row('oib').line, 'app:member.notSet');
        assert.equal(row('contacts').line, 'Ivo · app:relation.father');
        assert.equal(row('q:6').line, 'app:signup.no');
        assert.equal(row('q:6').title, 'Pliva?');
        assert.equal(row('notice').line, 'app:consents.answerConfirm');
        assert.equal(row('rules').problem, 'app:signup.errConsents');
        assert.equal(row('purpose:photos_internal').line, 'app:consents.answerYes');
        assert.equal(row('purpose:social_media').problem, 'app:signup.errPurpose');
        assert.deepEqual([...new Set(rows.map((r) => r.section))], ['who', 'questions', 'consents', 'note']);
        const child = summaryRows(draftOf({ who: 'child', personID: 70 }), ctxOf([LUKA]), tr)[1];
        assert.equal(child.step, 'child');
        assert.match(child.line, /^app:signup\.pickedLine\|\{"name":"Luka Horvat","date":"[^"]*2015[^"]*"\}$/);
        assert.equal(summaryRows(draftOf({ who: 'child' }), ctxOf([LUKA]), tr)[1].line, 'app:signup.otherChild');
        assert.equal(signNoteKey({ who: 'self' }), 'app:signup.signNoteSelf');
        assert.equal(signNoteKey({ who: 'child' }), 'app:signup.signNote');
        assert.equal(optionalHintKey({ who: 'self' }), 'app:signup.optionalHintSelf');
        assert.deepEqual(SIGNUP_WHAT_IS, ['app:signup.lead']);
    });
});

describe('the sources: the screen, the store, App, the scripts', () => {
    const screen = code('screens/SignupScreen/index.tsx');
    const store = code('stores/useSignupDraftStore.ts');
    it('the blocks only: no TouchableOpacity, no Switch, no ticks, no appAlert, no literal size, no hard-coded colour', () => {
        assert.doesNotMatch(screen, /TouchableOpacity|\bSwitch\b|appAlert|fontSize|[^A-Za-z]height:|['"]#[0-9a-fA-F]{3,6}['"]|placeholderTextColor="/);
        assert.doesNotMatch(code('screens/SignupScreen/styles.ts'), /[^A-Za-z]height:|['"]#[0-9a-fA-F]{3,6}['"]/);
        assert.match(screen, /<SwipeBackWrapper parent=\{firstLevel\} onBack=\{back\}>/);
        // The consents' answers are the page's bottom (under the thumb, after the text to read): Potvrđujem, Ne pristajem · Pristajem.
        assert.match(screen, /<BottomButton label=\{t\('consents\.answerConfirm'\)\} onPress=\{\(\) => goOn\(\{ notice: true \}\)\} testID="signup-notice" \/>/);
        assert.match(screen, /<BottomButton label=\{t\('consents\.answerConfirm'\)\} onPress=\{\(\) => goOn\(\{ rules: true \}\)\} testID="signup-rules" \/>/);
        assert.match(screen, /<BottomButton label=\{t\('consents\.answerYes'\)\} onPress=\{\(\) => answer\(true\)\} testID=\{`signup-purpose-\$\{p\}-yes`\}\s*beside=\{\{ label: t\('consents\.answerNo'\), look: 'secondary', onPress: \(\) => answer\(false\), testID: `signup-purpose-\$\{p\}-no` \}\} \/>/);
    });
    it('sends ONCE, the old body through signupBody, only signed in (else the sign-in opens over the form); the draft goes once sent', () => {
        assert.equal((screen.match(/svc\.send\(/g) ?? []).length, 1);
        assert.match(screen, /const body = signupBody\(draft, ctx, lang\);/);
        assert.match(screen, /if \(!signedIn\) \{ onNeedAccount\(\); return; \}/);
        assert.match(screen, /useSignupDraftStore\.getState\(\)\.clearDraft\(slug\);/);
        // The step path lives in the draft, never in the component.
        assert.match(screen, /set\(\{ \.\.\.patch, stack: stackAfter\(/);
        assert.doesNotMatch(screen, /useState<SignupStep/);
        // My requests are read only signed in, as the old card was drawn only then.
        assert.match(screen, /useMySignupRequests\(sent, signedIn\)/);
        assert.match(code('components/MySignupRequests/index.tsx'), /useEffect\(\(\) => \{ if \(enabled\) void load\(\); else/);
        assert.doesNotMatch(code('components/MySignupRequests/index.tsx'), /export function MySignupRequests\b/);
    });
    it('the store: version 3, migrating through migrateSignupDrafts; a sign-out still wipes it', () => {
        assert.match(store, /version: SIGNUP_DRAFT_VERSION,/);
        assert.match(store, /migrate: \(persisted, version\) => migrateSignupDrafts\(persisted, version\)/);
        assert.match(code('utils/clearAllAppData.ts'), /useSignupDraftStore\.getState\(\)\.clear\(\)/);
    });
    it('App: the form gets Što je ovo? and the help as props; it stays the one public screen with whatIs', () => {
        const app = code('App.tsx');
        assert.match(app, /<SignupScreen[\s\S]{0,300}?onNeedAccount=\{\(\) => requireAccount\(\)\}[\s\S]{0,200}?onOpenWhatIs=\{screenProps\.onOpenWhatIs\}\s*onOpenHelp=\{onOpenHelp\}/);
        assert.match(code('stores/useAppNavigationStore.ts'), /new Set\(\['signup', 'whatIs'\]\)/);
    });
    it('the signup-* testIDs the UI scripts drive are on the screen, and the scripts walk the steps', () => {
        for (const id of ['signup-screen', 'signup-club', 'signup-intro', 'signup-signedout', 'signup-loading', 'signup-closed', 'signup-failed', 'signup-retry',
            'signup-who-child', 'signup-who-self', 'signup-children', 'signup-child-other', 'signup-picked', 'signup-groups', 'signup-groups-hint', 'signup-group-0',
            'signup-contacts', 'signup-contact-add', 'signup-draft', 'signup-text-notice', 'signup-text-rules', 'signup-rules-file', 'signup-notice', 'signup-rules',
            'signup-summary', 'signup-send', 'signup-error', 'signup-sent', 'signup-requests', 'signup-another', 'signup-done', 'signup-what-is']) {
            assert.ok(screen.includes(`"${id}"`) || screen.includes(`'${id}'`), id);
        }
        for (const id of ['signup-step-${stepTestKey(s)}', 'signup-next-${stepTestKey(s)}', 'signup-sum-${stepTestKey(r.step)}', 'signup-q-${String(q.QuestionID)}',
            'signup-purpose-${p}-yes', 'signup-purpose-${p}-no', 'signup-text-${p}', 'signup-group-${String(g.GroupID)}', 'signup-child-${String(c.PersonID)}',
            'signup-rel-${r}', 'signup-sex-${id}', 'signup-${k}', 'signup-contact-${k}-${String(i)}', 'signup-contact-rel-${String(i)}-${r}',
            'signup-contact-remove-${String(i)}', 'signup-contact-${String(i)}', 'signup-request-${r.RequestID}']) {
            assert.ok(screen.includes(`\`${id}\``), id);
        }
        const e11 = raw('../../../api/bin/e2eTask11ui.sh');
        const e06 = raw('../../../api/bin/e2eTask06.sh');
        for (const s of [e11, e06]) {
            assert.match(s, /signup-next-/);
            assert.doesNotMatch(s, /sw signup-purpose-|signup-text-[a-z_]+-body|\$\(w signup-error\)/);
        }
        assert.match(e11, /c signup-purpose-photos_internal-yes/);
        assert.match(e11, /c signup-request-\$R1/);
    });
    it('every new word in HR and EN', () => {
        for (const k of ['errWho', 'errContactRelation', 'errPurpose', 'nameTitle', 'pickedLine', 'sexNone', 'street', 'contactsQuestion', 'contactsOther',
            'contactsNone', 'contactQuestion', 'contactRelation', 'notConfirmed', 'check', 'another']) {
            for (const set of [HR, EN]) assert.ok(typeof lookup(set, `signup.${k}`) === 'string' && (lookup(set, `signup.${k}`) as string).trim() !== '', k);
        }
        // The switches went: the hint says choose, not switch on.
        for (const set of [HR, EN]) assert.doesNotMatch(String(lookup(set, 'signup.optionalHint')), /Uključite|Switch on/);
        assert.equal(lookup(HR, 'signup.contactName'), undefined, 'the old contact label went with its field');
    });
});
