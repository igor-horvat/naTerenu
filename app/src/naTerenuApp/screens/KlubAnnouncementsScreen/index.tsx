import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useClubAnnouncementsService, type ClubAnnouncementsList } from '@library/services/clubAnnouncementsService';

import { BottomButton } from '../../components/BottomButton';
import { KlubBar } from '../../components/KlubBar';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useClubAnnouncementsStore } from '../../stores/useClubAnnouncementsStore';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';
import { clubAnnouncementRow, clubListAnswer } from '../../utils/announcementView';

/**
 * "Klub" ☰ › OBAVIJESTI KLUBA (/klub/obavijesti; task 19; rebuilt for one hand in task 56: docs/LAYOUT-ONE-HAND.md §2
 * "Announcements", Appendix A.18 item 178): the active club's announcements as their writers see them -- the president and the
 * secretary every one, a coach / team manager the ones they wrote (the API's ClubAnnouncementsList, at most 100 as before) -- each
 * a row with its state in words and how many opened it; **＋ Nova obavijest** the bottom button (`access.CanWrite`), else "Klub je
 * u pripremi: …" as the answer's line; the club bar. The spinner only on the first load (a pull or a socket's re-read keeps the
 * rows); a failed read a "Pokušajte ponovno" row. A row opens it ("seen by", correct, withdraw are there).
 */
interface KlubAnnouncementsScreenProps {
    onClose: () => void;
    onOpenAnnouncementForm: () => void;
    onOpenAnnouncement: (announcementID: number) => void;
}

const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    empty: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
});

export default function KlubAnnouncementsScreen({ onClose, onOpenAnnouncementForm, onOpenAnnouncement }: KlubAnnouncementsScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { t } = useTranslation('app');
    const svc = useClubAnnouncementsService();
    const club = useClubsStore((s) => activeClubOf(s));
    const revision = useClubAnnouncementsStore((s) => s.revision);
    const [data, setData] = useState<ClubAnnouncementsList | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const clubID = club?.ClubID ?? 0;

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.clubList(clubID, '', 100, 0);
        if (r.success && r.data) { setData(r.data); setError(null); } else setError(r.error ?? t('ann.loadFailed'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load, revision]);
    const refresh = () => { setRefreshing(true); void load().finally(() => setRefreshing(false)); };

    const answer = data ? clubListAnswer(data, t) : null;
    return (
        <View style={styles.container} testID="klub-announcements">
            <Page
                header={<><ScreenHeader title={t('klubMenu.announce')} back={{ label: t('common.back'), onPress: onClose }} /><KlubBar /></>}
                refreshing={refreshing}
                onRefresh={refresh}
                bottom={answer?.canWrite ? <BottomButton label={`＋ ${t('ann.new')}`} onPress={onOpenAnnouncementForm} testID="klub-announcements-new" /> : undefined}
            >
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="klub-announcements-error" /> : null}
                {!data && !error ? <ActivityIndicator style={styles.loading} /> : null}
                {data && answer ? (
                    <>
                        <PageAnswer value={answer.value} line={answer.line} testID="klub-announcements-answer" />
                        {data.announcements.length === 0 ? <Text style={styles.empty} testID="klub-announcements-empty">{t('ann.noneClub')}</Text> : null}
                        {data.announcements.map((a) => {
                            const v = clubAnnouncementRow(a, t);
                            return (
                                <Row key={a.AnnouncementID} title={v.title} line={v.line} wrap value={v.value} valueTone={v.valueTone}
                                    onPress={() => onOpenAnnouncement(a.AnnouncementID)} testID={`klub-announcements-row-${a.AnnouncementID}`} />
                            );
                        })}
                    </>
                ) : null}
            </Page>
        </View>
    );
}
