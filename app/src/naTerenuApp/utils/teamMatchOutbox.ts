import type { TeamMatchDetail, TeamMatchTapInput, TeamMatchTapsAnswer, TeamMatchTapsBody } from '@library/services/teamMatchesService';
import type { ApiResponse } from '@library/types';

/**
 * THE MATCH'S TAPS ON THE PHONE (PLAN §4.24 step 4; task 79: "it works without a signal"). Pure, as the attendance outbox
 * (utils/attendanceOutbox.ts), tested by utils/__tests__/teamMatchOutbox.test.ts:
 *   * every tap is put HERE FIRST, with its ClientID (a UUID the phone made) and its instant, then sent IN TAP ORDER, every tap of a
 *     match in one request (at most `BATCH_MAX`); what the API took ('new' or 'same') leaves the queue, what got NO ANSWER (no
 *     connection, a timeout, offline mode) stays for the next try; SENDING TWICE CHANGES NOTHING: the API answers 'same' for a
 *     ClientID it has (TeamMatchEventsSave);
 *   * an undo names its tap's ClientID, also a tap still on the phone: they go in one batch, in order;
 *   * A REFUSAL is never dropped silently: the match keeps `failed` with the sentence (a tap the API refused on its own: its code in
 *     words) until the scorer discards it ("Odbaci");
 *   * "Preuzmi zapisnik" waits as `takeOver` with the next batch;
 *   * `cache` keeps the last matches read (at most CACHE_MAX), so the live page opens again with no signal.
 * The store (stores/useTeamMatchOutboxStore) keeps it persisted; the sender is hooks/useTeamMatchOutbox; the runner
 * (components/AttendanceOutboxRunner) retries it with the attendance outbox; the restart into an update waits for both.
 */
export interface OutboxMatch {
    /** 'EventID|YYYY-MM-DD' */
    key: string;
    eventID: number;
    date: string;
    taps: TeamMatchTapInput[];
    takeOver: number;
    failed: string | null;
    lastTryAt: number;
}
export type OutboxMatches = Record<string, OutboxMatch>;
export type MatchCache = Record<string, { detail: TeamMatchDetail; at: number }>;

export const BATCH_MAX = 200;
export const CACHE_MAX = 10;
export const matchKey = (eventID: number, date: string): string => `${String(eventID)}|${date}`;

/** The taps still on their way (a refused match waits for the scorer, not for a connection). */
export const matchTapsWaiting = (matches: OutboxMatches): number =>
    Object.values(matches).reduce((n, m) => (m.failed ? n : n + m.taps.length + (m.takeOver ? 1 : 0)), 0);

/** A tap, at the end of its match's queue (the same ClientID twice is one). */
export function addMatchTap(matches: OutboxMatches, meta: Pick<OutboxMatch, 'key' | 'eventID' | 'date'>, tap: TeamMatchTapInput | null, takeOver = 0): OutboxMatches {
    const old = matches[meta.key];
    const m: OutboxMatch = old ? { ...old } : { ...meta, taps: [], takeOver: 0, failed: null, lastTryAt: 0 };
    if (tap && !m.taps.some((x) => x.ClientID === tap.ClientID)) m.taps = [...m.taps, tap];
    if (takeOver) m.takeOver = 1;
    return { ...matches, [meta.key]: m };
}
/** What the API answered for: exactly these ClientIDs leave (a tap made while they were on their way stays); takeOver too. */
export function takeSentTaps(matches: OutboxMatches, key: string, clientIDs: readonly string[], tookOver: boolean): OutboxMatches {
    const old = matches[key];
    if (!old) return matches;
    const left: OutboxMatch = { ...old, taps: old.taps.filter((x) => !clientIDs.includes(x.ClientID)), takeOver: tookOver ? 0 : old.takeOver, lastTryAt: 0 };
    const next = { ...matches };
    if (left.taps.length === 0 && !left.takeOver && !left.failed) delete next[key]; else next[key] = left;
    return next;
}
export function failMatch(matches: OutboxMatches, key: string, message: string): OutboxMatches {
    if (matches[key]) return { ...matches, [key]: { ...matches[key], failed: message } };
    const [ev, date] = key.split('|');
    return { ...matches, [key]: { key, eventID: Number(ev), date: date ?? '', taps: [], takeOver: 0, failed: message, lastTryAt: 0 } };
}
export const triedMatch = (matches: OutboxMatches, key: string, now: number): OutboxMatches =>
    (matches[key] ? { ...matches, [key]: { ...matches[key], lastTryAt: now } } : matches);
/** "Odbaci": the sentence goes, and with it the taps the API refused (those it took had left already). */
export function discardFailed(matches: OutboxMatches, key: string): OutboxMatches {
    const m = matches[key];
    if (!m) return matches;
    const next = { ...matches };
    if (m.taps.length === 0 && !m.takeOver) delete next[key]; else next[key] = { ...m, failed: null };
    return next;
}
export function rememberMatch(cache: MatchCache, key: string, detail: TeamMatchDetail, now: number): MatchCache {
    const next = { ...cache, [key]: { detail, at: now } };
    for (const k of Object.keys(next).sort((a, b) => next[b].at - next[a].at).slice(CACHE_MAX)) delete next[k];
    return next;
}
/** One request: the first BATCH_MAX taps in tap order (the rest go next round), and the take-over. */
export const tapsBody = (m: Pick<OutboxMatch, 'date' | 'taps' | 'takeOver'>): TeamMatchTapsBody =>
    ({ Date: m.date, ...(m.takeOver ? { TakeOver: 1 } : {}), Taps: m.taps.slice(0, BATCH_MAX) });

export interface MatchOutboxState {
    matches: OutboxMatches;
    sent: (key: string, clientIDs: string[], tookOver: boolean) => void;
    fail: (key: string, message: string) => void;
    tried: (key: string) => void;
}
export interface MatchOutboxIO {
    store: () => MatchOutboxState;
    /** POST /events/:id/match/events (teamMatchesService.taps). */
    send: (eventID: number, body: TeamMatchTapsBody) => Promise<ApiResponse<TeamMatchTapsAnswer>>;
    codeText: (code: number) => string;
    sendFailedText: () => string;
    /** The API took a batch: the open page reads the match again. */
    onSent?: (key: string) => void;
}

/**
 * THE SEND: every match with taps waiting, one request each, again while a match has more than one batch. Taken -> those leave
 * (a refused tap is named in `failed`); no answer -> they stay and nothing else is tried now; a refusal of the batch -> the
 * sentence. One send at a time: a call while one is on its way makes it go round once more.
 */
export function createMatchTapFlush(): (io: MatchOutboxIO) => Promise<void> {
    let flushing = false;
    let again = false;
    return async (io) => {
        if (flushing) { again = true; return; }
        flushing = true;
        try {
            do {
                again = false;
                for (const m of Object.values(io.store().matches)) {
                    if (m.failed || (m.taps.length === 0 && !m.takeOver)) continue;
                    const body = tapsBody(m);
                    const r = await io.send(m.eventID, body);
                    const st = io.store();
                    if (r.success && r.data) {
                        st.sent(m.key, body.Taps.map((x) => x.ClientID), !!body.TakeOver);
                        const refused = (r.data.results ?? []).filter((x) => x.Result === 'refused');
                        if (refused.length > 0) st.fail(m.key, [...new Set(refused.map((x) => io.codeText(x.Code)))].join(' · '));
                        io.onSent?.(m.key);
                        if (m.taps.length > BATCH_MAX) again = true;
                    } else if (r.unreachable) {
                        st.tried(m.key);
                        return;
                    } else {
                        st.fail(m.key, r.error ?? io.sendFailedText());
                    }
                }
            } while (again);
        } finally {
            flushing = false;
        }
    };
}

/** A tap's ClientID: a UUID where the platform has one, else 32 random hex digits in the UUID's form (the API takes 8-36 of [0-9A-Za-z-]). */
export function newClientID(rand: () => number = Math.random): string {
    const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
    if (rand === Math.random && typeof c?.randomUUID === 'function') return c.randomUUID();
    const hex = Array.from({ length: 32 }, () => Math.floor(rand() * 16).toString(16)).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
