import { useAppModeStore } from '../stores/useAppModeStore';
import { tabsFor, type FooterTabDef } from '../navigation/appTabs';

/**
 * The footer this device shows now: "Moje" mode's four tabs or "Klub" mode's. App.tsx's
 * swipe back walks the same list (tabPrev), so the footer and the gesture never disagree.
 */
export function useFooterTabs(): FooterTabDef[] {
    return tabsFor(useAppModeStore((s) => s.mode));
}

/** The same, outside React (the swipe's PanResponder reads it at gesture time). */
export function footerTabsNow(): FooterTabDef[] {
    return tabsFor(useAppModeStore.getState().mode);
}
