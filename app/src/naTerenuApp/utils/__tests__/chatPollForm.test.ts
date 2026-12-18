import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
    CLOSE_CHOICES, POLL_STEPS, addOption, emptyPoll, nextStep, pollBack, pollDirty, pollInput, pollLevels, removeOption, stepReason,
    type PollDraft,
} from '../chatPollForm';

/**
 * Task 55 (docs/LAYOUT-ONE-HAND.md §2 "Nova anketa u razgovoru", R9, §7.1 found 2, Appendix A.16 item 158): the chat's poll form
 * one question per screen, from utils/chatPollForm.ts. Each step says why it cannot go on (Pošalji was greyed with no word);
 * Back goes a step at a time and asks before a draft is lost; WHAT IS SENT IS EXACTLY AS BEFORE (the old PollForm's body).
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const draft = (p: Partial<PollDraft> = {}): PollDraft => ({ ...emptyPoll(), ...p });

describe('the four questions', () => {
    it('Pitanje → Odgovori → Jedan ili više → Kada se zatvara, whose button sends', () => {
        assert.deepEqual([...POLL_STEPS], ['question', 'options', 'multiple', 'closes']);
        assert.equal(nextStep('question'), 'options');
        assert.equal(nextStep('multiple'), 'closes');
        assert.equal(nextStep('closes'), null);
    });

    it('a new form as before: no question, two empty answers, one answer, closed by hand', () => {
        assert.deepEqual(emptyPoll(), { question: '', options: ['', ''], multiple: false, close: 'none' });
    });

    it('why a step cannot go on, said above its button', () => {
        assert.equal(stepReason('question', draft()), 'chat.pollNeedQuestion');
        assert.equal(stepReason('question', draft({ question: '  ' })), 'chat.pollNeedQuestion');
        assert.equal(stepReason('question', draft({ question: 'Tko dolazi?' })), null);
        assert.equal(stepReason('options', draft({ options: ['Da', ''] })), 'chat.pollNeedOptions');
        assert.equal(stepReason('options', draft({ options: ['Da', 'da'] })), 'chat.pollNeedOptions');
        assert.equal(stepReason('options', draft({ options: ['Da', 'Ne', ''] })), null);
        assert.equal(stepReason('multiple', draft()), null);
        assert.equal(stepReason('closes', draft({ question: 'Q', options: ['Da', 'Ne'] })), null);
        assert.equal(stepReason('closes', draft({ options: ['Da', 'Ne'] })), 'chat.pollNeedQuestion');
        for (const k of ['chat.pollNeedQuestion', 'chat.pollNeedOptions', 'chat.pollMultipleAsk', 'chat.pollDiscardTitle', 'chat.pollDiscardBody']) {
            assert.equal(typeof lookup(locale('HR'), k), 'string', k);
            assert.equal(typeof lookup(locale('EN'), k), 'string', k);
        }
    });
});

describe('Back, and leaving with a draft (§7.1 found 2: it was lost unasked)', () => {
    it('a step back; from Pitanje: ask with something typed, else close', () => {
        const typed = draft({ question: 'Tko?' });
        assert.equal(pollBack('closes', typed), 'multiple');
        assert.equal(pollBack('options', typed), 'question');
        assert.equal(pollBack('question', typed), 'leave');
        assert.equal(pollBack('question', draft({ options: ['', 'Ne'] })), 'leave');
        assert.equal(pollBack('question', draft({ multiple: true, close: 'd1' })), 'close');
        assert.equal(pollBack('question', draft()), 'close');
        assert.equal(pollBack('leave', typed), 'question');
        assert.equal(pollDirty(draft({ question: ' ' })), false);
    });
    it('the levels drawn, bottom first; the question sits over Pitanje', () => {
        assert.deepEqual(pollLevels('question'), ['question']);
        assert.deepEqual(pollLevels('multiple'), ['question', 'options', 'multiple']);
        assert.deepEqual(pollLevels('leave'), ['question', 'leave']);
    });
});

describe('the answers: 2 to 10', () => {
    it('＋ Dodaj odgovor up to ten; Ukloni never under two', () => {
        let o = ['a', 'b'];
        for (let i = 0; i < 12; i++) o = addOption(o);
        assert.equal(o.length, 10);
        assert.deepEqual(removeOption(['a', 'b'], 0), ['a', 'b']);
        assert.deepEqual(removeOption(['a', 'b', 'c'], 1), ['a', 'c']);
    });
});

describe('what is sent is exactly the old form\'s body', () => {
    /** The old PollForm's submit, as it was. */
    const old = (question: string, options: string[], multiple: boolean, close: string, now: number) => {
        const hours = CLOSE_CHOICES.find((c) => c.key === close)?.hours ?? 0;
        return {
            Question: question.trim(),
            Options: options.map((o) => o.trim()).filter((o) => o !== ''),
            IsMultiple: multiple ? 1 : 0,
            ...(hours > 0 ? { CloseAt: new Date(now + hours * 3600 * 1000).toISOString() } : {}),
        };
    };
    it('every closing choice, one or several, trimmed, empties dropped', () => {
        const now = Date.UTC(2026, 11, 8, 18, 0, 0);
        for (const c of CLOSE_CHOICES) for (const multiple of [false, true]) {
            const d = draft({ question: ' Tko dolazi? ', options: [' Da ', '', 'Ne'], multiple, close: c.key });
            assert.deepEqual(pollInput(d, now), old(d.question, d.options, multiple, c.key, now), `${c.key} ${multiple}`);
        }
        assert.deepEqual(CLOSE_CHOICES.map((c) => [c.key, c.hours]), [['none', 0], ['h1', 1], ['d1', 24], ['d3', 72], ['w1', 168]]);
    });
});

describe('the form', () => {
    const form = code('screens/MessagesScreen/PollForm.tsx');
    const screen = code('screens/MessagesScreen/index.tsx');
    it('testIDs on every step (it had none), Pošalji the last step\'s bottom button, the discard question on the page', () => {
        for (const id of ['testID="chat-poll-form"', 'testID="chat-poll-question"', 'testID={`chat-poll-answer-${i}`}', 'testID="chat-poll-answer-add"',
            'testID="chat-poll-multiple"', 'testID={`chat-poll-close-${c.key}`}', "'chat-poll-send'", 'testID="chat-poll-discard-ask"']) {
            assert.ok(form.includes(id), id);
        }
        assert.doesNotMatch(form, /kind: 'save'|<Switch\b/);
    });
    it('the thread\'s Back on the form is the form\'s (a step, or its question)', () => {
        assert.match(screen, /if \(sub === 'poll' && pollBackRef\.current\) \{ pollBackRef\.current\(\); return; \}/);
        assert.match(form, /backRef\.current = back;/);
        assert.match(form, /<SwipeBackWrapper parent=\{stepLevel\(levels\[i\]\)\} onBack=\{\(\) => setLevel\(levels\[i\]\)\}>/);
    });
});
