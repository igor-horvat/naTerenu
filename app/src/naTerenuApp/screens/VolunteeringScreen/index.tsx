import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useApiClient } from '@library/providers';
import { useVolunteersService, volunteerConfirmationPdfPath, type VolunteeringMine } from '@library/services/volunteersService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Facts } from '../../components/Facts';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { ReadOnlyNote } from '../../components/ReadOnlyNote';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { VolunteerConsent } from '../../components/VolunteerConsent';
import { WhatIsRow } from '../../components/WhatIsRow';
import configEnv from '../../environment/configEnv';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import { shareSlipFile } from '../../utils/slipFiles';
import { toneColors } from '../../utils/tone';
import {
    DISPUTE_MAX, VOLUNTEERING_WHAT_IS, actionRow, confirmationAskable, confirmationRow, consentRow, consentsWaiting, disputeReason, hoursFacts, hoursRow,
    hoursText, hoursWaiting, leadingRow, personLabel, signupRow, volunteeringEmpty, whoOf, type Lang,
} from '../../utils/volunteerView';
import type { WhatIsParams } from '../../utils/whatIsView';

interface VolunteeringScreenProps {
    onClose: () => void;
    onOpenAction: (actionID: number) => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The page's inner levels: a minor's consent, one hours entry to answer, its dispute's reason, the confirmation's question. */
type Level = { kind: 'consent'; memberID: number } | { kind: 'hours'; hoursID: number } | { kind: 'dispute'; hoursID: number } | { kind: 'ask'; volunteerID: number };

/**
 * ☰ › VOLONTIRANJE (/volontiranje; PLAN §4.28; task 83): for me and my children in every club of mine --
 *   1. **Privola za volontiranje: <child>** first (a minor 15-17, or under 15 on an educational action, volunteers only with the legal
 *      representative's written consent: Zakon o volonterstvu čl. 12(1), 13(2)) → the text, Pristajem · Ne pristajem;
 *   2. **Potvrdite sate** -- what the action's leader entered: Točno, or Nije točno with a reason (the leader is told);
 *   3. the clubs' **open actions** (a row opens the action: sign up there), the actions I **lead** (enter the hours there);
 *   4. my **sign-ups** with their state, and **Potvrde o volontiranju**: Trebam potvrdu (for every confirmed hour so far; the secretary
 *      issues it), an issued one's PDF.
 * Nothing here decides: VolunteeringMine, VolunteerHoursConfirm, VolunteerConfirmationAsk and MemberConsentSet do. Its rules:
 * utils/volunteerView.ts.
 */
export default function VolunteeringScreen({ onClose, onOpenAction, onOpenWhatIs, onOpenHelp }: VolunteeringScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useVolunteersService();
    const api = useApiClient();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const lang: Lang = dateLocale().startsWith('en') ? 'en' : 'hr';

    const [data, setData] = useState<VolunteeringMine | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [levels, setLevels] = useState<Level[]>([]);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState<string | null>(null);
    const [opening, setOpening] = useState(0);

    const load = useCallback(async () => {
        const r = await svc.mine(lang);
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('volunteer.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lang]);
    useEffect(() => { void load(); }, [load, bump]);
    const refresh = () => { setRefreshing(true); void load().finally(() => setRefreshing(false)); };

    const push = (l: Level) => { setError(null); setLevels((x) => [...x, l]); };
    const back = () => { setError(null); setLevels((x) => x.slice(0, -1)); };
    const run = async (call: () => Promise<{ success: boolean; error?: string | null }>, done: string) => {
        if (busy) return;
        setBusy(true); setError(null);
        const r = await call();
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('volunteer.failed')); return; }
        setLevels([]); setReason(''); setSent(done);
        void load();
    };
    const openPdf = async (confirmationID: number) => {
        if (opening) return;
        setOpening(confirmationID); setError(null);
        try {
            const done = await shareSlipFile(configEnv().api.baseUrl + volunteerConfirmationPdfPath(confirmationID), `potvrda-o-volontiranju-${confirmationID}.pdf`, 'application/pdf',
                api.authHeaders(), t('volunteer.confirmationTitle'));
            if (done === 'unavailable') setError(t('volunteer.fileUnavailable'));
        } catch {
            setError(t('volunteer.fileFailed'));
        } finally {
            setOpening(0);
        }
    };

    const people = data?.people ?? [];
    const who = whoOf(people, t);
    const consents = consentsWaiting(people);
    const waiting = hoursWaiting(data?.hours ?? []);
    const answered = (data?.hours ?? []).filter((h) => h.Status !== 'entered').slice(0, 10);
    const actions = data?.actions ?? [];
    const leading = data?.leading ?? [];
    const signups = data?.signups ?? [];
    const confirmations = data?.confirmations ?? [];
    const askable = confirmationAskable(people, signups, confirmations);
    const empty = volunteeringEmpty(!!data, consents.length + waiting.length + actions.length + leading.length + signups.length + confirmations.length, t);
    const header = (onBack: () => void) => <ScreenHeader title={t('volunteer.title')} back={{ label: t('common.back'), onPress: onBack }} />;
    const heading = (s: string) => <Text style={styles.heading} accessibilityRole="header">{s}</Text>;
    const note = (s: string | null, tone: 'good' | 'bad', testID: string) => (s ? (
        <Text style={[styles.note, { color: toneColors(colors, tone).text }]} accessibilityLiveRegion="polite" testID={testID}>{s}</Text>
    ) : null);

    const listLevel = (
        <View style={styles.container}>
            <Page header={header(onClose)} refreshing={refreshing} onRefresh={refresh} testID="volunteering-page">
                <ReadOnlyNote feature="volunteers" />
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => { setLoadError(null); void load(); }} testID="volunteering-error" /> : null}
                {note(sent, 'good', 'volunteering-sent')}
                {levels.length === 0 ? note(error, 'bad', 'volunteering-list-error') : null}
                {consents.map((p) => {
                    const v = consentRow(p, t);
                    return <Row key={`c-${p.MemberID}`} icon="✍️" title={v.title} line={v.line} value={v.value} valueTone={v.tone} wrap
                        onPress={() => { setSent(null); push({ kind: 'consent', memberID: p.MemberID }); }} testID={`volunteering-consent-${p.MemberID}`} />;
                })}
                {waiting.map((h) => {
                    const v = hoursRow(h, who.get(h.VolunteerID) ?? '', t, lang);
                    return <Row key={`h-${h.HoursID}`} icon="⏱️" title={v.title} line={v.line} value={v.value} valueTone={v.tone} wrap
                        onPress={() => { setSent(null); push({ kind: 'hours', hoursID: h.HoursID }); }} testID={`volunteering-hours-${h.HoursID}`} />;
                })}
                {empty ? <Text style={styles.line} testID="volunteering-none">{empty}</Text> : null}
                {actions.length ? heading(t('volunteer.actionsHeading')) : null}
                {actions.map((a) => {
                    const v = actionRow(a, t, lang);
                    return <Row key={`a-${a.ActionID}`} icon="🤝" title={v.title} line={v.line} value={v.value} valueTone={v.tone} valueWrap wrap
                        onPress={() => onOpenAction(a.ActionID)} testID={`volunteering-action-${a.ActionID}`} />;
                })}
                {leading.length ? heading(t('volunteer.leadingHeading')) : null}
                {leading.map((a) => {
                    const v = leadingRow(a, t, lang);
                    return <Row key={`l-${a.ActionID}`} icon="📋" title={v.title} line={v.line} value={v.value} valueTone={v.tone} wrap
                        onPress={() => onOpenAction(a.ActionID)} testID={`volunteering-leading-${a.ActionID}`} />;
                })}
                {signups.length ? heading(t('volunteer.signupsHeading')) : null}
                {signups.map((s) => {
                    const v = signupRow(s, who.get(s.VolunteerID) ?? '', t, lang);
                    return <Row key={`s-${s.SignupID}`} title={v.title} line={v.line} value={v.value} valueTone={v.tone} wrap
                        onPress={() => onOpenAction(s.ActionID)} testID={`volunteering-signup-${s.SignupID}`} />;
                })}
                {answered.length ? heading(t('volunteer.hoursHeading')) : null}
                {answered.map((h) => {
                    const v = hoursRow(h, who.get(h.VolunteerID) ?? '', t, lang);
                    return <Facts key={`ha-${h.HoursID}`} items={[[v.title, `${v.value}. ${v.line}`, v.tone, `volunteering-hours-done-${h.HoursID}`]]} />;
                })}
                {confirmations.length || askable.length ? heading(t('volunteer.confirmationsHeading')) : null}
                {confirmations.map((c) => {
                    const v = confirmationRow(c, who.get(c.VolunteerID) ?? '', t, lang);
                    return c.Status === 'issued' ? (
                        <Row key={`k-${c.ConfirmationID}`} title={v.title} line={opening === c.ConfirmationID ? t('volunteer.fileOpening') : v.line} value={v.value} valueTone={v.tone} external wrap
                            onPress={() => { void openPdf(c.ConfirmationID); }} testID={`volunteering-confirmation-${c.ConfirmationID}`} />
                    ) : (
                        <Facts key={`k-${c.ConfirmationID}`} items={[[v.title, `${v.value}. ${v.line}`, v.tone, `volunteering-confirmation-${c.ConfirmationID}`]]} />
                    );
                })}
                {askable.map((p) => (
                    <Row key={`q-${p.VolunteerID}`} icon="📄" title={t('volunteer.askConfirmation', { name: personLabel(p, t) })} line={p.ClubName} wrap
                        onPress={() => { setSent(null); push({ kind: 'ask', volunteerID: p.VolunteerID }); }} testID={`volunteering-ask-${p.VolunteerID}`} />
                ))}
                <WhatIsRow name="volunteer.title" texts={VOLUNTEERING_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="volunteering-what-is" />
            </Page>
        </View>
    );

    const renderLevel = (l: Level): React.ReactNode => {
        if (l.kind === 'consent') {
            return <VolunteerConsent memberID={l.memberID} lang={lang} mine={data} onBack={back}
                onDone={(m) => { setData(m); setLevels([]); setSent(t('volunteer.consentSaved')); }} />;
        }
        if (l.kind === 'hours') {
            const h = (data?.hours ?? []).find((x) => x.HoursID === l.hoursID);
            if (!h) return null;
            const name = who.get(h.VolunteerID) ?? '';
            return (
                <Page header={header(back)} testID="volunteering-hours-page"
                    bottom={h.Status === 'entered' ? (
                        <BottomButton label={t('volunteer.hoursRight')} busy={busy}
                            onPress={() => { void run(() => svc.hoursAnswer(h.HoursID, 'confirm'), t('volunteer.hoursConfirmedLine')); }} testID="volunteering-hours-right"
                            beside={{ label: t('volunteer.hoursWrong'), look: 'secondary', onPress: () => { setReason(''); push({ kind: 'dispute', hoursID: h.HoursID }); }, testID: 'volunteering-hours-wrong' }} />
                    ) : null}>
                    <PageAnswer value={hoursText(h.Minutes)} line={h.Title} testID="volunteering-hours-answer" />
                    <Facts items={hoursFacts(h, name, t, lang)} testID="volunteering-hours-facts" />
                    <Text style={styles.line}>{t('volunteer.hoursQuestionLine')}</Text>
                    {note(error, 'bad', 'volunteering-hours-error')}
                </Page>
            );
        }
        if (l.kind === 'dispute') {
            const why = disputeReason(reason, t);
            return (
                <Page header={header(back)} testID="volunteering-dispute-page"
                    bottom={<BottomButton label={t('volunteer.disputeSend')} busy={busy} disabled={!!why} reason={why}
                        onPress={() => { void run(() => svc.hoursAnswer(l.hoursID, 'dispute', reason.trim()), t('volunteer.disputeSentLine')); }} testID="volunteering-dispute-send" />}>
                    <Text style={styles.question} accessibilityRole="header">{t('volunteer.disputeQuestion')}</Text>
                    <Text style={styles.line}>{t('volunteer.disputeLine')}</Text>
                    <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={reason} onChangeText={setReason} autoFocus multiline
                        maxLength={DISPUTE_MAX} placeholder={t('volunteer.disputePlaceholder')} placeholderTextColor={colors.textSecondary}
                        accessibilityLabel={t('volunteer.disputeQuestion')} testID="volunteering-dispute-text" />
                    {note(error, 'bad', 'volunteering-dispute-error')}
                </Page>
            );
        }
        const p = people.find((x) => x.VolunteerID === l.volunteerID);
        const minutes = signups.filter((s) => s.VolunteerID === l.volunteerID).reduce((n, s) => n + (Number(s.Minutes) || 0), 0);
        return (
            <Ask header={{ title: t('volunteer.title'), back: { label: t('common.back'), onPress: back } }}
                question={t('volunteer.askQuestion', { name: p ? personLabel(p, t) : '' })}
                body={t('volunteer.askBody', { hours: hoursText(minutes), club: p?.ClubName ?? '' })}
                actions={[
                    { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'volunteering-ask-no' },
                    { label: t('volunteer.askSend'), busy, onPress: () => { void run(() => svc.confirmationAsk(l.volunteerID), t('volunteer.askSentLine')); }, testID: 'volunteering-ask-ok' },
                ]}
                error={error} testID="volunteering-ask" />
        );
    };

    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="volunteering-screen">
            <SwipeBackWrapper parent={listLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 83: on the one-hand blocks; the fonts at Srednja (useThemedStyles scales them), every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
        textAlignVertical: 'top',
    },
});
