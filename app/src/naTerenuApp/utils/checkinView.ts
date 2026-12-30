import type { CheckinList, SheetFee } from '@library/services/cardsService';
import type { AttendanceStatus } from '@library/services/attendanceService';
import type { PendingMark } from './attendanceOutbox';
import { parseCode, verifyCode, type CodeWhy } from './cardCode';
import type { ToneKind } from './tone';

/**
 * CHECK-IN BY CARD (PLAN §4.23 steps 4-6; task 78), pure: what one scanned code does on the coach's phone. The scanner
 * (components/CardScanner) reads codes one after another WITH NO TAP; for each this says yes or no and why, and the "yes" goes
 * into the sheet's outbox as a mark (Via 'scan'; 'offline' when the card was shown from the holder's copy), exactly as a tap
 * would -- the coach can still tick by hand, and the sheet is sent once when there is a signal.
 *   * THE CHECK uses the list kept on the phone (stores/useCheckinStore: the sheet's members' keys) and the API's clock
 *     (the list's ServerTime), so it works with no signal and on a phone whose clock is wrong.
 *   * THE SAME CARD within DEBOUNCE_MS is read once (the camera sees it many times a second); a member already present is
 *     "Već upisan", nothing is sent again.
 *   * THE BIG YES / NO is about the card and the sheet only. The fee shows as a small word ONLY for a role that sees it today
 *     (the list's `fees`, as the roster shows it) and never in the sound or the colour; the medical dot as the sheet shows it.
 */
export const CHECKIN_MAX = 20;
export const DEBOUNCE_MS = 5000;
export type CheckinLists = Record<string, { list: CheckinList; at: number; offsetMs: number }>;

/** A list the API answered, kept; only the CHECKIN_MAX newest. `offsetMs` = the API's clock minus the phone's. */
export function rememberList(lists: CheckinLists, key: string, list: CheckinList, phoneMs: number): CheckinLists {
    const server = Date.parse(list.my?.ServerTime ?? '');
    const next = { ...lists, [key]: { list, at: phoneMs, offsetMs: Number.isFinite(server) ? server - phoneMs : 0 } };
    for (const k of Object.keys(next).sort((a, b) => next[b].at - next[a].at).slice(CHECKIN_MAX)) delete next[k];
    return next;
}

export interface ScanPlayer { MemberID: number; Name: string; Surname: string; shown: AttendanceStatus | null }
export type ScanOutcome =
    | { kind: 'yes'; memberID: number; name: string; offline: boolean }
    | { kind: 'already'; memberID: number; name: string; offline: boolean }
    | { kind: 'no'; why: CodeWhy | 'noList'; memberID?: number; name?: string };

const nameOf = (players: readonly ScanPlayer[], id: number | undefined): string => {
    const p = id ? players.find((x) => x.MemberID === id) : undefined;
    return p ? `${p.Name} ${p.Surname}`.trim() : '';
};

/**
 * ONE CODE THE CAMERA SAW: null when it is the same card again within DEBOUNCE_MS (nothing to say), else the outcome; `seen`
 * comes back with this code's time (by its Ref, or the text when it is not a card).
 */
export function scanStep(i: {
    text: string; entry: CheckinLists[string] | undefined; players: readonly ScanPlayer[]; phoneMs: number; seen: Readonly<Record<string, number>>;
}): { outcome: ScanOutcome | null; seen: Record<string, number> } {
    const ref = parseCode(i.text)?.ref ?? `raw:${i.text.slice(0, 80)}`;
    const last = i.seen[ref];
    const seen = { ...i.seen, [ref]: i.phoneMs };
    if (last !== undefined && i.phoneMs - last < DEBOUNCE_MS && i.phoneMs >= last) return { outcome: null, seen };
    if (!i.entry) return { outcome: { kind: 'no', why: 'noList' }, seen };
    const v = verifyCode(i.text, i.entry.list.cards, i.entry.list.cancelled, i.phoneMs + i.entry.offsetMs);
    if (!v.ok) return { outcome: { kind: 'no', why: v.why, ...(v.memberID ? { memberID: v.memberID, name: nameOf(i.players, v.memberID) } : {}) }, seen };
    const id = v.card.MemberID;
    const p = i.players.find((x) => x.MemberID === id);
    const name = nameOf(i.players, id);
    if (p && (p.shown === 'present' || p.shown === 'late')) return { outcome: { kind: 'already', memberID: id, name, offline: v.offline }, seen };
    return { outcome: { kind: 'yes', memberID: id, name, offline: v.offline }, seen };
}

/** The mark a "yes" puts into the outbox: present, by scan, with its instant (and 'offline' for a card shown from a copy). */
export const scanMark = (o: { memberID: number; name: string; offline: boolean }, tappedAt: string): PendingMark => ({
    key: `m:${String(o.memberID)}`, MemberID: o.memberID, Status: 'present', TappedAt: tappedAt, Via: 'scan', ScanMark: o.offline ? 'offline' : '',
    label: o.name || `#${String(o.memberID)}`,
});

/** The big answer's words (app.json `checkin.*`) and tone: yes and already green, no red. */
export const SCAN_WORD_KEY: Record<'yes' | 'already' | CodeWhy | 'noList', string> = {
    yes: 'checkin.yes', already: 'checkin.already', notOurs: 'checkin.notOurs', unknown: 'checkin.unknown', cancelled: 'checkin.cancelled',
    forged: 'checkin.forged', expired: 'checkin.expired', clock: 'checkin.clock', noList: 'checkin.noList',
};
export function scanWords(o: ScanOutcome): { key: string; name: string; tone: ToneKind; offline: boolean } {
    if (o.kind === 'no') return { key: SCAN_WORD_KEY[o.why], name: o.name ?? '', tone: 'bad', offline: false };
    return { key: SCAN_WORD_KEY[o.kind], name: o.name || `#${String(o.memberID)}`, tone: 'good', offline: o.offline };
}

/**
 * THE FEE, SMALL, AS THIS ROLE SEES IT TODAY (the list's `my.Fees`): the president / secretary only owes or not, the treasurer and
 * a coach (of his own groups) the state; nothing when it is in order or the role gets nothing for that member. Never the amount.
 */
export function feeWord(list: CheckinList | undefined, memberID: number): { key: string; tone: ToneKind } | null {
    const row = list?.fees.find((f: SheetFee) => f.MemberID === memberID);
    if (!row) return null;
    if ('Owes' in row) return Number(row.Owes) === 1 ? { key: 'checkin.feeOwes', tone: 'warn' } : null;
    if (row.FeeState === 'warn') return { key: 'checkin.feeWarn', tone: 'warn' };
    if (row.FeeState === 'bad') return { key: 'checkin.feeBad', tone: 'bad' };
    return null;
}

/** What the phone does in the hand (components/CardScanner `signal`): a short buzz for yes, two for already, a long one for no.
 *  Vibration only: a sound needs expo-audio, a native module and a new build (PLAN §4.23's limits; the owner's choice). */
export type FeedbackKind = 'yes' | 'already' | 'no';
export const FEEDBACK: Record<FeedbackKind, number[]> = {
    yes: [0, 70],
    already: [0, 40, 90, 40],
    no: [0, 350, 120, 350],
};
export const feedbackOf = (o: ScanOutcome): FeedbackKind => o.kind;

/** The list's state on the scan page: none (open the sheet with a signal), from when, how many cards. */
export function listLine(entry: CheckinLists[string] | undefined, phoneMs: number): { key: string; vars: Record<string, string | number> } {
    if (!entry) return { key: 'checkin.listNone', vars: {} };
    const min = Math.max(0, Math.floor((phoneMs - entry.at) / 60_000));
    return min < 1 ? { key: 'checkin.listNow', vars: { n: entry.list.cards.length } } : { key: 'checkin.listAgo', vars: { n: entry.list.cards.length, min } };
}

/** The sheet's row line for a mark made by a scan ("skenirano", "skenirano · iskaznica bez signala"). */
export const viaWordKey = (via: string | null | undefined, scanMark: string | null | undefined): string | null =>
    (via === 'scan' ? (scanMark === 'offline' ? 'checkin.viaScanOffline' : 'checkin.viaScan') : null);

/**
 * A row of the change log: a change ("Prisutan → Nema · Iva"), or a LOST tap -- an older one that arrived after a later mark
 * (two coaches, one child, one of them offline): the row kept the later mark, and both are named. For a lost row the API's
 * OldStatus is the mark that stands (PrevByName's), NewStatus the one that did not (ByName's).
 */
export function changeLine(c: { Outcome?: 'changed' | 'lost'; OldStatus: AttendanceStatus; NewStatus: AttendanceStatus; ByName: string; PrevByName?: string }):
    { lost: boolean; key: string; vars: { by: string; who: string }; lostStatus: AttendanceStatus; keptStatus: AttendanceStatus } | null {
    if (c.Outcome !== 'lost') return null;
    return { lost: true, key: 'checkin.lostLine', vars: { by: c.ByName || '—', who: c.PrevByName || '—' }, lostStatus: c.NewStatus, keptStatus: c.OldStatus };
}

export const SCAN_WHAT_IS = ['checkin.whatIs1', 'checkin.whatIs2', 'checkin.whatIs3', 'checkin.whatIs4'] as const;
