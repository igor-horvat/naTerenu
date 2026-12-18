import type { AttendanceMark, AttendanceSaveAnswer, AttendanceSaveBody, AttendanceSheet } from '@library/services/attendanceService';
import type { ApiResponse } from '@library/types';

/**
 * THE ATTENDANCE OUTBOX'S RULES, pure (task 35; tested by utils/__tests__/attendanceOutbox.test.ts against the API's own
 * twin of AttendanceSave). Moved here unchanged from stores/useAttendanceOutboxStore.ts (what a tap, an answer, a refusal
 * does to the queue) and hooks/useAttendanceOutbox.ts (the send), which now call it. The why is the store's header (PLAN
 * §4.8 step 2; task 17): every tap is queued first, sent, and taken out only when the API took it; NO ANSWER leaves it for
 * the next try; A REFUSAL is kept with its sentence until the coach discards it. SENDING TWICE CHANGES NOTHING: the API
 * answers 'same' for a tap it already has and 'stale' for one older than what it saved since (AttendanceMarkApply).
 */
export interface PendingMark extends AttendanceMark {
    /** 'm:<MemberID>' | 'c:<UserID>' */
    key: string;
    /** For a guest or a coach the sheet may not list yet: how to show the row until it comes back from the API. */
    label?: string;
    groupName?: string;
}
export interface OutboxSheet {
    key: string;
    eventID: number;
    date: string;
    title: string;
    startLocal: string;
    allPresentAt: string | null;
    marks: PendingMark[];
    /** The API refused the batch, or some of its marks: the sentence, until "Odbaci". */
    failed: string | null;
    /** The last attempt that got no answer (ms), 0 = none yet. */
    lastTryAt: number;
}
export type OutboxSheets = Record<string, OutboxSheet>;
export type SheetCache = Record<string, { sheet: AttendanceSheet; at: number }>;

/** The last sheets read, kept so a sheet opened while online opens again with no connection. */
export const CACHE_MAX = 20;

export const pendingCount = (s: OutboxSheet | undefined): number => (s ? s.marks.length + (s.allPresentAt ? 1 : 0) : 0);

/**
 * The taps still on their way: every sheet's waiting taps but a refused sheet's (that one waits for the coach, not for a
 * connection). components/AttendanceOutboxRunner retries while it is above 0; the restart into an over-the-air update
 * waits until it is 0 (task 37, utils/updateRun.ts `restartHold`). A refused sheet is persisted and survives a restart.
 */
export const waitingToSend = (sheets: OutboxSheets): number =>
    Object.values(sheets).reduce((n, x) => (x.failed ? n : n + pendingCount(x)), 0);

/** A tap: one mark per person per sheet -- a newer tap replaces the older one waiting; "Svi prisutni" keeps its first time. */
export function addTap(
    sheets: OutboxSheets,
    meta: Pick<OutboxSheet, 'key' | 'eventID' | 'date' | 'title' | 'startLocal'>,
    op: { allPresentAt?: string; mark?: PendingMark },
): OutboxSheets {
    const old = sheets[meta.key];
    const sheet: OutboxSheet = old ? { ...old } : { ...meta, allPresentAt: null, marks: [], failed: null, lastTryAt: 0 };
    if (op.allPresentAt && !sheet.allPresentAt) sheet.allPresentAt = op.allPresentAt;
    if (op.mark) sheet.marks = [...sheet.marks.filter((m) => m.key !== op.mark?.key), op.mark];
    return { ...sheets, [meta.key]: sheet };
}

/**
 * What the API took: exactly these taps (the same person AND the same instant) -- a tap made while they were on their
 * way stays. A sheet with nothing left (and no refusal) goes. Unknown sheet: the same object back.
 */
export function takeSent(sheets: OutboxSheets, key: string, allPresentAt: string | null, marks: PendingMark[]): OutboxSheets {
    const old = sheets[key];
    if (!old) return sheets;
    const left: OutboxSheet = {
        ...old,
        allPresentAt: old.allPresentAt && old.allPresentAt === allPresentAt ? null : old.allPresentAt,
        marks: old.marks.filter((m) => !marks.some((x) => x.key === m.key && x.TappedAt === m.TappedAt)),
        lastTryAt: 0,
    };
    const next = { ...sheets };
    if (pendingCount(left) === 0 && !left.failed) delete next[key]; else next[key] = left;
    return next;
}

/** A refusal: the sentence on the sheet (made from its key, 'EventID|YYYY-MM-DD', when it is not queued). */
export function failSheet(sheets: OutboxSheets, key: string, message: string): OutboxSheets {
    if (sheets[key]) return { ...sheets, [key]: { ...sheets[key], failed: message } };
    return {
        ...sheets,
        [key]: { key, eventID: Number(key.split('|')[0]), date: key.split('|')[1] ?? '', title: '', startLocal: '', allPresentAt: null, marks: [], failed: message, lastTryAt: 0 },
    };
}

/** An attempt that got no answer: its time. */
export const triedSheet = (sheets: OutboxSheets, key: string, now: number): OutboxSheets =>
    (sheets[key] ? { ...sheets, [key]: { ...sheets[key], lastTryAt: now } } : sheets);

/** The sheet the API answered, kept; only the CACHE_MAX newest. */
export function rememberSheet(cache: SheetCache, key: string, sheet: AttendanceSheet, now: number): SheetCache {
    const next = { ...cache, [key]: { sheet, at: now } };
    const keys = Object.keys(next).sort((a, b) => next[b].at - next[a].at);
    for (const k of keys.slice(CACHE_MAX)) delete next[k];
    return next;
}

/** One request for a sheet: "Svi prisutni" and the marks in tap order, each with the instant it was tapped. */
export const saveBody = (sheet: Pick<OutboxSheet, 'date' | 'allPresentAt' | 'marks'>): AttendanceSaveBody => ({
    Date: sheet.date,
    ...(sheet.allPresentAt ? { AllPresentAt: sheet.allPresentAt } : {}),
    Marks: sheet.marks.map(({ key: _k, label: _l, groupName: _g, ...m }) => m),
});

const labelOf = (m: PendingMark | undefined): string => m?.label ?? (m?.MemberID ? `#${String(m.MemberID)}` : '');

/** What the send needs from the store (useAttendanceOutboxStore.getState()). */
export interface OutboxState {
    sheets: OutboxSheets;
    setSending: (key: string, on: boolean) => void;
    sent: (key: string, allPresentAt: string | null, marks: PendingMark[]) => void;
    remember: (key: string, sheet: AttendanceSheet) => void;
    fail: (key: string, message: string) => void;
    tried: (key: string) => void;
}
export interface OutboxIO {
    /** The store as it is NOW (read again after every await). */
    store: () => OutboxState;
    /** PUT /events/:id/attendance (attendanceService.save). */
    save: (eventID: number, body: AttendanceSaveBody) => Promise<ApiResponse<AttendanceSaveAnswer>>;
    /** The API's code for a refused mark, as the app says it (errorcode.<code>). */
    codeText: (code: number) => string;
    /** A refusal that came with no text. */
    sendFailedText: () => string;
}

/**
 * THE SEND (hooks/useAttendanceOutbox.ts makes one for the app): every sheet with taps waiting, one request each. The
 * API took it -> those taps leave the queue and the sheet it answers is remembered; NO ANSWER (`unreachable`: no
 * connection, a timeout, offline mode) -> they stay for the next try and nothing else is tried now; A REFUSAL -> the
 * sheet keeps the sentence until the coach discards it; a mark the API refused on its own is named in it too. One send
 * at a time: a call while one is on its way makes it go round once more when it is done.
 */
export function createOutboxFlush(): (io: OutboxIO) => Promise<void> {
    let flushing = false;
    let again = false;
    return async (io) => {
        if (flushing) { again = true; return; }
        flushing = true;
        try {
            do {
                again = false;
                for (const sheet of Object.values(io.store().sheets)) {
                    if (sheet.failed || pendingCount(sheet) === 0) continue;
                    const marks = [...sheet.marks];
                    const all = sheet.allPresentAt;
                    const body = saveBody({ date: sheet.date, allPresentAt: all, marks });
                    io.store().setSending(sheet.key, true);
                    const r = await io.save(sheet.eventID, body);
                    const st = io.store();
                    st.setSending(sheet.key, false);
                    if (r.success && r.data) {
                        st.sent(sheet.key, all, marks);
                        st.remember(sheet.key, r.data.sheet);
                        const refused = (r.data.results ?? []).filter((x) => x.Result === 'refused');
                        if (refused.length > 0) {
                            st.fail(sheet.key, refused.map((x) => `${labelOf(marks[x.Idx - 1])}: ${io.codeText(x.Code)}`).join(' · '));
                        }
                    } else if (r.unreachable) {
                        st.tried(sheet.key);
                        return;
                    } else {
                        st.fail(sheet.key, r.error ?? io.sendFailedText());
                    }
                }
            } while (again);
        } finally {
            flushing = false;
        }
    };
}
