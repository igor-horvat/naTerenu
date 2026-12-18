import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Throttles the one permission prompt this app makes, so a user who declined is
 * not asked again on every app restart.
 */
interface PermissionCheckState {
    /** Last day we re-checked the notification permission after login. */
    notificationPermsLastCheckedDate: string | null;
    setNotificationPermsLastCheckedDate: (d: string) => void;
    clear: () => void;
}

const todayLocalDate = (): string => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
};

export const usePermissionCheckStore = create<PermissionCheckState>()(
    persist(
        (set) => ({
            notificationPermsLastCheckedDate: null,
            setNotificationPermsLastCheckedDate: (notificationPermsLastCheckedDate) => set({ notificationPermsLastCheckedDate }),
            clear: () => set({ notificationPermsLastCheckedDate: null }),
        }),
        {
            name: 'permission-check',
            storage: createJSONStorage(() => AsyncStorage),
        },
    ),
);

export const notificationPermsDueToday = (): boolean =>
    usePermissionCheckStore.getState().notificationPermsLastCheckedDate !== todayLocalDate();

export const permissionTodayDateString = todayLocalDate;
