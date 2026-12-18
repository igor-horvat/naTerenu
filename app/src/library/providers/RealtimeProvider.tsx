import React, { createContext, useContext, useEffect, useMemo, useRef, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';

interface RealtimeEvents {
    // Each handler is a thin pub/sub: receivers subscribe via `on()`,
    // unsubscribe via the returned function.
    on: (event: string, handler: (payload: any) => void) => () => void;
    // Send an event to the server. Quietly no-ops when the socket isn't
    // connected — by design: typing indicators etc. are advisory and a
    // dropped one is harmless.
    emit: (event: string, payload?: any) => void;
    isConnected: () => boolean;
}

const RealtimeContext = createContext<RealtimeEvents | undefined>(undefined);

interface RealtimeProviderProps {
    children: ReactNode;
    /** Base URL of the API server, e.g. http://192.168.1.19:5040 — same host as REST. */
    baseUrl: string;
    /**
     * The login's access token (AuthProvider's `accessToken`), null while signed out or in
     * offline mode: connected while there is one. Never read from storage (task 36, weAndMe's
     * task 36): until then this read AsyncStorage, where a phone kept the login as plain text.
     */
    token: string | null;
    /** Called when connect status changes — used to flip a flag in a Zustand store. */
    onConnectionChange?: (connected: boolean) => void;
    /** Called for every server event (used to trigger UI refreshes). */
    onAnyEvent?: (event: string, payload: any) => void;
}

/** The reconnect back-off (PLAN §5.4): the first try, and the longest wait between two. */
const RETRY_FIRST_MS = 1500;
const RETRY_MAX_MS = 15_000;

export const RealtimeProvider: React.FC<RealtimeProviderProps> = ({
    children,
    baseUrl,
    token,
    onConnectionChange,
    onAnyEvent,
}) => {
    const socketRef = useRef<Socket | null>(null);
    const handlersRef = useRef<Map<string, Set<(p: any) => void>>>(new Map());

    // Keep callback refs up-to-date without triggering effect re-runs.
    // Inline arrow functions from the parent change identity every render; if we put them
    // in the effect dep list we'd reconnect the socket on every render of the parent.
    const onConnectionChangeRef = useRef(onConnectionChange);
    const onAnyEventRef = useRef(onAnyEvent);
    useEffect(() => { onConnectionChangeRef.current = onConnectionChange; }, [onConnectionChange]);
    useEffect(() => { onAnyEventRef.current = onAnyEvent; }, [onAnyEvent]);

    // The token too, read by the handshake (below): a renewed token is not a reason to
    // reconnect, the next reconnect simply presents it (as weAndMe's and tempoLab's). Updated
    // before the effect that connects, so a first connect never finds it empty.
    const tokenRef = useRef(token);
    useEffect(() => { tokenRef.current = token; }, [token]);
    const hasToken = !!token;

    useEffect(() => {
        let cancelled = false;
        let retry: ReturnType<typeof setTimeout> | null = null;
        let retryDelay = RETRY_FIRST_MS;

        const connect = () => {
            if (cancelled || !tokenRef.current) return;

            const socket = io(`${baseUrl}/realtime`, {
                transports: ['websocket'],
                // In the handshake's `auth`, never in the URL. Asked again on EVERY (re)connection: a laptop left open
                // reconnects hours later with the access token renewed since, not the one it first connected with (the
                // API would refuse that one).
                auth: (cb) => {
                    const t = tokenRef.current;
                    cb(t ? { token: t } : {});
                },
                // RECONNECT WITH BACK-OFF (PLAN §5.4): 1.5 s doubling to 15 s, jittered.
                reconnection: true,
                reconnectionDelay: RETRY_FIRST_MS,
                reconnectionDelayMax: RETRY_MAX_MS,
                randomizationFactor: 0.5,
                timeout: 10_000,
            });
            socketRef.current = socket;

            socket.on('connect', () => {
                retryDelay = RETRY_FIRST_MS;
                onConnectionChangeRef.current?.(true);
            });
            socket.on('disconnect', (reason) => {
                onConnectionChangeRef.current?.(false);
                // socket.io does not come back by itself after the SERVER closed it (a refused handshake, a restart that
                // dropped the session): try again on our own back-off, with the login's current token.
                if (reason === 'io server disconnect' && !cancelled) {
                    if (retry) clearTimeout(retry);
                    retry = setTimeout(() => { if (!cancelled && !socket.connected) socket.connect(); }, retryDelay);
                    retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
                }
            });
            socket.on('connect_error', (err) => {
                console.warn('[realtime] connect_error:', err?.message ?? String(err));
            });

            // onAny is supported by socket.io-client; we use it to fan out to subscribed handlers.
            socket.onAny((event: string, payload: any) => {
                onAnyEventRef.current?.(event, payload);
                const set = handlersRef.current.get(event);
                if (set) {
                    for (const h of set) {
                        try { h(payload); } catch (e) { console.warn('[realtime] handler error:', e); }
                    }
                }
            });
        };

        if (hasToken) {
            connect();
        }

        return () => {
            cancelled = true;
            if (retry) clearTimeout(retry);
            const s = socketRef.current;
            socketRef.current = null;
            if (s) {
                s.removeAllListeners();
                s.disconnect();
                onConnectionChangeRef.current?.(false);
            }
        };
    }, [hasToken, baseUrl]);

    const api = useMemo<RealtimeEvents>(() => ({
        on: (event, handler) => {
            let set = handlersRef.current.get(event);
            if (!set) {
                set = new Set();
                handlersRef.current.set(event, set);
            }
            set.add(handler);
            return () => {
                set?.delete(handler);
            };
        },
        emit: (event, payload) => {
            const s = socketRef.current;
            if (s && s.connected) s.emit(event, payload);
        },
        isConnected: () => socketRef.current?.connected ?? false,
    }), []);

    return <RealtimeContext.Provider value={api}>{children}</RealtimeContext.Provider>;
};

export const useRealtime = (): RealtimeEvents => {
    const ctx = useContext(RealtimeContext);
    if (!ctx) throw new Error('useRealtime must be used within a RealtimeProvider');
    return ctx;
};
