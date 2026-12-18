import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { DebtorRow, DebtorsView, DunningState } from '@library/services/dunningService';
import { formatEur } from '@library/services/feesService';
import {
    DEBTOR_STEP_KEY, STOP_WORD, debtorRow, debtorsAnswer, debtorsGroupName, debtorsGroupRowShown, debtorsWhatIs, stopSentence, stopShown, type DebtorsFmt,
} from '../debtorsView';

/**
 * Task 62 (docs/LAYOUT-ONE-HAND.md §2 "The board's money", Appendix A.29 items 271–273): Dužnici as utils/debtorsView.ts works it
 * out, held against THE OLD SCREEN (screens/KlubDebtorsScreen before task 62, its words copied below): every word of a row in
 * each of the API's three views (full, owes, icon) on 2 000 random rows, the totals' words, the stop's sentence word for word
 * and only for `full`, where the group filter shows; and the sources: the same reads (the stop only for `full`, the bump),
 * the blocks only, the testIDs `api/bin/e2eTask15ui.sh` and `e2eTask05.sh` drive.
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
const f: DebtorsFmt = { money: (c) => formatEur(c, 'hr'), day: (v) => (v ? `${Number(v.slice(8, 10))}. ${Number(v.slice(5, 7))}. ${v.slice(0, 4)}.` : '') };

// ── THE OLD SCREEN's words (2026-12-09, before task 62), copied as they were; its "dugo duguje" (debtors.owesLong) is gone ──────
const OLD_OWES_LONG = 'dugo duguje';
const OLD_FEE_WORD = { ok: 'u redu', warn: 'duguje', bad: 'duguje dugo' } as const;
const old = (d: DebtorRow, view: DebtorsView) => {
    const full = view === 'full';
    const STEP = { before: 'prije dospijeća', after: 'podsjetnik', warning: 'opomena', monthly: 'ponovljena opomena' } as const;
    return {
        name: `${d.Surname} ${d.Name}`.trim(),
        meta: `${d.Groups || 'bez grupe'}${d.LeftDate ? ' · istupio/la' : ''}`,
        right: full ? f.money(d.OverdueCents) : d.FeeState ? OLD_FEE_WORD[d.FeeState] : null,
        since: full ? `dospjelo ${f.day(d.OldestOverdue)} (prije ${String(d.DaysOverdue ?? 0)} dana)${d.FeeState === 'bad' ? ` · ${OLD_OWES_LONG}` : ''}` : null,
        last: full ? (d.LastReminderDay && d.LastReminderStep ? `zadnji podsjetnik ${f.day(d.LastReminderDay)} – ${STEP[d.LastReminderStep]}` : 'još bez podsjetnika') : null,
        paused: full && d.PauseID ? `podsjetnici pauzirani do ${f.day(d.PauseUntil)}` : null,
    };
};
const OLD_STOP = (s: Pick<DunningState, 'Stop' | 'LastImportAt' | 'ImportAgeDays' | 'MaxAgeDays'>) => (s.Stop === 'notActive'
    ? 'Klub nije aktivan: roditeljima se ne šalje ništa, pa ni podsjetnici.'
    : s.Stop === 'noStatement' ? 'Podsjetnici ne idu: još nije uvezen nijedan izvadak. Uvezite ga u konzoli (Izvadci i uplate).'
        : `Podsjetnici danas ne idu: zadnji izvadak uvezen je ${f.day(String(s.LastImportAt ?? ''))} (prije ${String(s.ImportAgeDays ?? 0)} dana), a smije biti star najviše ${String(s.MaxAgeDays)} dana. Uvezite izvadak u konzoli (Izvadci i uplate).`);

const rng = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T,>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const randomRow = (r: () => number, view: DebtorsView): DebtorRow => {
    const base: DebtorRow = { MemberID: 1 + Math.floor(r() * 999), Name: pick(r, ['Luka', 'Nika', '']), Surname: pick(r, ['Horvat', 'Babić', '']), Groups: pick(r, ['U11', 'U11, U13', '']) };
    if (view === 'full') {
        return {
            ...base, MemberNo: 5, LeftDate: pick(r, [null, '2026-10-01']), OverdueCents: Math.floor(r() * 20000), OldestOverdue: '2026-10-15', DaysOverdue: Math.floor(r() * 90),
            FeeState: pick(r, ['warn', 'bad'] as const), LastReminderDay: pick(r, [null, '2026-11-01']), LastReminderStep: pick(r, [null, 'before', 'after', 'warning', 'monthly'] as const),
            PauseID: pick(r, [null, 3]), PauseUntil: '2026-12-31',
        };
    }
    if (view === 'owes') return { ...base, MemberNo: 5, LeftDate: pick(r, [null, '2026-10-01']), Owes: 1 };
    return { ...base, FeeState: pick(r, ['warn', 'bad'] as const) };
};

describe('Dužnici: every word of a row, in each view, as before (A 273)', () => {
    it('2 000 random rows per view: the name, the groups, the amount or the word, the full view\'s three lines', () => {
        const r = rng(15);
        for (const view of ['full', 'owes', 'icon'] as const) {
            for (let i = 0; i < 2000; i++) {
                const d = randomRow(r, view);
                const o = old(d, view);
                const v = debtorRow(d, view, tr, f);
                assert.equal(v.title, o.name);
                assert.equal(v.line, o.meta);
                assert.equal(v.value, o.right, `${view} value`);
                assert.equal(v.last, o.last);
                assert.equal(v.paused, o.paused);
                if (view === 'full') {
                    // "dugo duguje" moved from the since line to the amount's word ("duguje dugo", its tone): the same fact, said once
                    assert.equal(`${v.since ?? ''}${d.FeeState === 'bad' ? ` · ${OLD_OWES_LONG}` : ''}`, o.since);
                    assert.equal(v.valueLine, OLD_FEE_WORD[d.FeeState ?? 'warn']);
                    assert.equal(v.valueTone, d.FeeState === 'bad' ? 'bad' : 'warn');
                } else {
                    assert.equal(v.since, null);
                    assert.equal(v.valueLine, null);
                    assert.equal(v.valueTone, view === 'icon' ? (d.FeeState === 'bad' ? 'bad' : 'warn') : null, 'a colour only with its word');
                }
                // VoiceOver hears every word the row shows
                for (const w of [v.title, v.line, v.value, v.valueLine, v.since, v.last, v.paused]) if (w) assert.ok(v.said.includes(w));
            }
        }
    });

    it('the secretary\'s view carries names only: no amount, no date, no reminder, no colour', () => {
        const v = debtorRow({ MemberID: 1, Name: 'Luka', Surname: 'Horvat', Groups: 'U11', MemberNo: 5, Owes: 1 }, 'owes', tr, f);
        assert.deepEqual([v.value, v.valueLine, v.valueTone, v.since, v.last, v.paused], [null, null, null, null, null, null]);
    });

    it('each reminder step keeps its word', () => {
        assert.deepEqual(Object.values(DEBTOR_STEP_KEY).map((k) => tr(k)), ['prije dospijeća', 'podsjetnik', 'opomena', 'ponovljena opomena']);
    });
});

describe('Dužnici: the answer, the stop, the group (A 271, 272)', () => {
    it('the answer: the old totals\' words for full ("Dužnika: 37 · dospjelo i neplaćeno 1.909,00 €" in two parts); the rows\' count for the others', () => {
        const full = debtorsAnswer({ View: 'full', debtors: [], totals: { Debtors: 37, OverdueCents: 190900, BalanceCents: 0, OwesLong: 0, Paused: 0 } }, tr, f);
        assert.equal(`${full.value} · ${full.line ?? ''}`, 'Dužnika: 37 · dospjelo i neplaćeno 1.909,00 €');
        const rows = [{ MemberID: 1, Name: 'a', Surname: 'b', Groups: '' }, { MemberID: 2, Name: 'c', Surname: 'd', Groups: '' }];
        assert.deepEqual(debtorsAnswer({ View: 'owes', debtors: rows }, tr, f), { value: 'Dužnika: 2', line: null });
        assert.deepEqual(debtorsAnswer({ View: 'icon', debtors: rows }, tr, f), { value: 'Dužnika: 2', line: null });
    });

    it('THE STOP: only for the full view and only what the API said; its sentence word for word on its page', () => {
        const s = { Stop: 'statementOld' as const, LastImportAt: '2026-11-01', ImportAgeDays: 38, MaxAgeDays: 14 };
        assert.equal(stopShown('full', s), true);
        assert.equal(stopShown('owes', s), false);
        assert.equal(stopShown('icon', s), false);
        assert.equal(stopShown('full', { Stop: '' }), false);
        assert.equal(stopShown('full', null), false);
        for (const stop of ['notActive', 'noStatement', 'statementOld'] as const) {
            assert.equal(stopSentence({ ...s, Stop: stop }, tr, f), OLD_STOP({ ...s, Stop: stop }));
        }
    });

    it('the stop\'s tile words, in HR and EN; e2eTask05 reads "nije aktivan" on the notActive tile', () => {
        assert.equal(tr('app:debtors.stopLabel'), 'Podsjetnici ne idu');
        assert.match(`${tr('app:debtors.stopLabel')} ${tr(STOP_WORD.notActive)}`, /nije aktivan/);
        for (const k of Object.values(STOP_WORD)) {
            assert.equal(typeof lookup(HR, k.replace('app:', '')), 'string');
            assert.equal(typeof lookup(EN, k.replace('app:', '')), 'string');
        }
    });

    it('Grupa: shows where the chips showed (more than one group) and while one is picked; "Sve grupe" otherwise', () => {
        assert.equal(debtorsGroupRowShown(0, 0), false);
        assert.equal(debtorsGroupRowShown(1, 0), false);
        assert.equal(debtorsGroupRowShown(2, 0), true);
        assert.equal(debtorsGroupRowShown(1, 7), true);
        const groups = [{ GroupID: 7, Name: 'U11' }];
        assert.equal(debtorsGroupName(groups, 0, tr), 'Sve grupe');
        assert.equal(debtorsGroupName(groups, 7, tr), 'U11');
        assert.equal(debtorsGroupName(groups, 9, tr), 'Sve grupe');
        assert.equal(tr('app:klubToday.groupRow', { name: 'Sve grupe' }), 'Grupa: Sve grupe');
    });

    it('the footnote is Što je ovo?\'s, for the full view only, as it showed', () => {
        assert.deepEqual(debtorsWhatIs('full'), ['app:debtors.hint']);
        assert.deepEqual(debtorsWhatIs('owes'), []);
        assert.deepEqual(debtorsWhatIs('icon'), []);
        for (const k of ['count', 'overdue', 'stopLabel', 'hint', 'none', 'failed', 'allGroups', 'since', 'last', 'noReminder', 'pausedUntil', 'left', 'noGroup']) {
            assert.equal(typeof lookup(HR, `debtors.${k}`), 'string', `HR debtors.${k}`);
            assert.equal(typeof lookup(EN, `debtors.${k}`), 'string', `EN debtors.${k}`);
        }
        assert.equal(lookup(HR, 'debtors.totals'), undefined, 'the old one-line totals went');
    });
});

describe('Dužnici: the screen\'s source', () => {
    const src = code('screens/KlubDebtorsScreen/index.tsx');

    it('the same reads: the debtors on opening, the group and the bump; the stop only for the full view', () => {
        assert.equal(src.match(/svc\.debtors\(/g)?.length, 1);
        assert.equal(src.match(/svc\.get\(/g)?.length, 1);
        assert.match(src, /if \(r\.data\.View === 'full'\) \{\s*const s = await svc\.get\(clubID\);/);
        assert.match(src, /useEffect\(\(\) => \{ void load\(\); \}, \[load, bump\]\);/);
        assert.match(src, /\}, \[clubID, groupID\]\);/);
    });

    it('on the blocks: the club bar, the stop a Tile → its page, Grupa: a Row → Koja grupa?, a Row per debtor; no chips, no sizes', () => {
        assert.match(src, /header=\{<>\{header\(onClose\)\}<KlubBar \/><\/>\}/);
        assert.match(src, /<Tile label=\{t\('debtors\.stopLabel'\)\} tone=\{\{ kind: 'alert', word: t\(STOP_WORD\[stop\]\) \}\} onPress=\{\(\) => setLevels\(\['stop'\]\)\}\s*testID=\{`klub-debtors-stop-\$\{stop\}`\}/);
        assert.match(src, /<Row title=\{t\('klubToday\.groupRow', \{ name: debtorsGroupName\(groups, groupID, t\) \}\)\} onPress=\{\(\) => setLevels\(\['group'\]\)\} testID="klub-debtors-group" \/>/);
        assert.match(src, /testID=\{`klub-debtor-\$\{String\(d\.MemberID\)\}`\}/);
        assert.match(src, /testID=\{`klub-debtor-last-\$\{String\(d\.MemberID\)\}`\}/);
        assert.match(src, /valueTestID=\{lines \? `klub-debtor-amount-\$\{String\(d\.MemberID\)\}` : undefined\}/);
        assert.match(src, /<WhatIsRow name="debtors\.title" texts=\{debtorsWhatIs\(view\)\}/);
        for (const gone of ['TouchableOpacity', 'ScrollView', 'chip', 'ChildrenScreen/styles', 'fontSize', 'height:']) assert.ok(!src.includes(gone), gone);
    });

    it('the testIDs the UI scripts read are where they were (e2eTask15ui, e2eTask05)', () => {
        const s15 = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask15ui.sh'), 'utf8');
        const s05 = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask05.sh'), 'utf8');
        for (const id of ['klub-debtors-screen', 'klub-debtor-$LUKA', 'klub-debtors-stop-statementOld', 'klub-debtor-last-$LUKA']) assert.ok(s15.includes(id), id);
        assert.ok(s05.includes('klub-debtors-stop-notActive'));
        assert.match(src, /testID="klub-debtors-screen"/);
    });

    it('AppContent hands it the member, Što je ovo? and the help', () => {
        const app = code('App.tsx');
        assert.match(app, /<KlubDebtorsScreen\s+onClose=\{popScreen\}\s+onOpenMember=\{\(memberID\) => pushScreen\(\{ screen: 'klubMember', memberID \}\)\}\s+onOpenWhatIs=\{screenProps\.onOpenWhatIs\}\s+onOpenHelp=\{onOpenHelp\}/);
    });
});
