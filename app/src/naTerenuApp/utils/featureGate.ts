/**
 * WHAT A CLUB'S SPORTS SWITCH ON, IN THE MENUS (task 69, PLAN §4.17). A ☰ row may name a club feature (`MenuItemDef.feature`,
 * navigation/appTabs.ts: the courts, the booking, the prices, the lessons, the ladder, the tournaments of tasks 70-74). It shows
 * only while that feature is ON -- in "Klub" for the ACTIVE club, in "Moje" for a club of mine (GET /clubs `features`, the
 * API's ClubsMine: my role clubs and my member records' clubs) -- and its address opens nothing while it is off: AppContent pops
 * the screen once the clubs are read (`screenBlocked`). Nothing here decides a right: the API checks the feature again on
 * every call (ClubFeatureCheck). Task 70 named the first: Rezerviraj teren and Tereni (`booking`); task 74 the last: Turniri and Klub › Turniri (`tournaments`). Tested in utils/__tests__/featureGate.test.ts.
 */
import type { ClubFeatureKey, ClubFeatureRow } from '@library/services/clubsService';
import { KLUB_MENU, MOJE_MENU, menuScreen, type MenuItemDef } from '../navigation/appTabs';
import type { AppMode } from '../stores/useAppModeStore';
import type { NavScreen } from '../stores/useAppNavigationStore';

export interface FeatureContext {
    mode: AppMode;
    activeClubID: number | null;
    features: readonly Pick<ClubFeatureRow, 'ClubID' | 'Feature' | 'IsOn'>[];
}

/** Is the feature on where the row would open it: the active club in "Klub", any club of mine in "Moje". */
export const featureOnIn = (ctx: FeatureContext, key: ClubFeatureKey): boolean =>
    ctx.features.some((f) => f.Feature === key && Number(f.IsOn) === 1
        && (ctx.mode !== 'klub' || (ctx.activeClubID !== null && Number(f.ClubID) === Number(ctx.activeClubID))));

/** A row shows when it names no feature, or its feature is on. */
export const menuItemShown = (item: Pick<MenuItemDef, 'feature'>, ctx: FeatureContext): boolean => !item.feature || featureOnIn(ctx, item.feature);

/** Without a context (nothing read yet) a feature's row is not shown. */
export const noFeatureRows = (item: Pick<MenuItemDef, 'feature'>): boolean => !item.feature;

/** The feature a pushed screen belongs to: the one its ☰ row names (either mode's list), or null. */
export const featureOfScreen = (screen: NavScreen, menus: readonly (readonly MenuItemDef[])[] = [MOJE_MENU, KLUB_MENU]): ClubFeatureKey | null => {
    const key = JSON.stringify(screen);
    for (const menu of menus) for (const m of menu) if (m.feature && JSON.stringify(menuScreen(m)) === key) return m.feature;
    return null;
};

/** THE GUARD: a feature's screen (a typed address, an old link) is taken off once the clubs are read and the feature is off. */
export const screenBlocked = (screen: NavScreen | null | undefined, ctx: FeatureContext, loaded: boolean,
    menus: readonly (readonly MenuItemDef[])[] = [MOJE_MENU, KLUB_MENU]): boolean => {
    if (!screen || !loaded) return false;
    const f = featureOfScreen(screen, menus);
    return f !== null && !featureOnIn(ctx, f);
};
