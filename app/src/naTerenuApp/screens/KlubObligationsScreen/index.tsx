import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
    OBLIGATION_NOTE_MAX, OBLIGATION_REASONS, useObligationsService, type ObligationReason, type ObligationRow, type ObligationsFilter, type ObligationsList,
} from '@library/services/obligationsService';

import type { HelpArticleID } from '../../assets/helpContent';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
import { KlubBar } from '../../components/KlubBar';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Segment } from '../../components/Segment';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import configEnv from '../../environment/configEnv';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { levelBack } from '../../utils/announcementView';
import { dateLocale } from '../../utils/dateLocale';
import {
    OBLIGATIONS_WHAT_IS, OBLIGATION_FILTER_KEY, OBLIGATION_REASON_KEY, obligationDecide, obligationDecideBody, obligationFix, obligationKindHeading,
    obligationRegulation, obligationReopens, obligationRow, obligationSensitive, obligationSentence, obligationState, obligationsAnswer, obligationsByKind,
} from '../../utils/obligationsView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/**
 * "KLUB" MODE › ☰ › OBVEZE (/klub/obveze; PLAN §4.16, §2.2; task 25): what the law still wants from the active club -- from its
 * data and from the calendar of the law -- as the API answers MY ROLE (the president every kind; criminal-record lines the
 * president only; the treasurer the money's; the secretary the members' and the paperwork's). Each line: who / what, the due day
 * ("kasni" when it passed), where it is put right (an app screen, the console, or outside the app with the law's link), and
 * "Obavljeno" / "Odbacite" (a reason; a note except on a medical / criminal-record line) / "Vratite na otvorene".
 * READ WHEN THE SCREEN OPENS, ON EACH FILTER, ON A PULL AND ON "Osvježite" ONLY (and after a decision) -- never on a socket event:
 * a look at a medical or criminal-record line is logged by the API (the sensitive-data log).
 *
 * **Task 63 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "The board's records", Appendix A.30 items 282–286; its rules
 * utils/obligationsView.ts): the club bar; **Otvorene · Zatvorene · Sve** a Segment (`klub-obligations-filter-<f>`); the counts as
 * THE ANSWER (`klub-obligations-counts`), "Osvježeno: …" under it (`klub-obligations-notice`); each kind a heading with its source
 * and its Propis row (`klub-obligations-kind-<code>` around them and its lines); EACH LINE A ROW (`klub-obligation-<id>-toggle`, in
 * `klub-obligation-<id>`) → ITS PAGE (`klub-obligation-<id>-panel`): the line and its facts, **Otvorite gdje se to rješava**
 * (`-fix`), **Razlog** as Choice buttons (`-reason-<r>`), **Bilješka** a row (`-note-row`) → typed (`-note`), **Odbacite ·
 * Obavljeno** at the bottom (`-dismiss`, `-done`), **Vratite na otvorene** (`-reopen`); **Više › Osvježite**
 * (`klub-obligations-refresh`); the intro and the footnote in Što je ovo? (`klub-obligations-what-is`). No re-read on top again: the way
 * back from the member, Odluke or Što je ovo? reads nothing, as before.
 */
interface KlubObligationsScreenProps {
    onClose: () => void;
    /** "Otvorite gdje se to rješava" on a member's line. */
    onOpenMember: (memberID: number) => void;
    /** "Otvorite gdje se to rješava" on the decisions' line. */
    onOpenDecisions: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The page's inner levels: a line's page, its note typed. */
type ObligationLevel = { kind: 'line'; id: number } | { kind: 'note'; id: number };

export default function KlubObligationsScreen({ onClose, onOpenMember, onOpenDecisions, onOpenWhatIs, onOpenHelp }: KlubObligationsScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useObligationsService();
    const clubID = useClubsStore((s) => activeClubOf(s)?.ClubID ?? 0);
    const [filter, setFilter] = useState<ObligationsFilter>('open');
    const [data, setData] = useState<ObligationsList | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [reason, setReason] = useState<ObligationReason>('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [decideError, setDecideError] = useState<string | null>(null);
    const [levels, setLevels] = useState<ObligationLevel[]>([]);

    const load = useCallback(async () => {
        if (!clubID) { setLoading(false); return; }
        const r = await svc.list(clubID, filter);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('obligations.failed')); }
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, filter]);
    // once per opening and per filter (each read of a sensitive line is a logged look): no socket, no timer
    useEffect(() => { void load(); }, [load]);

    const refresh = async () => {
        setRefreshing(true); setNotice(null);
        const r = await svc.refresh(clubID);
        if (r.success && r.data) setNotice(t('obligations.refreshed', { opened: r.data.result.Opened, resolved: r.data.result.Resolved }));
        else setError(r.error ?? t('obligations.failed'));
        await load();
        setRefreshing(false);
    };
    const decide = async (o: ObligationRow, status: 'done' | 'dismissed' | 'open') => {
        setBusy(true); setDecideError(null);
        const [sentReason, sentNote] = obligationDecideBody(o, status, reason, note);
        const r = await svc.decide(o.ObligationID, status, sentReason, sentNote);
        setBusy(false);
        if (!r.success) { setDecideError(r.error ?? t('obligations.failed')); return; }
        setLevels([]); setReason(''); setNote('');
        await load();
    };
    const openLine = (o: ObligationRow) => { setReason(''); setNote(''); setDecideError(null); setLevels([{ kind: 'line', id: o.ObligationID }]); };

    const day = (v: string | null): string => (v ? new Date(`${v.slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) : '');
    const rows = data?.obligations ?? [];
    const back = () => {
        const b = levelBack(levels);
        if (b === 'close') onClose(); else setLevels(b);
    };
    const header = (onBack: () => void) => <ScreenHeader title={t('obligations.title')} back={{ label: t('common.back'), onPress: onBack }} />;
    const answer = data ? obligationsAnswer(data.counts, t) : null;

    // ── The page ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const mainLevel = (
        <View style={styles.container}>
            <Page header={<>{header(onClose)}<KlubBar /></>} refreshing={refreshing} onRefresh={() => void refresh()}>
                <Segment<ObligationsFilter> options={[['open', t(OBLIGATION_FILTER_KEY.open)], ['closed', t(OBLIGATION_FILTER_KEY.closed)], ['all', t(OBLIGATION_FILTER_KEY.all)]]}
                    value={filter} onChange={setFilter} label={t('obligations.title')} testID="klub-obligations-filter" />
                {loading && !data ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="klub-obligations-error" /> : null}
                {answer ? <PageAnswer value={answer.value} line={answer.line} testID="klub-obligations-counts" /> : null}
                {notice ? <Text style={styles.line} accessibilityLiveRegion="polite" testID="klub-obligations-notice">{notice}</Text> : null}
                {data && rows.length === 0 ? <Text style={styles.empty} testID="klub-obligations-empty">{t('obligations.none')}</Text> : null}
                {data ? obligationsByKind(data.kinds, rows).map(({ kind, rows: mine }) => {
                    const h = obligationKindHeading(kind, mine.length, t);
                    const reg = obligationRegulation(kind, t);
                    return (
                        <View key={kind.Code} style={[styles.group, { gap: sizes.gap }]} testID={`klub-obligations-kind-${kind.Code}`}>
                            <View style={styles.kindHead}>
                                <Text style={styles.kind} accessibilityRole="header">{h.title}</Text>
                                <Text style={styles.line}>{h.source}</Text>
                            </View>
                            {reg?.url ? (
                                <Row title={reg.title} external wrap onPress={() => { void Linking.openURL(reg.url ?? '').catch(() => {}); }} testID={`klub-obligations-kind-${kind.Code}-regulation`} />
                            ) : reg ? <Text style={styles.line}>{reg.title}</Text> : null}
                            {mine.map((o) => {
                                const r = obligationRow(o, t, day);
                                return (
                                    <View key={o.ObligationID} testID={`klub-obligation-${String(o.ObligationID)}`}>
                                        <Row title={r.title} line={r.line} wrap value={r.value} valueTone={r.valueTone} onPress={() => openLine(o)}
                                            testID={`klub-obligation-${String(o.ObligationID)}-toggle`} />
                                    </View>
                                );
                            })}
                        </View>
                    );
                }) : null}
                <MoreGroup>
                    {data ? <Row title={t('obligations.refresh')} chevron={false} onPress={() => void refresh()} testID="klub-obligations-refresh" /> : null}
                </MoreGroup>
                <WhatIsRow name="obligations.title" texts={OBLIGATIONS_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-obligations-what-is" />
            </Page>
        </View>
    );

    // ── Its levels: a line's page, its note ──────────────────────────────────────────────────────────────────────────────
    const lineLevel = (o: ObligationRow) => {
        const id = `klub-obligation-${String(o.ObligationID)}`;
        const fix = obligationFix(o);
        const sensitive = obligationSensitive(o);
        const state = obligationState(o, t);
        const d = obligationDecide(o, reason, note, busy);
        let bottom: React.ReactNode = null;
        if (o.Status === 'open') {
            bottom = (
                <BottomButton label={t('obligations.done')} disabled={d.doneOff} busy={busy} onPress={() => void decide(o, 'done')} testID={`${id}-done`}
                    reason={d.reasonKey ? t(d.reasonKey) : null}
                    beside={{ label: t('obligations.dismiss'), look: 'secondary', disabled: d.dismissOff, onPress: () => void decide(o, 'dismissed'), testID: `${id}-dismiss` }} />
            );
        } else if (obligationReopens(o)) {
            bottom = <BottomButton label={t('obligations.reopen')} look="secondary" busy={busy} onPress={() => void decide(o, 'open')} testID={`${id}-reopen`} />;
        }
        return (
            <View style={styles.container}>
                <Page header={header(back)} bottom={bottom} testID={`${id}-panel`}>
                    <PageAnswer value={obligationSentence(o, t, day)} line={t(`obligations.kind.${o.Kind}`)} />
                    <Facts items={[
                        [t('obligations.dueLabel'), o.DueDate ? day(o.DueDate) : t('obligations.noDue'), o.Overdue === 1 ? 'bad' : null],
                        [t('obligations.stateLabel'), state ? state.word : t('obligations.status.open'), state?.tone ?? null],
                        ...(o.Status !== 'open' && o.DecidedByName ? [[t('obligations.decidedBy'), o.DecidedByName] as const] : []),
                        ...(o.Reason ? [[t('obligations.reasonLabel'), t(OBLIGATION_REASON_KEY[o.Reason as Exclude<ObligationReason, ''>])] as const] : []),
                        ...(o.Note ? [[t('obligations.noteShort'), o.Note] as const] : []),
                    ]} testID={`${id}-facts`} />
                    {fix.kind === 'member' ? <Row title={t('obligations.fixApp')} onPress={() => onOpenMember(fix.memberID)} testID={`${id}-fix`} />
                        : fix.kind === 'decisions' ? <Row title={t('obligations.fixApp')} onPress={onOpenDecisions} testID={`${id}-fix`} />
                            : fix.kind === 'console' ? (
                                <Row title={t('obligations.fixConsole')} external onPress={() => { void Linking.openURL(`${configEnv().web.srvUrl}${fix.path}`).catch(() => {}); }} testID={`${id}-fix`} />
                            ) : <Text style={styles.line} testID={`${id}-outside`}>{t('obligations.outside')}</Text>}
                    {o.Status === 'open' ? (
                        <>
                            <Text style={styles.question} accessibilityRole="header">{t('obligations.reasonLabel')}</Text>
                            {OBLIGATION_REASONS.map((r) => (
                                <Choice key={r} label={t(OBLIGATION_REASON_KEY[r])} chosen={reason === r} onPress={() => setReason(reason === r ? '' : r)} testID={`${id}-reason-${r}`} />
                            ))}
                            {sensitive ? <Text style={styles.line} testID={`${id}-sensitive`}>{t('obligations.sensitiveNote')}</Text> : (
                                <Row title={t('obligations.noteShort')} line={note.trim() ? note.trim() : t('obligations.noteLabel')} wrap
                                    onPress={() => setLevels((l) => [...l, { kind: 'note', id: o.ObligationID }])} testID={`${id}-note-row`} />
                            )}
                        </>
                    ) : null}
                    {decideError ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={`${id}-error`}>{decideError}</Text> : null}
                </Page>
            </View>
        );
    };
    const noteLevel = (o: ObligationRow) => {
        const id = `klub-obligation-${String(o.ObligationID)}`;
        return (
            <View style={styles.container}>
                <Page header={header(back)} bottom={<BottomButton label={t('common.save')} onPress={back} testID={`${id}-note-done`} />} testID={`${id}-note-page`}>
                    <Text style={styles.question} accessibilityRole="header">{t('obligations.noteShort')}</Text>
                    <Text style={styles.line}>{t('obligations.noteLabel')}</Text>
                    <TextInput style={[styles.input, { minHeight: sizes.heights.tile }]} value={note} onChangeText={setNote} maxLength={OBLIGATION_NOTE_MAX} multiline autoFocus
                        accessibilityLabel={t('obligations.noteShort')} testID={`${id}-note`} />
                </Page>
            </View>
        );
    };
    const levelOf = (l: ObligationLevel): React.ReactNode => {
        const o = rows.find((x) => x.ObligationID === l.id);
        if (!o) {
            return (
                <View style={styles.container}>
                    <Page header={header(back)}><Text style={styles.empty}>{t('obligations.none')}</Text></Page>
                </View>
            );
        }
        return l.kind === 'line' ? lineLevel(o) : noteLevel(o);
    };

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={levelOf(levels[i])} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="klub-obligations-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
