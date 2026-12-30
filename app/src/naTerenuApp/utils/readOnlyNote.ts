/**
 * "NOTHING NEW IS ENTERED HERE NOW" (task 84, PLAN §4.29), pure. GET /clubs `readOnly` names what takes no new entry in a club
 * of mine; everything there still opens and exports. The page says so in one neutral sentence and never why: THE PHONE APP
 * SELLS NOTHING, so no price, no plan, no "buy" and no link to one (held by __tests__/neutralPlan.test.ts). Nothing is
 * decided here: the API refuses a new entry by itself. An older API sends no `readOnly`, and no note shows.
 */
import { BOARD_ROLES, featureReadOnly, type ClubReadOnlyRow, type ClubRole } from '@library/services/clubsService';
import type { AppMode } from '../stores/useAppModeStore';

export interface ReadOnlyContext {
    mode: AppMode;
    /** "Klub" mode's club, with my roles there. */
    activeClubID: number | null;
    activeRoles: readonly ClubRole[];
    /** The names of my clubs (a role's and a member record's), for "Moje", where a page may show several. */
    names: ReadonlyMap<number, string>;
    rows: readonly ClubReadOnlyRow[] | undefined;
}
export interface ReadOnlyNoteText { key: 'klub.readOnlyBoard' | 'klub.readOnly' | 'klub.readOnlyIn'; clubs?: string }

/** The sentence for a page of `feature`: `clubID` = the page's one club, else the active club in "Klub", or every club of mine in "Moje". */
export function readOnlyNote(ctx: ReadOnlyContext, feature: string, clubID?: number | null): ReadOnlyNoteText | null {
    if (ctx.mode === 'klub') {
        if (!featureReadOnly(ctx.rows, clubID || ctx.activeClubID, feature)) return null;
        return { key: ctx.activeRoles.some((r) => BOARD_ROLES.includes(r)) ? 'klub.readOnlyBoard' : 'klub.readOnly' };
    }
    if (clubID) return featureReadOnly(ctx.rows, clubID, feature) ? { key: 'klub.readOnly' } : null;
    const ids = [...new Set((ctx.rows ?? []).filter((r) => r.Feature === feature).map((r) => Number(r.ClubID)))];
    if (ids.length === 0) return null;
    const clubs = ids.map((id) => ctx.names.get(id)).filter(Boolean).join(', ');
    return clubs ? { key: 'klub.readOnlyIn', clubs } : { key: 'klub.readOnly' };
}
