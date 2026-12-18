import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAttendanceService, type MemberAttendance } from '@library/services/attendanceService';

import { useRealtimeStore } from '../stores/useRealtimeStore';
import { useThemedStyles } from '../providers/ThemeProvider';
import type { AppColors } from '../stylesheets/shared';
import { FONTS } from '../stylesheets/sizes';
import { EVENT_KIND_PLURAL_KEY, STATUS_ICON, STATUS_KEY, dayShort, percentText } from '../utils/attendance';
import { answerState, type BlockState } from '../utils/rosterView';

/**
 * ONE PLAYER'S ATTENDANCE (PLAN §4.8 step 4: this month, the season, percent; task 17) -- on the member's page in "Klub" mode
 * (staff: the board, a coach of a group the player is in) and on "Moje" mode's membership page (the player's own adults: own,
 * guardian, helper -- own child only). GET /members/:id/attendance; the API decides who may (117501 = draw nothing) and works
 * the numbers out: (present + late) of (present + late + absent), excused never against, a guest's appearance apart.
 * **Task 52**: the read is `useMemberAttendance` (the same call at the same times: on opening and on the bump); the member's
 * page shows a **Dolasci** row ("Ovaj mjesec: 7 od 8") opening its page, which draws `AttendanceNumbers`; since task 59 the
 * membership page does the same (the card `AttendanceBlock` went). A refusal still draws nothing; A FAILURE IS SAID, with
 * Pokušajte ponovno (utils/rosterView.ts `answerState`; it drew nothing until task 52).
 */
export function useMemberAttendance(memberID: number, on = true) {
    const svc = useAttendanceService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const [data, setData] = useState<MemberAttendance | null>(null);
    const [state, setState] = useState<BlockState>('loading');
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!on) return;
        const r = await svc.member(memberID);
        const s = answerState(r);
        setState(s);
        setData(s === 'data' && r.data ? r.data : null);
        setError(s === 'failed' ? (r.error ?? null) : null);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID, on]);
    useEffect(() => { void load(); }, [load, bump]);
    const retry = () => { setState('loading'); setError(null); void load(); };
    return { data, state, error, retry };
}

/** The numbers themselves: this month, the season, per kind, the last eight rows. */
export function AttendanceNumbers({ data, testID }: { data: MemberAttendance; testID: string }) {
    const { t } = useTranslation('app');
    const own = useThemedStyles(makeStyles);
    const month = data.totals.find((x) => x.Scope === 'month');
    const season = data.totals.find((x) => x.Scope === 'season');
    const tot = (label: string, r: typeof month, id: string) => (r ? (
        <Text style={own.total} testID={`${testID}-${id}`}>
            {label}: {t('attendance.cameOf', { came: r.Present + r.Late, of: r.Present + r.Late + r.Absent })} · {percentText(r.Percent)}
            {r.Excused ? ` · ${t('attendance.excusedN', { n: r.Excused })}` : ''}{r.Late ? ` · ${t('attendance.lateN', { n: r.Late })}` : ''}{r.Guest ? ` · ${t('attendance.guestN', { n: r.Guest })}` : ''}
        </Text>
    ) : null);
    return (
        <>
            {tot(t('attendance.thisMonth'), month, 'month')}
            {tot(t('attendance.season', { name: data.season.Name || '' }), season, 'season')}
            {data.kinds.length > 1 ? data.kinds.map((k) => (
                <Text key={k.Kind} style={own.kind}>{t(EVENT_KIND_PLURAL_KEY[k.Kind] ?? 'app:attendance.kind.other')}: {t('attendance.cameOf', { came: k.Present + k.Late, of: k.Present + k.Late + k.Absent })} · {percentText(k.Percent)}</Text>
            )) : null}
            {data.recent.length === 0 ? <Text style={own.kind}>{t('attendance.memberNone')}</Text> : null}
            {data.recent.slice(0, 8).map((r) => (
                <Text key={`${String(r.EventID)}-${r.OccurDate}`} style={own.recent}>
                    {dayShort(r.StartLocal)} {r.Title} — {STATUS_ICON[r.Status]} {t(STATUS_KEY[r.Status])}{r.Reason ? `: ${r.Reason}` : ''}{r.Guest ? ` · ${t('attendance.guestShort')}` : ''}
                </Text>
            ))}
        </>
    );
}

// The fonts at Srednja (useThemedStyles scales them).
const makeStyles = (c: AppColors) => StyleSheet.create({
    total: { color: c.textPrimary, fontSize: FONTS.body, lineHeight: 22, fontWeight: '600', paddingVertical: 2 },
    kind: { color: c.textSecondary, fontSize: FONTS.second, lineHeight: 20, paddingVertical: 2 },
    recent: { color: c.textSecondary, fontSize: FONTS.second, lineHeight: 20, paddingVertical: 2 },
});
