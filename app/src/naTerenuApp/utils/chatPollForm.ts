/**
 * Nova anketa u razgovoru (task 55; docs/LAYOUT-ONE-HAND.md §2 "Nova anketa u razgovoru", R9 one question per screen, §7.1
 * found 2, Appendix A.16 item 158), pure so it can be tested: the four questions in order (Pitanje → Odgovori → Jedan ili više
 * → Kada se zatvara, whose bottom button is Pošalji), why a step cannot go on (said above its button: Pošalji was greyed with no
 * word), the way back (a step at a time; leaving with something typed asks "Odbaciti anketu?": it was lost unasked), and the
 * body sent, exactly as before (`chat.pollCreate`: Question, 2 to 10 Options, IsMultiple, CloseAt or none).
 *
 * A poll in the chat is not asked about before it is sent (§6, 24: the page's one answer; it can be closed).
 */
import { CHAT_LIMITS } from '@library/services/chatService';
import { pollOptionsValid } from '../screens/MessagesScreen/messagesModel';

export const POLL_STEPS = ['question', 'options', 'multiple', 'closes'] as const;
export type PollStep = (typeof POLL_STEPS)[number];
/** The steps, and the question that asks before the form is left with a draft. */
export type PollLevel = PollStep | 'leave';

/** "Kada se zatvara": by hand, or this long after it is sent (as before). */
export const CLOSE_CHOICES = [
    { key: 'none', hours: 0, labelKey: 'chat.pollClose_none' },
    { key: 'h1', hours: 1, labelKey: 'chat.pollClose_h1' },
    { key: 'd1', hours: 24, labelKey: 'chat.pollClose_d1' },
    { key: 'd3', hours: 72, labelKey: 'chat.pollClose_d3' },
    { key: 'w1', hours: 168, labelKey: 'chat.pollClose_w1' },
] as const;
export type CloseKey = (typeof CLOSE_CHOICES)[number]['key'];

export interface PollDraft { question: string; options: string[]; multiple: boolean; close: CloseKey }

/** A new form: no question, two empty answers, one answer, closed by hand (as before). */
export const emptyPoll = (): PollDraft => ({ question: '', options: ['', ''], multiple: false, close: 'none' });

/** The API's lengths. */
export const POLL_QUESTION_MAX = 300;
export const POLL_OPTION_MAX = CHAT_LIMITS.pollOption;
export const POLL_MIN = CHAT_LIMITS.pollMin;
export const POLL_MAX = CHAT_LIMITS.pollMax;

/** Why a step's button is off (its i18n key), null = it may go on. Only the first two can be wrong; the rest have answers. */
export const stepReason = (step: PollStep, d: PollDraft): string | null => {
    if (step === 'question' || step === 'closes') { if (d.question.trim() === '') return 'chat.pollNeedQuestion'; }
    if (step === 'options' || step === 'closes') { if (!pollOptionsValid(d.options)) return 'chat.pollNeedOptions'; }
    return null;
};

/** The next step; null after the last (its button sends). */
export const nextStep = (step: PollStep): PollStep | null => {
    const i = POLL_STEPS.indexOf(step);
    return i >= 0 && i + 1 < POLL_STEPS.length ? POLL_STEPS[i + 1] : null;
};

/** Something typed would be lost: the question or any answer (a changed choice alone is not worth a question). */
export const pollDirty = (d: PollDraft): boolean => d.question.trim() !== '' || d.options.some((o) => o.trim() !== '');

/** ‹ Natrag (the swipe, Android back, Esc, VoiceOver's Z): a step back; from the first, ask with a draft, else close. */
export const pollBack = (level: PollLevel, d: PollDraft): PollLevel | 'close' => {
    if (level === 'leave') return 'question';
    const i = POLL_STEPS.indexOf(level);
    if (i > 0) return POLL_STEPS[i - 1];
    return pollDirty(d) ? 'leave' : 'close';
};

/** The levels drawn, bottom first: ['question', 'options', 'multiple']; the leaving question sits over the first. */
export const pollLevels = (level: PollLevel): PollLevel[] => {
    if (level === 'leave') return ['question', 'leave'];
    return POLL_STEPS.slice(0, POLL_STEPS.indexOf(level) + 1);
};

/** ＋ Dodaj odgovor: one more empty answer, up to ten. */
export const addOption = (options: string[]): string[] => (options.length < POLL_MAX ? [...options, ''] : options);

/** Ukloni on an answer (no question: a draft line), never under two. */
export const removeOption = (options: string[], i: number): string[] => (options.length > POLL_MIN ? options.filter((_, j) => j !== i) : options);

/** What is sent (as before): the trimmed question, the non-empty answers, one or several, the closing time or none. */
export const pollInput = (d: PollDraft, now: number = Date.now()): { Question: string; Options: string[]; IsMultiple: number; CloseAt?: string } => {
    const hours = CLOSE_CHOICES.find((c) => c.key === d.close)?.hours ?? 0;
    return {
        Question: d.question.trim(),
        Options: d.options.map((o) => o.trim()).filter((o) => o !== ''),
        IsMultiple: d.multiple ? 1 : 0,
        ...(hours > 0 ? { CloseAt: new Date(now + hours * 3600 * 1000).toISOString() } : {}),
    };
};
