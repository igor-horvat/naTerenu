import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { CHAT_LIMITS, type Safeguarding, type SafeguardingKeptRow, type SafeguardingReportRow } from '@library/services/chatService';
import {
    safeguardingAnswer, safeguardingConcernRow, safeguardingHandleReason, safeguardingKeptReason, safeguardingKeptRow, safeguardingLists, safeguardingOpenRow,
    safeguardingReportRow, safeguardingStartLevels, safeguardingState,
} from '../safeguardingView';

/**
 * Task 63 (docs/LAYOUT-ONE-HAND.md §2 "The board's records", §4 the chat's rules, Appendix A.31 items 287–291): Zaštita djece as
 * utils/safeguardingView.ts works it out, held against THE OLD SCREEN (screens/KlubSafeguardingScreen before task 63, its words
 * copied below): which lists each person gets (THE KEPT COPIES THE CONTACT ONLY, the openings' log when it has a row), every word of
 * a report's, a concern's, a kept copy's and an opening's row, the info sentence, the API's minimums; and the sources: the reads
 * (on opening, the bump), Označi kao riješeno ASKING ON THE PAGE, the kept copy opened only by its button with the typed reason,
 * no spinner forever, the root testID, the testIDs e2eTask18ui reads.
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
const when = (v: string | null) => (v ? `${v.slice(8, 10)}.${v.slice(5, 7)}. ${v.slice(11, 16)}` : '');
const KINDS: Record<string, string> = { group: 'app:chat.kind.group', parents: 'app:chat.kind.parents' };

const report = (over: Partial<SafeguardingReportRow> = {}): SafeguardingReportRow => ({
    ReportID: 1, CreatedAt: '2026-11-12T13:05:00Z', Reason: 'inappropriate', Status: 'open', ByName: 'Toni Trener', MsgFromName: 'Marta Majka', MsgKind: 'text',
    MsgSentAt: '2026-11-12T12:00:00Z', MessageDeleted: 1, ConversationKind: 'group', ConversationTitle: 'U11', HandledByName: '', HandledAt: null, ...over,
});
const kept = (over: Partial<SafeguardingKeptRow> = {}): SafeguardingKeptRow => ({
    KeptID: 3, MessageID: 9, ConversationKind: 'group', ConversationTitle: '', FromName: 'Marta Majka', Kind: 'text', SentAt: '2026-11-12T12:00:00Z',
    DeletedAt: '2026-11-12T12:30:00Z', KeptUntil: '2027-02-10T12:30:00Z', Opens: 2, ...over,
});
const data = (contact: boolean, over: Partial<Safeguarding> = {}): Safeguarding => ({
    me: { IsContact: contact ? 1 : 0, IsPresident: contact ? 0 : 1, ContactName: 'Tanja Tajnica', ContactSet: 1 },
    reports: [report(), report({ ReportID: 2, Status: 'handled', MessageDeleted: 0 })],
    concerns: [{ ConcernID: 4, CreatedAt: '2026-11-13T08:00:00Z', ByName: 'Marta Majka', Status: 'open', HandledByName: '', HandledAt: null }],
    kept: [kept()], opens: [{ OpenID: 5, KeptID: 3, UserName: 'Tanja Tajnica', Reason: 'Provjera prijave trenera od danas', OpenedAt: '2026-11-13T09:00:00Z' }],
    ...over,
});

describe('Zaštita djece: who sees which list, and every word of a row (A 287–289)', () => {
    it('THE KEPT COPIES ARE THE CONTACT\'S ONLY; the openings\' log when it has a row; the reports and concerns always', () => {
        assert.deepEqual(safeguardingLists(data(true), tr).map((l) => l.list), ['reports', 'concerns', 'kept', 'opens']);
        assert.deepEqual(safeguardingLists(data(false), tr).map((l) => l.list), ['reports', 'concerns', 'opens']);
        assert.deepEqual(safeguardingLists(data(false, { opens: [] }), tr).map((l) => l.list), ['reports', 'concerns']);
        assert.deepEqual(safeguardingLists(data(true, { reports: [], concerns: [], kept: [], opens: [] }), tr).map((l) => [l.list, l.value, l.line]),
            [['reports', '0', 'Nema.'], ['concerns', '0', 'Nema.'], ['kept', '0', 'Nema.']]);
        const l = safeguardingLists(data(true), tr);
        assert.deepEqual(l.map((x) => x.title), ['Prijavljene poruke', 'Prijave zabrinutosti', 'Kopije obrisanih poruka (90 dana)', 'Zapis otvaranja kopija']);
        assert.deepEqual([l[0].value, l[0].line, l[0].tone], ['2', 'otvoreno: 1', 'warn']);
    });

    it('the answer: what is still open, with the old info card\'s sentence for the contact and the president', () => {
        assert.deepEqual(safeguardingAnswer(data(true), tr), {
            value: 'Otvoreno: 2', line: 'Vi ste osoba za zaštitu djece u klubu: vidite prijave, zabrinutosti i kopije obrisanih poruka.',
        });
        assert.deepEqual(safeguardingAnswer(data(false, { reports: [], concerns: [] }), tr), {
            value: 'Sve je riješeno', line: 'Kao predsjednik vidite prijave i zabrinutosti. Kopije obrisanih poruka otvara samo osoba za zaštitu djece (Tanja Tajnica).',
        });
        const nobody = data(false); nobody.me.ContactName = '';
        assert.match(safeguardingAnswer(nobody, tr).line, /\(nije određena\)/);
    });

    it('a report\'s row: the old title and detail\'s words (with "obrisana nakon prijave"), its state IN WORDS where 🔴 / ✓ stood alone', () => {
        const v = safeguardingReportRow(report(), tr, when, KINDS);
        // the old: `${🔴|✓} ${reason} · ${from}` and `${when} · ${title || kind}${deleted ? ' · obrisana nakon prijave' : ''}`
        assert.equal(v.title, `${tr('app:chat.reportReason.inappropriate')} · Marta Majka`);
        assert.equal(v.line, `${when('2026-11-12T13:05:00Z')} · U11 · obrisana nakon prijave`);
        assert.deepEqual([v.value, v.tone], ['Otvoreno', 'warn']);
        const h = safeguardingReportRow(report({ Status: 'handled', ConversationTitle: '', MessageDeleted: 0 }), tr, when, KINDS);
        assert.equal(h.line, `${when('2026-11-12T13:05:00Z')} · ${tr('app:chat.kind.group')}`);
        assert.deepEqual([h.value, h.tone], ['Riješeno', 'good']);
        assert.deepEqual(safeguardingState('open', trOf(EN)), { word: 'Open', tone: 'warn' });
    });

    it('a concern, a kept copy (NO TEXT on the list: rule 8) and an opening (its reason in full) as the old rows', () => {
        const c = safeguardingConcernRow(data(true).concerns[0], tr, when);
        assert.deepEqual(c, { title: 'Marta Majka', line: when('2026-11-13T08:00:00Z'), value: 'Otvoreno', tone: 'warn' });
        const k = safeguardingKeptRow(kept(), tr, when, KINDS);
        assert.equal(k.title, `🔐 Marta Majka · ${tr('app:chat.kind.group')}`);
        assert.equal(k.line, `Obrisana ${when('2026-11-12T12:30:00Z')} · čuva se do ${when('2027-02-10T12:30:00Z')} · otvarana: 2`);
        assert.deepEqual(Object.keys(kept()).filter((x) => /body|text/i.test(x)), [], 'the list\'s row type has no text to show');
        assert.deepEqual(safeguardingOpenRow(data(true).opens[0], when), { title: `Tanja Tajnica · ${when('2026-11-13T09:00:00Z')}`, line: 'Provjera prijave trenera od danas' });
    });
});

describe('Zaštita djece: the decisions (A 290–291)', () => {
    it('Označi kao riješeno is off below the API\'s 3 characters, and says so', () => {
        assert.equal(CHAT_LIMITS.handleMin, 3);
        assert.deepEqual(safeguardingHandleReason('  ab ', CHAT_LIMITS.handleMin), { off: true, reasonKey: 'app:safeguarding.needNote' });
        assert.deepEqual(safeguardingHandleReason('abc', CHAT_LIMITS.handleMin), { off: false, reasonKey: null });
        assert.equal(tr('app:safeguarding.needNote', { n: 3 }), 'Upišite što je učinjeno (barem 3 znaka).');
    });

    it('Otvori kopiju is off below the API\'s 10 characters, and says so (the hint says 10–500, the field takes 500)', () => {
        assert.equal(CHAT_LIMITS.keptReasonMin, 10);
        assert.equal(CHAT_LIMITS.keptReasonMax, 500);
        assert.equal(safeguardingKeptReason('123456789', 10).off, true);
        assert.equal(safeguardingKeptReason('1234567890', 10).off, false);
        assert.equal(tr('app:safeguarding.needReason', { n: 10 }), 'Upišite razlog (barem 10 znakova).');
    });

    it('opened from an alert: the list, then the report or the concern (Back walks up); else the page', () => {
        assert.deepEqual(safeguardingStartLevels(7), [{ kind: 'list', list: 'reports' }, { kind: 'report', id: 7 }]);
        assert.deepEqual(safeguardingStartLevels(undefined, 8), [{ kind: 'list', list: 'concerns' }, { kind: 'concern', id: 8 }]);
        assert.deepEqual(safeguardingStartLevels(), []);
    });

    it('the new texts are in both languages; "Natrag na popis" went with its 23 pt link', () => {
        for (const k of ['openCount', 'allHandled', 'openOf', 'state.open', 'state.handled', 'needNote', 'needReason', 'handleAsk', 'handleAskBody']) {
            assert.equal(typeof lookup(HR, `safeguarding.${k}`), 'string', `HR safeguarding.${k}`);
            assert.equal(typeof lookup(EN, `safeguarding.${k}`), 'string', `EN safeguarding.${k}`);
        }
        assert.equal(lookup(HR, 'safeguarding.backToList'), undefined);
    });
});

describe('Zaštita djece: the screen\'s source', () => {
    const src = code('screens/KlubSafeguardingScreen/index.tsx');

    it('the reads as before: the list on opening and on the bump; a report / concern when its page opens; the copy only by its button', () => {
        assert.equal(src.match(/chat\.safeguarding\(/g)?.length, 1);
        assert.match(src, /useEffect\(\(\) => \{ void load\(\); \}, \[load, bump\]\);/);
        assert.equal(src.match(/chat\.keptOpen\(/g)?.length, 1);
        assert.match(src, /const res = await chat\.keptOpen\(item\.id, reason\.trim\(\)\);/);
        assert.match(src, /onPress=\{\(\) => \{ void openKept\(\); \}\} testID="safeguarding-open"/);
    });

    it('Označi kao riješeno asks on the page (Ask, the old words beside it), and only its answer handles', () => {
        assert.match(src, /<BottomButton label=\{t\('safeguarding\.handle'\)\}[^>]*onPress=\{\(\) => push\(\{ kind: 'ask' \}\)\} testID="safeguarding-handle" \/>/);
        assert.match(src, /question=\{t\('safeguarding\.handleAsk'\)\} body=\{t\('safeguarding\.handleAskBody'\)\}/);
        assert.match(src, /\{ label: t\('safeguarding\.handle'\), busy, onPress: \(\) => \{ void handle\(\); \}, testID: 'safeguarding-handle-ok' \}/);
        assert.equal(src.match(/void handle\(\)/g)?.length, 1);
        assert.equal(tr('app:safeguarding.handleAsk'), 'Označiti kao riješeno?');
        assert.equal(tr('app:safeguarding.handleAskBody'), 'To se u aplikaciji ne može vratiti.');
    });

    it('no spinner forever: no club and a failed read are rows; the root testID; the blocks only', () => {
        assert.match(src, /\{!clubID \? <Row title=\{t\('klub\.noClub'\)\}/);
        assert.match(src, /\{clubID && !data && !error \? <ActivityIndicator/);
        assert.match(src, /testID="safeguarding-error"/);
        assert.match(src, /testID="klub-safeguarding-screen"/);
        for (const gone of ['TouchableOpacity', 'ScrollView', 'ListRow', 'MessagesScreen/styles', 'backToList', 'fontSize']) assert.ok(!src.includes(gone), gone);
        assert.doesNotMatch(src, /(height|width|minHeight): *\d/, 'a photo\'s side and a field\'s height come from the blocks\' sizes');
    });

    it('the testIDs e2eTask18ui reads: the lists\' rows, the items\' rows, the bodies, the reason and Otvori kopiju', () => {
        const s18 = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask18ui.sh'), 'utf8');
        for (const id of ['safeguarding-list-reports', 'safeguarding-list-kept', 'safeguarding-list-opens', 'safeguarding-opens-page', 'safeguarding-report-row-',
            'safeguarding-report-body', 'safeguarding-kept-row-', 'safeguarding-reason', 'safeguarding-open', 'safeguarding-kept-body']) {
            assert.ok(s18.includes(id), `script: ${id}`);
            const drawn = id.startsWith('safeguarding-list-') ? 'safeguarding-list-${l.list}' : id.endsWith('-page') ? 'safeguarding-${list}-page' : id;
            assert.ok(src.includes(drawn), `screen: ${id}`);
        }
    });
});
