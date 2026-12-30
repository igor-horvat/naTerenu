import { useCallback, useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { useAttendanceOutbox } from '../hooks/useAttendanceOutbox';
import { useTeamMatchOutbox } from '../hooks/useTeamMatchOutbox';
import { useAttendanceOutboxStore, waitingToSend } from '../stores/useAttendanceOutboxStore';
import { useOfflineModeStore } from '../stores/useOfflineModeStore';
import { useRealtimeStore } from '../stores/useRealtimeStore';
import { matchTapsWaiting, useTeamMatchOutboxStore } from '../stores/useTeamMatchOutboxStore';

/** How often a waiting outbox is tried again while the app is open. */
const RETRY_MS = 15_000;

/**
 * Keeps the attendance outbox moving while signed in (App.tsx mounts it; task 17): a try at once, every 15 s while taps wait,
 * when the browser says it is online again, on the return to the foreground, when the socket connects again and when
 * offline mode is switched off. Draws nothing. Since task 79 it moves a match's taps the same way (hooks/useTeamMatchOutbox).
 */
export function AttendanceOutboxRunner(): null {
    const { flush: flushSheets } = useAttendanceOutbox();
    const { flush: flushTaps } = useTeamMatchOutbox();
    const flush = useCallback(async (): Promise<void> => { await flushSheets(); await flushTaps(); }, [flushSheets, flushTaps]);
    const sheetsWaiting = useAttendanceOutboxStore((s) => waitingToSend(s.sheets) > 0);
    const tapsWaiting = useTeamMatchOutboxStore((s) => matchTapsWaiting(s.matches) > 0);
    const waiting = sheetsWaiting || tapsWaiting;
    const connected = useRealtimeStore((s) => s.isConnected);
    const offline = useOfflineModeStore((s) => s.isOffline);

    useEffect(() => { void flush(); }, [flush]);
    useEffect(() => {
        if (!waiting) return undefined;
        const id = setInterval(() => { void flush(); }, RETRY_MS);
        return () => clearInterval(id);
    }, [waiting, flush]);
    useEffect(() => { if (connected || !offline) void flush(); }, [connected, offline, flush]);
    useEffect(() => {
        const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void flush(); });
        return () => sub.remove();
    }, [flush]);
    useEffect(() => {
        if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
        const on = () => { void flush(); };
        window.addEventListener('online', on);
        return () => window.removeEventListener('online', on);
    }, [flush]);
    return null;
}
