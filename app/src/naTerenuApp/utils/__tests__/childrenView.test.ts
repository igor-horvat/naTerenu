import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
    defaultLevel, GUARDIAN_RELATIONS, MAX_ADULTS_PER_CHILD, OWN_ACCOUNT_MIN_AGE, RELATIONS,
    type ChildAdult, type ChildInvite, type GuardianLevel, type MyChild, type ReceivedInvite, type Relation,
} from '@library/services/personsService';
import type { ChildClub } from '@library/services/homeService';
import { parseBirthDate } from '../birthDate';
import {
    ADD_CHILD_STEPS, INVITE_STEPS, addChildBody, addChildReason, adultActions, adultAsk, adultsRow, cameOf, childParts, childRow, clubTile, consentsValue,
    emptyChild, emptyInvite, feesValue, guardianRowsShown, inviteBody, inviteChildren, inviteReason, nextStep, ownLine, ownState, pendingRow, personOrderOf,
    pickRelation, receivedPage, receivedTile, toggleChild, type AddChildDraft, type InviteDraft, type Words,
} from '../childrenView';

/**
 * Task 59 (docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova", §6 24 and 25, Appendix A.23 items 224–233): Moja djeca
 * as utils/childrenView.ts works it out, held against THE OLD SCREEN (screens/ChildrenScreen before task 59, its rules copied
 * below): who gets which part (a guardian, a helper), each adult's actions and the words they ask with, the own account's state,
 * and **WHAT THE TWO FORMS SEND = THE OLD BODIES** (random drafts) -- only "mama" and "tata" are no longer preselected. And the
 * sources: one question per screen, the asking pages, the testIDs e2eTask05 and e2eTask25ui drive.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const tr = trOf(HR);
const w: Words = { relation: (r) => `rel:${r}`, level: (l) => `lvl:${l}`, day: (d) => (d ? `day:${d.slice(0, 10)}` : '') };

let seed = 59;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ── the old screen's rules, copied (screens/ChildrenScreen before task 59) ─────────────────────────────────────────────
const oldSaveChild = (name: string, surname: string, birth: string, iAm: Relation) => {
    const day = parseBirthDate(birth);
    if (!name.trim()) return { error: 'children.errName' };
    if (!day) return { error: 'children.errBirth' };
    return { body: { Name: name.trim(), Surname: surname.trim() || undefined, BirthDate: day, Relation: iAm as 'mother' | 'father' | 'legal_guardian' } };
};
const oldSendInvite = (email: string, inviteName: string, relation: Relation, level: GuardianLevel, forChildren: number[]) => {
    const mail = email.trim().toLowerCase();
    if (!EMAIL.test(mail)) return { error: 'children.errEmail' };
    if (forChildren.length === 0) return { error: 'children.errNoChild' };
    return { body: { Kind: 'guardian', Email: mail, Name: inviteName.trim() || undefined, Relation: relation, Level: level, ChildIDs: forChildren } };
};
/** The old child page's parts, by my level and the adults. */
const oldParts = (myLevel: GuardianLevel, adults: number) => {
    const guardian = myLevel === 'full';
    const full = adults >= MAX_ADULTS_PER_CHILD;
    return { helperNote: !guardian, inviteButton: guardian && !full, fullText: guardian && full, pending: guardian, own: guardian };
};
/** The old adult row's links. */
const oldLinks = (a: { IsMe: number; Level: GuardianLevel }, guardian: boolean): string[] => {
    const me = Number(a.IsMe) === 1;
    const out: string[] = [];
    if (guardian && !me && a.Level === 'helper') out.push('makeGuardian', 'remove');
    if (me) out.push('removeMe');
    return out;
};
const oldOwn = (hasAccount: boolean, age: number | null, ownInvite: boolean): string => (hasAccount ? 'has'
    : age !== null && age !== undefined && age >= OWN_ACCOUNT_MIN_AGE ? (ownInvite ? 'pending' : 'may') : 'under16');

const names = ['', ' ', 'Filip', ' Ema ', 'Ana-Marija'];
const births = ['', '1.2.2015', '04.03.2015.', '2015-03-04', '31.2.2015', 'x', '1.1.1899', '29.2.2016'];
const emails = ['', 'a@b', 'tata@example.com', ' Baka@Example.COM ', 'no-at.example.com', 'x@y.hr'];

describe('Dodaj dijete: one question per screen, THE OLD BODY', () => {
    it('three steps: Ime i prezime → Datum rođenja → Ja sam; nothing preselected (it was "mama")', () => {
        assert.deepEqual([...ADD_CHILD_STEPS], ['name', 'birth', 'iAm']);
        assert.equal(emptyChild().iAm, null);
        assert.equal(addChildReason('iAm', emptyChild(), parseBirthDate), 'app:children.errIAm');
        assert.equal(nextStep(ADD_CHILD_STEPS, 'name'), 'birth');
        assert.equal(nextStep(ADD_CHILD_STEPS, 'iAm'), null);
    });
    it('2 000 random drafts: each step stops where the old button stopped, and the body is the old one', () => {
        for (let i = 0; i < 2000; i++) {
            const d: AddChildDraft = { name: pick(names), surname: pick(names), birth: pick(births), iAm: pick(GUARDIAN_RELATIONS) };
            const old = oldSaveChild(d.name, d.surname, d.birth, d.iAm!);
            const stop = addChildReason('name', d, parseBirthDate) ?? addChildReason('birth', d, parseBirthDate) ?? addChildReason('iAm', d, parseBirthDate);
            if ('error' in old) {
                assert.equal(stop, `app:${old.error}`, JSON.stringify(d));
                assert.equal(addChildBody(d, parseBirthDate), null);
            } else {
                assert.equal(stop, null, JSON.stringify(d));
                assert.deepEqual(addChildBody(d, parseBirthDate), old.body);
            }
        }
    });
});

describe('Dodaj odraslu osobu: one question per screen, THE OLD BODY', () => {
    it('five steps; no relation preselected (it was "tata"); the level follows the relation; this child preselected, as before', () => {
        assert.deepEqual([...INVITE_STEPS], ['email', 'name', 'relation', 'level', 'children']);
        const d = emptyInvite(7);
        assert.equal(d.relation, null);
        assert.deepEqual(d.forChildren, [7]);
        assert.equal(inviteReason('relation', d), 'app:children.errRelation');
        for (const r of RELATIONS) assert.equal(pickRelation(d, r).level, defaultLevel(r));
        assert.deepEqual(toggleChild(toggleChild(d, 9), 7).forChildren, [9]);
        assert.deepEqual(inviteChildren([{ Level: 'full', id: 1 }, { Level: 'helper', id: 2 }]).map((c) => c.id), [1]);
    });
    it('2 000 random drafts: the steps stop where the old button stopped, and the body is the old one', () => {
        for (let i = 0; i < 2000; i++) {
            const relation = pick(RELATIONS);
            let d: InviteDraft = pickRelation({ ...emptyInvite(rnd() < 0.8 ? 5 : null), email: pick(emails), name: pick(names) }, relation);
            if (rnd() < 0.3) d = { ...d, level: pick(['full', 'helper'] as const) };
            if (rnd() < 0.3) d = toggleChild(d, 8);
            const old = oldSendInvite(d.email, d.name, relation, d.level, d.forChildren);
            const stop = INVITE_STEPS.map((s) => inviteReason(s, d)).find((x) => x) ?? null;
            if ('error' in old) {
                assert.equal(stop, `app:${old.error}`);
                assert.equal(inviteBody(d), null);
            } else {
                assert.equal(stop, null);
                assert.deepEqual(inviteBody(d), old.body);
            }
        }
    });
});

describe('the child: who gets which part, exactly as before', () => {
    it('a guardian and a helper, at every number of adults', () => {
        for (const level of ['full', 'helper'] as const) {
            for (let n = 0; n <= 7; n++) {
                const o = oldParts(level, n);
                const p = childParts(level, n);
                assert.equal(p.helperNote, o.helperNote);
                assert.equal(p.invite, o.inviteButton);
                assert.equal(p.full, o.fullText);
                assert.equal(p.guardian, o.pending);
                assert.equal(p.guardian, o.own);
            }
        }
    });
    it('each adult\'s actions: the old links, on their page', () => {
        for (const myLevel of ['full', 'helper'] as const) {
            for (const IsMe of [0, 1]) {
                for (const Level of ['full', 'helper'] as const) {
                    assert.deepEqual(adultActions({ IsMe, Level }, myLevel), oldLinks({ IsMe, Level }, myLevel === 'full'), `${myLevel} ${IsMe} ${Level}`);
                }
            }
        }
    });
    it('each asks with TODAY\'S ALERT\'S WORDS (the last guardian\'s sentence too)', () => {
        const a = { Name: 'Ana', Surname: 'Horvat', Level: 'helper' as GuardianLevel };
        assert.deepEqual(adultAsk('makeGuardian', a, 2, tr), {
            title: 'Promijeniti razinu?', body: HR.children.makeGuardianBody.replace('{{name}}', 'Ana Horvat'), action: 'Postavi kao roditelja / skrbnika', danger: false,
        });
        assert.deepEqual(adultAsk('remove', a, 2, tr), { title: 'Ukloniti osobu?', body: 'Ana Horvat više neće vidjeti ovo dijete.', action: 'Ukloni', danger: true });
        assert.equal(adultAsk('removeMe', { ...a, Level: 'full' }, 1, tr).body, HR.children.removeMeLastBody);
        assert.equal(adultAsk('removeMe', { ...a, Level: 'full' }, 2, tr).body, HR.children.removeMeBody);
        assert.equal(adultAsk('removeMe', a, 1, tr).body, HR.children.removeMeBody);
    });
    it('the own account: has, the invitation waits, may (from 16), under 16 -- the old sentences', () => {
        for (const has of [false, true]) {
            for (const age of [null, 12, 15, 16, 17, 30]) {
                for (const inv of [false, true]) {
                    const s = ownState(has, age, inv ? [{ Kind: 'own_account' }] : [{ Kind: 'guardian' }]);
                    assert.equal(s, oldOwn(has, age, inv));
                }
            }
        }
        assert.equal(ownLine('under16', 'Ema', tr), HR.children.ownUnder16.replace('{{n}}', '16'));
        assert.equal(ownLine('may', 'Filip', tr), HR.children.ownMay.replace('{{name}}', 'Filip'));
    });
    it('the words of the rows: the child, the adults (names only), a pending invitation, a received one', () => {
        const c = { Name: 'Luka', Surname: 'Horvat', Relation: 'mother', Level: 'helper', Age: 9, BirthDate: '2015-03-04' } as unknown as MyChild;
        assert.deepEqual(childRow(c, tr, w), { title: 'Luka Horvat', line: 'vi ste rel:mother · lvl:helper · 9 g. · day:2015-03-04' });
        const adults = [{ Name: 'Ana', Surname: 'Horvat', IsMe: 1 }, { Name: 'Ivo', Surname: null, IsMe: 0 }] as unknown as ChildAdult[];
        assert.deepEqual(adultsRow(adults, tr), { value: '2', line: 'Ana Horvat (vi), Ivo' });
        assert.deepEqual(adultsRow(null, tr), { value: null, line: null });
        const inv = { Email: 'baka@x.hr', Name: null, Kind: 'guardian', Relation: 'grandmother', Level: 'helper', ExpiresAt: '2026-12-20 10:00:00' } as unknown as ChildInvite;
        assert.deepEqual(pendingRow(inv, tr, w), { title: 'baka@x.hr', line: 'rel:grandmother · lvl:helper · vrijedi do day:2026-12-20' });
        assert.match(pendingRow({ ...inv, Kind: 'own_account' }, tr, w).line, /^vlastiti račun djeteta · /);
        const r = { InviterName: 'Marija', Children: 'Ema, Luka', Kind: 'guardian', Relation: 'father', Level: 'full' } as unknown as ReceivedInvite;
        assert.deepEqual(receivedTile(r, tr, w), { label: 'Poziv', value: 'Marija', context: 'Ema, Luka · Kao: rel:father (lvl:full)' });
        assert.deepEqual(receivedPage(r, tr, w), { answer: 'Marija vas poziva uz dijete: Ema, Luka', as: 'Kao: rel:father (lvl:full)', hint: HR.children.levelFullHint });
        assert.equal(receivedPage({ ...r, Kind: 'own_account', Level: null }, tr, w).hint, null);
    });
});

describe('the club\'s page: the rows for whom they showed, their values in words', () => {
    it('a helper\'s overview has no fees, medical or consents (the API sends null): their rows are a guardian\'s', () => {
        assert.equal(guardianRowsShown('helper'), false);
        assert.equal(guardianRowsShown('full'), true);
    });
    it('the values: the attendance, the fee, the consents, the tile; the child in its own colour', () => {
        const pct = (p: number | null) => (p === null ? '—' : `${p} %`);
        assert.equal(cameOf({ Present: 6, Late: 1, Absent: 1, Percent: 88 }, tr, pct), '7 od 8 · 88 %');
        assert.equal(cameOf(null, tr, pct), null);
        const money = (c: number) => `${(c / 100).toFixed(2)} €`;
        assert.deepEqual(feesValue(null, tr, money), { value: HR.childOverview.noFees, tone: null });
        assert.deepEqual(feesValue({ OpenCount: 0, OpenCents: 0 } as unknown as ChildClub['fees'], tr, money), { value: HR.fees.settled, tone: 'good' });
        assert.equal(feesValue({ OpenCount: 1, OpenCents: 4500 } as unknown as ChildClub['fees'], tr, money).tone, 'warn');
        assert.deepEqual(consentsValue({ CanSign: 1, States: [], Missing: ['photos_internal'] }, tr), { value: 'Bez odgovora: 1', tone: 'bad' });
        assert.deepEqual(consentsValue(null, tr), { value: HR.childOverview.noConsents, tone: null });
        const tile = clubTile({ ClubName: 'NK Primjer', Groups: 'U11', events: [] }, tr, () => 'x');
        assert.deepEqual(tile, { label: 'NK Primjer', value: 'U11', context: HR.childOverview.noEvents });
        assert.deepEqual(personOrderOf({ PersonID: 1 }, [{ PersonID: 5 }, { PersonID: 9 }]), [1, 5, 9]);
    });
});

describe('the sources: Moja djeca\'s pages, the forms, the asking pages, the reads, the testIDs', () => {
    const screen = code('screens/ChildrenScreen/index.tsx');
    const overview = code('components/ChildOverview/index.tsx');
    it('the forms send their module\'s bodies; nothing asks through an alert; no chip, switch or old button', () => {
        assert.match(screen, /const body = addChildBody\(childDraft, parseBirthDate\);[^]*api\.childAdd\(body\)/);
        assert.match(screen, /const body = inviteBody\(inviteDraft\);[^]*api\.invite\(body\)/);
        assert.doesNotMatch(screen, /appAlert|TouchableOpacity|<Switch|HelpLink|kind: 'add', id: 'add'/);
        assert.doesNotMatch(overview, /TouchableOpacity|MedicalDot/);
    });
    it('Odbij asks on the page (it did not); Povuci, Ukloni, Ukloni mene and Postavi kao roditelja ask with today\'s words', () => {
        assert.match(screen, /question=\{t\('children\.refuseTitle'\)\} body=\{t\('children\.refuseBody'\)\}/);
        assert.match(screen, /question=\{t\('children\.revokeTitle'\)\} body=\{t\('children\.revokeBody'\)\}/);
        assert.match(screen, /const w = adultAsk\(action, a, guardians, t\);/);
        assert.match(screen, /onPress: \(\) => push\(\{ kind: 'refuse', inviteID \}\), testID: 'received-refuse'/);
        assert.equal((screen.match(/api\.inviteDecide\(/g) ?? []).length, 1);
    });
    it('the overview is read as before: when the child opens and whenever Početna\'s answer is read again, and after an answer', () => {
        assert.equal((overview.match(/svc\.child\(/g) ?? []).length, 1);
        assert.match(overview, /useEffect\(\(\) => \{ void load\(\); \}, \[load, homeRead\]\);/);
        assert.match(screen, /const overview = useChildOverview\(childID\);/);
        assert.match(screen, /onAnswered=\{\(\) => \{ void overview\.load\(\); \}\}/);
        assert.doesNotMatch(overview, /setInterval|useOnTopAgain|realtime/);
        // The child's own colour (it was always the first): the order Početna and Raspored colour by.
        assert.match(overview, /return personColor\(personID, personOrderOf\(me, children\)\);/);
    });
    it('the testIDs the scripts drive stay on what does the same', () => {
        for (const id of ['children-screen', 'children-add', 'children-notice', 'children-error', 'received-invite', 'received-accept', 'received-refuse',
            'child-page', 'child-my-link', 'helper-note', 'child-adults', 'child-pending', 'child-invite', 'child-own', 'child-own-under16', 'child-own-invite',
            'own-form', 'own-email', 'own-send', 'child-form', 'child-name', 'child-surname', 'child-birth', 'child-save', 'invite-form', 'invite-email',
            'invite-name', 'invite-send', 'adult-remove-me']) {
            assert.ok(screen.includes(`'${id}'`) || screen.includes(`"${id}"`), id);
        }
        for (const id of ['adult-${i}', 'adult-make-guardian-${i}', 'adult-remove-${i}', 'invite-revoke-${i}', 'child-row-${c.PersonID}', 'chip-iam-${r}', 'chip-rel-${r}',
            'chip-level-${l}', 'chip-for-${c.PersonID}']) {
            assert.ok(screen.includes(`\`${id}\``), id);
        }
        for (const id of ['${testID}-${String(c.MemberID)}-open', '${id}-fees', '${id}-medical', '${id}-consents', '${testID}-helper', '${id}-att-month', '${id}-att-season']) {
            assert.ok(overview.includes(id), id);
        }
    });
    it('the new words exist in both languages', () => {
        for (const k of ['inviteTileLabel', 'inviteTileOwn', 'refuseTitle', 'refuseBody', 'errIAm', 'errRelation', 'stepOf', 'qName', 'qBirth', 'qIAm', 'qEmail',
            'qInviteName', 'qRelation', 'qLevel', 'qForChildren', 'optional']) {
            assert.equal(typeof HR.children[k], 'string', k);
            assert.equal(typeof EN.children[k], 'string', k);
        }
        assert.equal(typeof EN.childOverview.nextLine, 'string');
    });
});
