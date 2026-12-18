import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { DecisionDetail, DecisionRow } from '@library/services/glasService';
import { KLUB_MENU, MOJE_MENU } from '../../navigation/appTabs';
import {
    DECISIONS_WHAT_IS, DECISION_WHAT_IS, clubChoices, clubRowShown, clubRowTitle, decisionHeadline, decisionRow, decisionsEmpty, decisionsShown, enteredLine,
    pollLink, replacedByLink, replacesLink, shownClub,
} from '../decisionView';

/**
 * Task 57 (docs/LAYOUT-ONE-HAND.md §2 "Glas kluba", §4, §7.1 found 3 and 7, Appendix A.19 items 194–195): Odluke kluba and Odluka
 * as utils/decisionView.ts works them out, held against THE OLD SCREENS (2026-12-08): the club filter (and "Klub" ☰ › Odluke now
 * the ACTIVE club's: it passed none), the rows' words, the links both ways -- one I may not read says so in words, no grey --, the
 * advising poll with the notice, READ ONLY (no edit anywhere). And the sources.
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

const row = (over: Partial<DecisionRow> = {}): DecisionRow => ({
    DecisionID: 2, ClubID: 1, ClubName: 'NK Primjer', Year: 2026, Number: 2, Label: '2/2026', Body: 'board', SessionDate: '2026-10-20', Session: '3. sjednica',
    Title: 'Visina članarine', Text: '…', Visibility: 'members', ReplaceKind: '', ReplacesLabel: '', ReplacedByLabel: '', ReplacedByKind: '', Files: 0, ...over,
});
const clubs = [{ ClubID: 1, ClubName: 'NK Primjer' }, { ClubID: 2, ClubName: 'RK Drugi' }];
const detail = (over: Partial<DecisionDetail> = {}): DecisionDetail => ({
    decision: {
        DecisionID: 4, ClubID: 1, ClubName: 'NK Primjer', Year: 2026, Number: 4, Label: '4/2026', Body: 'board', SessionDate: '2026-11-09', Session: '4. sjednica',
        Title: 'Ispravak odluke 2/2026', Text: 'Tekst.', Visibility: 'members', ReplaceKind: 'correction', EnteredByName: 'Tanja Tajnica', EnteredByRole: 'secretary',
        EnteredAt: '2026-11-09T09:00:00.000Z',
    },
    files: [], replaces: null, replacedBy: null, poll: null, my: { Board: 0, CanEnter: 0 }, ...over,
});

describe('Odluke kluba (A 194)', () => {
    it('"Klub" ☰ › Odluke shows the active club (the id passed); "Moje" every club, or the one picked on Koji klub?', () => {
        const rows = [row({ DecisionID: 1 }), row({ DecisionID: 2, ClubID: 2 }), row({ DecisionID: 3 })];
        assert.equal(shownClub(1, 0), 1);
        assert.equal(shownClub(undefined, 0), 0);
        assert.equal(shownClub(undefined, 2), 2);
        assert.equal(shownClub(0, 2), 2);
        assert.deepEqual(decisionsShown(rows, 0).map((d) => d.DecisionID), [1, 2, 3]);
        assert.deepEqual(decisionsShown(rows, 1).map((d) => d.DecisionID), [1, 3]);
        assert.equal(clubRowShown(undefined, clubs), true);
        assert.equal(clubRowShown(1, clubs), false);
        assert.equal(clubRowShown(undefined, clubs.slice(0, 1)), false);
        assert.equal(clubRowTitle(0, clubs, tr), 'Klub: Svi klubovi');
        assert.equal(clubRowTitle(2, clubs, tr), 'Klub: RK Drugi');
        assert.deepEqual(clubChoices(clubs, tr).map((c) => c.label), ['Svi klubovi', 'NK Primjer', 'RK Drugi']);
    });

    it('the menu: "Klub" ☰ › Odluke is the active club\'s, "Moje" ☰ › Odluke kluba every club\'s, as their addresses', () => {
        assert.deepEqual(KLUB_MENU.find((m) => m.key === 'kDecisions')?.screen, { screen: 'decisions', activeClub: true });
        assert.deepEqual(MOJE_MENU.find((m) => m.key === 'decisions')?.screen, { screen: 'decisions' });
        const app = code('App.tsx');
        assert.match(app, /clubID=\{s\.clubID \?\? \(s\.activeClub \? activeClub\?\.ClubID : undefined\)\}/);
        assert.match(app, /klubBar=\{!!s\.activeClub\}/);
    });

    it('a row says what the old row said; the club only when every club shows; a replaced one is not dimmed (its words say it)', () => {
        const r = decisionRow(row({ ReplacedByLabel: '4/2026', ReplacedByKind: 'correction', Files: 1 }), false, tr);
        assert.equal(r.title, '2/2026 · Visina članarine');
        assert.match(r.line, /^Upravni odbor · .* · zamijenjena odlukom 4\/2026 · 📎 1$/);
        assert.match(decisionRow(row(), true, tr).line, /^NK Primjer · Upravni odbor/);
        assert.match(decisionRow(row({ ReplaceKind: 'correction', ReplacesLabel: '2/2026' }), false, tr).line, /ispravlja odluku 2\/2026/);
    });

    it('empty: no club where I may read decisions, or none yet; nothing while it loads', () => {
        assert.equal(decisionsEmpty(false, [], 0, tr), null);
        assert.deepEqual(decisionsEmpty(true, [], 0, tr), { text: 'Niste član nijednog kluba (ni roditelj člana).', testID: 'decisions-no-club' });
        assert.equal(decisionsEmpty(true, clubs, 0, tr)?.text, 'Klub još nije objavio nijednu odluku.');
        assert.equal(decisionsEmpty(true, clubs, 3, tr), null);
        assert.deepEqual([...DECISIONS_WHAT_IS], ['app:decisions.intro']);
    });
});

describe('Odluka (A 195): read only', () => {
    it('the answer: the number and title; the body, the day and the session its line', () => {
        const h = decisionHeadline(detail().decision!, tr);
        assert.equal(h.value, '4/2026 · Ispravak odluke 2/2026');
        assert.match(h.line, /^NK Primjer · Upravni odbor · .* · 4\. sjednica$/);
    });

    it('the links both ways: a row when I may read the other; else the same words and WHY in words (it was grey: colour alone)', () => {
        const open = replacedByLink(detail({ replacedBy: { DecisionID: 5, Label: '5/2026', ReplaceKind: 'repeal', Title: 'Stavljanje izvan snage', Visible: 1 } }), tr);
        assert.deepEqual(open, { title: 'stavljena izvan snage odlukom 5/2026', line: 'Stavljanje izvan snage', open: true, DecisionID: 5 });
        const shut = replacesLink(detail({ replaces: { DecisionID: 2, Label: '2/2026', Title: 'Tajno', Visible: 0 } }), tr);
        assert.deepEqual(shut, { title: 'ispravlja odluku 2/2026', line: 'Tu odluku vidi samo uprava.', open: false, DecisionID: 2 });
        assert.equal(replacedByLink(detail(), tr), null);
        assert.equal(replacesLink(detail(), tr), null);
    });

    it('the advising poll: its question, the counts and THE NOTICE; a row only when the API lets me open it, else why not', () => {
        const p = { PollID: 7, Question: 'Koji dan?', IsClosed: 1, Recipients: 9, Answered: 5, CanOpen: 1 };
        const open = pollLink(detail({ poll: p }), tr);
        assert.equal(open?.open, true);
        assert.equal(open?.line, 'odgovorilo 5 od 9 · Anketa: savjetodavno, nije odluka kluba');
        const shut = pollLink(detail({ poll: { ...p, CanOpen: 0 } }), tr);
        assert.equal(shut?.open, false);
        assert.match(shut?.line ?? '', /Niste bili pitani u toj anketi/);
        assert.equal(pollLink(detail(), tr), null);
    });

    it('who entered it and who sees it; the footnote in Što je ovo?', () => {
        assert.match(enteredLine(detail().decision!, tr), /^Upisao\/la Tanja Tajnica .* · svi članovi$/);
        assert.deepEqual([...DECISION_WHAT_IS], ['app:decisions.neverEdited']);
        assert.equal(tr('decisions.neverEdited'), 'Odluka upisana u knjigu odluka ne mijenja se: ispravak ili stavljanje izvan snage nova je odluka.');
    });
});

describe('the screens\' sources (task 57)', () => {
    const one = code('screens/DecisionScreen/index.tsx');
    const list = code('screens/DecisionsScreen/index.tsx');

    it('a decision is NEVER edited: no front end offers an edit, no call writes', () => {
        for (const src of [one, list]) {
            assert.doesNotMatch(src, /decisionEnter|decisionsCreatePath|decisionFilesPath|\bedit\b|Ispravi/i);
            for (const old of ['TouchableOpacity', 'ListRow', '<ScrollView', 'fontSize']) assert.ok(!src.includes(old), old);
        }
        assert.equal((one.match(/svc\.decision\(/g) ?? []).length, 1);
        assert.equal((list.match(/svc\.decisionsMine\(/g) ?? []).length, 1);
    });

    it('the testIDs e2eTask24ui.sh drives and the old screens had stay', () => {
        for (const id of ['decision-screen', 'decision-replaced-by', 'decision-replaces', 'decision-title', 'decision-text', 'decision-poll', 'decision-error']) {
            assert.ok(one.includes(`"${id}"`) || one.includes(`'${id}'`), id);
        }
        assert.match(one, /testID=\{`decision-file-\$\{f\.FileID\}`\}/);
        for (const id of ['decisions-screen', 'decisions-club']) assert.ok(list.includes(`"${id}"`), id);
        assert.match(list, /testID=\{`decisions-row-\$\{d\.DecisionID\}`\}/);
        assert.match(list, /testID=\{`decisions-club-\$\{c\.ClubID\}`\}/);
    });

    it('its texts in both languages', () => {
        for (const k of ['decisions.linkHidden', 'decisions.pollHidden', 'chat.clubRow', 'chat.whichClub', 'chat.allClubs', 'ann.fileOpening']) {
            assert.equal(typeof lookup(HR, k), 'string', `HR ${k}`);
            assert.equal(typeof lookup(EN, k), 'string', `EN ${k}`);
        }
    });
});
