import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useAppNavigationStore } from '../stores/useAppNavigationStore';
import { useAppModeStore, type AppMode } from '../stores/useAppModeStore';
import { HOME_PATH, parsePath, pathFor, sameSnapshot, snapshotOf, type NavSnapshot } from './webRoutes';

/**
 * The web app's addresses and the browser's back button (PLAN §2.4; task 06, naRedu's
 * webHistory.ts by way of mojaRunda's, with the "Moje" / "Klub" mode). Web only: on a phone every function here
 * does nothing.
 *
 * The stores stay the one source of truth (useAppNavigationStore: tab, stack, sign-in form;
 * useAppModeStore: "Moje" or "Klub"); the browser's history follows them:
 *   - at load, the address (or, on a reload, the history entry) becomes the state:
 *     `initWebHistory`, called once before the first render (App.tsx);
 *   - every change of what shows pushes a history entry with the new address
 *     (navigation/webRoutes.ts) and the state itself. Changes made together (a mode switch
 *     sets the mode, the stack and the tab) are ONE step: the sync waits for the end of the
 *     current task;
 *   - a change that equals the entry before (the app's own Natrag, a pop, a tab tapped back)
 *     is `history.back()` instead, so the two never drift apart;
 *   - the browser's back / forward restores the state its entry recorded.
 *
 * Corrections are not steps: signing in or out, an unknown address sent to the start, the
 * sign-in screen dropped once signed in, private screens dropped once signed out, a tab that
 * the mode does not have -- those replace the current entry (replaceNextWebEntry). Signing in
 * from a screen that needed an account goes back to that screen's own entry, so Back then does
 * not land on the sign-in form again.
 *
 * Nothing is synced before the session is known (AuthProvider is still reading the token):
 * until then the typed address stays as it is.
 */

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.history !== 'undefined';

/** This tab's entries, kept across a reload (sessionStorage is per tab). */
const SESSION_KEY = 'naTerenuApp_webHistory';

interface EntryState {
    naterenu: { idx: number; snap: NavSnapshot };
}

/** Our mirror of the browser's entries, by position. Unknown positions are undefined. */
let entries: (NavSnapshot | undefined)[] = [];
let idx = 0;
let signedIn = false;
/** The session is known; before that nothing is written. */
let ready = false;
/** signedIn at the last sync: a change is a sign-in or a sign-out. */
let lastSignedIn: boolean | null = null;
let replaceNext = false;
let restoring = false;
/** A history.go() we started; its popstate brings the state back. */
let pendingGo = false;
let pendingGoTimer: ReturnType<typeof setTimeout> | null = null;
let syncQueued = false;
let initialised = false;

const navState = () => useAppNavigationStore.getState();
const modeNow = (): AppMode => useAppModeStore.getState().mode;

function saveEntries(): void {
    try { window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(entries)); } catch { /* storage off */ }
}

function loadEntries(): (NavSnapshot | undefined)[] {
    try {
        const raw = window.sessionStorage.getItem(SESSION_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : null;
        return Array.isArray(parsed) ? parsed.map((e) => (e && typeof e === 'object' ? (e as NavSnapshot) : undefined)) : [];
    } catch {
        return [];
    }
}

function readEntryState(state: unknown): EntryState['naterenu'] | null {
    const n = (state as Partial<EntryState> | null)?.naterenu;
    return n && typeof n.idx === 'number' && n.snap && Array.isArray(n.snap.stack) ? n : null;
}

function write(mode: 'push' | 'replace', snap: NavSnapshot, url: string): void {
    if (mode === 'push') {
        idx += 1;
        entries = entries.slice(0, idx);
    }
    entries[idx] = snap;
    const state: EntryState = { naterenu: { idx, snap } };
    // The query (?lang=…) and the fragment stay with the entry they came with only.
    if (mode === 'push') window.history.pushState(state, '', url);
    else window.history.replaceState(state, '', url);
    saveEntries();
}

/** The address bar's path, without the query and the fragment. */
const currentPath = () => window.location.pathname;

/**
 * How many entries back `snap` already is, or 0. The entry just before always counts (the
 * app's Natrag); further back only over sign-in entries (a sign-in that took a few forms
 * returns to the screen that asked for it).
 */
function stepsBackTo(snap: NavSnapshot): number {
    const prev = entries[idx - 1];
    if (prev && sameSnapshot(prev, snap)) return 1;
    if (!entries[idx]?.authView) return 0;
    for (let j = idx - 1; j >= 0; j--) {
        const e = entries[j];
        if (!e) return 0;
        if (sameSnapshot(e, snap)) return idx - j;
        if (!e.authView) return 0;
    }
    return 0;
}

function goBack(steps: number): void {
    pendingGo = true;
    if (pendingGoTimer) clearTimeout(pendingGoTimer);
    // A popstate that never comes (should not happen) must not freeze the sync.
    pendingGoTimer = setTimeout(() => { pendingGo = false; sync(); }, 1500);
    window.history.go(-steps);
}

/** Put a snapshot into the stores (a cold load, back / forward). `mode` absent = the device's stays. */
function applySnapshot(snap: NavSnapshot): void {
    restoring = true;
    useAppNavigationStore.setState({ activeTab: snap.tab, navStack: snap.stack, authView: snap.authView ?? 'login' });
    if (snap.mode && snap.mode !== modeNow()) useAppModeStore.getState().setMode(snap.mode);
    restoring = false;
}

function sync(): void {
    syncQueued = false;
    if (!isWeb || !ready || restoring || pendingGo) return;
    const snap = snapshotOf(navState(), modeNow(), signedIn);
    const url = pathFor(snap);
    const authChanged = lastSignedIn !== null && lastSignedIn !== signedIn;
    const firstSync = lastSignedIn === null;
    lastSignedIn = signedIn;

    const cur = entries[idx];
    if (cur && sameSnapshot(cur, snap)) {
        // Same state: at most the address needs correcting (`/` on a device in "Klub" mode, say).
        if (currentPath() !== url) write('replace', snap, url);
        replaceNext = false;
        return;
    }
    if (!firstSync) {
        const back = stepsBackTo(snap);
        if (back > 0) {
            replaceNext = false;
            goBack(back);
            return;
        }
    }
    write(firstSync || authChanged || replaceNext ? 'replace' : 'push', snap, url);
    replaceNext = false;
}

/** Changes made in one go (mode, stack and tab of a mode switch) become one step. */
function queueSync(): void {
    if (syncQueued || restoring) return;
    syncQueued = true;
    void Promise.resolve().then(sync);
}

function onPopState(event: PopStateEvent): void {
    pendingGo = false;
    if (pendingGoTimer) { clearTimeout(pendingGoTimer); pendingGoTimer = null; }
    const kept = readEntryState(event.state);
    let snap: NavSnapshot;
    if (kept) {
        idx = kept.idx;
        snap = kept.snap;
    } else {
        // An entry we did not write (a #fragment link): read its address.
        snap = parsePath(currentPath()) ?? { tab: 'home', stack: [] };
        idx += 1;
    }
    applySnapshot(snap);
    if (!ready) {
        entries[idx] = snap;
        saveEntries();
        return;
    }
    // Adopt the state as it is now (the entry may be from before a sign-in), and fix the
    // address to match it -- a replace, never a new step.
    const adopted = snapshotOf(navState(), modeNow(), signedIn);
    write('replace', adopted, pathFor(adopted));
    lastSignedIn = signedIn;
    replaceNext = false;
}

/**
 * Read the address into the stores, once, before the first render (App.tsx), so a cold load of
 * /k/<slug>/upis never flashes Početna first. On a reload the history entry wins: it also knows the
 * screens that have no address of their own.
 */
export function initWebHistory(): void {
    if (!isWeb || initialised) return;
    initialised = true;

    const kept = readEntryState(window.history.state);
    let snap: NavSnapshot;
    if (kept) {
        entries = loadEntries();
        idx = kept.idx;
        snap = kept.snap;
    } else {
        entries = [];
        idx = 0;
        const parsed = parsePath(currentPath());
        // An unknown address goes to the start; the first sync replaces it with `/`.
        snap = parsed ?? { tab: 'home', stack: [] };
        if (!parsed) window.history.replaceState(null, '', HOME_PATH);
    }
    entries[idx] = snap;
    window.history.replaceState({ naterenu: { idx, snap } } satisfies EntryState, '', window.location.href);
    saveEntries();
    applySnapshot(snap);
    // The mode store is persisted, and a write before its first read from disk is dropped
    // (stores/persistStorage.ts): the read would then put the device's stored mode back over
    // the one the address named (/klub, /raspored), and the named one would never be kept.
    // So it is set again once the store has been read -- always, so that it is written.
    if (snap.mode) {
        const wanted = snap.mode;
        const keep = () => {
            restoring = true;
            useAppModeStore.getState().setMode(wanted);
            restoring = false;
        };
        if (useAppModeStore.persist.hasHydrated()) keep();
        else {
            const unsub = useAppModeStore.persist.onFinishHydration(() => { unsub(); keep(); });
        }
    }

    window.addEventListener('popstate', onPopState);
    useAppNavigationStore.subscribe(queueSync);
    useAppModeStore.subscribe(queueSync);
}

/** The next change corrects the current entry instead of adding one (App.tsx's clean-ups). */
export function replaceNextWebEntry(): void {
    replaceNext = true;
}

/** Keeps the address bar in step with the session (App.tsx, once). */
export function useWebHistory(isAuthenticated: boolean, isLoading: boolean): void {
    useEffect(() => {
        if (!isWeb || isLoading) return;
        signedIn = isAuthenticated;
        ready = true;
        queueSync();
    }, [isAuthenticated, isLoading]);
}
