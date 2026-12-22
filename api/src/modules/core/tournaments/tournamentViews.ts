import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { entryLabel, groupTables, jsonValue, roundsOf } from './tournamentRules';

/* The procs' answers shaped for the screens, PURE (the controller and tournaments.spec.ts; no Nest). */

type Row = Record<string, unknown>;

/** A result's sets as the screens read them (the procs give JSON as text). */
export const withSets = (row: Row): Row => ({ ...row, Sets: jsonValue(row['Sets']) });

/** An event's page from TournamentEventGet: the sets as the screens read them, the groups' tables worked out here (tournamentRules). */
export function eventPage(d: unknown): Row {
    const event = pickRow(d, 'event') ?? {};
    const entries = pickSet(d, 'entries');
    const drawRow = pickRow(d, 'draw');
    const matches = pickSet(d, 'matches').map(withSets);
    const names = new Map(entries.map((e) => [Number(e['EntryID']), entryLabel(cellText(e['Name']), cellText(e['PartnerName']))]));
    const draw = drawRow ? { ...drawRow, Entries: jsonValue(drawRow['Entries']), GroupEntries: jsonValue(drawRow['GroupEntries']) } : null;
    const tables = groupTables(draw ? (draw.GroupEntries as number[][] | null) : null, matches)
        .map((t) => ({ GroupNo: t.GroupNo, rows: t.rows.map((r) => ({ ...r, Name: names.get(r.entryId) ?? '' })) }));
    const size = Number(drawRow?.['Size'] ?? 0);
    return { my: pickRow(d, 'my') ?? {}, event, entries, draw, matches, eligible: pickSet(d, 'eligible'), tables, rounds: size > 0 ? roundsOf(size) : 0 };
}

