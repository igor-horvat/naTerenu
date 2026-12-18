import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { ClubPollRow, PollDetail } from '@library/services/glasService';
import {
    anonSentenceShown, answerBody, answeredText, answerPart, clubPollRow, clubPollsAnswer, optionsKind, peopleRows, pickTitle, pickedLabels, pollHeadline,
    pollKinds, pollMore, pollResults, pollState, togglePick, youAsLine,
} from '../pollView';

/**
 * Task 57 (docs/LAYOUT-ONE-HAND.md §2 "Glas kluba", §6 16, 17 and 24, §7.1 found 2, Appendix A.19 items 183–190): Anketa and
 * Ankete as utils/pollView.ts works them out, each part held against THE OLD SCREENS' CODE (as it stood on 2026-12-08): which part
 * of the answer shows, a pick, the answered words, the results (hidden until the API says, the shares), who chose what for a
 * NAMED poll's manager only, Zatvorite anketu for a manager of an open poll, the rows' words. And the screens' sources: THE NOTICE
 * on every page that shows the poll, the answer sent ONCE through its own asking page with exactly `svc.answer(pollID, picked)`,
 * closing asking, the blocks (no TouchableOpacity, Switch or appAlert that asks), the testIDs `api/bin/e2eTask24ui.sh` drives.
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

type Poll = NonNullable<PollDetail['poll']>;
const poll = (over: Partial<Poll> = {}): Poll => ({
    PollID: 3, ClubID: 1, ClubName: 'NK Primjer', Question: 'Koji termin?', Scope: 'groups', ToParents: 1, ToPlayers: 0, ToCoaches: 0, ToBoard: 0,
    Multiple: 0, Anonymous: 0, ResultsWhen: 'answered', ClosesAt: '2026-12-14T17:00:00.000Z', ClosedAt: null, ClosedByName: '', IsClosed: 0,
    CreatedAt: '2026-12-07T17:05:00.000Z', AuthorName: 'Tina Jurić', AuthorRole: 'coach', RecipientCount: 14, Decisions: 0, ...over,
});
const detail = (over: { p?: Partial<Poll> | null; my?: Partial<PollDetail['my']> } & Partial<Omit<PollDetail, 'poll' | 'my'>> = {}): PollDetail => ({
    notice: { hr: 'Anketa: savjetodavno, nije odluka kluba', en: 'Poll: advisory, not a decision of the club' },
    poll: over.p === null ? null : poll(over.p ?? {}),
    targets: [],
    options: over.options ?? [
        { OptionID: 11, Sort: 1, Label: 'Ponedjeljak', Votes: null }, { OptionID: 12, Sort: 2, Label: 'Srijeda', Votes: null },
        { OptionID: 13, Sort: 3, Label: 'Subota', Votes: null },
    ],
    my: {
        IsRecipient: 1, IsManager: 0, AnsweredAt: null, CanAnswer: 1, AnswerCode: 0, ResultsVisible: 0, MyOptionIDs: '', Kinds: 'parent',
        Via: [{ MemberID: 5, PersonID: 8, Name: 'Luka', Relation: 'mother' }], ...over.my,
    },
    counts: over.counts ?? { Recipients: 14, Answered: 0 },
    people: over.people === undefined ? null : over.people,
});

// THE OLD CODE (screens/PollScreen/index.tsx, 2026-12-08), the parts that decided, copied as they were.
const oldToggle = (picked: number[], id: number, multiple: number): number[] => (multiple === 1 ? (picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]) : [id]);
const oldPart = (d: PollDetail): string => {
    if (d.my.IsRecipient !== 1) return 'none';
    if (d.my.AnsweredAt) return 'answered';
    return d.my.CanAnswer === 1 ? 'pick' : 'cannot';
};
const oldCloseShown = (d: PollDetail): boolean => d.my.IsManager === 1 && d.poll?.IsClosed !== 1;
const oldAnonShown = (d: PollDetail): boolean => !d.people && d.poll?.Anonymous === 1 && d.my.IsManager === 1;

// A small deterministic random source, so a failure is the same every run.
let seed = 57;
const rnd = (): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const coin = (): boolean => rnd() < 0.5;
const bit = (): number => (coin() ? 1 : 0);

describe('Anketa: what shows, for exactly whom the old card showed it (A 183–189)', () => {
    it('the question is the answer, its line the club, the author and the day; the kinds and the state in the old words', () => {
        const h = pollHeadline(poll(), tr);
        assert.equal(h.value, 'Koji termin?');
        assert.match(h.line, /^NK Primjer · Tina Jurić, trener · /);
        assert.equal(pollKinds(poll(), tr), 's imenom · jedan odgovor · rezultati nakon odgovora');
        assert.equal(pollKinds(poll({ Anonymous: 1, Multiple: 1, ResultsWhen: 'closed' }), tr), 'anonimno · više odgovora · rezultati nakon zatvaranja');
        assert.match(pollState(poll(), tr), /^otvorena do /);
        assert.match(pollState(poll({ IsClosed: 1, ClosedAt: '2026-12-10T08:00:00.000Z' }), tr), /^Zatvorena /);
        assert.match(youAsLine(detail(), tr) ?? '', /^Pitani ste kao: /);
        assert.equal(youAsLine(detail({ my: { IsRecipient: 0 } }), tr), null);
        assert.equal(youAsLine(detail({ my: { Via: [] } }), tr), null);
    });

    it('the answer\'s part is the old card\'s, over every combination: none for a manager not asked, answered, the options, the refusal', () => {
        for (let i = 0; i < 400; i++) {
            const d = detail({ my: { IsRecipient: bit(), AnsweredAt: coin() ? '2026-12-08T17:05:00.000Z' : null, CanAnswer: bit(), IsManager: bit() } });
            assert.equal(answerPart(d), oldPart(d));
        }
    });

    it('a pick as before: one answer replaces, several toggle in the order tapped; the body sent is the pick as it is, nothing when empty', () => {
        for (let i = 0; i < 300; i++) {
            const multiple = bit();
            let a: number[] = [];
            let b: number[] = [];
            for (let k = 0; k < 6; k++) {
                const id = 11 + Math.floor(rnd() * 3);
                a = togglePick(a, id, multiple === 1);
                b = oldToggle(b, id, multiple);
            }
            assert.deepEqual(a, b);
            assert.deepEqual(answerBody(a), a.length ? a : null);
        }
        assert.equal(optionsKind(poll()), 'choice');
        assert.equal(optionsKind(poll({ Multiple: 1 })), 'rows');
        assert.equal(pickTitle(poll(), tr), 'Odaberite jedan odgovor');
        assert.equal(pickTitle(poll({ Multiple: 1 }), tr), 'Odaberite jedan ili više odgovora');
    });

    it('the asking page names the chosen answers in the options\' order', () => {
        assert.deepEqual(pickedLabels(detail(), [13, 11]), ['Ponedjeljak', 'Subota']);
        assert.deepEqual(pickedLabels(detail(), []), []);
    });

    it('answered: the named answer\'s words; an anonymous poll names nothing (no link is kept)', () => {
        const named = answeredText(detail({ my: { AnsweredAt: '2026-12-08T17:05:00.000Z', MyOptionIDs: '12,13' } }), tr);
        assert.match(named, /^Odgovorili ste .*: Srijeda, Subota$/);
        const anon = answeredText(detail({ p: { Anonymous: 1 }, my: { AnsweredAt: '2026-12-08T17:05:00.000Z', MyOptionIDs: '' } }), tr);
        assert.match(anon, /Anketa je anonimna/);
        assert.doesNotMatch(anon, /Srijeda|Subota|Ponedjeljak/);
    });

    it('Rezultati: hidden until the API says, with the old line; shown: the counts, ✓ on mine, the share (none when nobody answered)', () => {
        assert.deepEqual(pollResults(detail(), tr), { visible: false, hidden: 'Rezultati se vide nakon što odgovorite.' });
        assert.deepEqual(pollResults(detail({ p: { ResultsWhen: 'closed' } }), tr), { visible: false, hidden: 'Rezultati se vide kad se anketa zatvori.' });
        const shown = pollResults(detail({
            my: { ResultsVisible: 1, MyOptionIDs: '12' }, counts: { Recipients: 14, Answered: 3 },
            options: [{ OptionID: 11, Sort: 1, Label: 'Ponedjeljak', Votes: 1 }, { OptionID: 12, Sort: 2, Label: 'Srijeda', Votes: 2 }],
        }), tr);
        assert.ok(shown.visible);
        if (!shown.visible) return;
        assert.equal(shown.answeredOf, 'odgovorilo 3 od 14');
        assert.deepEqual(shown.options.map((o) => o.text), ['Ponedjeljak · 1 (33 %)', '✓ Srijeda · 2 (67 %)']);
        const none = pollResults(detail({ my: { ResultsVisible: 1 }, options: [{ OptionID: 11, Sort: 1, Label: 'Da', Votes: 0 }] }), tr);
        assert.ok(none.visible && none.options[0].text === 'Da · 0' && none.options[0].pct === 0);
        // The e2e's "Srijeda 18:30 · 1": the words as the old card wrote them.
        const one = pollResults(detail({ my: { ResultsVisible: 1 }, counts: { Recipients: 1, Answered: 1 }, options: [{ OptionID: 12, Sort: 2, Label: 'Srijeda 18:30', Votes: 1 }] }), tr);
        assert.ok(one.visible && one.options[0].text === 'Srijeda 18:30 · 1 (100 %)');
    });

    it('Tko je što odabrao: only what the API sent (a NAMED poll\'s manager); ✓ name: choices, ○ name; how they were asked, never "self"', () => {
        assert.deepEqual(peopleRows(detail(), tr), []);
        const rows = peopleRows(detail({
            people: [
                { RecipientID: 1, Name: 'Marta Horvatić', Kinds: 'parent', Via: [{ MemberID: 5, PersonID: 8, Name: 'Luka', Relation: 'mother' }], AnsweredAt: '2026-12-08T17:05:00.000Z', OptionIDs: '12' },
                { RecipientID: 2, Name: 'Dino Marić', Kinds: 'player', Via: [{ MemberID: 6, PersonID: 9, Name: 'Dino', Relation: 'self' }], AnsweredAt: null, OptionIDs: '' },
            ],
        }), tr);
        assert.equal(rows[0].title, '✓ Marta Horvatić: Srijeda');
        assert.ok(rows[0].line && rows[0].line.includes('Luka'));
        assert.equal(rows[1].title, '○ Dino Marić');
        assert.equal(rows[1].line, null);
    });

    it('the anonymous sentence and Više are the old card\'s: Zatvorite anketu a manager\'s while open; the advised decision when there is one', () => {
        for (let i = 0; i < 400; i++) {
            const d = detail({ p: { IsClosed: bit(), Anonymous: bit(), Decisions: coin() ? 0 : 1 }, my: { IsManager: bit() }, people: coin() ? [] : null });
            assert.equal(anonSentenceShown(d), oldAnonShown(d));
            assert.equal(pollMore(d).includes('close'), oldCloseShown(d));
            assert.equal(pollMore(d).includes('decisions'), (d.poll?.Decisions ?? 0) > 0);
        }
    });
});

describe('Ankete (A 190)', () => {
    const row = (over: Partial<ClubPollRow> = {}): ClubPollRow => ({
        PollID: 3, Question: 'Koji termin?', Scope: 'groups', Targets: 'U11', ToParents: 1, ToPlayers: 0, ToCoaches: 0, ToBoard: 0, Multiple: 0, Anonymous: 0,
        ResultsWhen: 'answered', ClosesAt: '2026-12-14T17:00:00.000Z', ClosedAt: null, IsClosed: 0, CreatedAt: '2026-12-07T17:05:00.000Z',
        AuthorName: 'Tina Jurić', AuthorRole: 'coach', IsMine: 1, Recipients: 14, Answered: 9, ...over,
    });

    it('the answer: the count, the notice word for word as its line, the setup note only without CanAsk', () => {
        assert.deepEqual(clubPollsAnswer(3, true, tr), { value: 'Ankete: 3', line: 'Anketa: savjetodavno, nije odluka kluba', setup: null });
        assert.equal(clubPollsAnswer(0, false, tr).setup, 'Ankete se postavljaju kad je klub aktivan.');
        assert.equal(clubPollsAnswer(1, true, trOf(EN)).line, 'Poll: advisory, not a decision of the club');
    });

    it('a row says everything the old row said, the state first', () => {
        const open = clubPollRow(row(), tr);
        assert.equal(open.title, 'Koji termin?');
        assert.match(open.line, /^otvorena do .* · odgovorilo 9 od 14 · U11 · Tina Jurić$/);
        assert.equal(clubPollRow(row({ IsClosed: 1, Anonymous: 1 }), tr).line, 'zatvorena · odgovorilo 9 od 14 · anonimno · U11 · Tina Jurić');
    });
});

describe('the screens\' sources (task 57)', () => {
    const poll_ = code('screens/PollScreen/index.tsx');
    const list = code('screens/KlubPollsScreen/index.tsx');

    it('the answer is sent ONCE, from its own asking page, with exactly today\'s call; closing asks on its page', () => {
        assert.equal((poll_.match(/svc\.answer\(/g) ?? []).length, 1);
        assert.match(poll_, /svc\.answer\(pollID, body\)/);
        assert.match(poll_, /const body = answerBody\(picked\);\s*if \(busy \|\| !body\) return;/);
        assert.equal((poll_.match(/svc\.close\(/g) ?? []).length, 1);
        // Pošaljite odgovor only opens the asking page; Pošalji odgovor there sends; Zatvorite anketu opens its question.
        assert.match(poll_, /onPress=\{\(\) => push\('send'\)\} testID="poll-send"/);
        assert.match(poll_, /onPress=\{\(\) => void send\(\)\} testID="poll-send-ok"/);
        assert.match(poll_, /onPress=\{\(\) => push\('close'\)\} testID="poll-close"/);
        assert.match(poll_, /onPress=\{\(\) => void close\(\)\} testID="poll-close-ok"/);
        assert.match(poll_, /testID: 'poll-send-no'/);
        assert.match(poll_, /testID: 'poll-close-no'/);
    });

    it('THE NOTICE on the page and on each of its pages (the answer\'s question, the results, who chose what, closing)', () => {
        // The page (with its second sentence), send, results, people, close: five.
        assert.equal((poll_.match(/<PollNotice text=\{notice\}/g) ?? []).length, 5);
        assert.match(poll_, /<PollNotice text=\{notice\} hint testID="poll-notice" \/>/);
        const form = code('screens/KlubPollFormScreen/index.tsx');
        assert.equal((form.match(/<PollNotice\b/g) ?? []).length, 2, 'the form: its first step and the summary');
        assert.match(list, /line=\{answer\.line\}/);
    });

    it('the blocks only: no TouchableOpacity, Switch, ListRow, ScrollView of their own, no appAlert asking', () => {
        for (const f of ['screens/PollScreen/index.tsx', 'screens/KlubPollsScreen/index.tsx', 'screens/KlubPollFormScreen/index.tsx']) {
            const src = code(f);
            for (const old of ['TouchableOpacity', '<Switch', 'ListRow', '<ScrollView', 'appAlert', 'fontSize:']) assert.ok(!src.includes(old), `${f}: ${old}`);
        }
    });

    it('the testIDs e2eTask24ui.sh and the old screens had stay on what does the same', () => {
        for (const id of ['poll-screen', 'poll-notice', 'poll-question', 'poll-state', 'poll-answered', 'poll-send', 'poll-send-ok', 'poll-cannot', 'poll-results',
            'poll-results-hidden', 'poll-people', 'poll-people-toggle', 'poll-close', 'poll-decisions', 'poll-error']) {
            assert.ok(poll_.includes(`"${id}"`) || poll_.includes(`'${id}'`), id);
        }
        assert.match(poll_, /testID=\{`poll-pick-\$\{o\.OptionID\}`\}/);
        assert.match(poll_, /testID=\{`poll-result-\$\{o\.OptionID\}`\}/);
        for (const id of ['klub-polls', 'klub-polls-new']) assert.ok(list.includes(`"${id}"`), id);
        assert.match(list, /testID=\{`klub-polls-row-\$\{p\.PollID\}`\}/);
        // The script: the results are a row now (the mother taps it), the answer's asking page's Pošalji odgovor.
        const script = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask24ui.sh'), 'utf8');
        assert.match(script, /\$\(c poll-results\),\$\(w "poll-result-\$O2" 30000\)/);
        assert.match(script, /\$\(c poll-send\),\$\(w poll-send-ok 10000\),\$\(c poll-send-ok\)/);
    });

    it('every text the pages use is in both languages', () => {
        for (const k of ['polls.sendAsk', 'polls.sendOk', 'polls.closeAsk', 'polls.closeOk', 'polls.clubCount', 'polls.confirmBody', 'polls.closeHint']) {
            assert.equal(typeof lookup(HR, k), 'string', `HR ${k}`);
            assert.equal(typeof lookup(EN, k), 'string', `EN ${k}`);
        }
        assert.equal(lookup(HR, 'polls.sendOk'), 'Pošalji odgovor');
        assert.equal(lookup(HR, 'polls.sendAsk'), 'Poslati odgovor?');
        assert.equal(lookup(HR, 'polls.closeAsk'), 'Zatvoriti anketu?');
        assert.equal(lookup(HR, 'polls.notice'), 'Anketa: savjetodavno, nije odluka kluba');
    });
});
