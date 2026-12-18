import type { ReplyLevel, RsvpAnswer } from '@library/services/eventsService';

/**
 * Dolazim · Ne dolazim's rules (task 49; docs/LAYOUT-ONE-HAND.md §2 "Raspored and Termin", §6 questions 7 and 8), for
 * components/RsvpButtons and the screens that draw it (Početna, Raspored, Termin, the child's page): when the buttons show,
 * when Ne dolazim asks a reason (its page, Zašto ne dolazi?), what the answer line under an occurrence says, and the
 * deadline's words before and after it. Pure: no React Native (utils/__tests__/rsvpView.test.ts).
 *
 * Nothing here decides WHO may answer: the API sends `CanAnswer` per member and occurrence (a guardian, a helper, the member
 * of 16 or more, nobody after the deadline: 117710) and `my.CanAnswerStaff` for the staff who answer for someone who phoned;
 * these rules only read what arrived, as the screens did before task 49.
 */

/** A typed reason is enough from this many characters (as before: "Pošalji: ne dolazi" was off under two). */
export const REASON_MIN = 2;
/** The answer's reason (the field's limit, as before). */
export const REASON_MAX = 300;
/** A cancellation's reason (the field's limit, as before). */
export const CANCEL_REASON_MAX = 200;

/** MySQL's flags arrive as 1 / 0 (sometimes '1'). */
const on = (v: unknown): boolean => v === true || Number(v) === 1;

/** What an occurrence row carries for its RSVP (GET /events/mine, GET /home/mine, the child's page). */
export interface RsvpLike {
    RsvpOn: number;
    Cancelled: number;
    CanAnswer: number;
    Answer: RsvpAnswer | null;
    Reason: string | null;
    ByName: string | null;
    ByLevel: ReplyLevel | null;
    DeadlineUtc: string;
}

/**
 * Whether Dolazim · Ne dolazim show under an occurrence: it asks who comes, it is not cancelled, and the API lets me answer
 * for this member now (before the deadline). After the deadline the buttons go and the line says so.
 */
export const rsvpButtonsShow = (r: Pick<RsvpLike, 'RsvpOn' | 'Cancelled' | 'CanAnswer'>): boolean =>
    on(r.RsvpOn) && !on(r.Cancelled) && on(r.CanAnswer);

/**
 * What a tap on Ne dolazim does: send at once when the event asks no reason (none is possible then, as before), else open
 * Zašto ne dolazi? (its page; Bolest · Škola · Putujemo send at once, Drugi razlog is typed).
 */
export const noTapAction = (reasonNeeded: unknown): 'send' | 'ask' => (on(reasonNeeded) ? 'ask' : 'send');

/** "Pošalji: ne dolazi" takes a typed reason of two characters or more. */
export const reasonReady = (text: string): boolean => text.trim().length >= REASON_MIN;

/** Who answered: "Ana Horvat" and her level ("roditelj", "pratnja", "sam", "trener"). */
export interface AnsweredBy { name: string; level: ReplyLevel | null }

/**
 * The answer line under an occurrence:
 *   none     it asks nobody (no RSVP) or it is cancelled: no line (the cancellation says itself);
 *   yes, no  "Dolazi · Ana Horvat (roditelj)", "Ne dolazi: Bolest · …" -- before and after the deadline alike;
 *   open     no answer yet and I may answer: "Odgovorite do pon 16. 11. 15:00";
 *   closed   no answer and I may not any more (the deadline passed): "Rok za odgovor je prošao: javite se treneru."
 */
export type AnswerLine =
    | { kind: 'none' }
    | { kind: 'yes'; by: AnsweredBy | null }
    | { kind: 'no'; reason: string; by: AnsweredBy | null }
    | { kind: 'open'; deadlineUtc: string }
    | { kind: 'closed' };

export function answerLine(r: RsvpLike): AnswerLine {
    if (!on(r.RsvpOn) || on(r.Cancelled)) return { kind: 'none' };
    const by = r.ByName ? { name: r.ByName, level: r.ByLevel ?? null } : null;
    if (r.Answer === 'yes') return { kind: 'yes', by };
    if (r.Answer === 'no') return { kind: 'no', reason: (r.Reason ?? '').trim(), by };
    return on(r.CanAnswer) ? { kind: 'open', deadlineUtc: r.DeadlineUtc } : { kind: 'closed' };
}

/**
 * The deadline on Termin's facts: "Odgovorite do …" while it is ahead, "Rok za odgovor je prošao" once it passed (before task
 * 49 it said "Odgovorite do" after the deadline too); null when the occurrence has no deadline to say.
 */
export function deadlineState(deadlineUtc: string | null | undefined, nowMs: number): 'open' | 'passed' | null {
    const at = Date.parse(String(deadlineUtc ?? ''));
    if (!deadlineUtc || Number.isNaN(at)) return null;
    return at <= nowMs ? 'passed' : 'open';
}

/** One member's answer in words on the staff's list (Tko dolazi) and on Dolazi li?. */
export type ReplyWord = 'yes' | 'no' | 'none' | 'unreachable';

/**
 * "Dolazi", "Ne dolazi: Bolest", "Bez odgovora", and on the staff's list "Bez odgovora – nitko ne može odgovoriti u
 * aplikaciji (nazovite)" where the API says nobody can answer in the app (`Reachable` 0).
 */
export function replyWord(r: { Answer: RsvpAnswer | null; Reachable?: number }): ReplyWord {
    if (r.Answer === 'yes') return 'yes';
    if (r.Answer === 'no') return 'no';
    return r.Reachable !== undefined && !on(r.Reachable) ? 'unreachable' : 'none';
}

/** The staff's list in today's order: no answer first (phone them), then not coming, then coming; the API's order inside each. */
export function replyGroups<T extends { Answer: RsvpAnswer | null }>(rows: readonly T[]): { pending: T[]; no: T[]; yes: T[] } {
    return {
        pending: rows.filter((r) => r.Answer !== 'yes' && r.Answer !== 'no'),
        no: rows.filter((r) => r.Answer === 'no'),
        yes: rows.filter((r) => r.Answer === 'yes'),
    };
}

/** Zašto ne dolazi?'s quick reasons, in their order; a tap sends the reason's words at once. */
export const NO_REASON_IDS = ['ill', 'school', 'away'] as const;
export type NoReasonID = (typeof NO_REASON_IDS)[number];
