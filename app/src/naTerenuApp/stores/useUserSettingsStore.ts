import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistJSONStorage } from './persistStorage';
import { deviceLangID } from '../utils/deviceLanguage';

/**
 * The four settings the API stores per user: language, theme, and the two
 * notification toggles.
 */
export interface UserSettingsData {
    LangID: number;               // 5=HR (the default) 1=EN -- the API's Languages ids
    ThemeID: number;              // 0=system 1=dark 2=light (see providers/ThemeProvider)
    PushNotifications: number;    // 0|1
    AlertSounds: number;          // 0|1
    /** Text size, 0 small / 1 normal / 2 large (DB 23). Saved on its own route. */
    FontSizeID?: number;
}

/**
 * Na Terenu's two languages (PLAN §9 question 23): hr and en, in both modes.
 */
export const LANG_MAP: Record<number, { code: string; label: string; nativeLabel: string }> = {
    5: { code: 'HR', label: 'Croatian',   nativeLabel: 'Hrvatski'   },
    1: { code: 'EN', label: 'English',    nativeLabel: 'English'    },
};

/** Settings › Language's order: Croatian first. (An object's integer keys iterate in
 *  ascending order, so LANG_MAP alone would put English first.) */
export const LANG_ORDER: number[] = [5, 1];

// The language before an account's own: the phone's (hr, else English).
const DEFAULT_SETTINGS: UserSettingsData = {
    LangID: deviceLangID(),
    ThemeID: 0,
    PushNotifications: 1,
    AlertSounds: 1,
    FontSizeID: 1,
};

interface UserSettingsState extends UserSettingsData {
    appVersion: string;
    isLoaded: boolean;

    setSettings: (data: UserSettingsData) => void;
    setSingleSetting: <K extends keyof UserSettingsData>(key: K, value: UserSettingsData[K]) => void;
    setAppVersion: (version: string) => void;
    clearSettings: () => void;
}

export const useUserSettingsStore = create<UserSettingsState>()(
    persist(
        (set) => ({
            ...DEFAULT_SETTINGS,
            appVersion: '',
            isLoaded: false,

            setSettings: (data) => set({ ...data, isLoaded: true }),

            setSingleSetting: (key, value) => set({ [key]: value }),

            setAppVersion: (appVersion) => set({ appVersion }),

            clearSettings: () => set({ ...DEFAULT_SETTINGS, isLoaded: false }),
        }),
        {
            name: 'user-settings',
            storage: persistJSONStorage(),
            // appVersion is derived from the bundled app.json at every launch — never persist it.
            // Otherwise a stale value from a previous install hydrates AFTER setAppVersion runs
            // in App.tsx and clobbers the fresh value, so the user keeps seeing the old version.
            partialize: (state) => {
                const { appVersion: _omit, isLoaded: _omitLoaded, ...rest } = state;
                return rest;
            },
        },
    ),
);
