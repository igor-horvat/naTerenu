import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLessonsService, type LessonDetail, type LessonPlayerRow } from '@library/services/lessonsService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { ChatMemberButton } from '../../components/ChatLinks';
import { Facts } from '../../components/Facts';
import { MedicalDot } from '../../components/MedicalDot';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useMedicalIcons } from '../../hooks/useMedicalIcons';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { contactRows } from '../../utils/bookingView';
import { dateLocale } from '../../utils/dateLocale';
import { dateInWords } from '../../utils/dateStep';
import {
    LESSONS_WHAT_IS, cancelReasonOk, lessonFacts, lessonPage, markNext, markShown, messageShown, myBookedPlayers, playerLine,
} from '../../utils/lessonView';
import { MEDICAL_WORD_KEY } from '../../utils/rosterView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

interface LessonScreenProps {
    lessonID: number;
    onClose: () => void;
    onOpenConversation: (conversationID: number) => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The page's inner levels: the coach's / the board's reason, the question. */
type Level = 'reason' | 'ask';

/**
 * PRIVATNI SAT (/privatni-sati/<id>; PLAN §4.19 steps 4, 6, 7; task 72): one lesson's page -- the day and the time, the coach, the
 * type, the court (or none), the players with their outcome and, for the player's own adults and staff, the pack's count. **Otkaži
 * sat** while the API says so: a member's adult their player's place until the club's time (`CanCancel`), the coach and the board
 * the whole lesson any time with a reason (`CanCancelAny`; the players' adults get an alert), asking on the page; after the time the
 * club's contact. The coach (and the president, the secretary) mark each player **✓ Održan** or **✗ Nije došao** in one tap once it
 * started (`CanMark`; a tap on the marked one takes it back), the medical certificate's dot beside the name -- READ ONCE when the page
 * opens, for the coach and the board only (a logged look: `useMedicalIcons({ lessonID })`, never on a socket's bump). The only message
 * offered is the existing **Poruka igraču i roditeljima** (rule 2: the coach, the player 16+ and every guardian; never a private chat
 * with a minor). Nothing here decides: LessonGet / LessonCancel / LessonMark do.
 */
export default function LessonScreen({ lessonID, onClose, onOpenConversation, onOpenWhatIs, onOpenHelp }: LessonScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useLessonsService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const [data, setData] = useState<LessonDetail | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [levels, setLevels] = useState<Level[]>([]);
    const [reason, setReason] = useState('');
    const [cancelFor, setCancelFor] = useState(0);
    const [busy, setBusy] = useState(false);
    const [marking, setMarking] = useState(0);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        const r = await svc.get(lessonID);
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('lessons.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lessonID]);
    useEffect(() => { void load(); }, [load, bump]);

    // The players' medical dots: the coach and the board, ONE logged look per opening (never on the bump above).
    const staffLook = !!data && (Number(data.my.IsCoach) === 1 || Number(data.my.Staff) === 1);
    const medical = useMedicalIcons(staffLook ? { lessonID } : null);

    const view = data ? lessonPage(data, t) : null;
    const lang: 'hr' | 'en' = dateLocale().startsWith('en') ? 'en' : 'hr';
    const mine = data ? myBookedPlayers(data) : [];
    const cancel = async () => {
        if (busy || !view) return;
        setBusy(true); setError(null);
        const r = await svc.cancel(lessonID, view.needsReason ? 0 : cancelFor, reason.trim());
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('lessons.failed')); return; }
        setLevels([]); setReason('');
        void load();
    };
    const mark = async (p: LessonPlayerRow, tapped: 'held' | 'no_show') => {
        if (marking) return;
        setMarking(Number(p.MemberID)); setError(null);
        const r = await svc.mark(lessonID, Number(p.MemberID), markNext(p, tapped));
        setMarking(0);
        if (!r.success) { setError(r.error ?? t('lessons.failed')); return; }
        void load();
    };
    const back = () => { setError(null); setLevels((l) => l.slice(0, -1)); };
    const startCancel = (memberID: number) => { setError(null); setCancelFor(memberID); setLevels(view?.needsReason ? ['reason'] : ['ask']); };

    const dayWords = data ? (dateInWords(data.lesson.StartLocal.slice(0, 10), dateLocale()) ?? data.lesson.StartLocal.slice(0, 10)) : '';
    const errorLine = error ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="lesson-error">{error}</Text>
    ) : null;
    const contacts = data ? contactRows(data.club) : [];
    // A member's adult with several players in it picks whose place goes; staff cancel the whole lesson.
    const bottom = view?.action === 'cancel'
        ? (view.needsReason || mine.length <= 1
            ? <BottomButton label={t('lessons.cancel')} look="danger" onPress={() => startCancel(view.needsReason ? 0 : Number(mine[0]?.MemberID ?? 0))} testID="lesson-cancel" />
            : null)
        : null;

    const mainLevel = (
        <View style={styles.container}>
            <Page header={<ScreenHeader title={t('lessons.title')} back={{ label: t('common.back'), onPress: onClose }} />}
                refreshing={false} onRefresh={() => void load()} bottom={bottom} testID="lesson-page">
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="lesson-load-error" /> : null}
                {data && view ? (
                    <>
                        <PageAnswer tone={{ kind: view.tone, word: view.word }} line={`${data.lesson.TypeName} · ${data.club.ClubName}`} testID="lesson-answer" />
                        <Facts items={lessonFacts(data, dayWords, t)} testID="lesson-facts" />
                        <Text style={styles.heading} accessibilityRole="header">{t('lessons.playersHeading')}</Text>
                        {data.players.map((p) => {
                            const dot = medical.icons?.get(Number(p.MemberID));
                            const shown = markShown(data, p);
                            return (
                                <View key={p.LessonPlayerID} style={[styles.player, { gap: sizes.gap, padding: sizes.gap }]} testID={`lesson-player-${String(p.MemberID)}`}>
                                    <View style={styles.playerHead}>
                                        <Text style={styles.playerName}>{p.ForName}</Text>
                                        {dot ? <MedicalDot row={dot} testID={`lesson-medical-${String(p.MemberID)}`} /> : null}
                                    </View>
                                    <Text style={styles.line} testID={`lesson-player-line-${String(p.MemberID)}`}>
                                        {[playerLine(p, t, lang), dot && dot.Icon !== 'ok' ? t(MEDICAL_WORD_KEY[dot.Status]) : null].filter(Boolean).join(' · ')}
                                    </Text>
                                    {shown ? (
                                        <BottomButton placement="inCard" label={t('lessons.markHeld')} look={p.Outcome === 'held' ? 'primary' : 'secondary'}
                                            busy={marking === Number(p.MemberID)} onPress={() => { void mark(p, 'held'); }} testID={`lesson-held-${String(p.MemberID)}`}
                                            beside={{ label: t('lessons.markNoShow'), look: p.Outcome === 'no_show' ? 'danger' : 'secondary', onPress: () => { void mark(p, 'no_show'); },
                                                testID: `lesson-no-show-${String(p.MemberID)}` }} />
                                    ) : null}
                                    {messageShown(data) && p.Status === 'booked' ? (
                                        <ChatMemberButton memberID={Number(p.MemberID)} onOpenConversation={onOpenConversation}
                                            title={data.players.length > 1 ? `${t('lessons.message')}: ${p.ForName}` : t('lessons.message')} testID={`lesson-chat-${String(p.MemberID)}`} />
                                    ) : null}
                                </View>
                            );
                        })}
                        {data.players.some((p) => markShown(data, p)) ? <Text style={styles.line}>{t('lessons.markLine')}</Text> : null}
                        {view.action === 'cancel' && !view.needsReason && mine.length > 1 ? mine.map((p) => (
                            <Row key={p.MemberID} title={t('lessons.cancelFor', { name: p.ForName })} danger onPress={() => startCancel(Number(p.MemberID))}
                                testID={`lesson-cancel-${String(p.MemberID)}`} />
                        )) : null}
                        {view.action === 'contact' ? (
                            <>
                                <Text style={styles.line} testID="lesson-too-late">{t('lessons.tooLate')}</Text>
                                {contacts.map((c) => (
                                    <Row key={c.kind} title={c.kind === 'phone' ? t('booking.callClub') : t('booking.mailClub')} value={c.value} external
                                        onPress={() => { void Linking.openURL(c.url); }} testID={`lesson-contact-${c.kind}`} />
                                ))}
                                {contacts.length === 0 ? <Text style={styles.line}>{t('booking.noContact')}</Text> : null}
                            </>
                        ) : null}
                        {errorLine}
                        <WhatIsRow name="lessons.title" texts={[...LESSONS_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="lesson-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    const reasonLevel = (
        <View style={styles.container}>
            <Page header={<ScreenHeader title={t('lessons.title')} back={{ label: t('common.back'), onPress: back }} />}
                bottom={<BottomButton label={t('lessons.next')} disabled={!cancelReasonOk(reason, true)} reason={cancelReasonOk(reason, true) ? null : t('lessons.cancelReasonShort')}
                    onPress={() => setLevels(['reason', 'ask'])} testID="lesson-reason-next" />}
                testID="lesson-reason-page">
                <Text style={styles.question} accessibilityRole="header">{t('lessons.cancelReason')}</Text>
                <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={reason} onChangeText={setReason} maxLength={200} autoFocus
                    placeholder={t('lessons.cancelReasonPlaceholder')} placeholderTextColor={colors.textSecondary}
                    accessibilityLabel={t('lessons.cancelReason')} testID="lesson-reason" />
            </Page>
        </View>
    );
    const askLevel = (
        <View style={styles.container}>
            <Ask
                header={{ title: t('lessons.title'), back: { label: t('common.back'), onPress: back } }}
                question={t('lessons.cancelAsk')}
                body={view?.needsReason ? `${t('lessons.cancelAskStaff')} «${reason.trim()}»` : t('lessons.cancelAskMine')}
                actions={[
                    { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'lesson-cancel-no' },
                    { label: t('lessons.cancelDo'), look: 'danger', busy, onPress: () => { void cancel(); }, testID: 'lesson-cancel-ok' },
                ]}
                error={error}
                testID="lesson-cancel-ask"
            />
        </View>
    );
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={levels[i] === 'reason' ? reasonLevel : askLevel} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="lesson-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 72: on the one-hand blocks; the fonts at Srednja, every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    player: { alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small },
    playerHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    playerName: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textPrimary, flexShrink: 1 },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
