import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRealtime } from '@library/providers';
import { useFeesService, type ClubMemberFees } from '@library/services/feesService';

import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import { CHARGE_STATUS_KEY, chargeTitle, money } from '../../utils/fees';
import { answerState, feesRowView, type BlockState } from '../../utils/rosterView';
import { toneColors } from '../../utils/tone';

/**
 * A member's fees on the member's page in "Klub" mode (PLAN §2.1, §2.2, §4.3 steps 7 and 8; task 12): WHAT MY CLUB ROLE MAY SEE,
 * as GET /fees/members/:id answers it -- this block shows what arrived and knows no role:
 *   card   the treasurer and the president: THE MEMBER CARD -- the balance, what is overdue, and every line in date order with
 *          the balance after it (task 14: the payments among them)
 *   owes   the secretary: "Duguje" / "Ne duguje", and nothing else
 *   icon   a coach, a team manager: one word (in order / owes / owes long), never an amount
 * **Task 52** (docs/LAYOUT-ONE-HAND.md §2 "The member", §6 question 19): the member's page reads it (`useMemberFees`, the same
 * call at the same times: once the member's record is there -- `on`, as the block mounted then -- and on `club:changed` 'fees') and shows a **Članarine** row with the state in its word;
 * the row opens the fees' own page (an inner level), which draws this block and, for the card, **Naplati gotovinu** as its
 * bottom button (`member-fees-cash`; utils/rosterView.ts `cashShown`). A refusal (a coach of another group) still draws nothing;
 * A FAILURE IS SAID (`answerState`: it drew nothing until task 52). The hints are the fees page's foot (`member-fees-hint`) and in the
 * member page's Što je ovo?.
 */
export function useMemberFees(memberID: number, on = true) {
    const svc = useFeesService();
    const realtime = useRealtime();
    const [data, setData] = useState<ClubMemberFees | null>(null);
    const [state, setState] = useState<BlockState>('loading');
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!on) return;
        const r = await svc.memberFees(memberID);
        const s = answerState(r);
        setState(s);
        setData(s === 'data' && r.data ? r.data : null);
        setError(s === 'failed' ? (r.error ?? null) : null);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID, on]);
    useEffect(() => { void load(); }, [load]);
    useEffect(() => realtime.on('club:changed', (p) => {
        if ((p as { What?: string } | null)?.What === 'fees') void load();
    }), [realtime, load]);
    const retry = () => { setState('loading'); setError(null); void load(); };
    return { data, state, error, retry };
}

/** The fees as my role sees them (the card | Duguje / Ne duguje | one word), on their own page. */
export function MemberFeesBlock({ data }: { data: ClubMemberFees }) {
    const { t } = useTranslation('app');
    const own = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const day = (v: unknown): string => (typeof v === 'string' && v ? new Date(`${v.slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) : '');
    const view = feesRowView(data);
    const word = (testID: string) => (
        <Text style={[own.word, { color: toneColors(colors, view.tone).text }]} testID={testID}>{t(view.wordKey)}</Text>
    );

    return (
        <View style={own.card} testID="member-fees">
            {data.View === 'owes' ? word('member-fees-owes') : null}
            {data.View === 'icon' ? word('member-fees-state') : null}
            {data.View === 'card' ? (
                <>
                    {word('member-fees-state')}
                    <Text style={own.balance} testID="member-fees-balance">{t('fees.klub.balance', { amount: money(data.state.BalanceCents) })}</Text>
                    {Number(data.state.OverdueCents) > 0 ? <Text style={own.meta} testID="member-fees-overdue">{t('fees.klub.overdue', { amount: money(data.state.OverdueCents) })}</Text> : null}
                    {(data.ledger ?? []).length === 0 ? <Text style={own.meta}>{t('fees.klub.noLines')}</Text> : null}
                    {(data.ledger ?? []).map((l) => (
                        <View key={`${l.EntryKind}-${String(l.RefID)}`} style={own.row} testID={`member-fees-line-${String(l.RefID)}`}>
                            <View style={own.flex}>
                                <Text style={[own.rowTitle, (l.Status === 'cancelled' || l.Status === 'undone') && own.struck]}>{chargeTitle(t, l)}</Text>
                                <Text style={own.meta}>
                                    {day(l.EntryDate)}{l.EntryKind !== 'opening_credit' && (l.Status in CHARGE_STATUS_KEY) ? ` · ${t(CHARGE_STATUS_KEY[l.Status as keyof typeof CHARGE_STATUS_KEY])}` : ''}
                                </Text>
                            </View>
                            <View style={own.right}>
                                <Text style={own.rowTitle}>{Number(l.CreditCents) > 0 ? `-${money(l.CreditCents)}` : money(l.DebitCents)}</Text>
                                <Text style={own.meta}>{money(l.BalanceCents)}</Text>
                            </View>
                        </View>
                    ))}
                </>
            ) : null}
        </View>
    );
}

// Task 52: the fonts at Srednja (useThemedStyles scales them; 12 pt went to 15); words in textSecondary, never textMuted.
const makeStyles = (c: AppColors) => StyleSheet.create({
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        ...sharedShadows.card,
    },
    flex: { flex: 1 },
    right: { alignItems: 'flex-end' },
    word: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700' },
    balance: { color: c.textHeading, fontSize: FONTS.tileValue, lineHeight: 30, fontWeight: '700', marginTop: spacing.xs },
    meta: { color: c.textSecondary, fontSize: FONTS.second, lineHeight: 20, marginTop: 2 },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderTopWidth: 1, borderTopColor: c.border, paddingVertical: spacing.sm, marginTop: spacing.sm },
    rowTitle: { color: c.textPrimary, fontSize: FONTS.body, lineHeight: 22, fontWeight: '600' },
    struck: { textDecorationLine: 'line-through', color: c.textSecondary },
});
