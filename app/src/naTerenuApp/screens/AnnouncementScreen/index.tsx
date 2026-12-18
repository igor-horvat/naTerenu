import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useApiClient } from '@library/providers';
import {
    ANNOUNCEMENT_LIMITS, clubAnnouncementFilePath, useClubAnnouncementsService, type AnnouncementDetail, type AnnouncementSeenBy,
} from '@library/services/clubAnnouncementsService';
import { appAlert } from '@library/utils/appAlert';

import { BottomButton } from '../../components/BottomButton';
import { Facts } from '../../components/Facts';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import configEnv from '../../environment/configEnv';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useClubAnnouncementsStore } from '../../stores/useClubAnnouncementsStore';
import { annWhen } from '../../utils/announcements';
import {
    announcementAnswer, announcementFacts, announcementMore, correctedLine, levelBack, seenPerson, seenValue, withdrawnLine,
} from '../../utils/announcementView';
import { shareSlipFile } from '../../utils/slipFiles';
import { toneColors } from '../../utils/tone';
import { makeStyles } from './styles';

/** The page's own pages (inner levels: they live on its data); Natrag goes back one. */
type AnnouncementStep = 'edits' | 'seen' | 'withdraw';

/**
 * ONE CLUB ANNOUNCEMENT (/obavijest/<id>; PLAN §4.10; task 19), in both modes; rebuilt for one hand in task 56
 * (docs/LAYOUT-ONE-HAND.md §2 "Announcements", Appendix A.18 items 172–177). Opening it here is what "seen by" counts (the API's
 * ClubAnnouncementSeenSet: only a recipient counts; the first open is kept; ONE call per opening, as before) and marks its alerts
 * read. The answer: ❗ and the title, the author line; "Obavijest je povukao/la …" and "✎ Ispravljeno …" in their tone; the text as
 * it is now (text to read, following Veličina) or, for a recipient of a withdrawn one, that it is gone; the attachments as rows
 * (fetched with the session's token, then shared / downloaded); Za and Dobili ste je kao. **Više**: Prije ispravka (n) → the old
 * texts; Tko je pročitao → how many opened it and who (names, how they are in the audience, when -- never a contact; only when the
 * API sends the counts: `my.CanSeeSeen`); Ispravi → the correction; Povuci obavijest → its page asking (the reason typed,
 * Odustani · Povuci obavijest), for `my.CanManage` (the author, PR, SE). Everything is the API's decision; this shows what
 * arrived. Its rules: utils/announcementView.ts.
 */
interface AnnouncementScreenProps {
    announcementID: number;
    onClose: () => void;
    /** "Ispravi": the form with this announcement, for its writer. */
    onOpenCorrection: (announcementID: number) => void;
}

export default function AnnouncementScreen({ announcementID, onClose, onOpenCorrection }: AnnouncementScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const { t } = useTranslation('app');
    const api = useApiClient();
    const svc = useClubAnnouncementsService();
    const revision = useClubAnnouncementsStore((s) => s.revision);
    const [data, setData] = useState<AnnouncementDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [seenBy, setSeenBy] = useState<AnnouncementSeenBy | null>(null);
    const [seenFailed, setSeenFailed] = useState(false);
    const [steps, setSteps] = useState<AnnouncementStep[]>([]);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [withdrawError, setWithdrawError] = useState<string | null>(null);
    const [sharing, setSharing] = useState(0);
    const markedRef = useRef(false);

    const readSeenBy = useCallback(async () => {
        const sb = await svc.seenBy(announcementID);
        if (sb.success && sb.data) { setSeenBy(sb.data); setSeenFailed(false); } else setSeenFailed(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [announcementID]);
    const load = useCallback(async () => {
        const res = await svc.get(announcementID);
        if (!res.success || !res.data) { setError(res.error ?? t('ann.loadFailed')); return; }
        setData(res.data); setError(null);
        // Opened on the screen: "seen by" counts it (once; the API keeps the first time).
        if (!markedRef.current && res.data.my.IsRecipient === 1 && !res.data.my.SeenAt) {
            markedRef.current = true;
            const s = await svc.seen(announcementID);
            if (s.success && s.data?.SeenAt) useClubAnnouncementsStore.getState().markSeen(announcementID, s.data.SeenAt);
        }
        if (res.data.my.CanSeeSeen === 1) await readSeenBy();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [announcementID]);
    useEffect(() => { void load(); }, [load, revision]);

    const a = data?.announcement ?? null;
    const push = (s: AnnouncementStep) => setSteps((x) => [...x, s]);
    const back = () => {
        const b = levelBack(steps);
        if (b === 'close') onClose(); else setSteps(b);
    };
    const openFile = async (fileID: number, name: string, mime: string) => {
        setSharing(fileID);
        try {
            const done = await shareSlipFile(configEnv().api.baseUrl + clubAnnouncementFilePath(announcementID, fileID), name, mime, api.authHeaders(), a?.Title ?? t('ann.title'));
            if (done === 'unavailable') appAlert(t('ann.title'), t('ann.fileUnavailable'));
        } catch {
            appAlert(t('ann.title'), t('ann.fileFailed'));
        } finally {
            setSharing(0);
        }
    };
    const withdraw = async () => {
        if (busy) return;
        setBusy(true); setWithdrawError(null);
        const res = await svc.withdraw(announcementID, reason);
        setBusy(false);
        if (!res.success) { setWithdrawError(res.error ?? t('ann.saveFailed')); return; }
        setReason(''); setSteps([]);
        await load();
    };

    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const more = data ? announcementMore(data) : [];
    const withdrawn = a ? withdrawnLine(a, t) : null;
    const corrected = a ? correctedLine(a, t) : null;
    const answer = a ? announcementAnswer(a, t) : null;

    // ── the page ───────────────────────────────────────────────────────────────────────────────────────────────────────
    const mainLevel = (
        <View style={styles.container}>
            <Page header={header(t('ann.title'), onClose)}>
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="announcement-error" /> : null}
                {!data && !error ? <ActivityIndicator style={styles.loading} /> : null}
                {a && data && answer ? (
                    <>
                        <PageAnswer value={answer.value} line={answer.line} testID="announcement-title" />
                        {withdrawn ? <Text style={[styles.state, { color: toneColors(colors, 'bad').text }]} testID="announcement-withdrawn">{withdrawn}</Text> : null}
                        {corrected ? <Text style={[styles.state, { color: toneColors(colors, 'warn').text }]} testID="announcement-corrected">{corrected}</Text> : null}
                        {a.Hidden === 1
                            ? <Text style={styles.line} testID="announcement-hidden">{t('ann.hiddenText')}</Text>
                            : <View style={styles.card}><Text style={styles.body} selectable testID="announcement-body">{a.Body}</Text></View>}
                        {data.files.map((f) => (
                            <Row key={f.FileID} icon="📎" title={f.FileName} external disabled={sharing === f.FileID}
                                line={sharing === f.FileID ? t('ann.fileOpening') : null}
                                onPress={() => { void openFile(f.FileID, f.FileName, f.MimeType); }} testID={`announcement-file-${f.FileID}`} />
                        ))}
                        <Facts items={announcementFacts(data, t)} testID="announcement-facts" />
                        <MoreGroup>
                            {more.includes('edits') ? (
                                <Row title={t('ann.edits', { n: data.edits.length })} onPress={() => push('edits')} testID="announcement-edits-toggle" />
                            ) : null}
                            {more.includes('seen') && data.counts ? (
                                <Row title={t('ann.seenTitle')} value={seenValue(data.counts, t)} valueWrap onPress={() => push('seen')} testID="announcement-seen-toggle" />
                            ) : null}
                            {more.includes('correct') ? (
                                <Row icon="✎" title={t('ann.correct')} onPress={() => onOpenCorrection(announcementID)} testID="announcement-correct" />
                            ) : null}
                            {more.includes('withdraw') ? (
                                <Row title={t('ann.withdraw')} danger onPress={() => { setWithdrawError(null); push('withdraw'); }} testID="announcement-withdraw" />
                            ) : null}
                        </MoreGroup>
                    </>
                ) : null}
            </Page>
        </View>
    );

    // ── its pages ──────────────────────────────────────────────────────────────────────────────────────────────────────
    const renderStep = (s: AnnouncementStep): React.ReactNode => {
        if (!data) return null;
        switch (s) {
            case 'edits':
                return (
                    <Page header={header(t('ann.edits', { n: data.edits.length }), back)} testID="announcement-edits">
                        {data.edits.map((e) => (
                            <View key={e.EditID} style={styles.card} testID={`announcement-edit-${e.EditID}`}>
                                <Text style={styles.cardLine}>{t('ann.editBy', { who: e.ByName, when: annWhen(e.EditedAt) })}</Text>
                                <Text style={styles.cardTitle} selectable>{e.OldTitle}</Text>
                                <Text style={styles.body} selectable>{e.OldBody}</Text>
                            </View>
                        ))}
                    </Page>
                );
            case 'seen':
                return (
                    <Page header={header(t('ann.seenTitle'), back)} testID="announcement-seen-card">
                        {data.counts ? <PageAnswer value={seenValue(data.counts, t)} line={t('ann.seenMailed', { mailed: data.counts.Mailed })} testID="announcement-seen-counts" /> : null}
                        {seenFailed ? <Row title={t('ann.seenFailed')} line={t('schedule.retry')} wrap onPress={() => void readSeenBy()} testID="announcement-seen-failed" /> : null}
                        {!seenBy && !seenFailed ? <ActivityIndicator style={styles.loading} /> : null}
                        {seenBy?.people.map((p) => {
                            const v = seenPerson(p, t);
                            return (
                                <View key={p.RecipientID} style={styles.card} accessible accessibilityLabel={[v.title, v.kinds, v.state].filter(Boolean).join(', ')}
                                    testID={`announcement-seen-${p.RecipientID}`}>
                                    <Text style={styles.cardTitle}>{v.title}</Text>
                                    {v.kinds ? <Text style={styles.cardLine}>{v.kinds}</Text> : null}
                                    <Text style={[styles.cardLine, v.tone ? { color: toneColors(colors, v.tone).text } : null]}>{v.state}</Text>
                                </View>
                            );
                        })}
                    </Page>
                );
            case 'withdraw':
                return (
                    <Page
                        header={header(t('ann.withdraw'), back)}
                        bottom={(
                            <BottomButton label={t('ann.withdraw')} look="danger" busy={busy} onPress={() => void withdraw()} testID="announcement-withdraw-ok"
                                beside={{ label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'announcement-withdraw-no' }} />
                        )}
                        testID="announcement-withdraw-page"
                    >
                        <Text style={styles.question} accessibilityRole="header">{t('ann.withdrawAsk')}</Text>
                        <Text style={styles.line}>{t('ann.withdrawBody')}</Text>
                        <Text style={styles.label}>{t('ann.withdrawReason')}</Text>
                        <TextInput
                            style={[styles.input, { minHeight: sizes.heights.bottomButton }]}
                            value={reason}
                            onChangeText={setReason}
                            maxLength={ANNOUNCEMENT_LIMITS.reasonMax}
                            accessibilityLabel={t('ann.withdrawReason')}
                            placeholderTextColor={colors.textSecondary}
                            testID="announcement-withdraw-reason"
                        />
                        {withdrawError ? <Text style={[styles.state, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="announcement-withdraw-error">{withdrawError}</Text> : null}
                    </Page>
                );
        }
    };

    // The pages nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderStep(steps[i])}</View>} onBack={back}>
            {i + 1 < steps.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="announcement-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {steps.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
