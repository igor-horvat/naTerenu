import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useDunningService, type DebtorsAnswer, type DunningState } from '@library/services/dunningService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Choice } from '../../components/Choice';
import { KlubBar } from '../../components/KlubBar';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { Tile } from '../../components/Tile';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { levelBack } from '../../utils/announcementView';
import { dateLocale } from '../../utils/dateLocale';
import {
    STOP_WORD, debtorRow, debtorsAnswer, debtorsGroupName, debtorsGroupRowShown, debtorsWhatIs, stopSentence, stopShown, type DebtorsFmt,
} from '../../utils/debtorsView';
import { money } from '../../utils/fees';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/**
 * "KLUB" MODE › ☰ › DUŽNICI (/klub/duznici; PLAN §2.2 "Treasurer: who owes (list)", §4.6 step 4; task 15): the active club's
 * members who owe, as the API answers MY ROLE -- the treasurer and the president what is overdue, since when, the last
 * reminder and a pause (until when); the secretary only the names; a coach the icon of the members of their groups.
 * For the treasurer the stop on top: when the last statement is too old the reminders wait (import it in the console).
 * A row opens the member's page (with the card and "Naplati gotovinu"). The steps, the pauses' reasons and the Excel are
 * the console's.
 *
 * **Task 62 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "The board's money", Appendix A.29 items 271–273; its rules
 * utils/debtorsView.ts): the answer "Dužnika: 5" with "dospjelo i neplaćeno 230,00 €" (`full` only); THE STOP a tile in the
 * problem tone (`klub-debtors-stop-<stop>`) → its page with the old sentence word for word (it was a red-bordered card); **Grupa:
 * Sve grupe** a row (`klub-debtors-group`) → Koja grupa? (`klub-debtors-group-<id>`; they were 32 pt chips); EACH DEBTOR A ROW
 * (`klub-debtor-<m>`) → the member: the name, the groups, the amount in its tone with "duguje" / "duguje dugo" in words, the
 * `full` view's lines under it (`klub-debtor-last-<m>` the last reminder's); the footnote in Što je ovo?. The reads as before:
 * on opening, on the group, on the socket's bump (the stop only for `full`). Who gets which view stays the API's.
 */
interface KlubDebtorsScreenProps {
    onClose: () => void;
    onOpenMember: (memberID: number) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The page's inner levels: the stop's sentence, Koja grupa?. */
type DebtorsLevel = 'stop' | 'group';

export default function KlubDebtorsScreen({ onClose, onOpenMember, onOpenWhatIs, onOpenHelp }: KlubDebtorsScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useDunningService();
    const clubID = useClubsStore((s) => activeClubOf(s)?.ClubID ?? 0);
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const [groupID, setGroupID] = useState(0);
    const [data, setData] = useState<DebtorsAnswer | null>(null);
    const [state, setState] = useState<DunningState | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [levels, setLevels] = useState<DebtorsLevel[]>([]);

    const load = useCallback(async () => {
        if (!clubID) { setLoading(false); return; }
        const r = await svc.debtors(clubID, groupID);
        if (r.success && r.data) {
            setData(r.data); setError(null);
            // the stop is the treasurer's and the president's to read
            if (r.data.View === 'full') {
                const s = await svc.get(clubID);
                setState(s.success && s.data ? s.data.state : null);
            }
        } else { setData(null); setError(r.error ?? t('debtors.failed')); }
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, groupID]);
    useEffect(() => { void load(); }, [load, bump]);

    const f: DebtorsFmt = {
        money,
        day: (v) => (typeof v === 'string' && v ? new Date(`${v.slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) : ''),
    };
    const rows = data?.debtors ?? [];
    const groups = data?.groups ?? [];
    const view = data?.View ?? null;
    const stop = stopShown(view, state) && state?.Stop ? state.Stop : null;

    const back = () => {
        const b = levelBack(levels);
        if (b === 'close') onClose(); else setLevels(b);
    };
    const header = (onBack: () => void) => <ScreenHeader title={t('debtors.title')} back={{ label: t('common.back'), onPress: onBack }} />;

    // ── The page ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const answer = data ? debtorsAnswer(data, t, f) : null;
    const mainLevel = (
        <View style={styles.container}>
            <Page header={<>{header(onClose)}<KlubBar /></>}>
                {loading && !data ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="klub-debtors-error" /> : null}
                {answer ? <PageAnswer value={answer.value} line={answer.line} testID="klub-debtors-totals" /> : null}
                {stop ? (
                    <Tile label={t('debtors.stopLabel')} tone={{ kind: 'alert', word: t(STOP_WORD[stop]) }} onPress={() => setLevels(['stop'])}
                        testID={`klub-debtors-stop-${stop}`} />
                ) : null}
                {data && debtorsGroupRowShown(groups.length, groupID) ? (
                    <Row title={t('klubToday.groupRow', { name: debtorsGroupName(groups, groupID, t) })} onPress={() => setLevels(['group'])} testID="klub-debtors-group" />
                ) : null}
                {data && rows.length === 0 ? <Text style={styles.empty} testID="klub-debtors-empty">{t('debtors.none')}</Text> : null}
                {view && rows.length > 0 ? (
                    <View style={[styles.group, { gap: sizes.gap }]} testID="klub-debtors-list">
                        {rows.map((d) => {
                            const r = debtorRow(d, view, t, f);
                            const lines = view === 'full';
                            return (
                                <Row key={d.MemberID} title={r.title} line={r.line} wrap value={r.value} valueLine={r.valueLine} valueTone={r.valueTone}
                                    valueTestID={lines ? `klub-debtor-amount-${String(d.MemberID)}` : undefined} accessibilityLabel={r.said} onPress={() => onOpenMember(d.MemberID)} testID={`klub-debtor-${String(d.MemberID)}`}>
                                    {lines ? (
                                        <View>
                                            <Text style={styles.slotLine}>{r.since}</Text>
                                            <Text style={styles.slotLine} testID={`klub-debtor-last-${String(d.MemberID)}`}>{r.last}</Text>
                                            {r.paused ? <Text style={[styles.slotLine, styles.paused]}>{r.paused}</Text> : null}
                                        </View>
                                    ) : undefined}
                                </Row>
                            );
                        })}
                    </View>
                ) : null}
                <WhatIsRow name="debtors.title" texts={debtorsWhatIs(view)} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-debtors-what-is" />
            </Page>
        </View>
    );

    // ── Its levels ───────────────────────────────────────────────────────────────────────────────────────────────────────
    const levelOf = (l: DebtorsLevel): React.ReactNode => {
        if (l === 'stop') {
            return (
                <View style={styles.container}>
                    <Page header={header(back)} testID="klub-debtors-stop-page">
                        {stop && state ? (
                            <>
                                <PageAnswer tone={{ kind: 'bad', word: t(STOP_WORD[stop]) }} line={t('debtors.stopLabel')} />
                                <Text style={[styles.stopText, { color: toneColors(colors, 'bad').text }]} testID="klub-debtors-stop-text">{stopSentence(state, t, f)}</Text>
                            </>
                        ) : null}
                    </Page>
                </View>
            );
        }
        return (
            <View style={styles.container}>
                <Page header={header(back)} testID="klub-debtors-groups-page">
                    <Text style={styles.question} accessibilityRole="header">{t('klubToday.whichGroup')}</Text>
                    <Choice label={t('debtors.allGroups')} chosen={groupID === 0} onPress={() => { setGroupID(0); back(); }} testID="klub-debtors-group-0" />
                    {groups.map((g) => (
                        <Choice key={g.GroupID} label={g.Name} chosen={groupID === g.GroupID} onPress={() => { setGroupID(g.GroupID); back(); }}
                            testID={`klub-debtors-group-${String(g.GroupID)}`} />
                    ))}
                </Page>
            </View>
        );
    };

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={levelOf(levels[i])} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="klub-debtors-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
