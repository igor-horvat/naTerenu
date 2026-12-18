import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { POLL_LIMITS, type PollOptionsAccess, type PollPreview } from '@library/services/glasService';
import {
    AUDIENCES, DURATIONS, FORM_STEPS, POLL_AUDIENCE_KEY, addOption, audienceLine, audienceOf, draftDirty, emptyDraft, fromSummary, howLine, nextStep,
    nobody, openFromSummary, optionsLine, optionsValid, pollCreateInput, prefillDraft, previewLines, previewWanted, removeOption, scopeEmpty, scopesOf,
    shownAudiences, stackAfter, stackBack, stepReason, toggleID, type FormStep, type PollDraft,
} from '../pollFormSteps';

/**
 * Task 57 (docs/LAYOUT-ONE-HAND.md §2 "Glas kluba", R9, §7.1 found 2 and 3, Appendix A.19 items 191–193): Nova anketa one question
 * per screen as utils/pollFormSteps.ts works it out, held against THE OLD FORM'S CODE (screens/KlubPollFormScreen, copied below as
 * it stood on 2026-12-08): the first state and the prefill, WHAT IS SENT field for field (the `create` body and the audience), why
 * it cannot be sent in the old order (with "Odaberite sekcije." for Sekcije now), the walk and the way back (leaving with a draft
 * asks), the summary's lines. And the form's source: one step per page, the blocks, the testIDs it had.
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

const opts = (over: Partial<PollOptionsAccess['access']> = {}, groups: PollOptionsAccess['groups'] = [{ GroupID: 7, Name: 'U11', SectionID: 1, Members: 12 }]): PollOptionsAccess => ({
    access: { Role: 'coach', Scopes: 'groups', MayBoard: 0, ClubStatus: 'active', CanSend: 1, ...over },
    sections: [{ SectionID: 1, Sport: 'Nogomet' }, { SectionID: 2, Sport: 'Košarka' }],
    groups,
});
const preview = (over: Partial<PollPreview> = {}): PollPreview => ({ People: 23, Parents: 20, Players: 3, Coaches: 0, Board: 0, HelpersLeftOut: 2, Push: 15, SendCode: 0, ...over });

// THE OLD FORM (screens/KlubPollFormScreen/index.tsx, 2026-12-08): its first state, its prefill, its `blocked`, its send.
type AudienceKey = 'ToParents' | 'ToPlayers' | 'ToCoaches' | 'ToBoard';
interface Old { question: string; options: string[]; multiple: boolean; anonymous: boolean; resultsWhen: 'answered' | 'closed'; days: number; scope: 'club' | 'sections' | 'groups'; sectionIDs: number[]; groupIDs: number[]; to: Record<AudienceKey, boolean> }
const oldFirst = (): Old => ({ question: '', options: ['', ''], multiple: false, anonymous: false, resultsWhen: 'answered', days: 7, scope: 'groups', sectionIDs: [], groupIDs: [], to: { ToParents: true, ToPlayers: true, ToCoaches: false, ToBoard: false } });
const oldPrefill = (s: Old, o: PollOptionsAccess): Old => (o.access.Scopes.includes('club') ? { ...s, scope: 'club' } : o.groups.length === 1 ? { ...s, groupIDs: [o.groups[0].GroupID] } : s);
const oldAudience = (s: Old) => ({ Scope: s.scope, SectionIDs: s.sectionIDs, GroupIDs: s.groupIDs, ToParents: s.to.ToParents ? 1 : 0, ToPlayers: s.to.ToPlayers ? 1 : 0, ToCoaches: s.to.ToCoaches ? 1 : 0, ToBoard: s.to.ToBoard ? 1 : 0 });
const oldBlocked = (s: Old, p: PollPreview | null): string | null => {
    const cleaned = s.options.map((o) => o.trim());
    const filled = cleaned.filter(Boolean);
    const dup = new Set(filled.map((o) => o.toLocaleLowerCase('hr'))).size !== filled.length;
    const scopeEmpty_ = (s.scope === 'sections' && s.sectionIDs.length === 0) || (s.scope === 'groups' && s.groupIDs.length === 0);
    const nobody_ = !(['ToParents', 'ToPlayers', 'ToCoaches', 'ToBoard'] as const).some((k) => s.to[k]);
    return s.question.trim().length < POLL_LIMITS.questionMin ? 'polls.form.needQuestion'
        : filled.length < POLL_LIMITS.optionsMin || filled.length !== cleaned.length || dup ? 'polls.form.needOptions'
            : scopeEmpty_ ? 'polls.form.needScope'
                : nobody_ ? 'polls.form.needAudience'
                    : p && p.SendCode !== 0 ? `translation:errorcode.${String(p.SendCode)}`
                        : p && p.People === 0 ? 'polls.form.nobody' : null;
};
const oldSend = (s: Old, now: number) => {
    const closes = new Date(now + s.days * 86_400_000);
    closes.setMinutes(0, 0, 0);
    const filled = s.options.map((o) => o.trim()).filter(Boolean);
    return { Question: s.question.trim(), Options: filled, Multiple: s.multiple ? 1 : 0, Anonymous: s.anonymous ? 1 : 0, ResultsWhen: s.resultsWhen, ClosesAt: closes.toISOString() };
};
const keyOnly = (key: string) => key;

// A small deterministic random source, so a failure is the same every run.
let seed = 571;
const rnd = (): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const coin = (): boolean => rnd() < 0.5;
const randomDraft = (): PollDraft => ({
    question: pick(['', 'ab', ' Koji termin? ', 'Boja majica']),
    options: Array.from({ length: 2 + Math.floor(rnd() * 3) }, () => pick(['', 'Da', 'da', ' Ne ', 'Možda', 'DA'])),
    multiple: coin(), anonymous: coin(), resultsWhen: pick(['answered', 'closed'] as const), days: pick(DURATIONS),
    scope: pick(['club', 'sections', 'groups'] as const), sectionIDs: coin() ? [] : [1], groupIDs: coin() ? [] : [7, 9],
    to: { ToParents: coin(), ToPlayers: coin(), ToCoaches: coin(), ToBoard: coin() },
});

describe('Nova anketa: what is sent and why not, as the old form (A 191–193)', () => {
    it('the first state and the prefill are the old form\'s: the whole club where offered, else a coach\'s only group', () => {
        assert.deepEqual(emptyDraft(), oldFirst());
        for (const o of [opts({ Scopes: 'club,sections,groups', MayBoard: 1, Role: 'president' }), opts(), opts({}, []), opts({}, [{ GroupID: 7, Name: 'U11', SectionID: 1, Members: 12 }, { GroupID: 9, Name: 'U9', SectionID: 1, Members: 8 }])]) {
            assert.deepEqual(prefillDraft(emptyDraft(), o), oldPrefill(oldFirst(), o));
        }
        assert.deepEqual(scopesOf(null), ['groups']);
        assert.deepEqual(scopesOf(opts({ Scopes: 'club,sections,groups' })), ['club', 'sections', 'groups']);
        assert.deepEqual(shownAudiences(opts()), ['ToParents', 'ToPlayers', 'ToCoaches']);
        assert.deepEqual(shownAudiences(opts({ MayBoard: 1 })), [...AUDIENCES]);
    });

    it('WHAT IS SENT, over many drafts: the create body and the audience field for field, the closing time at the full hour', () => {
        const now = Date.UTC(2026, 11, 8, 17, 37, 12);
        for (let i = 0; i < 500; i++) {
            const d = randomDraft();
            assert.deepEqual(pollCreateInput(d, now), oldSend(d, now));
            assert.deepEqual(audienceOf(d), oldAudience(d));
        }
        const sent = pollCreateInput({ ...emptyDraft(), question: ' Koji termin? ', options: [' Srijeda ', 'Subota'], days: 3 }, now);
        assert.equal(new Date(sent.ClosesAt).getMinutes(), 0);
        assert.deepEqual(sent.Options, ['Srijeda', 'Subota']);
        assert.equal(sent.Question, 'Koji termin?');
    });

    it('why it cannot be sent: the old order and words on the summary; "Odaberite sekcije." for Sekcije (it said "Odaberite grupe.")', () => {
        for (let i = 0; i < 600; i++) {
            const d = randomDraft();
            const p = pick([null, preview(), preview({ SendCode: 117009 }), preview({ People: 0 })]);
            const old = oldBlocked(d, p);
            const now = stepReason('summary', d, p, keyOnly);
            const want = old === 'polls.form.needScope' && d.scope === 'sections' ? 'polls.form.needSections' : old;
            assert.equal(now, want, JSON.stringify(d));
        }
        assert.equal(tr('polls.form.needSections'), 'Odaberite sekcije.');
        assert.equal(tr('polls.form.needScope'), 'Odaberite grupe.');
    });

    it('each step asks only what it holds; Kako? has nothing to ask', () => {
        const d = { ...emptyDraft(), scope: 'groups' as const };
        assert.equal(stepReason('question', d, null, keyOnly), 'polls.form.needQuestion');
        assert.equal(stepReason('options', d, null, keyOnly), 'polls.form.needOptions');
        assert.equal(stepReason('audience', d, null, keyOnly), 'polls.form.needScope');
        assert.equal(stepReason('audience', { ...d, scope: 'sections' }, null, keyOnly), 'polls.form.needSections');
        assert.equal(stepReason('audience', { ...d, scope: 'club', to: { ToParents: false, ToPlayers: false, ToCoaches: false, ToBoard: false } }, null, keyOnly), 'polls.form.needAudience');
        assert.equal(stepReason('how', d, preview({ SendCode: 117009 }), keyOnly), null);
        assert.equal(stepReason('question', { ...d, question: 'Koji?' }, null, keyOnly), null);
        assert.equal(stepReason('options', { ...d, options: ['Da', 'Ne'] }, null, keyOnly), null);
        assert.equal(optionsValid(['Da', 'da']), false);
        assert.equal(optionsValid(['Da', '']), false);
        assert.equal(optionsValid(['Da', 'Ne', 'Možda']), true);
    });

    it('the preview is asked only with the options and an audience; the scope and the switches as the old chips', () => {
        assert.equal(previewWanted(null, { ...emptyDraft(), scope: 'club' }), false);
        assert.equal(previewWanted(opts(), emptyDraft()), false, 'no group yet');
        assert.equal(previewWanted(opts(), { ...emptyDraft(), groupIDs: [7] }), true);
        assert.equal(scopeEmpty({ scope: 'club', sectionIDs: [], groupIDs: [] }), false);
        assert.equal(nobody({ to: { ToParents: false, ToPlayers: false, ToCoaches: false, ToBoard: false } }), true);
        assert.deepEqual(toggleID([7], 9), [7, 9]);
        assert.deepEqual(toggleID([7, 9], 7), [9]);
        assert.deepEqual(addOption(['a', 'b']), ['a', 'b', '']);
        assert.equal(addOption(Array.from({ length: 10 }, () => 'x')).length, 10);
        assert.deepEqual(removeOption(['a', 'b', 'c'], 1), ['a', 'c']);
        assert.deepEqual(removeOption(['a', 'b'], 0), ['a', 'b']);
    });
});

describe('Nova anketa: one question per screen (R9)', () => {
    it('the walk: Pitanje → Odgovori → Kome? → Kako? → the summary, whose button asks the poll', () => {
        assert.deepEqual([...FORM_STEPS], ['question', 'options', 'audience', 'how', 'summary']);
        let s: FormStep[] = ['question'];
        for (const want of ['options', 'audience', 'how', 'summary']) { s = stackAfter(s); assert.equal(s[s.length - 1], want); }
        assert.equal(nextStep('summary'), null);
        assert.deepEqual(stackAfter(s), s);
    });

    it('a summary row opens its step over the summary; its Gotovo goes back to the summary', () => {
        const summary: FormStep[] = ['question', 'options', 'audience', 'how', 'summary'];
        const open = openFromSummary(summary, 'options');
        assert.equal(fromSummary(open), true);
        assert.equal(fromSummary(summary), false);
        assert.deepEqual(stackAfter(open), summary);
    });

    it('Natrag goes back one step; from the first, leaving with something typed asks (it was lost unasked), else it closes', () => {
        assert.deepEqual(stackBack(['question', 'options'], emptyDraft()), ['question']);
        assert.equal(stackBack(['question'], emptyDraft()), 'close');
        assert.equal(stackBack(['question'], { ...emptyDraft(), question: 'Koji?' }), 'leave');
        assert.equal(stackBack(['question'], { ...emptyDraft(), options: ['', 'Da'] }), 'leave');
        assert.equal(draftDirty({ ...emptyDraft(), days: 30, anonymous: true }), false, 'a changed choice alone is not worth a question');
    });

    it('the summary\'s lines and the preview\'s, in words', () => {
        const d: PollDraft = { ...emptyDraft(), question: 'Koji?', options: ['Plava', ' Zelena', ''], groupIDs: [7] };
        assert.equal(optionsLine(d, tr), 'Plava · Zelena');
        assert.equal(audienceLine(opts(), d, tr), 'U11 · roditelji, igrači');
        assert.equal(audienceLine(opts({ Scopes: 'club,sections,groups' }), { ...d, scope: 'club' }, tr), 'Cijeli klub · roditelji, igrači');
        assert.equal(howLine(d, tr), 's imenom · jedan odgovor · rezultati nakon odgovora · otvorena 7 d.');
        assert.deepEqual(previewLines(preview(), tr), ['Anketu će dobiti 23 osoba (svatko jednom)', 'Pratnja ne dobiva ankete: izostavljeno 2.']);
        assert.deepEqual(previewLines(preview({ HelpersLeftOut: 0 }), tr)[1], null);
    });

    it('the parents\' audience says "Roditelji i skrbnici", as its hint (pratnja gets no polls); the announcements\' keeps "Roditelji i pratnja"', () => {
        assert.equal(tr(POLL_AUDIENCE_KEY.ToParents), 'Roditelji i skrbnici');
        assert.equal(trOf(EN)(POLL_AUDIENCE_KEY.ToParents), 'Parents and guardians');
        assert.match(tr('polls.form.parentsHint'), /pratnja ne dobiva ankete/);
        assert.equal(tr('ann.audience.parents'), 'Roditelji i pratnja');
    });
});

describe('the form\'s source (task 57)', () => {
    const src = code('screens/KlubPollFormScreen/index.tsx');

    it('sends exactly today\'s body, once, from the summary', () => {
        assert.equal((src.match(/svc\.create\(/g) ?? []).length, 1);
        assert.match(src, /svc\.create\(clubID, pollCreateInput\(draft\), audienceOf\(draft\)\)/);
        assert.match(src, /if \(busy \|\| stepReason\('summary', draft, preview, t\)\) return;/);
    });

    it('a step per page, each with its bottom button; leaving with a draft asks', () => {
        for (const step of FORM_STEPS) assert.match(src, new RegExp(`case '${step}':`), step);
        assert.match(src, /testID=\{last \? 'klub-poll-send' : `klub-poll-\$\{step\}-next`\}/);
        assert.match(src, /question=\{t\('chat\.pollDiscardTitle'\)\}/);
        assert.match(src, /testID="klub-poll-leave-ask"/);
    });

    it('the testIDs the old form had stay on what does the same', () => {
        for (const id of ['klub-poll-form', 'klub-poll-question', 'klub-poll-option-add', 'klub-poll-multiple', 'klub-poll-anonymous', 'klub-poll-preview', 'klub-poll-blocked']) {
            assert.ok(src.includes(`"${id}"`), id);
        }
        for (const re of [/testID=\{`klub-poll-option-\$\{i\}`\}/, /testID=\{`klub-poll-option-remove-\$\{i\}`\}/, /testID=\{`klub-poll-section-\$\{x\.SectionID\}`\}/,
            /testID=\{`klub-poll-group-\$\{g\.GroupID\}`\}/, /testID=\{`klub-poll-\$\{k\}`\}/, /testID=\{`klub-poll-days-\$\{n\}`\}/, /testID="klub-poll-results"/, /testID="klub-poll-scope"/]) {
            assert.match(src, re);
        }
    });

    it('every text it uses is in both languages', () => {
        for (const k of ['polls.form.parents', 'polls.form.needSections', 'polls.form.audienceAsk', 'polls.form.howAsk', 'polls.form.rowOptions', 'polls.form.rowHow',
            'polls.form.afterAnswer', 'polls.form.afterClose', 'polls.form.openForValue', 'polls.form.done', 'chat.pollDiscardTitle', 'chat.pollDiscardBody', 'chat.discardOk']) {
            assert.equal(typeof lookup(HR, k), 'string', `HR ${k}`);
            assert.equal(typeof lookup(EN, k), 'string', `EN ${k}`);
        }
    });
});
