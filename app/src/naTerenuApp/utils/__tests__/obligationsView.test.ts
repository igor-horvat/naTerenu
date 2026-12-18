import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
    OBLIGATION_FIX, OBLIGATION_KIND_CODES, OBLIGATION_REASONS, type ObligationKindRow, type ObligationReason, type ObligationRow, type ObligationStatus,
} from '@library/services/obligationsService';
import {
    OBLIGATIONS_WHAT_IS, OBLIGATION_FILTERS, OBLIGATION_FILTER_KEY, obligationDecide, obligationDecideBody, obligationFix, obligationKindHeading, obligationMeta,
    obligationRegulation, obligationReopens, obligationRow, obligationSensitive, obligationState, obligationsAnswer, obligationsByKind,
} from '../obligationsView';

/**
 * Task 63 (docs/LAYOUT-ONE-HAND.md §2 "The board's records", Appendix A.30 items 282–286): Obveze kluba as utils/obligationsView.ts
 * works it out, held against THE OLD SCREEN (screens/KlubObligationsScreen before task 63, its code copied below): the counts'
 * numbers, the kinds' headings, a line's meta words on 3 000 random lines, THE BUTTONS' CONDITIONS and WHAT IS SENT on every
 * combination, where a line is put right for every kind; and the sources: THE READS AS BEFORE (on opening, per filter, a pull,
 * Osvježite, after a decision; never the socket or a return), the blocks only, the testIDs e2eTask25ui reads, AppContent's props.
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
const day = (v: string | null) => (v ? `${Number(v.slice(8, 10))}. ${Number(v.slice(5, 7))}. ${v.slice(0, 4)}.` : '');

// ── THE OLD SCREEN (2026-12-09, before task 63), copied as it was ──────────────────────────────────────────────────────────────
const OLD_COUNTS = 'Otvoreno {{open}} · kasni {{late}} · rok unutar 30 dana {{soon}}';
const OLD_STATUS = { open: 'Otvoreno', done: 'Obavljeno', dismissed: 'Odbačeno', resolved: 'Riješeno u podacima' } as const;
const OLD_REASON = { on_paper: 'Riješeno na papiru / izvan aplikacije', left_club: 'Osoba više nije u klubu', not_needed: 'Ne odnosi se na klub', other: 'Drugo' } as const;
const oldMeta = (o: ObligationRow) => `${o.DueDate ? `Rok: ${day(o.DueDate)}` : 'Bez roka'}${o.Overdue === 1 ? ' · kasni' : ''}`
    + `${o.Status !== 'open' ? ` · ${OLD_STATUS[o.Status]}${o.DecidedByName ? ` (${o.DecidedByName})` : ''}` : ''}`
    + `${o.Reason ? ` · ${OLD_REASON[o.Reason as Exclude<ObligationReason, ''>]}` : ''}`;
const oldDoneOff = (o: ObligationRow, reason: ObligationReason, busy: boolean) => busy || (o.Sensitive !== '' && !reason);
const oldDismissOff = (o: ObligationRow, reason: ObligationReason, note: string, busy: boolean) => busy || (!reason && (o.Sensitive !== '' || !note.trim()));
const oldSent = (o: ObligationRow, status: 'done' | 'dismissed' | 'open', reason: ObligationReason, note: string) =>
    [status === 'open' ? '' : reason, status === 'open' || o.Sensitive ? '' : note];
const oldFix = (o: ObligationRow): string => {
    const fix = OBLIGATION_FIX[o.Kind];
    if (fix.app === 'klubMember' && o.MemberID) return `member:${String(o.MemberID)}`;
    if (fix.app === 'decisions') return 'decisions';
    if (fix.srv(o)) return `console:${fix.srv(o) ?? ''}`;
    return 'outside';
};

const rng = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T,>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const randomRow = (r: () => number, i: number): ObligationRow => ({
    ObligationID: i, Kind: pick(r, OBLIGATION_KIND_CODES), Source: pick(r, ['data', 'calendar'] as const), Sensitive: pick(r, ['', 'medical', 'background'] as const),
    MemberID: pick(r, [null, 7]), UserID: null, PersonID: null, SubjectName: pick(r, ['Ivo Istekao', 'Ana']), Detail: pick(r, ['', 'oib', 'birth', 'unknown', 'name,address', '2026', '2026-11-30']),
    DueDate: pick(r, [null, '2026-12-15']), Status: pick(r, ['open', 'done', 'dismissed', 'resolved'] as ObligationStatus[]), FirstSeenOn: '2026-11-01', ResolvedOn: null,
    Reason: pick(r, ['', ...OBLIGATION_REASONS] as ObligationReason[]), Note: pick(r, ['', 'Na papiru.']), DecidedByName: pick(r, ['', 'Ana Horvat']), DecidedAt: null, Overdue: pick(r, [0, 1]),
});

describe('Obveze kluba: the answer, the kinds, the lines (A 282–285)', () => {
    it('Otvorene · Zatvorene · Sve: the old filters in their order (three: a Segment)', () => {
        assert.deepEqual([...OBLIGATION_FILTERS], ['open', 'closed', 'all']);
        assert.deepEqual(OBLIGATION_FILTERS.map((f) => tr(OBLIGATION_FILTER_KEY[f])), ['Otvorene', 'Zatvorene', 'Sve']);
    });

    it('the answer and its line carry the old counts\' three numbers in the old words', () => {
        const r = rng(3);
        for (let i = 0; i < 100; i += 1) {
            const c = { Open: Math.floor(r() * 50), Overdue: Math.floor(r() * 9), DueSoon: Math.floor(r() * 9), Done: 0, Dismissed: 0, Resolved: 0 };
            const a = obligationsAnswer(c, tr);
            const old = OLD_COUNTS.replace('{{open}}', String(c.Open)).replace('{{late}}', String(c.Overdue)).replace('{{soon}}', String(c.DueSoon));
            assert.equal(`${a.value.replace(':', '')} · ${a.line}`, old);
            assert.match(a.value, /^Otvoreno/, 'e2eTask25ui reads "Otvoreno" in klub-obligations-counts');
        }
        assert.equal(lookup(HR, 'obligations.counts'), undefined, 'the old one-line counts went');
    });

    it('the kinds in the API\'s order, only those with lines; the heading "name (n)", the source, "· datum je procjena", Propis', () => {
        const kind = (Code: ObligationKindRow['Code'], over: Partial<ObligationKindRow> = {}): ObligationKindRow => ({
            Code, Source: 'data', Sensitive: '', Regulation: '', RegulationUrl: '', Confirmed: 1, Note: '', SortOrder: 0, Open: 0, Overdue: 0, ...over,
        });
        const rows = [randomRow(rng(1), 1), randomRow(rng(2), 2)].map((o, i) => ({ ...o, Kind: i ? 'medical_expired' as const : 'aed_first_aid' as const }));
        const kinds = [kind('medical_expired'), kind('member_data'), kind('aed_first_aid', { Source: 'calendar', Confirmed: 0, Regulation: 'Pravilnik', RegulationUrl: 'https://narodne-novine.nn.hr/x' })];
        assert.deepEqual(obligationsByKind(kinds, rows).map((k) => k.kind.Code), ['medical_expired', 'aed_first_aid']);
        assert.deepEqual(obligationKindHeading(kinds[0], 1, tr), { title: 'Liječnička svjedodžba je istekla (1)', source: 'Iz podataka kluba' });
        assert.deepEqual(obligationKindHeading(kinds[2], 2, tr), { title: 'AED i prva pomoć (2)', source: 'Iz kalendara zakona (podsjetnik) · datum je procjena' });
        assert.deepEqual(obligationRegulation(kinds[2], tr), { title: 'Propis: Pravilnik', url: 'https://narodne-novine.nn.hr/x' });
        assert.deepEqual(obligationRegulation(kind('member_data', { Regulation: 'ZoU' }), tr), { title: 'Propis: ZoU', url: null });
        assert.equal(obligationRegulation(kinds[0], tr), null);
    });

    it('a line\'s meta is the old line, word for word, and its state is in words with its tone (3 000 random lines)', () => {
        const r = rng(5);
        for (let i = 0; i < 3000; i += 1) {
            const o = randomRow(r, i);
            assert.equal(obligationMeta(o, tr, day), oldMeta(o));
            const row = obligationRow(o, tr, day);
            assert.equal(row.line, [oldMeta(o), o.Note].filter(Boolean).join('\n'), 'the note under it, as the old italic line');
            const s = obligationState(o, tr);
            if (o.Status === 'open') assert.deepEqual(s, o.Overdue === 1 ? { word: 'kasni', tone: 'bad' } : null);
            else assert.deepEqual(s, { word: OLD_STATUS[o.Status], tone: o.Status === 'dismissed' ? null : 'good' });
            assert.equal(row.value, s?.word ?? null);
        }
    });
});

describe('Obveze kluba: a line\'s page decides as before (A 286)', () => {
    it('the buttons are off exactly when the old ones were, and say why (every combination)', () => {
        const base = randomRow(rng(9), 1);
        for (const Sensitive of ['', 'medical', 'background'] as const) {
            for (const reason of ['', ...OBLIGATION_REASONS] as ObligationReason[]) {
                for (const note of ['', '  ', 'x']) {
                    for (const busy of [false, true]) {
                        const o = { ...base, Sensitive };
                        const d = obligationDecide(o, reason, note, busy);
                        assert.equal(d.doneOff, oldDoneOff(o, reason, busy));
                        assert.equal(d.dismissOff, oldDismissOff(o, reason, note, busy));
                        if (!busy && (d.doneOff || d.dismissOff)) assert.ok(d.reasonKey, 'an off button says why');
                        if (!d.doneOff && !d.dismissOff) assert.equal(d.reasonKey, null);
                    }
                }
            }
        }
        assert.equal(tr('app:obligations.needReason'), 'Odaberite razlog.');
        assert.equal(tr('app:obligations.needReasonOrNote'), 'Za Odbacite odaberite razlog ili upišite bilješku.');
    });

    it('WHAT IS SENT is the old call\'s: no reason when reopened, no note when reopened or on a sensitive line', () => {
        const r = rng(13);
        for (let i = 0; i < 1000; i += 1) {
            const o = randomRow(r, i);
            const status = pick(r, ['done', 'dismissed', 'open'] as const);
            const reason = pick(r, ['', ...OBLIGATION_REASONS] as ObligationReason[]);
            const note = pick(r, ['', 'Bilješka.']);
            assert.deepEqual(obligationDecideBody(o, status, reason, note), oldSent(o, status, reason, note));
            assert.equal(obligationSensitive(o), o.Sensitive !== '');
        }
    });

    it('where it is put right: the member, Odluke, the console\'s path or outside the app -- as the old panel, every kind', () => {
        const r = rng(17);
        for (const Kind of OBLIGATION_KIND_CODES) {
            for (const MemberID of [null, 7]) {
                const o = { ...randomRow(r, 1), Kind, MemberID };
                const f = obligationFix(o);
                const got = f.kind === 'member' ? `member:${String(f.memberID)}` : f.kind === 'console' ? `console:${f.path}` : f.kind;
                assert.equal(got, oldFix(o), `${Kind} ${String(MemberID)}`);
            }
        }
    });

    it('Vratite na otvorene for a done or dismissed line only (resolved in the data has none, as before)', () => {
        assert.deepEqual((['open', 'done', 'dismissed', 'resolved'] as const).map((Status) => obligationReopens({ Status })), [false, true, true, false]);
    });

    it('Što je ovo? holds the old intro and footnote; the new texts are in both languages', () => {
        assert.deepEqual([...OBLIGATIONS_WHAT_IS], ['app:obligations.intro', 'app:obligations.logged']);
        for (const k of ['countOpen', 'countsLine', 'needReason', 'needReasonOrNote', 'dueLabel', 'stateLabel', 'decidedBy', 'noteShort', 'refreshed', 'sensitiveNote']) {
            assert.equal(typeof lookup(HR, `obligations.${k}`), 'string', `HR obligations.${k}`);
            assert.equal(typeof lookup(EN, `obligations.${k}`), 'string', `EN obligations.${k}`);
        }
    });
});

describe('Obveze kluba: the screen\'s source', () => {
    const src = code('screens/KlubObligationsScreen/index.tsx');

    it('THE READS AS BEFORE: on opening and per filter, a pull and Osvježite (refresh, then the list), after a decision; no socket, no return', () => {
        assert.equal(src.match(/svc\.list\(/g)?.length, 1);
        assert.match(src, /\}, \[clubID, filter\]\);\s*useEffect\(\(\) => \{ void load\(\); \}, \[load\]\);/);
        assert.match(src, /const r = await svc\.refresh\(clubID\);[^]*?await load\(\);/);
        assert.match(src, /onRefresh=\{\(\) => void refresh\(\)\}/);
        assert.match(src, /<Row title=\{t\('obligations\.refresh'\)\} chevron=\{false\} onPress=\{\(\) => void refresh\(\)\} testID="klub-obligations-refresh" \/>/);
        assert.match(src, /const r = await svc\.decide\(o\.ObligationID, status, sentReason, sentNote\);[^]*?await load\(\);/);
        for (const gone of ['useRealtimeStore', 'bumpCounter', 'useOnTopAgain', 'useSwipeBackLive', 'setInterval', 'setTimeout']) assert.ok(!src.includes(gone), gone);
        assert.equal(src.match(/void load\(\)/g)?.length, 2, 'the effect and the retry row');
    });

    it('on the blocks: a Segment, the answer, a heading per kind, a Row per line → its page with Choice reasons and the bottom pair', () => {
        assert.match(src, /<Segment<ObligationsFilter> options=/);
        assert.match(src, /testID="klub-obligations-filter" \/>/);
        assert.match(src, /<PageAnswer value=\{answer\.value\} line=\{answer\.line\} testID="klub-obligations-counts" \/>/);
        assert.match(src, /testID=\{`klub-obligations-kind-\$\{kind\.Code\}`\}/);
        assert.match(src, /testID=\{`klub-obligation-\$\{String\(o\.ObligationID\)\}-toggle`\}/);
        assert.match(src, /<Choice key=\{r\} label=\{t\(OBLIGATION_REASON_KEY\[r\]\)\} chosen=\{reason === r\} onPress=\{\(\) => setReason\(reason === r \? '' : r\)\}/);
        assert.match(src, /<BottomButton label=\{t\('obligations\.done'\)\} disabled=\{d\.doneOff\}/);
        assert.match(src, /beside=\{\{ label: t\('obligations\.dismiss'\), look: 'secondary', disabled: d\.dismissOff/);
        assert.match(src, /testID=\{`\$\{id\}-reopen`\}/);
        assert.match(src, /<WhatIsRow name="obligations\.title" texts=\{OBLIGATIONS_WHAT_IS\}/);
        for (const gone of ['TouchableOpacity', 'ScrollView', 'chip', 'ChildrenScreen/styles', 'fontSize', 'height:', 'linkColor']) assert.ok(!src.includes(gone), gone);
    });

    it('the testIDs e2eTask25ui reads are where they were', () => {
        const s25 = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask25ui.sh'), 'utf8');
        for (const id of ['klub-obligations-screen', 'klub-obligations-kind-medical_expired', 'klub-obligations-kind-background_check', 'klub-obligations-counts']) {
            assert.ok(s25.includes(id), id);
        }
        assert.match(src, /testID="klub-obligations-screen"/);
    });

    it('AppContent hands it the member, Odluke, Što je ovo? and the help', () => {
        const app = code('App.tsx');
        assert.match(app, /<KlubObligationsScreen\s+onClose=\{popScreen\}\s+onOpenMember=\{\(memberID\) => pushScreen\(\{ screen: 'klubMember', memberID \}\)\}\s+onOpenDecisions=\{\(\) => pushScreen\(\{ screen: 'decisions' \}\)\}\s+onOpenWhatIs=\{screenProps\.onOpenWhatIs\}\s+onOpenHelp=\{onOpenHelp\}/);
    });
});
