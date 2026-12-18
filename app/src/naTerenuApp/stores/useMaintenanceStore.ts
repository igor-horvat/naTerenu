import { create } from 'zustand';

/**
 * Maintenance mode as the app last heard it (DB 23, BUILD-STEPS 13.9): the operator's
 * message from a 503 or from GET /check/version. Not persisted — a restart asks again.
 */
interface MaintenanceState {
    message: string | null;
    set: (message: string) => void;
    clear: () => void;
}

export const useMaintenanceStore = create<MaintenanceState>()((set) => ({
    message: null,
    set: (message) => set({ message }),
    clear: () => set({ message: null }),
}));
