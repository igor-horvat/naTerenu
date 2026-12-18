import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { BackgroundMine } from '@library/services/backgroundService';
import { BACKGROUND_MINE_WHAT_IS, bgAnswer, bgAt, bgBanLines, bgCheckLines, bgDay, bgLook, bgNothing, bgRows } from '../backgroundMineView';

/**
 * Task 63 (docs/LAYOUT-ONE-HAND.md §2 "The board's records", §7.1 found 3, Appendix A.28 items 263–265): Posebno uvjerenje as
 * utils/backgroundMineView.ts works it out, held against THE OLD SCREEN (screens/BackgroundMineScreen before task 63, its lines
 * copied below): every word of a check, a ban and a look, the lists as the answer, the rows only when there is something; THE FIX
 * (a look's day was UTC's, its hour the phone's); and the sources: one read (own data, not logged), the blocks only, the testIDs
 * e2eTask21ui reads, AppContent's props.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const tr = trOf(HR);

// ── THE OLD SCREEN (2026-12-09, before task 63): its time, with the day from UTC ───────────────────────────────────────────────
const oldAt = (d: string) => { const x = new Date(d); return `${bgDay(x.toISOString().slice(0, 10))} ${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`; };

const mine = (over: Partial<BackgroundMine> = {}): BackgroundMine => ({
    checks: [{ BackgroundCheckID: 1, ClubID: 1, ClubName: 'NK Primjer', ConsentOn: '2026-01-10', RequestedOn: '2026-01-12', IssuedOn: '2026-02-01', Clear: 1, NextCheckOn: '2027-02-01', EnteredByName: 'Petra Predsjednica', EnteredAt: '2026-02-02T10:00:00Z' }],
    bans: [],
    lists: [{ BgPersonID: 4, ClubID: 1, ClubName: 'NK Primjer', Kind: 'volunteer', AddedAt: '2026-01-01T10:00:00Z' }],
    looks: [{ LogID: 9, ClubID: 1, ClubName: 'NK Primjer', At: '2026-11-12T13:05:00Z', ByName: 'Petra Predsjednica', ByRole: 'president', Action: 'view', Context: 'person', App: 'srv' }],
    ...over,
});

describe('Posebno uvjerenje: the answer, the rows, the pages\' lines (A 263–265)', () => {
    it('the answer: the clubs\' lists ("NK Primjer: kao volonter"); the nothing sentence when there is nothing; else none', () => {
        assert.deepEqual(bgAnswer(mine(), tr), { value: 'Klub traži uvjerenje', line: 'NK Primjer: kao volonter' });
        const empty = mine({ checks: [], lists: [], looks: [] });
        assert.equal(bgNothing(empty), true);
        assert.deepEqual(bgAnswer(empty, tr), { value: null, line: 'Nijedan klub nema zapis o vašem posebnom uvjerenju.' });
        assert.equal(bgAnswer(mine({ lists: [] }), tr), null);
    });

    it('a check\'s lines are the old card\'s: "izdano 01.02.2026. · uredno", "novo do …", "upisao: …"; or requested / consented', () => {
        const c = mine().checks[0];
        assert.deepEqual(bgCheckLines(c, tr), ['izdano 01.02.2026. · uredno', 'novo do 01.02.2027.', 'upisao: Petra Predsjednica']);
        assert.deepEqual(bgCheckLines({ ...c, IssuedOn: null }, tr), ['zatraženo 12.01.2026.', 'upisao: Petra Predsjednica']);
        assert.deepEqual(bgCheckLines({ ...c, IssuedOn: null, RequestedOn: null }, tr), ['privola 10.01.2026.', 'upisao: Petra Predsjednica']);
    });

    it('a ban\'s lines are the old card\'s: "ne smije raditi s djecom od … · osuda", its two dated steps, "ukinuta …"', () => {
        const ban = {
            BanID: 2, ClubID: 1, ClubName: 'NK Primjer', Kind: 'conviction', FromDate: '2026-10-01', ConvictionOn: '2026-10-01', ContractStep: 'open', ContractBy: '2026-10-09',
            OfficeStep: 'na', OfficeBy: '2026-10-31', LiftedAt: null,
        } as unknown as BackgroundMine['bans'][number];
        assert.deepEqual(bgBanLines(ban, tr), ['ne smije raditi s djecom od 01.10.2026. · osuda', 'ugovor raskinut do 09.10.2026.: otvoreno', 'dužnost napuštena do 31.10.2026.: ne odnosi se']);
        assert.deepEqual(bgBanLines({ ...ban, Kind: 'pending' } as typeof ban, tr), ['ne smije raditi s djecom od 01.10.2026. · postupak u tijeku']);
        const rows = bgRows(mine({ bans: [ban] }), tr);
        assert.deepEqual(rows.map((r) => [r.key, r.value, r.tone]), [['checks', '1', null], ['bans', '1', 'bad'], ['looks', '1', null]]);
    });

    it('a look: "Petra Predsjednica · predsjednik" and "<day hour> · NK Primjer · uvid · vaše uvjerenje · konzola"', () => {
        const l = bgLook(mine().looks[0], tr);
        assert.equal(l.title, 'Petra Predsjednica · predsjednik');
        assert.equal(l.line, `${bgAt('2026-11-12T13:05:00Z')} · NK Primjer · uvid · vaše uvjerenje · konzola`);
        assert.equal(bgLook({ ...mine().looks[0], ByName: '', ByRole: 'secretary', App: '' }, tr).title, 'obrisani korisnik · tajnik');
    });

    it('FIXED: a look\'s day and hour are both the phone\'s (the day was UTC\'s, so a look just after midnight showed yesterday)', () => {
        // Built from the phone's own clock, so the check holds in any time zone the test runs in.
        for (const [y, m, d, h, min] of [[2026, 10, 13, 0, 30], [2026, 2, 29, 23, 59], [2027, 0, 1, 0, 5], [2026, 6, 15, 12, 0]] as const) {
            const local = new Date(y, m, d, h, min);
            const p = (n: number) => String(n).padStart(2, '0');
            assert.equal(bgAt(local.toISOString()), `${p(local.getDate())}.${p(local.getMonth() + 1)}.${String(local.getFullYear())}. ${p(h)}:${p(min)}`);
        }
        // Where the phone's day is not UTC's (here: east of Greenwich after midnight), the old line was a day out.
        const at = new Date(2026, 10, 13, 0, 30);
        if (at.getTimezoneOffset() < 0) assert.notEqual(oldAt(at.toISOString()), bgAt(at.toISOString()));
        assert.equal(bgAt(''), '');
        assert.equal(bgAt('not a date'), 'not a date');
    });

    it('the rows only when there is something, each with its count and its newest words; Što je ovo? holds the footnote', () => {
        assert.deepEqual(bgRows(mine({ checks: [], looks: [] }), tr), []);
        const r = bgRows(mine(), tr);
        assert.deepEqual(r.map((x) => [x.key, x.title, x.value]), [['checks', 'Što je klub upisao', '1'], ['looks', 'Tko je gledao', '1']]);
        assert.equal(r[0].line, 'NK Primjer · izdano 01.02.2026. · uredno');
        assert.match(r[1].line, /^Petra Predsjednica · predsjednik · /);
        assert.deepEqual([...BACKGROUND_MINE_WHAT_IS], ['app:background.footnote']);
    });
});

describe('Posebno uvjerenje: the screen\'s source', () => {
    const src = code('screens/BackgroundMineScreen/index.tsx');

    it('one read, on opening and a pull (own data: not a logged look); read only; the blocks only', () => {
        assert.equal(src.match(/svc\.mine\(/g)?.length, 1);
        assert.match(src, /useEffect\(\(\) => \{ void load\(\); \}, \[load\]\);/);
        for (const gone of ['TouchableOpacity', 'ScrollView', 'ChildrenScreen/styles', 'fontSize', 'toISOString', 'useRealtimeStore', 'svc.save', 'svc.delete']) assert.ok(!src.includes(gone), gone);
        assert.doesNotMatch(src, /(height|width|minHeight): *\d/);
    });

    it('the testIDs e2eTask21ui reads: the screen, the rows, the pages and each check', () => {
        const s21 = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask21ui.sh'), 'utf8');
        for (const id of ['background-mine-screen', 'background-mine-checks', 'background-mine-check-', 'background-mine-checks-page', 'background-mine-looks', 'background-mine-looks-page']) {
            assert.ok(s21.includes(id), `script: ${id}`);
        }
        assert.match(src, /testID=\{`background-mine-\$\{r\.key\}`\}/);
        assert.match(src, /testID=\{`background-mine-\$\{l\}-page`\}/);
        assert.match(src, /testID=\{`background-mine-check-\$\{String\(c\.BackgroundCheckID\)\}`\}/);
        assert.match(src, /testID="background-mine-screen"/);
    });

    it('AppContent hands it Što je ovo? and the help', () => {
        assert.match(code('App.tsx'), /<BackgroundMineScreen onClose=\{popScreen\} onOpenWhatIs=\{screenProps\.onOpenWhatIs\} onOpenHelp=\{onOpenHelp\} \/>/);
    });
});
