import { RESULT_KINDS, SetScore, isSuperTieBreak } from '../matchResults/matchResultRules';

/**
 * CLUB TOURNAMENTS' RULES (PLAN §4.21; task 74), PURE: the draw, the group's table, the knockout after the groups, the names of the
 * rounds, and the twins of the procs' value checks (TournamentSave 118126, TournamentEventSave 118129, TournamentDrawSave 118144,
 * TournamentSeedsSet 118141, TournamentEligibleFill). The API makes the draw here and TournamentDrawSave checks it against the event
 * under its row lock; the app imports this file for the draw's pages (utils/tournamentView.ts).
 *
 * THE DRAW IS ONE FUNCTION OF ITS INPUT: the entries in the order the proc gave them, each with its seed, and a 32-bit random seed
 * (mulberry32). The same two give the same draw, so the board can show how it was made (TournamentDraws keeps both).
 *   KNOCKOUT (2-64): the next power of two; THE STANDARD SEEDING LINES (1 at the top, 2 at the bottom, 3 and 4 in the other quarters,
 *     5-8 in the other eighths: seedingOrder); seeds 1 and 2 fixed, 3-4 drawn among their two places, 5-8 among theirs, ...; the unseeded
 *     drawn into the rest; THE BYES are the empty places past the field, and they face the first ranks: the top seeds get them.
 *   ROUND ROBIN (3-8): every pair once, in rounds (the circle method; an odd field sits one out each round).
 *   GROUPS (GroupCount of 3-8, Advance 1-2 go on): the seeds dealt one a group in a snake (1 to A, 2 to B, ... back), the rest drawn
 *     into the smallest group; then each group a round robin. THE KNOCKOUT AFTER THE GROUPS (makeKnockoutFromGroups, no random part):
 *     the winners on the seeding lines by group (A1, B1, ...), the runners-up placed so none meets its own group's winner in the first
 *     round and, where it can, each is in the other half from it; the byes to the winners.
 *   THE TABLE (groupTable): wins, then the set difference, then the game difference, then the draw's order. A walkover counts 2:0 in
 *     sets and 12:0 in games for the side that came; a retired match the sets and games played, the winner credited the sets it
 *     needed; a super tie-break counts as a set won 1:0 in games.
 */

export type DrawFormat = 'knockout' | 'roundrobin' | 'groups_knockout';
export const DRAW_FORMATS: readonly DrawFormat[] = ['knockout', 'roundrobin', 'groups_knockout'];
export const EVENT_KINDS = ['singles', 'doubles'] as const;
export const TOURNAMENT_STATUSES = ['draft', 'published', 'finished', 'cancelled'] as const;

export const LIMITS = {
    nameMax: 80, eventNameMax: 60, noteMax: 300, daysMax: 31, minutesMin: 30, minutesMax: 240, minutesStep: 15,
    knockoutMin: 2, knockoutMax: 64, roundRobinMin: 3, roundRobinMax: 8, groupMin: 3, groupMax: 8,
    groupsMin: 2, groupsMax: 8, advanceMin: 1, advanceMax: 2, feeMaxCents: 100000, groupIDsMax: 20,
} as const;

/** The codes the procs answer for the same values (errorCode.service.ts). */
export const CODES = {
    tournament: 118126, event: 118129, seeds: 118141, drawWhen: 118142, drawShape: 118143, field: 118144, knockoutAfter: 118145,
} as const;

// ===================================================================================================================================
// THE RANDOM PART
// ===================================================================================================================================

/** mulberry32: a small seeded generator (32-bit state), the same in every JavaScript; floats in [0, 1). */
export function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** A copy shuffled by the generator (Fisher-Yates). */
export function shuffled<T>(items: readonly T[], rnd: () => number): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

// ===================================================================================================================================
// THE KNOCKOUT'S SHAPE
// ===================================================================================================================================

/** The knockout's lines for a field: the next power of two (2 for 1 or 2). */
export function nextPow2(n: number): number {
    let s = 2;
    while (s < n) s *= 2;
    return s;
}

/** How many rounds a knockout of `size` lines has (2 -> 1, 64 -> 6). */
export const roundsOf = (size: number): number => Math.round(Math.log2(Math.max(2, size)));

/**
 * THE SEEDING LINES (the standard draw sheet): for each line of the bracket, top to bottom, the rank that sits there -- [1, 2] for 2,
 * then each rank x at place i becomes the pair x, (2k + 1 - x), turned round at every odd place: 4 -> [1, 4, 3, 2],
 * 8 -> [1, 8, 5, 4, 3, 6, 7, 2]. So 1 is on the top line, 2 on the bottom one, 3 and 4 at the inner ends of the halves; each
 * first-round match (lines 2j-1 and 2j) is rank r against rank size + 1 - r, and the top seeds meet last.
 */
export function seedingOrder(size: number): number[] {
    let order = [1, 2];
    while (order.length < size) {
        const k = order.length * 2;
        order = order.flatMap((x, i) => (i % 2 === 0 ? [x, k + 1 - x] : [k + 1 - x, x]));
    }
    return order;
}

/** The next match of a knockout match: round + 1, slot (s + 1) div 2; an odd slot is its side 1, an even one side 2. */
export const nextOf = (round: number, slot: number): { round: number; slot: number; side: 1 | 2 } =>
    ({ round: round + 1, slot: Math.floor((slot + 1) / 2), side: slot % 2 === 1 ? 1 : 2 });

export interface DrawEntry { e: number; s: number | null }
export interface DrawMatch { st: 'group' | 'knockout'; g: number; r: number; s: number; a: number | null; b: number | null; la: string; lb: string }
export interface DrawPlan { size: number; groups: number[][] | null; matches: DrawMatch[] }

/** The seeds' tiers: 1 and 2 alone, then 3-4, 5-8, 9-16, 17-32, each drawn among its tier's places. */
const tierOf = (seed: number): number => (seed <= 2 ? seed : Math.ceil(Math.log2(seed)) + 1);
/** The ranks (places on the seeding lines) of a tier: 1 | 2 | 3-4 | 5-8 | 9-16 | 17-32. */
const tierRanks = (tier: number): [number, number] => (tier <= 2 ? [tier, tier] : [2 ** (tier - 2) + 1, 2 ** (tier - 1)]);

/**
 * THE SEEDS' RANKS: for seed 1..k (by their order) the rank each takes -- 1 and 2 theirs, each later tier's seeds drawn among ALL of
 * the tier's places (seeds 5 and 6 of a field with six seeds take two of the four places 5-8, by the draw).
 */
export function seedRanks(seedCount: number, size: number, rnd: () => number): number[] {
    const out: number[] = [];
    let s = 1;
    while (s <= seedCount) {
        const tier = tierOf(s);
        const [lo, hiTier] = tierRanks(tier);
        const hi = Math.min(hiTier, size);
        let last = s;
        while (last + 1 <= seedCount && tierOf(last + 1) === tier) last++;
        const places = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
        out.push(...(tier <= 2 ? places : shuffled(places, rnd)).slice(0, last - s + 1));
        s = last + 1;
    }
    return out;
}

/**
 * THE KNOCKOUT'S LINES, top to bottom: an EntryID, or null for a bye. The seeds on their ranks' lines; THE BYES AGAINST THE SEEDS IN
 * SEED ORDER (seed 1 first, wherever the draw put seed 3 and 4), any more against the next ranks in order (spread over the draw by
 * the seeding lines); the unseeded drawn into the lines left. A bye never meets a bye: there are fewer byes than half the lines.
 */
export function knockoutLines(entries: readonly DrawEntry[], rnd: () => number): (number | null)[] {
    const size = nextPow2(entries.length);
    const order = seedingOrder(size);
    const lineOfRank = new Map(order.map((rank, line) => [rank, line]));
    const lineOf = (rank: number): number => lineOfRank.get(rank) ?? -1;
    const seeded = entries.filter((x) => x.s !== null && x.s > 0).sort((a, b) => (a.s ?? 0) - (b.s ?? 0));
    const unseeded = entries.filter((x) => x.s === null || x.s <= 0).map((x) => x.e);
    const ranks = seedRanks(seeded.length, size, rnd);
    const line: (number | null | undefined)[] = Array.from({ length: size }, () => undefined);
    seeded.forEach((x, i) => { line[lineOf(ranks[i])] = x.e; });
    let byes = size - entries.length;
    for (let i = 0; i < ranks.length && byes > 0; i++, byes--) line[lineOf(size + 1 - ranks[i])] = null;
    for (let r = 1; r <= size && byes > 0; r++) {
        if (line[lineOf(r)] === undefined && line[lineOf(size + 1 - r)] === undefined) { line[lineOf(size + 1 - r)] = null; byes--; }
    }
    const drawn = shuffled(unseeded, rnd);
    let k = 0;
    return line.map((v) => (v === undefined ? drawn[k++] ?? null : v));
}

/** The first round of a knockout from ranks (the knockout after the groups): slot j = lines 2j-1, 2j; an empty rank (past the field) is a bye (null). */
export function firstRound(ranks: readonly (number | null)[], size: number, labels: readonly string[] = []): DrawMatch[] {
    const order = seedingOrder(size);
    const out: DrawMatch[] = [];
    for (let j = 0; j < size / 2; j++) {
        const ra = order[2 * j];
        const rb = order[2 * j + 1];
        out.push({ st: 'knockout', g: 0, r: 1, s: j + 1, a: ranks[ra - 1] ?? null, b: ranks[rb - 1] ?? null,
            la: labels[ra - 1] ?? '', lb: labels[rb - 1] ?? '' });
    }
    return out;
}

/** THE KNOCKOUT DRAW: the size, the first round (the byes to the top seeds). */
export function makeKnockout(entries: readonly DrawEntry[], randomSeed: number): DrawPlan {
    const lines = knockoutLines(entries, mulberry32(randomSeed));
    const matches: DrawMatch[] = [];
    for (let j = 0; j < lines.length / 2; j++) {
        matches.push({ st: 'knockout', g: 0, r: 1, s: j + 1, a: lines[2 * j], b: lines[2 * j + 1], la: '', lb: '' });
    }
    return { size: lines.length, groups: null, matches };
}

// ===================================================================================================================================
// ROUND ROBIN AND GROUPS
// ===================================================================================================================================

/** Every pair of a group once, in rounds (the circle method): [[a, b], ...] per round; an odd field sits one out each round. */
export function roundRobinRounds(ids: readonly number[]): [number, number][][] {
    const list: (number | null)[] = [...ids];
    if (list.length % 2 === 1) list.push(null);
    const n = list.length;
    const rounds: [number, number][][] = [];
    let arr = [...list];
    for (let r = 0; r < n - 1; r++) {
        const pairs: [number, number][] = [];
        for (let i = 0; i < n / 2; i++) {
            const a = arr[i];
            const b = arr[n - 1 - i];
            if (a !== null && b !== null) pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
        }
        rounds.push(pairs);
        arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
    }
    return rounds;
}

/** A group's matches as the proc takes them. */
export function groupMatches(g: number, ids: readonly number[]): DrawMatch[] {
    const out: DrawMatch[] = [];
    roundRobinRounds(ids).forEach((pairs, ri) => pairs.forEach(([a, b], si) => out.push({ st: 'group', g, r: ri + 1, s: si + 1, a, b, la: '', lb: '' })));
    return out;
}

/** THE GROUPS: the seeds in a snake (1 to A, 2 to B, ... back from the last), the rest drawn one by one into the smallest group. */
export function makeGroups(entries: readonly DrawEntry[], groupCount: number, rnd: () => number): number[][] {
    const groups: number[][] = Array.from({ length: groupCount }, () => []);
    const seeded = entries.filter((x) => x.s !== null && x.s > 0).sort((a, b) => (a.s ?? 0) - (b.s ?? 0));
    seeded.forEach((x, i) => {
        const lap = Math.floor(i / groupCount);
        const pos = i % groupCount;
        groups[lap % 2 === 0 ? pos : groupCount - 1 - pos].push(x.e);
    });
    for (const e of shuffled(entries.filter((x) => x.s === null || x.s <= 0).map((x) => x.e), rnd)) {
        let best = 0;
        for (let g = 1; g < groupCount; g++) if (groups[g].length < groups[best].length) best = g;
        groups[best].push(e);
    }
    return groups;
}

/** THE DRAW of any format, as TournamentDrawSave 'main' takes it. */
export function makeDraw(format: DrawFormat, entries: readonly DrawEntry[], opts: { groupCount: number }, randomSeed: number): DrawPlan {
    if (format === 'knockout') return makeKnockout(entries, randomSeed);
    const rnd = mulberry32(randomSeed);
    const groups = format === 'roundrobin' ? [shuffledSeedsFirst(entries, rnd)] : makeGroups(entries, opts.groupCount, rnd);
    return { size: 0, groups, matches: groups.flatMap((ids, i) => groupMatches(i + 1, ids)) };
}

/** A round robin's one group: the seeds first by their seed, then the rest drawn (the order is the table's last tie-break). */
function shuffledSeedsFirst(entries: readonly DrawEntry[], rnd: () => number): number[] {
    const seeded = entries.filter((x) => x.s !== null && x.s > 0).sort((a, b) => (a.s ?? 0) - (b.s ?? 0)).map((x) => x.e);
    return [...seeded, ...shuffled(entries.filter((x) => x.s === null || x.s <= 0).map((x) => x.e), rnd)];
}

// ===================================================================================================================================
// THE TABLE
// ===================================================================================================================================

export interface TableMatch {
    a: number | null; b: number | null; status: string;
    resultStatus?: string | null; kind?: string | null; sets?: readonly (readonly number[])[] | null; winnerSide?: number | null;
}
export interface TableRow {
    entryId: number; place: number; played: number; wins: number; losses: number;
    setsWon: number; setsLost: number; gamesWon: number; gamesLost: number;
}

/** What one confirmed result gives each side: [sets of 1, sets of 2, games of 1, games of 2]. */
export function resultCounts(kind: string, sets: readonly (readonly number[])[] | null | undefined, winnerSide: number): [number, number, number, number] {
    if (kind === 'walkover') return winnerSide === 1 ? [2, 0, 12, 0] : [0, 2, 0, 12];
    let s1 = 0, s2 = 0, g1 = 0, g2 = 0;
    for (const [a, b] of (sets ?? []) as SetScore[]) {
        const tb = isSuperTieBreak(a, b);
        if (tb) { if (a > b) { s1++; g1++; } else if (b > a) { s2++; g2++; } continue; }
        g1 += a; g2 += b;
        const done = (Math.max(a, b) === 6 && Math.min(a, b) <= 4) || (Math.max(a, b) === 7 && Math.min(a, b) >= 5);
        if (done) { if (a > b) s1++; else s2++; }
    }
    if (kind === 'retired') {
        if (winnerSide === 1) s1 = Math.max(s1, 2); else s2 = Math.max(s2, 2);
    }
    return [s1, s2, g1, g2];
}

/**
 * A GROUP'S TABLE: `ids` in the draw's order, the group's matches. Only played matches with a confirmed result count. Ordered by
 * wins, then the set difference, then the game difference, then the draw's order; `place` 1.. in that order.
 */
export function groupTable(ids: readonly number[], matches: readonly TableMatch[]): TableRow[] {
    const rows = new Map<number, TableRow>(ids.map((e) => [e, { entryId: e, place: 0, played: 0, wins: 0, losses: 0, setsWon: 0, setsLost: 0, gamesWon: 0, gamesLost: 0 }]));
    for (const m of matches) {
        if (m.status !== 'played' || m.resultStatus !== 'confirmed' || m.a === null || m.b === null) continue;
        const ra = rows.get(m.a);
        const rb = rows.get(m.b);
        if (!ra || !rb) continue;
        const w = Number(m.winnerSide ?? 0);
        if (w !== 1 && w !== 2) continue;
        const kind = RESULT_KINDS.includes(String(m.kind) as never) ? String(m.kind) : 'sets';
        const [s1, s2, g1, g2] = resultCounts(kind, m.sets, w);
        ra.played++; rb.played++;
        if (w === 1) { ra.wins++; rb.losses++; } else { rb.wins++; ra.losses++; }
        ra.setsWon += s1; ra.setsLost += s2; ra.gamesWon += g1; ra.gamesLost += g2;
        rb.setsWon += s2; rb.setsLost += s1; rb.gamesWon += g2; rb.gamesLost += g1;
    }
    const order = new Map(ids.map((e, i) => [e, i]));
    const out = [...rows.values()].sort((x, y) => y.wins - x.wins
        || (y.setsWon - y.setsLost) - (x.setsWon - x.setsLost)
        || (y.gamesWon - y.gamesLost) - (x.gamesWon - x.gamesLost)
        || (order.get(x.entryId) ?? 0) - (order.get(y.entryId) ?? 0));
    out.forEach((r, i) => { r.place = i + 1; });
    return out;
}

/** A group's letter: 1 -> A. */
export const groupLetter = (g: number): string => String.fromCharCode(64 + Math.max(1, Math.min(26, g)));

/**
 * THE KNOCKOUT AFTER THE GROUPS: `standings` per group (EntryIDs in the table's order), `advance` (1-2) go on. The winners take ranks
 * 1..G by group (A1 first: the byes go to them), the runners-up ranks G+1..2G in the order that puts none against its own group's
 * winner in the first round and the fewest in the same half as it (the first such order of the runners-up, tried in a fixed order).
 */
export function makeKnockoutFromGroups(standings: readonly (readonly number[])[], advance: number): DrawPlan {
    const g = standings.length;
    const q = g * advance;
    const size = nextPow2(q);
    const winners = standings.map((s) => s[0]);
    const winLabels = standings.map((_, i) => `${groupLetter(i + 1)}1`);
    if (advance < 2) return { size, groups: null, matches: firstRound(winners, size, winLabels) };
    const order = seedingOrder(size);
    const lineOf = new Map(order.map((rank, line) => [rank, line]));
    const half = (rank: number): number => ((lineOf.get(rank) ?? 0) < size / 2 ? 0 : 1);
    const opponent = (rank: number): number => size + 1 - rank;
    let best: number[] | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    // runner-up of group i at rank G + 1 + perm[i]; tried in lexicographic order, the first with the lowest score kept
    const perm = Array.from({ length: g }, (_, i) => i);
    const tryPerm = (p: number[]): void => {
        let score = 0;
        for (let i = 0; i < g; i++) {
            const rank = g + 1 + p[i];
            const opp = opponent(rank);
            if (opp === i + 1) { score += 1000; }
            if (half(rank) === half(i + 1)) score += 1;
        }
        if (score < bestScore) { bestScore = score; best = [...p]; }
    };
    const permute = (k: number): void => {
        if (bestScore === 0) return;
        if (k === g) { tryPerm(perm); return; }
        for (let i = k; i < g; i++) {
            [perm[k], perm[i]] = [perm[i], perm[k]];
            permute(k + 1);
            [perm[k], perm[i]] = [perm[i], perm[k]];
        }
    };
    permute(0);
    const chosen = best ?? perm;
    const ranks: (number | null)[] = [...winners];
    const labels: string[] = [...winLabels];
    for (let i = 0; i < g; i++) {
        ranks[g + chosen[i]] = standings[i][1] ?? null;
        labels[g + chosen[i]] = `${groupLetter(i + 1)}2`;
    }
    return { size, groups: null, matches: firstRound(ranks, size, labels) };
}

// ===================================================================================================================================
// NAMES AND TWINS OF THE PROCS' CHECKS
// ===================================================================================================================================

/** The round's name key: 'final' | 'semi' | 'quarter' | 'round' (with its number). */
export function roundKey(round: number, rounds: number): { key: 'final' | 'semi' | 'quarter' | 'round'; n: number } {
    const left = rounds - round;
    if (left === 0) return { key: 'final', n: round };
    if (left === 1) return { key: 'semi', n: round };
    if (left === 2) return { key: 'quarter', n: round };
    return { key: 'round', n: round };
}

/** The Croatian round names (the PDFs, the alerts): Finale, Polufinale, Četvrtfinale, 1. kolo. */
export function roundNameHr(round: number, rounds: number): string {
    const k = roundKey(round, rounds);
    return k.key === 'final' ? 'Finale' : k.key === 'semi' ? 'Polufinale' : k.key === 'quarter' ? 'Četvrtfinale' : `${String(k.n)}. kolo`;
}

/** An entry's name as shown: "Ana Kovač", a pair "Ana Kovač / Iva Horvat". */
export const entryLabel = (name: string, partner?: string | null): string => (partner ? `${name} / ${partner}` : name);

/** The entry fee's charge name (TournamentEnter, TournamentPartnerAnswer: the same CONCAT, cut to 80). */
export const feeChargeName = (tournament: string, event: string): string => `Kotizacija: ${tournament} – ${event}`.slice(0, 80);

const isDay = (s: string | null | undefined): boolean => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

export interface TournamentValues {
    name: string; startDate: string; endDate: string; matchMinutes: number; note?: string; status: string; isNew: boolean; today: string;
}
/** TournamentSave's 118126, the same order and limits. */
export function tournamentRefusal(v: TournamentValues): number {
    const name = v.name.trim();
    if (name.length < 2 || name.length > LIMITS.nameMax) return CODES.tournament;
    if (!isDay(v.startDate) || !isDay(v.endDate) || v.endDate < v.startDate || daysBetween(v.startDate, v.endDate) > LIMITS.daysMax - 1) return CODES.tournament;
    if (v.isNew && v.endDate < v.today) return CODES.tournament;
    if (!Number.isInteger(v.matchMinutes) || v.matchMinutes < LIMITS.minutesMin || v.matchMinutes > LIMITS.minutesMax || v.matchMinutes % LIMITS.minutesStep !== 0) return CODES.tournament;
    if ((v.note ?? '').trim().length > LIMITS.noteMax) return CODES.tournament;
    if (!(TOURNAMENT_STATUSES as readonly string[]).includes(v.status)) return CODES.tournament;
    return 0;
}

export interface EventValues {
    name: string; kind: string; joinScope: string; groupIDs?: readonly number[]; bornFrom?: string | null; bornTo?: string | null;
    maxEntries: number; entryDeadline: string; feeCents: number; format: string; groupCount?: number; advance?: number; tournamentEnd: string;
}
/** TournamentEventSave's 118129, the same order and limits. */
export function eventRefusal(v: EventValues): number {
    const name = v.name.trim();
    const groups = v.groupIDs?.length ?? 0;
    const gc = v.format === 'groups_knockout' ? Number(v.groupCount ?? 0) : 2;
    const adv = v.format === 'groups_knockout' ? Number(v.advance ?? 0) : 2;
    if (name.length < 2 || name.length > LIMITS.eventNameMax) return CODES.event;
    if (!(EVENT_KINDS as readonly string[]).includes(v.kind)) return CODES.event;
    if (v.joinScope !== 'all' && v.joinScope !== 'groups') return CODES.event;
    if (v.joinScope === 'groups' && (groups === 0 || groups > LIMITS.groupIDsMax)) return CODES.event;
    if (v.bornFrom && v.bornTo && v.bornTo < v.bornFrom) return CODES.event;
    if (!Number.isInteger(v.maxEntries) || v.maxEntries < LIMITS.knockoutMin || v.maxEntries > LIMITS.knockoutMax) return CODES.event;
    if (!isDay(v.entryDeadline) || v.entryDeadline > v.tournamentEnd) return CODES.event;
    if (!Number.isInteger(v.feeCents) || v.feeCents < 0 || v.feeCents > LIMITS.feeMaxCents) return CODES.event;
    if (!(DRAW_FORMATS as readonly string[]).includes(v.format)) return CODES.event;
    if (v.format === 'roundrobin' && (v.maxEntries < LIMITS.roundRobinMin || v.maxEntries > LIMITS.roundRobinMax)) return CODES.event;
    if (v.format === 'groups_knockout' && (gc < LIMITS.groupsMin || gc > LIMITS.groupsMax || adv < LIMITS.advanceMin || adv > LIMITS.advanceMax
        || gc * adv < 2 || gc * adv > 64 || v.maxEntries < gc * LIMITS.groupMin || v.maxEntries > gc * LIMITS.groupMax)) return CODES.event;
    return 0;
}

/** TournamentDrawSave's 118144: the field fits the format (a knockout 2-64, a round robin 3-8, groups of 3-8 each). */
export function fieldRefusal(format: DrawFormat, n: number, groupCount: number): number {
    if (format === 'knockout') return n >= LIMITS.knockoutMin && n <= LIMITS.knockoutMax ? 0 : CODES.field;
    if (format === 'roundrobin') return n >= LIMITS.roundRobinMin && n <= LIMITS.roundRobinMax ? 0 : CODES.field;
    return n >= groupCount * LIMITS.groupMin && n <= groupCount * LIMITS.groupMax ? 0 : CODES.field;
}

/** TournamentSeedsSet's 118141 by hand: seeds 1..k each once, k at most half the field (rounded down). */
export function seedsRefusal(seeds: readonly number[], entered: number): number {
    const k = seeds.length;
    if (k > Math.floor(entered / 2)) return CODES.seeds;
    const sorted = [...seeds].sort((a, b) => a - b);
    return sorted.every((s, i) => s === i + 1) ? 0 : CODES.seeds;
}

/** TournamentEligibleFill's rule for one member: current, in a chosen group (when the event has them), born within the limit. */
export function eligible(m: { birthDate: string | null; left: boolean; inGroups: boolean }, ev: { joinScope: string; bornFrom?: string | null; bornTo?: string | null }): boolean {
    if (m.left) return false;
    if (ev.bornFrom && (!m.birthDate || m.birthDate < ev.bornFrom)) return false;
    if (ev.bornTo && (!m.birthDate || m.birthDate > ev.bornTo)) return false;
    return ev.joinScope === 'all' || m.inGroups;
}

/** The draw's own check, the proc's in TypeScript (the spec runs every draw it makes through it): exactly the entries, every pair once. */
export function drawShapeOk(format: DrawFormat, entries: readonly number[], plan: DrawPlan, groupCount: number): boolean {
    const ids = new Set(entries);
    if (format === 'knockout') {
        const size = nextPow2(entries.length);
        if (plan.size !== size || plan.matches.length !== size / 2) return false;
        const seen: number[] = [];
        const slots = new Set<number>();
        for (const m of plan.matches) {
            if (m.st !== 'knockout' || m.r !== 1 || m.s < 1 || m.s > size / 2 || (m.a === null && m.b === null)) return false;
            slots.add(m.s);
            for (const x of [m.a, m.b]) if (x !== null) { if (!ids.has(x)) return false; seen.push(x); }
        }
        return slots.size === size / 2 && seen.length === entries.length && new Set(seen).size === entries.length;
    }
    const groups = plan.groups ?? [];
    const wantGroups = format === 'roundrobin' ? 1 : groupCount;
    const all = groups.flat();
    if (groups.length !== wantGroups || all.length !== entries.length || new Set(all).size !== all.length || !all.every((e) => ids.has(e))) return false;
    if (groups.some((gr) => gr.length < LIMITS.groupMin || gr.length > LIMITS.groupMax)) return false;
    const groupOf = new Map<number, number>();
    groups.forEach((gr, i) => gr.forEach((e) => groupOf.set(e, i + 1)));
    const expect = groups.reduce((t, gr) => t + (gr.length * (gr.length - 1)) / 2, 0);
    const pairs = new Set<string>();
    const places = new Set<string>();
    for (const m of plan.matches) {
        if (m.st !== 'group' || m.a === null || m.b === null || m.a === m.b) return false;
        if (groupOf.get(m.a) !== m.g || groupOf.get(m.b) !== m.g) return false;
        pairs.add(`${String(Math.min(m.a, m.b))}-${String(Math.max(m.a, m.b))}`);
        places.add(`${String(m.g)}-${String(m.r)}-${String(m.s)}`);
    }
    return plan.matches.length === expect && pairs.size === expect && places.size === expect;
}

// ===================================================================================================================================
// THE PROCS' ROWS INTO THE TABLES (the API's event page and PDF, the app's draw page)
// ===================================================================================================================================

/** A JSON column as the procs give it (CAST AS CHAR: a string; mysql2 may parse a JSON column itself). */
export function jsonValue<T>(v: unknown): T | null {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v !== 'string') return v as T;
    try { return JSON.parse(v) as T; } catch { return null; }
}

type ProcRow = Record<string, unknown>;

/** A match row of TournamentEventGet as the table reads it. */
export const tableMatchOf = (m: ProcRow): TableMatch & { g: number } => ({
    g: Number(m['GroupNo'] ?? 0),
    a: m['Entry1ID'] === null || m['Entry1ID'] === undefined ? null : Number(m['Entry1ID']),
    b: m['Entry2ID'] === null || m['Entry2ID'] === undefined ? null : Number(m['Entry2ID']),
    status: typeof m['Status'] === 'string' ? m['Status'] : '', resultStatus: m['ResultStatus'] === undefined ? null : (m['ResultStatus'] as string | null),
    kind: (m['Kind'] as string | null) ?? null, sets: jsonValue<number[][]>(m['Sets']), winnerSide: m['WinnerSide'] === null ? null : Number(m['WinnerSide'] ?? 0),
});

/** Every group's table from the draw's groups (GroupEntries) and the event's group matches. */
export function groupTables(groups: readonly (readonly number[])[] | null, matches: readonly ProcRow[]): { GroupNo: number; rows: TableRow[] }[] {
    if (!groups) return [];
    const gm = matches.filter((m) => m['Stage'] === 'group').map(tableMatchOf);
    return groups.map((ids, i) => ({ GroupNo: i + 1, rows: groupTable(ids, gm.filter((m) => m.g === i + 1)) }));
}
