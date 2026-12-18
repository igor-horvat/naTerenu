import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { bornLabel } from '@library/services/membersService';
import { groupFitsBirth, type ClubSignupRequest, type ClubSignupRequestRow, type SignupGroup } from '@library/services/signupService';
import {
    SIGNUPS_WHAT_IS, signupActions, signupAnswers, signupApproveReason, signupConsents, signupContacts, signupFacts, signupGroupChoice, signupGroupValue, signupListRow,
    signupQuestion, signupStatusWords, signupTextError, signupsEmpty, signupsScopeOptions, type SignupsFmt,
} from '../signupsView';

/**
 * Task 63 (docs/LAYOUT-ONE-HAND.md §2 "The board's records", Appendix A.31 items 292–295): Upisi as utils/signupsView.ts works it
 * out, held against THE OLD SCREEN (screens/KlubSignupsScreen before task 63, its words copied below): the scope's words, every word
 * of a request's card and of its page (born, OIB, the address, the group wanted, the message, the reason, the parents, the answers,
 * what was signed, the question), the groups' chips and their ⚠ now in words, the old checks before a decision; and the sources:
 * the same call, Odobrite upis ASKING ON THE PAGE with the old alert's words, Odbijte zahtjev under Više → its page with Odustani ·
 * Odbijte, the testIDs e2eTask11ui reads, AppContent's props.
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
const f: SignupsFmt = {
    birth: (v) => (v ? `${v.slice(8, 10)}. ${v.slice(5, 7)}. ${v.slice(0, 4)}.` : ''),
    day: (v) => (v ? `${Number(v.slice(8, 10))}. ${Number(v.slice(5, 7))}. ${v.slice(0, 4)}.` : ''),
    born: bornLabel,
};

// ── THE OLD SCREEN's words (2026-12-09, before task 63), as its keys read then ─────────────────────────────────────────────────
const OLD = {
    born: 'Datum rođenja: {{date}}', oib: 'OIB: {{oib}}', wanted: 'Željena grupa: {{group}}', note: 'Poruka: {{note}}', reason: 'Obrazloženje: {{reason}}',
    question: 'Pitanje kluba: {{question}}', answer: 'Odgovor: {{answer}}',
} as const;
const fillOld = (k: keyof typeof OLD, v: string) => OLD[k].replace(/\{\{\w+\}\}/, v);
const asLines = (facts: ReadonlyArray<readonly [string, string, ...unknown[]]>) => facts.map(([l, v]) => `${l}: ${v}`);

type Req = ClubSignupRequest['request'];
const request = (over: Partial<Req> = {}): Req => ({
    RequestID: 5, ClubID: 1, Who: 'child', Relation: 'father', Name: 'Filip', Surname: 'Babić', BirthDate: '2017-03-03', Sex: 'm', Oib: '12345678903',
    Address: 'Ilica 1', PostalCode: '10000', City: 'Zagreb', GroupID: 9, GroupName: 'U9', ByName: 'Tomo Babić', ByEmail: 'tomo@example.com', Phone: '+385 91 111',
    Contacts: [{ Name: 'Ana Babić', Relation: 'mother', Email: 'ana@example.com', Phone: '' }],
    Answers: [{ QuestionID: 1, Label: 'Veličina dresa', Kind: 'choice', Value: 'S' }, { QuestionID: 2, Label: 'Pliva', Kind: 'yesno', Value: 'yes' }],
    Consents: [{ Purpose: 'notice', Given: 1, Version: '1' }, { Purpose: 'photos_internal', Given: 0, Version: '1' }],
    Note: 'Hvala!', Status: 'open', Question: '', QuestionAt: null, QuestionByName: '', Answer: '', AnswerAt: null, DecidedByName: '', DecideReason: '', DecidedAt: null,
    MemberID: null, CreatedAt: '2026-12-09T08:00:00Z', KnownPerson: 0, SameOibMemberID: null, SameNameMembers: 0, ...over,
} as Req);

describe('Upisi: the list (A 292)', () => {
    it('Čekaju odluku (n) · Svi: the chips\' words (the count once the API sent it), two answers: a Segment', () => {
        assert.deepEqual(signupsScopeOptions(3, tr), [['open', 'Čekaju odluku (3)'], ['all', 'Svi']]);
        assert.deepEqual(signupsScopeOptions(null, tr), [['open', 'Čekaju odluku'], ['all', 'Svi']]);
        assert.equal(tr(signupsEmpty('open')), 'Nema zahtjeva koji čekaju odluku.');
        assert.equal(tr(signupsEmpty('all')), 'Još nema zahtjeva za upis.');
    });

    it('a request\'s row has every word of the old card, the status in words in its tone', () => {
        const row: ClubSignupRequestRow = {
            RequestID: 5, Who: 'child', Name: 'Filip', Surname: 'Babić', BirthDate: '2017-03-03', GroupID: null, GroupName: '', ByName: 'Tomo Babić', Status: 'open',
            HasOib: 1, HasQuestion: 1, HasAnswer: 0, CreatedAt: '2026-12-09T08:00:00Z', DecidedAt: null, DecidedByName: '', DecideReason: '', MemberID: null,
        };
        const v = signupListRow(row, tr, f);
        assert.equal(v.title, 'Filip Babić');
        assert.equal(v.line, '03. 03. 2017. · grupu odlučuje klub\nPoslao/la Tomo Babić, 9. 12. 2026.');
        assert.deepEqual([v.value, v.valueLine, v.tone], ['Čeka odgovor kluba', 'pitanje poslano', null]);
        assert.deepEqual(signupStatusWords({ Status: 'open', HasQuestion: 1, HasAnswer: 1 }, tr).valueLine, 'stigao odgovor');
        assert.deepEqual(signupStatusWords({ Status: 'approved', HasQuestion: 0, HasAnswer: 0 }, tr), { value: 'Odobren', valueLine: null, tone: 'good' });
        assert.deepEqual(signupStatusWords({ Status: 'refused', HasQuestion: 1, HasAnswer: 0 }, tr), { value: 'Odbijen', valueLine: null, tone: 'bad' });
    });
});

describe('Upisi: a request\'s page (A 293–295)', () => {
    it('Facts carry the old lines word for word: born, OIB, the address, the group wanted, the message, the reason', () => {
        const q = request({ DecideReason: 'Grupa U9 je popunjena.' });
        assert.deepEqual(asLines(signupFacts(q, tr, f)), [
            fillOld('born', '03. 03. 2017.'), fillOld('oib', '12345678903'), 'Adresa: Ilica 1, 10000 Zagreb', fillOld('wanted', 'U9'), fillOld('note', 'Hvala!'),
            fillOld('reason', 'Grupa U9 je popunjena.'),
        ]);
        const bare = request({ Oib: null, Address: '', City: '', PostalCode: '', GroupName: '', Note: '', BirthDate: null });
        assert.deepEqual(asLines(signupFacts(bare, tr, f)), [fillOld('born', '–'), fillOld('oib', '–'), fillOld('wanted', 'grupu odlučuje klub')]);
        assert.equal(signupFacts(q, tr, f)[1][3], 'klub-signup-oib');
    });

    it('the parents, the answers, what was signed and the question, as the old card\'s lines', () => {
        const q = request({ Question: 'Ima li alergija?', Answer: '' });
        assert.deepEqual(asLines(signupContacts(q, tr)), ['Tomo Babić: tata · tomo@example.com · +385 91 111', 'Ana Babić: mama · ana@example.com']);
        assert.deepEqual(asLines(signupContacts(request({ Who: 'self', Contacts: [] }), tr)), ['Tomo Babić: osobno · tomo@example.com · +385 91 111']);
        assert.deepEqual(asLines(signupAnswers(q, tr)), ['Veličina dresa: S', 'Pliva: da']);
        assert.deepEqual(asLines(signupConsents(q, tr)), [`${tr('app:consents.purpose.notice')}: da`, 'Fotografije unutar kluba: ne']);
        assert.deepEqual(asLines(signupQuestion(q, tr)), [fillOld('question', 'Ima li alergija?'), 'Odgovor: Roditelj još nije odgovorio.']);
        assert.deepEqual(asLines(signupQuestion(request({ Question: 'X?', Answer: 'Nema.' }), tr)), [fillOld('question', 'X?'), fillOld('answer', 'Nema.')]);
        assert.deepEqual(signupQuestion(request(), tr), []);
    });

    it('a group\'s choice: the old chip\'s label, and its ⚠ IN WORDS for another year of birth', () => {
        const g = (BornFrom: string | null, BornTo: string | null): SignupGroup => ({ GroupID: 9, Name: 'U9', Sport: 'nogomet', BornFrom, BornTo });
        for (const [grp, birth] of [[g('2017-01-01', '2017-12-31'), '2017-03-03'], [g('2015-01-01', '2016-12-31'), '2017-03-03'], [g(null, null), null]] as const) {
            const c = signupGroupChoice(grp, birth, tr, f);
            const oldLabel = `${grp.Name}${bornLabel(grp.BornFrom, grp.BornTo) ? ` (${bornLabel(grp.BornFrom, grp.BornTo)})` : ''}${groupFitsBirth(grp, birth) ? '' : ' ⚠'}`;
            assert.equal(c.label, oldLabel.replace(/ ⚠$/, ''));
            assert.equal(c.line !== null, oldLabel.endsWith(' ⚠'));
            if (c.line) assert.equal(c.line, '⚠ drugo godište');
        }
        const groups = [g('2015-01-01', '2016-12-31')];
        assert.deepEqual(signupGroupValue(groups, 9, '2017-03-03', tr), { value: 'U9', valueLine: '⚠ drugo godište', tone: 'warn' });
        assert.deepEqual(signupGroupValue(groups, 0, '2017-03-03', tr), { value: 'nije odabrana', valueLine: null, tone: null });
    });

    it('the old checks before a decision: a group for Odobrite (and on line); 3 characters for a question or a refusal', () => {
        assert.equal(signupApproveReason(0, false), 'app:klubSignups.errGroup');
        assert.equal(signupApproveReason(9, true), 'app:klubSignups.offline');
        assert.equal(signupApproveReason(9, false), null);
        assert.equal(signupTextError('refuse', ' ab '), 'app:klubSignups.errReason');
        assert.equal(signupTextError('question', ''), 'app:klubSignups.errQuestion');
        assert.equal(signupTextError('refuse', 'abc'), null);
        assert.match(tr('app:klubSignups.errReason'), /obrazloženje/i, 'e2eTask11ui reads it');
        assert.deepEqual(signupActions({ Status: 'open', MemberID: null }), { decide: true, openMember: false });
        assert.deepEqual(signupActions({ Status: 'approved', MemberID: 12 }), { decide: false, openMember: true });
        assert.deepEqual(signupActions({ Status: 'refused', MemberID: null }), { decide: false, openMember: false });
    });

    it('Što je ovo? holds the old footnote; the new texts are in both languages; the old "X: {{x}}" lines went', () => {
        assert.deepEqual([...SIGNUPS_WHAT_IS], ['app:klubSignups.footnote']);
        for (const k of ['fact.born', 'fact.oib', 'fact.address', 'fact.wanted', 'fact.note', 'fact.reason', 'fact.question', 'fact.answer', 'otherYear', 'groupNone', 'offline']) {
            assert.equal(typeof lookup(HR, `klubSignups.${k}`), 'string', `HR klubSignups.${k}`);
            assert.equal(typeof lookup(EN, `klubSignups.${k}`), 'string', `EN klubSignups.${k}`);
        }
        for (const k of Object.keys(OLD)) assert.equal(lookup(HR, `klubSignups.${k}`), undefined, k);
    });
});

describe('Upisi: the screen\'s source', () => {
    const src = code('screens/KlubSignupsScreen/index.tsx');

    it('the same reads (the list on opening, the scope and the bump; a request on opening and the bump) and THE SAME CALL', () => {
        assert.equal(src.match(/svc\.requestsList\(/g)?.length, 1);
        assert.equal(src.match(/svc\.requestGet\(/g)?.length, 1);
        assert.equal(src.match(/useEffect\(\(\) => \{ void load\(\); \}, \[load, bump\]\);/g)?.length, 2);
        assert.match(src, /svc\.decide\(requestID, action, \{ groupID: action === 'approve' \? groupID : undefined, text: action === 'approve' \? undefined : text\.trim\(\) \}\)/);
    });

    it('Odobrite upis asks on the page with the old alert\'s words; no appAlert', () => {
        assert.match(src, /<BottomButton label=\{t\('klubSignups\.approve'\)\}[^>]*onPress=\{\(\) => open\('approve'\)\} testID="klub-signup-approve" \/>/);
        assert.match(src, /question=\{t\('klubSignups\.approveTitle', \{ name: q \? fullName\(q\) : '', group: g\?\.Name \?\? '' \}\)\} body=\{t\('klubSignups\.approveBody'\)\}/);
        assert.match(src, /\{ label: t\('common\.cancel'\), look: 'secondary', onPress: back, testID: 'klub-signup-approve-no' \}/);
        assert.match(src, /\{ label: t\('klubSignups\.approve'\), busy, disabled: isOffline, onPress: \(\) => \{ void decide\('approve'\); \}, testID: 'klub-signup-approve-ok' \}/);
        assert.ok(!src.includes('appAlert'));
    });

    it('Više: Postavite pitanje and Odbijte zahtjev (danger) rows → their page with Odustani · Pošaljite pitanje / Odbijte', () => {
        assert.match(src, /<MoreGroup>\s*<Row title=\{t\('klubSignups\.ask'\)\} disabled=\{off\} onPress=\{\(\) => open\('question'\)\} testID="klub-signup-question" \/>\s*<Row title=\{t\('klubSignups\.refuse'\)\} danger disabled=\{off\} onPress=\{\(\) => open\('refuse'\)\} testID="klub-signup-refuse" \/>/);
        assert.match(src, /look=\{mode === 'refuse' \? 'danger' : 'primary'\}/);
        assert.match(src, /beside=\{\{ label: t\('common\.cancel'\), look: 'secondary', onPress: back, testID: 'klub-signup-text-cancel' \}\}/);
    });

    it('the testIDs e2eTask11ui reads are drawn; the blocks only', () => {
        const s11 = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask11ui.sh'), 'utf8');
        for (const id of ['klub-signups-screen', 'klub-signup-screen', 'klub-signup-decide', 'klub-signup-name', 'klub-signup-consents', 'klub-signup-refuse', 'klub-signup-text',
            'klub-signup-text-send', 'klub-signup-error', 'klub-signup-note', 'klub-signup-status']) {
            assert.ok(s11.includes(id), `script: ${id}`);
            assert.ok(src.includes(`"${id}"`), `screen: ${id}`);
        }
        assert.match(src, /testID=\{`klub-signup-\$\{String\(r\.RequestID\)\}`\}/);
        for (const gone of ['TouchableOpacity', 'ScrollView', 'chip', 'ChildrenScreen/styles', 'fontSize', 'linkColor']) assert.ok(!src.includes(gone), gone);
        assert.doesNotMatch(src, /(height|width|minHeight): *\d/);
    });

    it('AppContent hands both the list and a request Što je ovo? and the help', () => {
        const app = code('App.tsx');
        const cases = app.split(/case 'klubSignups?':/).slice(1, 3).map((c) => c.slice(0, c.indexOf('/>')));
        assert.equal(cases.length, 2);
        for (const c of cases) {
            assert.match(c, /<KlubSignupsScreen\s/);
            assert.match(c, /onOpenWhatIs=\{screenProps\.onOpenWhatIs\}\s+onOpenHelp=\{onOpenHelp\}\s*$/);
        }
        assert.match(cases[1], /requestID=\{s\.requestID\}/);
    });
});
