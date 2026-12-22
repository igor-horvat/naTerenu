/**
 * Početna's rules (task 48, docs/LAYOUT-ONE-HAND.md §2 "Početna", §6 questions 5–7): which tiles it shows, in which order, at
 * most five, and what moves to a row; the person pick ("Za koga"); the next occurrence's words. Pure: the screen
 * (screens/HomeScreen) reads the stores it always read and draws what this says (utils/__tests__/homeTiles.test.ts).
 *
 * Nothing here decides WHO sees a row: the API's one answer (GET /home/mine) already sent each part only to whom may see it,
 * tagged with `PersonIDs` (a helper gets no fees unless the payer, no polls, no medical data, no consents), and the screen
 * filters it by the pick (`forPick`). These rules only place what arrived.
 *
 *   the notices, first, only while needed   Uvjeti (documents to accept), Obavijest (our announcement), Nova verzija (a
 *                                           phone with a newer version announced), Poziv kluba (one per club invitation),
 *                                           Čeka vas poziv (an adult's invitation to a child)
 *   the everyday tiles                      the next occurrence (at most two tiles; a third is a row), Teren danas (task 70: a
 *                                           court booked for today, still to end: one tile, the first), Za platiti (one per
 *                                           member with something open), Treba vas (the warnings: one tile), Klub (a club
 *                                           role), Imam kod za povezivanje (the pick has no club)
 *   at most five (R1)                       what does not fit: an occurrence becomes a row of the occurrences, anything else
 *                                           a row under Više, each opening or doing what its tile did
 */

/** At most this many tiles (~/_mycode/_docs/ONE-HAND-DESIGN.md R1). */
export const MAX_TILES = 5;
/** The next occurrences Početna lists (today's three); the first two as tiles, the third a row. */
export const MAX_NEXT = 3;
export const MAX_EVENT_TILES = 2;
/** The rows under the tiles: the unopened announcements (an important one first) and the open polls, as today. */
export const MAX_ANNOUNCEMENTS = 4;
export const MAX_POLLS = 3;

/** One tile, or (when it did not fit) the row that does the same. */
export type HomeTile =
    | { kind: 'consent' }
    | { kind: 'announcement' }
    | { kind: 'update' }
    | { kind: 'clubInvite'; inviteID: number }
    | { kind: 'childInvites'; n: number }
    | { kind: 'event'; index: number }
    | { kind: 'booking' }
    | { kind: 'match' }
    | { kind: 'fees'; memberID: number }
    | { kind: 'warnings'; n: number }
    | { kind: 'klub' }
    | { kind: 'claim' };

/** What a next-occurrence row needs: when it ends (an occurrence over is not "next"). */
export interface NextLike { EndUtc: string }
/** What a fee row needs: whose, and whether anything is open. */
export interface FeeLike { MemberID: number; OpenCount: number | string }

export interface HomeTilesInput {
    /** Documents published since this account accepted them (GET /user/consents). */
    consent: boolean;
    /** Our announcement (the platform's), not hidden on this device. */
    announcement: boolean;
    /** A newer version announced (a phone only: `updateCard`). */
    update: boolean;
    /** The clubs' invitations waiting for me (task 10), their InviteIDs. */
    clubInvites: readonly number[];
    /** Adults' invitations to a child waiting for my answer ("Moja djeca"). */
    childInvites: number;
    /** The pick's next occurrences (`nextOccurrences`), at most MAX_NEXT. */
    events: number;
    /** Task 70: the pick's court bookings today, still to end (Teren danas: one tile for the first). */
    bookings?: number;
    /** Task 74: the pick's tournament matches today (Meč danas: one tile for the first). */
    matches?: number;
    /** The pick's fee rows, as the API sent them. */
    fees: readonly FeeLike[];
    /** The pick's warnings (medical, consents). */
    warnings: number;
    /** I hold a role in a club that is not closed (`klubClubs`). */
    klub: boolean;
    /** The pick has no current membership. */
    noClub: boolean;
}

export interface HomeTilesView {
    /** The tiles, top to bottom, at most MAX_TILES. */
    tiles: HomeTile[];
    /** The occurrences (indexes into the next ones) drawn as rows under the occurrence tiles. */
    eventRows: number[];
    /** The other tiles that did not fit: rows under Više, before its own rows. */
    more: HomeTile[];
}

/** The pick's next occurrences: not over yet (the occurrence ends after `nowMs`), in the API's order, at most MAX_NEXT. */
export function nextOccurrences<T extends NextLike>(rows: readonly T[], nowMs: number): T[] {
    return rows.filter((r) => Date.parse(r.EndUtc) > nowMs).slice(0, MAX_NEXT);
}

/** A fee row is a Za platiti tile only when something is open; "Sve je podmireno." stays in Članarine i uplate. */
export const hasOpenFees = (f: FeeLike): boolean => Number(f.OpenCount) > 0;

/** Početna's tiles, in order, and where the rest go. */
export function homeTiles(input: HomeTilesInput): HomeTilesView {
    const all: HomeTile[] = [];
    if (input.consent) all.push({ kind: 'consent' });
    if (input.announcement) all.push({ kind: 'announcement' });
    if (input.update) all.push({ kind: 'update' });
    for (const inviteID of input.clubInvites) all.push({ kind: 'clubInvite', inviteID });
    if (input.childInvites > 0) all.push({ kind: 'childInvites', n: input.childInvites });
    const next = Math.min(Math.max(0, input.events), MAX_NEXT);
    for (let i = 0; i < Math.min(next, MAX_EVENT_TILES); i++) all.push({ kind: 'event', index: i });
    if ((input.bookings ?? 0) > 0) all.push({ kind: 'booking' });
    if ((input.matches ?? 0) > 0) all.push({ kind: 'match' });
    for (const f of input.fees) if (hasOpenFees(f)) all.push({ kind: 'fees', memberID: f.MemberID });
    if (input.warnings > 0) all.push({ kind: 'warnings', n: input.warnings });
    if (input.klub) all.push({ kind: 'klub' });
    if (input.noClub) all.push({ kind: 'claim' });
    const tiles = all.slice(0, MAX_TILES);
    const rest = all.slice(MAX_TILES);
    const eventRows = [
        ...rest.flatMap((x) => (x.kind === 'event' ? [x.index] : [])),
        ...Array.from({ length: Math.max(0, next - MAX_EVENT_TILES) }, (_, i) => MAX_EVENT_TILES + i),
    ];
    return { tiles, eventRows, more: rest.filter((x) => x.kind !== 'event') };
}

/** A tile's key, for React and for the tests. */
export const tileKey = (x: HomeTile): string =>
    x.kind === 'clubInvite' ? `clubInvite-${x.inviteID}` : x.kind === 'event' ? `event-${x.index}` : x.kind === 'fees' ? `fees-${x.memberID}` : x.kind;

// ── Za koga (the person pick, §6 question 5) ─────────────────────────────────────────────────────────────────────────────

/** 'all', 'me' or a child's PersonID: stores/usePersonsStore `selected`, shared with Raspored. */
export type PickKey = 'all' | 'me' | number;

export interface PickChild { PersonID: number; Name: string; Level?: string }

/**
 * How Početna offers the pick: nothing without children (Svi and Ja would show the same), a Segment with exactly three
 * choices (one child: Svi · Luka · Ja), else a row that opens Za koga? (the choices as buttons).
 */
export type PersonPickView =
    | { kind: 'none' }
    | { kind: 'segment'; choices: PickKey[] }
    | { kind: 'row'; choices: PickKey[] };

/** The choices, in today's order: Svi, each child (as the API sorts them), Ja. */
export const pickChoices = (children: readonly PickChild[]): PickKey[] => ['all', ...children.map((c) => c.PersonID), 'me'];

export function personPickView(children: readonly PickChild[]): PersonPickView {
    if (children.length === 0) return { kind: 'none' };
    const choices = pickChoices(children);
    return choices.length === 3 ? { kind: 'segment', choices } : { kind: 'row', choices };
}

/** The pick's note ("Prikazano: …"): its i18n key; a picked child's name goes in as {{name}}. */
export const pickNoteKey = (pick: PickKey): string =>
    pick === 'all' ? 'home.forAll' : pick === 'me' ? 'home.forMe' : 'home.forChild';

// ── the next occurrence's words ──────────────────────────────────────────────────────────────────────────────────────────

/** The occurrence's state for the person, in the words the tile says (R10). */
export type OccurrenceState = 'cancelled' | 'yes' | 'no' | 'open' | 'closed' | 'noRsvp';

export interface OccurrenceLike { Cancelled: number; RsvpOn: number; Answer: 'yes' | 'no' | null; CanAnswer: number }

export function occurrenceState(r: OccurrenceLike): OccurrenceState {
    if (Number(r.Cancelled) === 1) return 'cancelled';
    if (!Number(r.RsvpOn)) return 'noRsvp';
    if (r.Answer === 'yes') return 'yes';
    if (r.Answer === 'no') return 'no';
    return Number(r.CanAnswer) === 1 ? 'open' : 'closed';
}

/** The i18n key of each state's words ("Luka: dolazi"); `cancelled` and `noRsvp` say their own. */
export const OCCURRENCE_STATE_KEY: Record<OccurrenceState, string> = {
    cancelled: 'app:home.tile.cancelledLine',
    yes: 'app:home.tile.coming',
    no: 'app:home.tile.notComing',
    open: 'app:home.tile.noAnswerBy',
    closed: 'app:home.tile.noAnswer',
    noRsvp: 'app:home.tile.person',
};

/** The tile's label: which day ('YYYY-MM-DD' both, Zagreb's calendar: the API's `today`). */
export type DayWord = 'today' | 'tomorrow' | 'week' | 'later';

const dayNumber = (day: string): number => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000 : NaN;
};

export function dayWord(day: string, today: string): DayWord {
    const d = dayNumber(day) - dayNumber(today);
    if (d === 0) return 'today';
    if (d === 1) return 'tomorrow';
    return d > 1 && d < 7 ? 'week' : 'later';
}

/** "17:00" from the API's wall clock ('YYYY-MM-DD HH:MM', Zagreb's: shown as it is). */
export const clockOf = (local: string): string => (/\d{2}:\d{2}/.exec(local.slice(10)) ?? [''])[0];

// ── Treba vas (the warnings) ─────────────────────────────────────────────────────────────────────────────────────────────

export interface WarningLike { Kind: 'medical' | 'consent'; MemberID: number; Status?: string }

/**
 * The tile's words: the medical states once each, in the order they came, under one "Liječnička svjedodžba" ("nema
 * svjedodžbe, uskoro istječe"), and whether a consent waits ("Privole bez odgovora"); and what a tap opens: with one warning
 * its own place, with more a page of rows.
 */
export function warningsView(rows: readonly WarningLike[]): { medical: string[]; consent: boolean; single: WarningLike | null } {
    const medical: string[] = [];
    for (const w of rows) if (w.Kind === 'medical' && w.Status && !medical.includes(w.Status)) medical.push(w.Status);
    return { medical, consent: rows.some((w) => w.Kind === 'consent'), single: rows.length === 1 ? rows[0] : null };
}
