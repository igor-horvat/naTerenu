import { useCallback, useRef } from 'react';
import i18n from 'i18next';
import { useAttendanceService } from '@library/services/attendanceService';

import { useAttendanceOutboxStore } from '../stores/useAttendanceOutboxStore';
import { createOutboxFlush } from '../utils/attendanceOutbox';

/** One send at a time, app-wide; a tap made while one is on its way is sent right after it. */
const flushOutbox = createOutboxFlush();

/**
 * SENDS THE ATTENDANCE OUTBOX (stores/useAttendanceOutboxStore; task 17): every sheet with taps waiting, one request each --
 * "Svi prisutni" and the marks in tap order, each with the instant it was tapped. The API took it -> those taps leave the
 * queue and the sheet it answers is remembered; NO ANSWER (`unreachable`: no connection, a timeout, offline mode) -> they stay
 * for the next try and nothing else is tried now; A REFUSAL -> the sheet keeps the sentence (`failed`) until the coach
 * discards it. A mark the API refused on its own (117726 not on the list, ...) is named in `failed` too.
 * Sending again is safe: the same taps change nothing on the server (AttendanceMarkApply 'same' / 'stale').
 * The send itself is utils/attendanceOutbox.ts' createOutboxFlush (pure, tested since task 35); here it gets the store,
 * the API and the texts.
 */
export function useAttendanceOutbox() {
    const svc = useAttendanceService();
    const svcRef = useRef(svc);
    svcRef.current = svc;

    const flush = useCallback((): Promise<void> => flushOutbox({
        store: () => useAttendanceOutboxStore.getState(),
        save: (eventID, body) => svcRef.current.save(eventID, body),
        codeText: (code) => i18n.t(`errorcode.${String(code)}`),
        sendFailedText: () => i18n.t('app:attendance.sendFailed'),
    }), []);

    return { flush };
}
