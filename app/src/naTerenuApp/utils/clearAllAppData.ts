import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAppNavigationStore } from '../stores/useAppNavigationStore';
import { useUserSettingsStore } from '../stores/useUserSettingsStore';
import { useVersionCheckStore } from '../stores/useVersionCheckStore';
import { useOfflineModeStore } from '../stores/useOfflineModeStore';
import { useClubsStore } from '../stores/useClubsStore';
import { usePersonsStore } from '../stores/usePersonsStore';
import { useMembershipsStore } from '../stores/useMembershipsStore';
import { useAppModeStore } from '../stores/useAppModeStore';
import { useSignupDraftStore } from '../stores/useSignupDraftStore';
import { useClaimDraftStore } from '../stores/useClaimDraftStore';
import { useConsentsStore } from '../stores/useConsentsStore';
import { useFeesStore } from '../stores/useFeesStore';
import { useScheduleStore } from '../stores/useScheduleStore';
import { useAttendanceOutboxStore } from '../stores/useAttendanceOutboxStore';
import { useTeamMatchOutboxStore } from '../stores/useTeamMatchOutboxStore';
import { useChatStore } from '../stores/useChatStore';
import { useClubAnnouncementsStore } from '../stores/useClubAnnouncementsStore';
import { usePollsStore } from '../stores/usePollsStore';
import { useHomeStore } from '../stores/useHomeStore';
import { useCardsStore } from '../stores/useCardsStore';
import { useCheckinStore } from '../stores/useCheckinStore';
import { useTodayCacheStore } from '../stores/useTodayCacheStore';
import { BAR_HIDDEN_UNTIL_KEY } from './getTheApp';
import { usePermissionCheckStore } from '../stores/usePermissionCheckStore';
import { DEVICE_ID_KEY, TOKEN_KEY } from '@library/utils/tokenStore';

// The login is the token store's (task 36): the keychain on a phone, so this sweep never sees it
// there. In AsyncStorage it is the web build's login, or on a phone one a failed move left behind:
// kept by "Clear Data" like the rest of the session. Logout has already cleared it (AuthProvider).
// User record IS namespaced by StorageProvider (namespace 'naTerenuApp', App.tsx).
const USER_RECORD_KEY = 'naTerenuApp_current_user';
// UI-language / theme etc. — kept for "Clear Data" so the logged-in user keeps their prefs.
const USER_SETTINGS_KEY = 'user-settings';
// Which How-to articles were read, and "Moje" / "Klub" mode on this phone: a reading
// history and a choice of this device, not data — kept by "Clear Data" like the settings.
const HELP_PROGRESS_KEY = 'help-progress';
const APP_MODE_KEY = 'app-mode';
// The web build keeps these in localStorage, which AsyncStorage's sweep also sees: this
// browser's device ID (the token store's, as the login; on a phone it is in the keychain) and the
// get-the-app bar's "hidden until" (utils/getTheApp). Neither is an account's data.
const ALWAYS_KEPT = [DEVICE_ID_KEY, BAR_HIDDEN_UNTIL_KEY];

interface ClearOptions {
    /**
     * When true, keep the session alive: auth tokens, the current-user record and
     * user settings survive; everything else is wiped. Used by Settings → "Clear Data".
     * When false (default), wipe EVERYTHING — used on logout.
     */
    keepAuth?: boolean;
}

/**
 * Single source of truth for purging application data (ported from weAndMe).
 *
 * Clears, in order:
 *   1. Every Zustand store (nav stack, my clubs, my people, the mode, version / permission checks;
 *      settings unless keepAuth) so the running app shows a clean state immediately.
 *   2. A final AsyncStorage sweep to remove any residual keys.
 *
 * On a phone the login and the device ID live in the keychain (library utils/tokenStore, task 36),
 * not AsyncStorage: the sweep never sees them (AuthProvider deletes the login at a sign-out).
 * A NEW STORE THAT HOLDS AN ACCOUNT'S DATA GOES HERE TOO, or the next account to sign in
 * on this phone sees it.
 */
export async function clearAllAppData({ keepAuth = false }: ClearOptions = {}): Promise<void> {
    // 1. Reset every store to defaults (in-memory clean + persisted defaults written).
    // The server keeps them; the next sign-in (or the next read) brings them back.
    try { useClubsStore.getState().clear(); } catch { /* ignore */ }
    try { usePersonsStore.getState().clear(); } catch { /* ignore */ }
    try { useMembershipsStore.getState().clear(); } catch { /* ignore */ }
    // A claim code typed but not confirmed, and the member it showed (task 10).
    try { useClaimDraftStore.getState().clear(); } catch { /* ignore */ }
    // Whose consents are missing (task 11).
    try { useConsentsStore.getState().clear(); } catch { /* ignore */ }
    // Whose fees I may see (task 12).
    try { useFeesStore.getState().clear(); } catch { /* ignore */ }
    try { useScheduleStore.getState().clear(); } catch { /* ignore */ }
    // task 17: attendance taps still waiting and the sheets kept for offline (the logout question warned about unsent ones)
    try { useAttendanceOutboxStore.getState().clear(); } catch { /* ignore */ }
    try { useTeamMatchOutboxStore.getState().clear(); } catch { /* ignore */ }
    try { useChatStore.getState().clearChat(); } catch { /* ignore */ }
    try { useClubAnnouncementsStore.getState().clear(); } catch { /* ignore */ }
    try { usePollsStore.getState().clear(); } catch { /* ignore */ }
    try { useHomeStore.getState().clear(); } catch { /* ignore */ }
    // task 78: my cards with their keys and the photos on this phone; a coach's check-in lists (the sheets' keys); Danas' copy
    try { useCardsStore.getState().clear(); } catch { /* ignore */ }
    try { useCheckinStore.getState().clear(); } catch { /* ignore */ }
    try { useTodayCacheStore.getState().clear(); } catch { /* ignore */ }
    try { useVersionCheckStore.getState().clear(); } catch { /* ignore */ }
    try {
        useAppNavigationStore.getState().clearNavStack();
        useAppNavigationStore.getState().setActiveTab('home');
        useAppNavigationStore.getState().setUnreadNotificationsCount(0);
    } catch { /* ignore */ }
    // Always off: with the cache gone there is nothing for offline mode to show, and
    // a sign-out must never leave the next account on this phone unable to sync.
    try { useOfflineModeStore.getState().reset(); } catch { /* ignore */ }
    if (!keepAuth) {
        try { useUserSettingsStore.getState().clearSettings(); } catch { /* ignore */ }
        // A sign-up form typed but not sent (a child's name): not for the next person here.
        try { useSignupDraftStore.getState().clear(); } catch { /* ignore */ }
        // The next account on this phone starts in "Moje" mode.
        try { useAppModeStore.getState().reset(); } catch { /* ignore */ }
        try { usePermissionCheckStore.getState().clear(); } catch { /* ignore */ }
    }

    // 2. Authoritative disk purge — remove any residual AsyncStorage keys.
    try {
        const keep = keepAuth
            ? new Set([...ALWAYS_KEPT, TOKEN_KEY, USER_RECORD_KEY, USER_SETTINGS_KEY, HELP_PROGRESS_KEY, APP_MODE_KEY])
            : new Set<string>(ALWAYS_KEPT);
        const allKeys = await AsyncStorage.getAllKeys();
        const toRemove = allKeys.filter((k) => !keep.has(k));
        if (toRemove.length > 0) await AsyncStorage.multiRemove(toRemove);
    } catch { /* ignore */ }
}
