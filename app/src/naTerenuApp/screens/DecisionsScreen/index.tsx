import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useGlasService, type DecisionRow } from '@library/services/glasService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Choice } from '../../components/Choice';
import { KlubBar } from '../../components/KlubBar';
import { Page } from '../../components/Page';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useThemedStyles } from '../../providers/ThemeProvider';
import {
    DECISIONS_WHAT_IS, clubChoices, clubRowShown, clubRowTitle, decisionRow, decisionsEmpty, decisionsShown, shownClub, type DecisionClub,
} from '../../utils/decisionView';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from '../DecisionScreen/styles';

/**
 * ☰ › ODLUKE KLUBA (/odluke, and "Klub" ☰ › Odluke /klub/odluke; PLAN §4.15 "Members read the published decisions"; task 24;
 * rebuilt for one hand in task 57: docs/LAYOUT-ONE-HAND.md §2 "Glas kluba", §7.1 found 3, Appendix A.19 item 194): the clubs'
 * registers of decisions as far as I may read them -- a member with an own account, a member's parent (full guardian), staff: the
 * decisions published to the members; the board: all (the API's DecisionsMine). "Klub" ☰ › Odluke passes THE ACTIVE CLUB (with its
 * club bar; it passed none and listed every club's); "Moje" with several clubs has **Klub: Svi klubovi** a row → Koji klub?
 * (Choices). Newest first, each a row: "1/2026 · Članarina za sezonu", "Upravni odbor · 12. 11. 2026. · zamijenjena odlukom 2/2026 ·
 * 📎 1". The lead is in Što je ovo?. The spinner only on the first load; a failed read a "Pokušajte ponovno" row. A row opens the
 * decision. Nothing here is edited (a correction is a new decision, entered in the console). Its rules: utils/decisionView.ts.
 */
interface DecisionsScreenProps {
    /** The one club whose decisions show ("Klub" ☰ › Odluke: the active club); none = every club's, with Koji klub?. */
    clubID?: number;
    /** "Klub" mode's club bar over the page (the active club's decisions). */
    klubBar?: boolean;
    onClose: () => void;
    onOpenDecision: (decisionID: number) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

export default function DecisionsScreen({ clubID: fixedClub, klubBar, onClose, onOpenDecision, onOpenWhatIs, onOpenHelp }: DecisionsScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { t } = useTranslation('app');
    const svc = useGlasService();
    const [clubs, setClubs] = useState<DecisionClub[]>([]);
    const [rows, setRows] = useState<DecisionRow[] | null>(null);
    const [picked, setPicked] = useState(0);
    const [picking, setPicking] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    const load = useCallback(async () => {
        const r = await svc.decisionsMine();
        if (r.success && r.data) { setClubs(r.data.clubs); setRows(r.data.decisions); setError(null); } else setError(r.error ?? t('decisions.loadFailed'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);
    const refresh = () => { setRefreshing(true); void load().finally(() => setRefreshing(false)); };

    const club = shownClub(fixedClub, picked);
    const shown = decisionsShown(rows ?? [], club);
    const showClub = club === 0 && clubs.length > 1;
    const empty = decisionsEmpty(rows !== null, clubs, shown.length, t);
    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;

    const listLevel = (
        <View style={styles.container}>
            <Page header={<>{header(t('decisions.title'), onClose)}{klubBar ? <KlubBar /> : null}</>} refreshing={refreshing} onRefresh={refresh}>
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="decisions-error" /> : null}
                {!rows && !error ? <ActivityIndicator style={styles.loading} /> : null}
                {rows && clubRowShown(fixedClub, clubs) ? (
                    <Row title={clubRowTitle(picked, clubs, t)} onPress={() => setPicking(true)} testID="decisions-club" />
                ) : null}
                {empty ? <Text style={styles.line} testID={empty.testID}>{empty.text}</Text> : null}
                {shown.map((d) => {
                    const v = decisionRow(d, showClub, t);
                    return <Row key={d.DecisionID} icon="📜" title={v.title} line={v.line} wrap onPress={() => onOpenDecision(d.DecisionID)} testID={`decisions-row-${d.DecisionID}`} />;
                })}
                <WhatIsRow name="decisions.title" texts={DECISIONS_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="decisions-what-is" />
            </Page>
        </View>
    );

    /** Koji klub? ("Moje" with several clubs): Svi klubovi and each club as Choices; a tap picks and goes back. */
    const pickLevel = (
        <View style={styles.container}>
            <Page header={header(t('chat.whichClub'), () => setPicking(false))} testID="decisions-club-page">
                {clubChoices(clubs, t).map((c) => (
                    <Choice key={c.ClubID} label={c.label} chosen={picked === c.ClubID} onPress={() => { setPicked(c.ClubID); setPicking(false); }} testID={`decisions-club-${c.ClubID}`} />
                ))}
            </Page>
        </View>
    );

    return (
        <View style={styles.container} testID="decisions-screen">
            <SwipeBackWrapper parent={listLevel} onBack={() => setPicking(false)}>
                {picking ? pickLevel : null}
            </SwipeBackWrapper>
        </View>
    );
}
