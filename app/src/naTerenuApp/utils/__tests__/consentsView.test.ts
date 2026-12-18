import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ALL_PURPOSES, type AnyPurpose } from '@library/legal/consentPurposes';
import type { ConsentHistoryRow, ConsentState, MemberConsents, MyConsents } from '@library/services/consentsService';
import {
    afterAnswer, answerChoices, answerWord, askStepLine, askText, asksShown, consentMemberRow, historyLine, isRequired, listWhatIs, memberWhatIs, missingItems,
    purposeRowKind, purposeTitle, readOnlyKey, readOnlyNote, readText, saveReason, stateLine, stateTone, textsList, versionLine,
} from '../consentsView';

/**
 * Task 58 (docs/LAYOUT-ONE-HAND.md §2 "Članarine, Uplatnica, Privole", §4, §6 22, Appendix A.21 items 208–213): Privole as
 * utils/consentsView.ts works it out, held against THE OLD SCREEN (2026-12-09, its rules copied below): the list's words, who
 * may sign and why not (the API's `CanSign`), the states in words, the texts and their versions, and **WHAT SPREMITE ODGOVORE
 * SENDS = THE OLD CALL** (3 000 random sets of missing purposes and answers) -- only an optional purpose's "ne" is now chosen,
 * never assumed. And the sources: one question per screen, the switch rows sent at once, the testIDs e2eTask11ui drives.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const raw = (rel: string) => readFileSync(join(root, rel), 'utf8');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const tr = trOf(HR);
const when = (v: unknown) => (typeof v === 'string' && v ? `${Number(v.slice(8, 10))}. ${Number(v.slice(5, 7))}. ${v.slice(0, 4)}.` : '');

// A seeded random, so a failure can be repeated.
let seed = 58;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

// ── the old screen's rules, copied (screens/ConsentsScreen before task 58) ────────────────────────────────────────────────
const oldSave = (missing: AnyPurpose[], pending: Record<string, boolean>): { error: string } | { items: Array<{ Purpose: AnyPurpose; Given: 0 | 1 }> } => {
    if (missing.some((p) => (p === 'notice' || p === 'rules') && !pending[p])) return { error: 'consents.errRequired' };
    return { items: missing.map((p) => ({ Purpose: p, Given: (p === 'notice' || p === 'rules' || pending[p]) ? 1 : 0 })) };
};
const oldStateLine = (s: ConsentState, t: typeof tr): string => {
    if (s.State === 'none') return t('consents.stateNone');
    const base = s.State === 'given' ? t('consents.stateGiven', { date: when(s.SignedAt) }) : t('consents.stateRefused', { date: when(s.SignedAt) });
    return `${base}${s.SignedByName ? ` · ${s.SignedByName}` : ''}${s.Outdated === 1 ? ` · ${t('consents.outdated')}` : ''}`;
};

const state = (p: AnyPurpose, over: Partial<ConsentState> = {}): ConsentState => ({
    Purpose: p, State: 'given', Required: isRequired(p) ? 1 : 0, Outdated: 0, Version: '2026-11-12', SignedAt: '2026-12-02T10:00:00Z', SignedByName: 'Ana Horvat', ...over,
});
const one = (over: Partial<MemberConsents> = {}): MemberConsents => ({
    member: { MemberID: 5, ClubID: 1, ClubName: 'NK Primjer', Name: 'Luka', Surname: 'Horvat', Level: 'full', CanSign: 1, WhyNot: '' },
    states: ALL_PURPOSES.map((p) => state(p)),
    missing: [],
    texts: ALL_PURPOSES.map((p) => ({ Purpose: p, Version: '2026-11-12', Title: `T ${p}`, Body: [`${p} 1`, `${p} 2`], Required: isRequired(p) ? 1 : 0 })),
    rules: { RulesText: '1. Na vrijeme.\n2. Pristojno.', HasRulesFile: 1, RulesFileName: 'Pravila.pdf', RulesVersion: '2026-11-01 09:00:00', Slug: 'nk-primjer', FormOpen: 0 },
    history: [],
    Draft: 1,
    ...over,
});

describe('Privole: the list (A 208)', () => {
    it('each member a row with the old card\'s words: what is missing (in red, with its words) or how many are on', () => {
        const m = (over: Partial<MyConsents['members'][number]> = {}): MyConsents['members'][number] => ({
            MemberID: 5, ClubID: 1, ClubName: 'NK Primjer', Name: 'Luka', Surname: 'Horvat', Level: 'full', CanSign: 1, WhyNot: '',
            States: ALL_PURPOSES.map((p) => state(p, { State: p === 'social_media' ? 'refused' : 'given' })), Missing: [], ...over,
        });
        assert.deepEqual(consentMemberRow(m(), tr), { title: 'Luka Horvat', line: 'NK Primjer', value: 'Uključeno 5 od 6 neobaveznih privola', valueTone: null });
        assert.deepEqual(consentMemberRow(m({ Level: 'own', Missing: ['live_stream', 'notice'] }), tr), {
            title: 'Luka Horvat', line: 'NK Primjer · ja', value: 'Nedostaje odgovora: 2', valueTone: 'bad',
        });
        assert.deepEqual(listWhatIs(true), ['app:consents.lead', 'app:consents.draftNote']);
        assert.deepEqual(listWhatIs(false), ['app:consents.lead']);
    });
});

describe('a member (A 209–213)', () => {
    it('who may sign is the API\'s CanSign; a reader sees why, in the old words', () => {
        assert.equal(readOnlyNote({ CanSign: 1, WhyNot: '' }, tr), null);
        assert.match(readOnlyNote({ CanSign: 0, WhyNot: 'minor' }, tr) ?? '', /^Do 18\. godine privole za vas potpisuje roditelj ili skrbnik\./);
        assert.match(readOnlyNote({ CanSign: 0, WhyNot: 'adult' }, tr) ?? '', /^Član je punoljetan/);
        assert.equal(readOnlyNote({ CanSign: 0, WhyNot: '' }, tr), tr('consents.whyNot'));
        assert.equal(readOnlyKey({ CanSign: 0, WhyNot: 'minor' }), 'app:consents.whyMinor');
        assert.equal(readOnlyKey({ CanSign: 1, WhyNot: 'minor' }), null);
    });

    it('Čeka vaš odgovor only for who may sign with something missing (the old card\'s rule)', () => {
        assert.equal(asksShown({ CanSign: 1 }, ['live_stream']), true);
        assert.equal(asksShown({ CanSign: 1 }, []), false);
        assert.equal(asksShown({ CanSign: 0 }, ['live_stream']), false);
        assert.equal(asksShown(null, ['live_stream']), false);
    });

    it('one purpose per screen: Potvrđujem for the notice and the rules, Pristajem · Ne pristajem for the rest; then the next, then the last step', () => {
        assert.deepEqual(answerChoices('notice', tr), [{ id: 'yes', given: true, label: 'Potvrđujem' }]);
        assert.deepEqual(answerChoices('rules', tr).map((c) => c.label), ['Potvrđujem']);
        assert.deepEqual(answerChoices('live_stream', tr), [{ id: 'yes', given: true, label: 'Pristajem' }, { id: 'no', given: false, label: 'Ne pristajem' }]);
        assert.deepEqual(answerChoices('live_stream', trOf(EN)).map((c) => c.label), ['I agree', 'I do not agree']);
        const missing: AnyPurpose[] = ['live_stream', 'recording_archive'];
        assert.equal(afterAnswer(missing, 0), 1);
        assert.equal(afterAnswer(missing, 1), 'save');
        assert.equal(afterAnswer(['notice'], 0), 'save');
        assert.equal(askStepLine(0, 2, tr), 'Pitanje 1 od 2');
        // two missing answered: Pristajem (on the page), Pristajem (its level), Spremite odgovore = 3 taps, as the two switches and Spremite were
        let taps = 0;
        let at: number | 'save' = 0;
        while (at !== 'save') { taps += 1; at = afterAnswer(missing, at); }
        assert.equal(taps + 1, 3);
    });

    it('WHAT SPREMITE ODGOVORE SENDS = THE OLD CALL, item for item (3 000 random cases); an optional "ne" is chosen, never assumed', () => {
        for (let i = 0; i < 3000; i += 1) {
            const missing = ALL_PURPOSES.filter(() => rnd() < 0.45);
            if (missing.length === 0) continue;
            const pending: Record<string, boolean> = {};
            for (const p of missing) {
                const r = rnd();
                if (r < 0.85) pending[p] = isRequired(p) ? r < 0.8 : r < 0.42;
            }
            const was = oldSave(missing, pending);
            const reason = saveReason(missing, pending);
            if ('error' in was) {
                assert.equal(reason, 'app:consents.errRequired', JSON.stringify({ missing, pending }));
                continue;
            }
            const unanswered = missing.filter((p) => !isRequired(p) && pending[p] === undefined);
            if (unanswered.length) {
                // the old card saved these as "ne" unasked; now Spremite waits until each is answered
                assert.equal(reason, 'app:consents.answerAll');
                continue;
            }
            assert.equal(reason, null);
            assert.deepEqual(missingItems(missing, pending), was.items, JSON.stringify({ missing, pending }));
        }
        assert.deepEqual(missingItems(['notice', 'live_stream', 'recording_archive'], { notice: true, live_stream: true, recording_archive: false }), [
            { Purpose: 'notice', Given: 1 }, { Purpose: 'live_stream', Given: 1 }, { Purpose: 'recording_archive', Given: 0 },
        ]);
    });

    it('the last step lists each answer in the question\'s words', () => {
        const pending = { notice: true, live_stream: true, recording_archive: false };
        assert.equal(answerWord('notice', pending, tr), 'Potvrđujem');
        assert.equal(answerWord('live_stream', pending, tr), 'Pristajem');
        assert.equal(answerWord('recording_archive', pending, tr), 'Ne pristajem');
        assert.equal(answerWord('public_web', pending, tr), null);
    });

    it('Sve privole: a switch row exactly where the old switch could be used (optional and CanSign), else a row to its text', () => {
        for (const p of ALL_PURPOSES) {
            assert.equal(purposeRowKind(state(p), true), isRequired(p) ? 'open' : 'switch', p);
            assert.equal(purposeRowKind(state(p), false), 'open', p);
        }
    });

    it('a purpose\'s state in the old words, with its colour and its word', () => {
        const cases = [
            state('photos_internal'), state('social_media', { State: 'refused' }), state('live_stream', { State: 'none', SignedAt: null, SignedByName: '' }),
            state('public_web', { Outdated: 1 }), state('notice', { SignedByName: '' }),
        ];
        for (const t of [tr, trOf(EN)]) for (const s of cases) assert.equal(stateLine(s, t, when), oldStateLine(s, t));
        assert.equal(stateLine(state('social_media', { State: 'refused' }), tr, when), 'ne, od 2. 12. 2026. · Ana Horvat');
        assert.deepEqual(cases.map(stateTone), ['good', 'bad', null, 'good', 'good']);
    });

    it('the texts as before: a question\'s (the missing card\'s), a purpose\'s page (Sve privole\'s), each with its version', () => {
        const o = one();
        assert.deepEqual(askText('live_stream', o), { body: ['live_stream 1', 'live_stream 2'], version: '2026-11-12', draft: true });
        assert.deepEqual(askText('rules', o), { body: ['1. Na vrijeme.', '2. Pristojno.'], version: '2026-11-12', draft: false });
        assert.equal(askText('live_stream', one({ texts: [] })), null);
        assert.deepEqual(readText('rules', o), { body: ['1. Na vrijeme.', '2. Pristojno.'], version: '2026-11-01 09:00:00', draft: false });
        assert.equal(readText('rules', one({ rules: { ...o.rules, RulesText: '' } })), null);
        assert.deepEqual(readText('social_media', o), { body: ['social_media 1', 'social_media 2'], version: '2026-11-12', draft: true });
        assert.deepEqual(readText('social_media', one({ Draft: 0 }))?.draft, false);
        assert.equal(versionLine({ version: '2026-11-12', draft: true }, tr), 'nacrt, verzija teksta 2026-11-12');
        assert.equal(versionLine({ version: '2026-11-12', draft: false }, tr), 'verzija teksta 2026-11-12');
        assert.equal(purposeTitle('live_stream', o, tr), 'T live_stream');
        assert.equal(purposeTitle('live_stream', null, tr), 'Prijenos utakmica uživo');
        assert.deepEqual(textsList(o, tr).map((x) => x.purpose), [...ALL_PURPOSES]);
        assert.deepEqual(textsList(one({ texts: [], rules: { ...o.rules, RulesText: '' } }), tr), []);
    });

    it('Povijest: every row, "Društvene mreže kluba: ne" and who signed under which text', () => {
        const h = { ConsentID: 1, Purpose: 'social_media', Given: 0, TextVersion: '2026-11-12', SignedAt: '2026-12-07T09:00:00Z', SignedByName: 'Ana Horvat', SignedAs: 'guardian', Source: 'app' } as ConsentHistoryRow;
        assert.deepEqual(historyLine(h, tr, when), { title: 'Društvene mreže kluba: ne', line: '7. 12. 2026. · Ana Horvat · verzija teksta 2026-11-12' });
        assert.equal(historyLine({ ...h, TextVersion: '' }, tr, when).line, '7. 12. 2026. · Ana Horvat · verzija teksta –');
    });

    it('Što je ovo?: the lead, the first answers\' lead, the hints, why I only read, the drafts\' note; every text in HR and EN', () => {
        assert.deepEqual(memberWhatIs({ asks: true, whyKey: null, draft: true }), [
            'app:consents.lead', 'app:consents.missingLead', 'app:consents.switchHint', 'app:consents.historyHint', 'app:consents.draftNote',
        ]);
        assert.deepEqual(memberWhatIs({ asks: false, whyKey: 'app:consents.whyMinor', draft: false }), [
            'app:consents.lead', 'app:consents.switchHint', 'app:consents.historyHint', 'app:consents.whyMinor',
        ]);
        for (const set of [HR, EN]) {
            for (const k of ['answerYes', 'answerNo', 'answerConfirm', 'askStep', 'required', 'yourAnswers', 'answerAll', 'historyTitle', 'textsTitle', 'missingLead', 'missingHint']) {
                assert.equal(typeof set.consents[k], 'string', k);
            }
            assert.match(set.consents.askStep, /\{\{i\}\}.*\{\{n\}\}/);
        }
        // the old card's hint said an unanswered purpose is saved as "ne": not any more
        assert.doesNotMatch(HR.consents.missingHint, /isključeno bilježi se kao/);
        assert.doesNotMatch(EN.consents.missingHint, /leave off is recorded/);
    });
});

describe('the sources', () => {
    const screen = code('screens/ConsentsScreen/index.tsx');
    const app = code('App.tsx');
    const script = raw('../../../api/bin/e2eTask11ui.sh');

    it('the same two writes as before: a switch (one item) and Spremite odgovore (missingItems), each with the language and the app\'s name', () => {
        const sets = screen.match(/svc\.set\(/g) ?? [];
        assert.equal(sets.length, 2);
        assert.match(screen, /svc\.set\(memberID, \[\{ Purpose: purpose, Given: given \? 1 : 0 \}\], lang, 'naterenu'\)/);
        assert.match(screen, /svc\.set\(memberID, missingItems\(one\.missing, pending\), lang, 'naterenu'\)/);
        assert.match(screen, /const reason = saveReason\(one\.missing, pending\);/);
    });

    it('the same reads: the member on opening, the list on opening and quietly on top again', () => {
        assert.equal((screen.match(/svc\.mineGet\(/g) ?? []).length, 1);
        assert.match(screen, /useOnTopAgain\(\(\) => \{\s*if \(memberID\) return;/);
    });

    it('the blocks only: no system Switch, no TouchableOpacity, no literal font size; the questions as Choices, the switches as Rows', () => {
        assert.doesNotMatch(screen, /TouchableOpacity|\bSwitch\b|fontSize:|ConsentTextBlock/);
        assert.match(screen, /<Choice key=\{c\.id\}[^]*?testID=\{`consents-pending-\$\{p\}-\$\{c\.id\}`\} \/>/);
        assert.match(screen, /toggle=\{\{ on: s\.State === 'given', busy: busy === s\.Purpose, onChange: \(v\) => \{ void flip\(s\.Purpose, v\); \} \}\}/);
        assert.match(screen, /<BottomButton label=\{t\('consents\.saveMissing'\)\}[^]*?testID="consents-save-missing" \/>/);
        assert.doesNotMatch(code('screens/ConsentsScreen/styles.ts'), /height:|minHeight/);
    });

    it('the levels nest (Back, the swipe, Esc and VoiceOver\'s Z one level at a time); App hands it Što je ovo?', () => {
        assert.match(screen, /<SwipeBackWrapper parent=\{mainLevel\} onBack=\{back\}>\s*\{steps\.length > 0 \? nest\(0\) : null\}/);
        assert.match(app, /<ConsentsScreen[^]*?onOpenWhatIs=\{screenProps\.onOpenWhatIs\}\s*onOpenHelp=\{onOpenHelp\}/);
    });

    it('the testIDs e2eTask11ui drives, and its per-purpose steps', () => {
        for (const id of ['consents-screen', 'consents-member-screen', 'consents-states', 'consents-missing', 'consents-save-missing', 'consents-empty', 'consents-error',
            'consents-texts', 'consents-history-toggle', 'consents-history', 'consents-cannot-sign', 'consents-rules-file']) assert.ok(screen.includes(`"${id}"`), id);
        for (const id of ['consents-member-${', 'consents-state-${', 'consents-switch-${', 'consents-open-${', 'consents-row-${', 'consents-pending-${p}',
            'consents-text-${x.purpose}-read', 'consents-text-${s.purpose}-read-body', 'consents-history-${']) assert.ok(screen.includes(id), id);
        assert.match(script, /\$\(c consents-pending-live_stream-yes\),\$\(w consents-save-missing 20000\),\$\(c consents-save-missing\)/);
        assert.match(script, /\$\(c consents-texts\),\$\(w consents-text-social_media-read\),\$\(c consents-text-social_media-read\)/);
        assert.match(script, /\$\(c consents-switch-social_media\)/);
        assert.doesNotMatch(script, /\$\(sw consents-/);
    });
});
