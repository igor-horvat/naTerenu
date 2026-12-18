import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { MedicalIcon, MedicalListRow, MedicalStatus } from '@library/services/medicalService';
import {
    MEDICAL_FILTERS, MEDICAL_FILTER_KEY, MEDICAL_ICON_TONE, MEDICAL_LIST_WHAT_IS, medicalChoiceReads, medicalGroupName, medicalGroupRowShown, medicalListAnswer,
    medicalMemberRow, medicalStatusRowTitle, medicalStatusTestID,
} from '../medicalListView';

/**
 * Task 63 (docs/LAYOUT-ONE-HAND.md §2 "The board's records", Appendix A.30 items 279–281): Liječničke svjedodžbe as
 * utils/medicalListView.ts works it out, held against THE OLD SCREEN (screens/KlubMedicalScreen before task 63, its words copied
 * below): the counts' five numbers, the six statuses in their order with the chips' testIDs, every word of a member's card on 2 000
 * random rows; and the sources: THE LOGGED LOOKS EXACTLY AS BEFORE (one read on opening and per filter change, one per pull, one
 * per return -- none from Što je ovo? --, never the socket), the blocks only, the testIDs, AppContent's props.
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

// ── THE OLD SCREEN (2026-12-09, before task 63), copied as it was ──────────────────────────────────────────────────────────────
const OLD_COUNTS = {
    HR: 'Članova: {{total}} · istekla: {{expired}} · nema je: {{missing}} · uskoro istječe: {{expiring}} · unio roditelj: {{unconfirmed}}',
    EN: 'Members: {{total}} · expired: {{expired}} · missing: {{missing}} · running out: {{expiring}} · entered by a parent: {{unconfirmed}}',
} as const;
const OLD_FILTERS = ['', 'expired', 'missing', 'expiring', 'unconfirmed', 'valid'] as const;
const fill = (s: string, v: Record<string, number>) => s.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(v[n]));

const rng = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T,>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];

describe('Liječničke svjedodžbe: the answer, the filters, the rows (A 279–281)', () => {
    it('the answer and its line carry the old line\'s five numbers, word for word, in both languages', () => {
        for (const [lang, set] of [['HR', HR], ['EN', EN]] as const) {
            const tr = trOf(set);
            const r = rng(7);
            for (let i = 0; i < 200; i += 1) {
                const c = { Total: Math.floor(r() * 300), Valid: 0, Expiring: Math.floor(r() * 20), Expired: Math.floor(r() * 20), Missing: Math.floor(r() * 20), InGrace: 0, Unconfirmed: Math.floor(r() * 5), ConsentMissing: 0 };
                const a = medicalListAnswer(c, tr);
                assert.equal(`${a.value} · ${a.line}`, fill(OLD_COUNTS[lang], { total: c.Total, expired: c.Expired, missing: c.Missing, expiring: c.Expiring, unconfirmed: c.Unconfirmed }));
            }
        }
        assert.equal(lookup(HR, 'medical.counts'), undefined, 'the old one-line counts went');
    });

    it('Koje stanje?: the six statuses in the chips\' order, the chips\' words and testIDs; Stanje: names the one picked', () => {
        assert.deepEqual([...MEDICAL_FILTERS], [...OLD_FILTERS]);
        const tr = trOf(HR);
        assert.deepEqual(MEDICAL_FILTERS.map((f) => tr(MEDICAL_FILTER_KEY[f])), ['Svi', 'Istekla', 'Nema je', 'Uskoro istječe', 'Unio roditelj', 'Vrijedi']);
        assert.deepEqual(MEDICAL_FILTERS.map(medicalStatusTestID), OLD_FILTERS.map((f) => `klub-medical-status-${f || 'all'}`));
        assert.equal(medicalStatusRowTitle('', tr), 'Stanje: Svi');
        assert.equal(medicalStatusRowTitle('expired', trOf(EN)), 'Status: Expired');
    });

    it('Grupa: shows where the group chips showed (more than one group) or while one is picked; its name or "Sve grupe"', () => {
        const tr = trOf(HR);
        assert.equal(medicalGroupRowShown(0, 0), false);
        assert.equal(medicalGroupRowShown(1, 0), false);
        assert.equal(medicalGroupRowShown(2, 0), true);
        assert.equal(medicalGroupRowShown(1, 5), true);
        const groups = [{ GroupID: 5, Name: 'U11' }, { GroupID: 6, Name: 'U13' }];
        assert.equal(medicalGroupName(groups, 0, tr), 'Sve grupe');
        assert.equal(medicalGroupName(groups, 6, tr), 'U13');
        assert.equal(medicalGroupName(groups, 9, tr), 'Sve grupe');
    });

    it('a choice reads only when it changes the filter: one look per choice, as one chip tap (the same chip again read nothing)', () => {
        for (const f of MEDICAL_FILTERS) for (const g of MEDICAL_FILTERS) assert.equal(medicalChoiceReads(f, g), f !== g);
        assert.equal(medicalChoiceReads(0, 0), false);
        assert.equal(medicalChoiceReads(0, 5), true);
    });

    it('a member\'s row has every word of the old card, the status as the dot\'s word in its tone (2 000 random rows)', () => {
        const tr = trOf(HR);
        const r = rng(11);
        const statuses: MedicalStatus[] = ['valid', 'expiring', 'expired', 'missing'];
        const icons: MedicalIcon[] = ['ok', 'warn', 'bad'];
        for (let i = 0; i < 2000; i += 1) {
            const m = {
                MemberID: i, Name: pick(r, ['Luka', 'Ema', '']), Surname: pick(r, ['Horvat', 'Babić', '']), Groups: pick(r, ['U11', 'U11, U13', null, '']),
                Icon: pick(r, icons), Unconfirmed: pick(r, [0, 1]), ConsentMissing: pick(r, [0, 1]),
            } as Pick<MedicalListRow, 'MemberID' | 'Name' | 'Surname' | 'Groups' | 'Icon' | 'Unconfirmed' | 'ConsentMissing'>;
            const status = tr(`medical.status.${pick(r, statuses)}`);
            const dateLine = pick(r, ['Vrijedi do 1. 11. 2027.', 'Istekla 1. 11. 2026.', 'Nema svjedodžbe']);
            const v = medicalMemberRow(m, status, dateLine, tr);
            // the old card: the name; "U11 · Istekla"; "Istekla 1. 11. 2026. · unio roditelj · privola roditelja nije predana"
            const oldName = `${m.Surname} ${m.Name}`.trim();
            const oldMeta = [m.Groups || 'bez grupe', status].join(' · ');
            const oldLine = `${dateLine}${m.Unconfirmed === 1 ? ' · unio roditelj' : ''}${m.ConsentMissing === 1 ? ' · privola roditelja nije predana' : ''}`;
            assert.equal(v.title, oldName);
            assert.equal(v.value, status);
            assert.equal(v.valueTone, MEDICAL_ICON_TONE[m.Icon]);
            assert.equal(v.line, [m.Groups || 'bez grupe', oldLine].join(' · '));
            for (const w of [...oldMeta.split(' · '), ...oldLine.split(' · ')]) assert.ok(`${v.title} ${v.value} ${v.line}`.includes(w), w);
        }
        assert.deepEqual(MEDICAL_ICON_TONE, { ok: 'good', warn: 'warn', bad: 'bad' });
    });

    it('Što je ovo? holds the old footnote; the new texts are in both languages', () => {
        assert.deepEqual([...MEDICAL_LIST_WHAT_IS], ['app:medical.listHint']);
        for (const k of ['countTotal', 'countsLine', 'statusRow', 'whichStatus', 'listHint', 'listNone', 'allGroups', 'loadFailed']) {
            assert.equal(typeof lookup(HR, `medical.${k}`), 'string', `HR medical.${k}`);
            assert.equal(typeof lookup(EN, `medical.${k}`), 'string', `EN medical.${k}`);
        }
    });
});

describe('Liječničke svjedodžbe: the screen\'s source — the logged looks exactly as before', () => {
    const src = code('screens/KlubMedicalScreen/index.tsx');

    it('ONE read on opening and on each filter change (the effect on clubID, groupID, status), one per pull; never the socket', () => {
        assert.equal(src.match(/svc\.clubList\(/g)?.length, 2, 'the load and the return');
        assert.match(src, /\}, \[clubID, groupID, status\]\);\s*useEffect\(\(\) => \{ void load\(\); \}, \[load\]\);/);
        assert.match(src, /onRefresh=\{\(\) => \{ setRefreshing\(true\); void load\(\)\.finally\(\(\) => setRefreshing\(false\)\); \}\}/);
        for (const gone of ['useRealtimeStore', 'bumpCounter', 'setInterval', 'setTimeout', 'useFocusEffect', 'AppState']) assert.ok(!src.includes(gone), gone);
    });

    it('a choice that changes the filter is one look (the setState), the same one again none; then the level closes', () => {
        assert.match(src, /onPress=\{\(\) => \{ if \(medicalChoiceReads\(status, f\)\) setStatus\(f\); back\(\); \}\}/);
        assert.match(src, /onPress=\{\(\) => \{ if \(medicalChoiceReads\(groupID, 0\)\) setGroupID\(0\); back\(\); \}\}/);
        assert.match(src, /onPress=\{\(\) => \{ if \(medicalChoiceReads\(groupID, g\.GroupID\)\) setGroupID\(g\.GroupID\); back\(\); \}\}/);
    });

    it('ONE read per return, as before -- but none from Što je ovo? or the help, pages the old screen did not have', () => {
        assert.match(src, /useOnTopAgain\(\(\) => \{\s*const quiet = quietRef\.current;\s*quietRef\.current = false;\s*if \(!clubID \|\| quiet\) return;\s*void svc\.clubList\(/);
        assert.match(src, /const openWhatIs = \(p: WhatIsParams\) => \{ quietRef\.current = true; onOpenWhatIs\(p\); \};/);
        assert.match(src, /const openHelp = \(id\?: HelpArticleID\) => \{ quietRef\.current = true; onOpenHelp\(id\); \};/);
        assert.match(src, /<WhatIsRow name="medical\.listTitle" texts=\{MEDICAL_LIST_WHAT_IS\} onOpenWhatIs=\{openWhatIs\} onOpenHelp=\{openHelp\}/);
        assert.match(src, /onPress=\{\(\) => onOpenMember\(m\.MemberID\)\}/);
    });

    it('a failed read is a retry row, a deliberate tap; the levels are no reads', () => {
        assert.match(src, /<Row title=\{error\} line=\{t\('schedule\.retry'\)\} wrap onPress=\{\(\) => \{ setError\(null\); void load\(\); \}\} testID="klub-medical-error" \/>/);
        assert.doesNotMatch(src, /setLevels\([^)]*\);\s*void load/);
    });

    it('on the blocks: the club bar, the answer, Stanje: and Grupa: rows → their Choice pages, a Row per member with its dot; no chips, no sizes', () => {
        assert.match(src, /header=\{<>\{header\(onClose\)\}<KlubBar \/><\/>\}/);
        assert.match(src, /<PageAnswer value=\{answer\.value\} line=\{answer\.line\} testID="klub-medical-counts" \/>/);
        assert.match(src, /testID="klub-medical-status" \/>/);
        assert.match(src, /testID="klub-medical-group" \/>/);
        assert.match(src, /picture=\{<MedicalDot row=\{m\} \/>\}/);
        assert.match(src, /testID=\{`klub-medical-\$\{String\(m\.MemberID\)\}`\}/);
        assert.match(src, /testID=\{`klub-medical-group-\$\{String\(g\.GroupID\)\}`\}/);
        assert.match(src, /testID="klub-medical-screen"/);
        for (const gone of ['TouchableOpacity', 'ScrollView', 'chip', 'ChildrenScreen/styles', 'fontSize', 'height:']) assert.ok(!src.includes(gone), gone);
    });

    it('AppContent hands it the member, Što je ovo? and the help', () => {
        const app = code('App.tsx');
        assert.match(app, /<KlubMedicalScreen\s+onClose=\{popScreen\}\s+onOpenMember=\{\(memberID\) => pushScreen\(\{ screen: 'klubMember', memberID \}\)\}\s+onOpenWhatIs=\{screenProps\.onOpenWhatIs\}\s+onOpenHelp=\{onOpenHelp\}/);
    });
});
