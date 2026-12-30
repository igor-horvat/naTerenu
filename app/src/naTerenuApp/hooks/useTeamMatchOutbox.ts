import { useCallback, useRef } from 'react';
import i18n from 'i18next';
import { useTeamMatchesService } from '@library/services/teamMatchesService';

import { useTeamMatchOutboxStore } from '../stores/useTeamMatchOutboxStore';
import { createMatchTapFlush } from '../utils/teamMatchOutbox';

/** One send at a time, app-wide; a tap made while one is on its way is sent right after it. */
const flushTaps = createMatchTapFlush();

/**
 * SENDS THE MATCH'S TAPS (stores/useTeamMatchOutboxStore; task 79): every match with taps waiting, in tap order. The rules are
 * utils/teamMatchOutbox.ts' createMatchTapFlush (pure, tested); here it gets the store, the API and the texts. `onSent` lets the
 * open match read itself again.
 */
export function useTeamMatchOutbox(onSent?: (key: string) => void) {
    const svc = useTeamMatchesService();
    const svcRef = useRef(svc);
    svcRef.current = svc;
    const sentRef = useRef(onSent);
    sentRef.current = onSent;

    const flush = useCallback((): Promise<void> => flushTaps({
        store: () => useTeamMatchOutboxStore.getState(),
        send: (eventID, body) => svcRef.current.taps(eventID, body),
        codeText: (code) => i18n.t(`errorcode.${String(code)}`),
        sendFailedText: () => i18n.t('app:match.sendFailed'),
        onSent: (key) => sentRef.current?.(key),
    }), []);

    return { flush };
}
