import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useGlasService, type ClubPollRow } from '@library/services/glasService';

import { BottomButton } from '../../components/BottomButton';
import { KlubBar } from '../../components/KlubBar';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { usePollsStore } from '../../stores/usePollsStore';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { clubPollRow, clubPollsAnswer } from '../../utils/pollView';
import { makeStyles } from '../PollScreen/styles';

/**
 * "Klub" ☰ › ANKETE (/klub/ankete; PLAN §4.15 "Polls"; task 24; rebuilt for one hand in task 57: docs/LAYOUT-ONE-HAND.md §2
 * "Glas kluba", Appendix A.19 item 190): the active club's polls as their askers see them -- the president and the secretary every
 * one, a coach / team manager the ones they asked (the API's ClubPollsList) -- with the club bar; the answer "Ankete: 3" with THE
 * ADVISORY NOTICE word for word as its line; each poll a row with its state in words ("zatvorena" / "otvorena do …", "odgovorilo 9
 * od 14", "anonimno"); **＋ Nova anketa** the bottom button (`access.CanAsk`; a coach: own groups), else "Ankete se postavljaju kad
 * je klub aktivan."; the spinner only on the first load (a pull or a socket's re-read keeps the rows); a failed read a "Pokušajte
 * ponovno" row. A row opens the poll (results, who chose what, close). Its words: utils/pollView.ts.
 */
interface KlubPollsScreenProps {
    onClose: () => void;
    onOpenPollForm: () => void;
    onOpenPoll: (pollID: number) => void;
}

export default function KlubPollsScreen({ onClose, onOpenPollForm, onOpenPoll }: KlubPollsScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { t } = useTranslation('app');
    const svc = useGlasService();
    const club = useClubsStore((s) => activeClubOf(s));
    const revision = usePollsStore((s) => s.revision);
    const [rows, setRows] = useState<ClubPollRow[] | null>(null);
    const [canAsk, setCanAsk] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const clubID = club?.ClubID ?? 0;

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.clubList(clubID);
        if (r.success && r.data) { setRows(r.data.polls); setCanAsk(r.data.access.CanAsk === 1); setError(null); } else setError(r.error ?? t('polls.loadFailed'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load, revision]);
    const refresh = () => { setRefreshing(true); void load().finally(() => setRefreshing(false)); };

    const answer = rows ? clubPollsAnswer(rows.length, canAsk, t) : null;
    return (
        <View style={styles.container} testID="klub-polls">
            <Page
                header={<><ScreenHeader title={t('klubMenu.polls')} back={{ label: t('common.back'), onPress: onClose }} /><KlubBar /></>}
                refreshing={refreshing}
                onRefresh={refresh}
                bottom={rows && canAsk ? <BottomButton label={`＋ ${t('polls.new')}`} onPress={onOpenPollForm} testID="klub-polls-new" /> : undefined}
            >
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="klub-polls-error" /> : null}
                {!rows && !error ? <ActivityIndicator style={styles.loading} /> : null}
                {rows && answer ? (
                    <>
                        <PageAnswer value={answer.value} line={answer.line} testID="klub-polls-answer" />
                        {answer.setup ? <Text style={styles.line} testID="klub-polls-setup">{answer.setup}</Text> : null}
                        {rows.length === 0 ? <Text style={styles.line} testID="klub-polls-empty">{t('polls.noneClub')}</Text> : null}
                        {rows.map((p) => {
                            const v = clubPollRow(p, t);
                            return <Row key={p.PollID} icon="🗳️" title={v.title} line={v.line} wrap onPress={() => onOpenPoll(p.PollID)} testID={`klub-polls-row-${p.PollID}`} />;
                        })}
                    </>
                ) : null}
            </Page>
        </View>
    );
}
