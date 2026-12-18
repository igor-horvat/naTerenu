import { parseRoles, type ClubRole, type MyClub } from '@library/services/clubsService';

/**
 * "Moje" mode and "Klub" mode (PLAN §2.3), pure (task 35; tested by utils/__tests__/clubMode.test.ts). Moved here from
 * stores/useClubsStore.ts (which re-exports them), hooks/useClubs.ts (`enterKlub`) and App.tsx (the correction when
 * "Klub" mode has lost its club), which made the same decision twice.
 *
 * The MODE is the device's own (stores/useAppModeStore: everyone starts in "Moje"); the ACTIVE CLUB is the server's
 * (UserSettings.ActiveClubID), so a second device that enters "Klub" mode opens the same club. "Moje" mode never has
 * an active club: it shows all my people in all clubs, and going back to it does NOT clear the server's choice.
 * NO ROLE IS DECIDED HERE: the API checks the role on every call; this only shapes the screens.
 */

/** The clubs "Klub" mode may open: a role there, and not closed (the API refuses a closed one). */
export const klubClubs = (clubs: MyClub[]): MyClub[] => clubs.filter((c) => c.Status !== 'closed' && parseRoles(c.Roles).length > 0);

/** The active club as the server has it, if it is still one of mine. */
export const activeClubOf = (s: { clubs: MyClub[]; activeClubID: number | null }): MyClub | null =>
    s.activeClubID === null ? null : klubClubs(s.clubs).find((c) => c.ClubID === s.activeClubID) ?? null;

/** My roles in a club ('coach,treasurer' from the API), none for no club. */
export const rolesOf = (club: Pick<MyClub, 'Roles'> | null | undefined): ClubRole[] => (club ? parseRoles(club.Roles) : []);

/** The list after the server set `activeClubID` (useClubsStore.setActive): only that club carries IsActive 1. */
export const withActiveClub = (clubs: MyClub[], activeClubID: number | null): MyClub[] =>
    clubs.map((c) => ({ ...c, IsActive: activeClubID !== null && c.ClubID === activeClubID ? 1 : 0 }));

/**
 * Where "Klub: …" leads with these clubs and the server's active club -- and where a device that is in "Klub" mode
 * without a usable club goes (App.tsx, once the server has answered):
 *   none     no club "Klub" mode may open: "Moje" mode
 *   open     the server's active club is one of mine: open it
 *   switch   no usable active club, and ONE club: set it on the server (PUT /clubs/active), then open it
 *   pick     no usable active club, and several: the switcher (Moji klubovi) decides
 */
export type KlubEntry = { kind: 'none' } | { kind: 'open'; clubID: number } | { kind: 'switch'; clubID: number } | { kind: 'pick' };

export function klubEntry(clubs: MyClub[], activeClubID: number | null): KlubEntry {
    const mine = klubClubs(clubs);
    if (mine.length === 0) return { kind: 'none' };
    if (activeClubID !== null && mine.some((c) => c.ClubID === activeClubID)) return { kind: 'open', clubID: activeClubID };
    if (mine.length === 1) return { kind: 'switch', clubID: mine[0].ClubID };
    return { kind: 'pick' };
}
