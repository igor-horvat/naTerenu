import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useClubsService, isBoardOf, parseRoles, type ClubFeatureRow, type ClubReadOnlyRow, type ClubRole, type MyClub } from '@library/services/clubsService';
import { isAdminRole, isOurAdminRole, useAuth } from './AuthProvider';
import type { MenuAccess } from '@/navigation/menu';
import { IS_KLUB } from '@/environment/console';

/**
 * The clubs of the signed-in person in the console (PLAN §2.5): those where they hold a BOARD role (president,
 * treasurer, secretary), from GET /clubs, and the one picked in the header's switcher. The pick is remembered per
 * browser (localStorage), never sent as a claim: every club call names the club in its path and the API's procs check
 * the caller's role there again.
 *
 * A club where the person is only a coach or a team manager is NOT in the switcher: the console is for the board
 * (`appOnly` says so, and the router shows the "open the app" page). Closed clubs stay in the list (their data can
 * still be read; the API refuses every write, 117003).
 *
 * BY THE BUILD (task 75, environment/console.ts): klub reads GET /clubs and answers the club part of `access` -- our admin
 * on a board is in there for their own clubs only, `ourAdmin` / `platform` are always false on klub. Our build (admin)
 * reads nothing: no club, no switcher, `access` is the account's Users.Role alone (our admin without the club menu).
 */
interface ClubContextValue {
    /** Clubs where I hold a board role. */
    clubs: MyClub[];
    /** The one picked in the header, or null (none, or still loading). */
    club: MyClub | null;
    /** My roles in the picked club. */
    roles: ClubRole[];
    isPresident: boolean;
    isTreasurer: boolean;
    isSecretary: boolean;
    /** I hold a club role somewhere, but no board role anywhere (a coach or a team manager). */
    appOnly: boolean;
    loading: boolean;
    /** GET /clubs failed (the menu then shows only what the account's own role allows). */
    error: string | null;
    select: (clubID: number) => void;
    /** Re-read GET /clubs (after a change that may move a role). Shows the guard's spinner while it reads. */
    reload: () => Promise<void>;
    /**
     * Re-read GET /clubs QUIETLY (task 69): no spinner and a failed read keeps what is shown, so the open screen stays
     * mounted with its forms -- after a sport or a module changes what the menu offers (Postavke kluba).
     */
    refresh: () => Promise<void>;
    /** What the menu shows (navigation/menu.ts). */
    access: MenuAccess;
    /** Task 69: the features the picked club's sports offer (with Enabled / IsOn), from GET /clubs. */
    features: ClubFeatureRow[];
    /** Task 84: the features of the picked club that take nothing new now (GET /clubs `readOnly`); empty while the free beta is on. */
    readOnly: readonly string[];
}

const ClubContext = createContext<ClubContextValue | undefined>(undefined);

const PICK_KEY = 'naterenusrv_club';

const readPick = (): number | null => {
    try {
        const v = Number(window.localStorage.getItem(PICK_KEY));
        return Number.isFinite(v) && v > 0 ? v : null;
    } catch {
        return null;
    }
};

export const ClubProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { user, isAuthenticated } = useAuth();
    const { mine } = useClubsService();
    const [all, setAll] = useState<MyClub[]>([]);
    const [allFeatures, setAllFeatures] = useState<ClubFeatureRow[]>([]);
    const [allReadOnly, setAllReadOnly] = useState<ClubReadOnlyRow[]>([]);
    const [picked, setPicked] = useState<number | null>(readPick);
    const [loading, setLoading] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const read = useCallback(async (quiet: boolean) => {
        if (!quiet) setLoading(true);
        try {
            const r = await mine();
            if (r.success && r.data) {
                setAll(r.data.clubs ?? []);
                setAllFeatures(r.data.features ?? []);
                setAllReadOnly(r.data.readOnly ?? []);
                setError(null);
            } else if (!quiet) {
                setAll([]);
                setAllFeatures([]);
                setAllReadOnly([]);
                setError(r.error ?? null);
            }
        } finally {
            if (!quiet) setLoading(false);
            setLoaded(true);
        }
        // `mine` comes from a hook that returns a fresh object each render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const reload = useCallback(() => read(false), [read]);
    const refresh = useCallback(() => read(true), [read]);

    useEffect(() => {
        if (!IS_KLUB) return; // our build has no club part: nothing to read
        if (!isAuthenticated) {
            setAll([]);
            setAllFeatures([]);
            setAllReadOnly([]);
            setLoaded(false);
            setError(null);
            return;
        }
        void reload();
    }, [isAuthenticated, user?.userID, reload]);

    const select = useCallback((clubID: number) => {
        setPicked(clubID);
        try { window.localStorage.setItem(PICK_KEY, String(clubID)); } catch { /* private mode */ }
    }, []);

    const clubs = useMemo(() => all.filter(isBoardOf), [all]);
    const club = useMemo(() => clubs.find((c) => c.ClubID === picked) ?? clubs[0] ?? null, [clubs, picked]);
    const roles = useMemo(() => (club ? parseRoles(club.Roles) : []), [club]);
    const isPresident = roles.includes('president');
    const isTreasurer = roles.includes('treasurer');
    const isSecretary = roles.includes('secretary');
    const appOnly = all.length > 0 && clubs.length === 0;
    const features = useMemo(() => (club ? allFeatures.filter((f) => Number(f.ClubID) === club.ClubID) : []), [allFeatures, club]);
    const featuresOn = useMemo(() => features.filter((f) => Number(f.IsOn) === 1).map((f) => f.Feature), [features]);

    const readOnly = useMemo(() => (club ? allReadOnly.filter((x) => Number(x.ClubID) === club.ClubID).map((x) => x.Feature) : []), [allReadOnly, club]);

    const access = useMemo<MenuAccess>(() => ({
        club: IS_KLUB && club !== null,
        president: IS_KLUB && isPresident,
        treasurer: IS_KLUB && isTreasurer,
        secretary: IS_KLUB && isSecretary,
        ourAdmin: !IS_KLUB && isOurAdminRole(user?.role),
        platform: !IS_KLUB && isAdminRole(user?.role),
        features: featuresOn,
    }), [club, isPresident, isTreasurer, isSecretary, user?.role, featuresOn]);

    const value = useMemo<ClubContextValue>(() => ({
        clubs, club, roles, isPresident, isTreasurer, isSecretary, appOnly,
        // "Loading" until the first answer, so the guard never decides on an empty list (klub; our build reads none).
        loading: IS_KLUB && (loading || (isAuthenticated && !loaded)),
        error, select, reload, refresh, access, features, readOnly,
    }), [clubs, club, roles, isPresident, isTreasurer, isSecretary, appOnly, loading, isAuthenticated, loaded, error, select, reload, refresh, access, features, readOnly]);

    return <ClubContext.Provider value={value}>{children}</ClubContext.Provider>;
};

export const useClub = (): ClubContextValue => {
    const ctx = useContext(ClubContext);
    if (!ctx) throw new Error('useClub must be used within a ClubProvider');
    return ctx;
};
