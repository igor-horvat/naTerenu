import { useEffect, useRef } from 'react';

import { useSwipeBackLive } from '../components/SwipeBackWrapper';

/**
 * Runs `run` when the screen is on top again: a screen pushed over it was popped (Natrag, the edge
 * swipe, Android's back). Task 40 (weAndMe's 41: its Alerts and Profile do this inline): a stack
 * screen now STAYS MOUNTED under what covers it (App.tsx, utils/navLayers.ts), so it keeps its
 * scroll, its rows and a typed search -- and no longer reads again on the way back, as the old
 * remount did. A screen whose data a pushed screen may change, and which hears no socket event
 * for it, reads again here: quietly (keep the rows, no spinner over them), so the list stays put.
 *
 * Not on the first mount, not while covered; once per return. `run` may change every render.
 */
export function useOnTopAgain(run: () => void): void {
    const live = useSwipeBackLive();
    const wasLiveRef = useRef(live);
    const runRef = useRef(run);
    runRef.current = run;
    useEffect(() => {
        const back = live && !wasLiveRef.current;
        wasLiveRef.current = live;
        if (back) runRef.current();
    }, [live]);
}
