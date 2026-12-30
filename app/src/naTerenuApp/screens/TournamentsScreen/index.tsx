import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
    useTournamentsService, type TournamentDetail, type TournamentEventDetail, type TournamentsMineAnswer,
} from '@library/services/tournamentsService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { ReadOnlyNote } from '../../components/ReadOnlyNote';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import {
    TOURNAMENTS_WHAT_IS, drawSections, enterAskBody, enterBody, enterWhom, entryLabel, entryRow, eventAnswer, eventFacts, eventRow, groupLetter, matchOpens,
    matchRow, mineRows, myMatchRow, partnerChoices, partnerRow, shownEntries, sideText, tableRow, toConfirmRow, tournamentAnswer, tournamentRow,
    tournamentsAnswer, withdrawShown,
} from '../../utils/tournamentView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

interface TournamentsScreenProps {
    /** One tournament (an alert: a partner's question, an entry withdrawn); none = my clubs' tournaments ("Moje" ☰ › Turniri). */
    tournamentID?: number;
    /** One event (an alert: the draw made). */
    eventID?: number;
    onClose: () => void;
    onOpenMatch: (matchID: number) => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The inner levels: a tournament, an event, Prijavi se (whom, the partner, the question), Povuci prijavu, the partner's answer. */
type Level =
    | { kind: 'tournament' }
    | { kind: 'event' }
    | { kind: 'whom' }
    | { kind: 'partner'; memberID: number; name: string }
    | { kind: 'enterAsk'; memberID: number; name: string; partnerID: number; partnerName: string | null }
    | { kind: 'withdrawAsk'; entryID: number; name: string }
    | { kind: 'partnerAsk'; entryID: number; name: string; where: string };

/**
 * TURNIRI ("Moje" ☰ › Turniri, /turniri; a tournament /turniri/<id>; an event /turniri/disciplina/<id>; PLAN §4.21; task 74): my
 * clubs' tournaments (the feature `tournaments` on) with WHAT WAITS FOR ME first -- a doubles partner's question (Igram u paru · Ne
 * mogu), a result to confirm (→ the match), my matches of the next two weeks (→ the match) --, then each tournament (→ its events,
 * my people's entries). An event's page: its answer (open until …, the draw made, the winner), **Prijavi se** at the bottom while the
 * API lets me enter somebody of mine (Za koga? → the partner for doubles → the question with the fee: it goes on the member's
 * account), my entries (Povuci prijavu while the entries are open: the fee back), THE DRAW AS A LIST ROUND BY ROUND -- the groups
 * with their tables (wins, sets, games: the API's), then 1. kolo … Finale, each match a row to its page --, the entries, the facts.
 * NAMES ARE THE CLUB MEMBERS' ONLY (never on the site). Nothing here decides: TournamentsMine / TournamentGet / TournamentEventGet and
 * the entry procs do.
 */
export default function TournamentsScreen({ tournamentID, eventID, onClose, onOpenMatch, onOpenWhatIs, onOpenHelp }: TournamentsScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const svc = useTournamentsService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const lang: 'hr' | 'en' = dateLocale().startsWith('en') ? 'en' : 'hr';
    const root: 'list' | 'tournament' | 'event' = eventID ? 'event' : tournamentID ? 'tournament' : 'list';

    const [mine, setMine] = useState<TournamentsMineAnswer | null>(null);
    const [mineError, setMineError] = useState<string | null>(null);
    const [tourID, setTourID] = useState(tournamentID ?? 0);
    const [tour, setTour] = useState<TournamentDetail | null>(null);
    const [tourError, setTourError] = useState<string | null>(null);
    const [evID, setEvID] = useState(eventID ?? 0);
    const [ev, setEv] = useState<TournamentEventDetail | null>(null);
    const [evError, setEvError] = useState<string | null>(null);
    const [levels, setLevels] = useState<Level[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadMine = useCallback(async () => {
        if (root !== 'list') return;
        const r = await svc.mine();
        if (r.success && r.data) { setMine(r.data); setMineError(null); } else setMineError(r.error ?? t('tournament.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [root]);
    const loadTour = useCallback(async (id: number) => {
        if (!id) return;
        const r = await svc.get(id);
        if (r.success && r.data) { setTour(r.data); setTourError(null); } else setTourError(r.error ?? t('tournament.loadFailed'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const loadEv = useCallback(async (id: number) => {
        if (!id) return;
        const r = await svc.event(id);
        if (r.success && r.data) { setEv(r.data); setEvError(null); } else setEvError(r.error ?? t('tournament.loadFailed'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void loadMine(); }, [loadMine, bump]);
    useEffect(() => { void loadTour(tourID); }, [tourID, loadTour, bump]);
    useEffect(() => { void loadEv(evID); }, [evID, loadEv, bump]);

    const push = (l: Level) => { setError(null); setLevels((x) => [...x, l]); };
    const back = () => { setError(null); setLevels((x) => x.slice(0, -1)); };
    const openTour = (id: number) => { if (id !== tourID) { setTour(null); setTourID(id); } push({ kind: 'tournament' }); };
    const openEvent = (id: number) => { if (id !== evID) { setEv(null); setEvID(id); } push({ kind: 'event' }); };
    /** After a write: back to the page it was made from, everything read again. */
    const done = (to: 'event' | 'page') => {
        setLevels((x) => {
            if (to === 'event') { const i = x.findIndex((l) => l.kind === 'event'); return x.slice(0, i + 1); }
            return x.filter((l) => l.kind === 'tournament' || l.kind === 'event');
        });
        void loadMine(); void loadTour(tourID); void loadEv(evID);
    };
    const run = async (call: () => Promise<{ success: boolean; error?: string | null }>, to: 'event' | 'page') => {
        if (busy) return;
        setBusy(true); setError(null);
        const r = await call();
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('tournament.failed')); return; }
        done(to);
    };

    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const errorLine = (e: string | null, testID: string) => (e ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={testID}>{e}</Text>
    ) : null);
    const heading = (s: string) => <Text style={styles.heading} accessibilityRole="header">{s}</Text>;
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;
    const loading = (has: boolean, err: string | null, retry: () => void, testID: string) => (
        <>
            {!has && !err ? <ActivityIndicator style={styles.loading} /> : null}
            {err ? <Row title={err} line={t('schedule.retry')} wrap onPress={retry} testID={testID} /> : null}
        </>
    );

    // ── the list: what waits for me, my matches, the tournaments ───────────────────────────────────────────────────────────
    const listPage = (
        <View style={styles.container}>
            <Page header={header(t('tournament.title'), onClose)} refreshing={false} onRefresh={() => void loadMine()} testID="tournaments-page">
                <ReadOnlyNote feature="tournaments" />
                {loading(!!mine, mineError, () => void loadMine(), 'tournaments-load-error')}
                {mine ? (
                    <>
                        <PageAnswer value={tournamentsAnswer(mine, t).word} line={tournamentsAnswer(mine, t).line} testID="tournaments-answer" />
                        {mine.partner.length + mine.toConfirm.length > 0 ? heading(t('tournament.waitsHeading')) : null}
                        {mine.partner.map((p) => {
                            const row = partnerRow(p, t);
                            return <Row key={`p${String(p.EntryID)}`} title={row.title} line={row.line} value={row.value} valueTone="warn" wrap
                                onPress={() => push({ kind: 'partnerAsk', entryID: Number(p.EntryID), name: p.Name, where: `${p.TournamentName} · ${p.EventName}` })}
                                testID={`tournaments-partner-${String(p.EntryID)}`} />;
                        })}
                        {mine.toConfirm.map((c) => {
                            const row = toConfirmRow(c, t);
                            return <Row key={`c${String(c.MatchID)}`} title={row.title} line={row.line} value={row.value} valueTone="warn" wrap
                                onPress={() => onOpenMatch(Number(c.MatchID))} testID={`tournaments-confirm-${String(c.MatchID)}`} />;
                        })}
                        {mine.matches.length > 0 ? heading(t('tournament.myMatches')) : null}
                        {mine.matches.map((m) => {
                            const row = myMatchRow(m, t, lang);
                            return <Row key={`m${String(m.MatchID)}`} title={row.title} line={row.line} value={row.value} valueWrap wrap
                                onPress={() => onOpenMatch(Number(m.MatchID))} testID={`tournaments-match-${String(m.MatchID)}`} />;
                        })}
                        {mine.tournaments.length > 0 ? heading(t('tournament.tournamentsHeading')) : null}
                        {mine.tournaments.map((r) => {
                            const row = tournamentRow(r, t, lang);
                            return <Row key={r.TournamentID} title={row.title} line={row.line} value={row.value} valueTone={row.tone} wrap
                                onPress={() => openTour(Number(r.TournamentID))} testID={`tournaments-row-${String(r.TournamentID)}`} />;
                        })}
                        <WhatIsRow name="tournament.title" texts={[...TOURNAMENTS_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="tournaments-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    // ── a tournament: its events, my people's entries ──────────────────────────────────────────────────────────────────────
    const tr = tour && Number(tour.tournament.TournamentID) === tourID ? tour : null;
    const tourPage = (onBack: () => void) => {
        const a = tr ? tournamentAnswer(tr, t, lang) : null;
        return (
            <View style={styles.container}>
                <Page header={header(tr?.tournament.Name ?? t('tournament.title'), onBack)} refreshing={false} onRefresh={() => void loadTour(tourID)} testID="tournament-page">
                    <ReadOnlyNote feature="tournaments" clubID={tr?.tournament.ClubID} />
                    {loading(!!tr, tourError, () => void loadTour(tourID), 'tournament-load-error')}
                    {tr && a ? (
                        <>
                            <PageAnswer value={a.word} tone={a.tone ? { kind: a.tone, word: a.word } : null} line={a.line} testID="tournament-answer" />
                            {mineRows(tr, t).length > 0 ? heading(t('tournament.myEntriesHeading')) : null}
                            {mineRows(tr, t).map((m) => (
                                <Row key={m.key} title={m.title} line={m.line} value={m.asks ? t('tournament.waitsForYou') : ''} valueTone={m.asks ? 'warn' : null} wrap
                                    onPress={() => (m.asks
                                        ? push({ kind: 'partnerAsk', entryID: m.key, name: m.title, where: `${tr.tournament.Name} · ${m.line.split(' · ')[0]}` })
                                        : openEvent(m.eventID))}
                                    testID={`tournament-mine-${String(m.key)}`} />
                            ))}
                            {heading(t('tournament.eventsHeading'))}
                            {tr.events.map((e) => {
                                const row = eventRow(e, t, lang);
                                return <Row key={e.TournamentEventID} title={row.title} line={row.line} value={row.value} valueTone={row.tone} valueWrap wrap
                                    onPress={() => openEvent(Number(e.TournamentEventID))} testID={`tournament-event-${String(e.TournamentEventID)}`} />;
                            })}
                            {tr.tournament.Note ? <Text style={styles.line}>{tr.tournament.Note}</Text> : null}
                            <WhatIsRow name="tournament.title" texts={[...TOURNAMENTS_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="tournament-what-is" />
                        </>
                    ) : null}
                </Page>
            </View>
        );
    };

    // ── an event: entering, my entries, the draw round by round, the entries, the facts ───────────────────────────────────
    const d = ev && Number(ev.event.TournamentEventID) === evID ? ev : null;
    const whom = d ? enterWhom(d) : [];
    const startEnter = () => {
        if (!d) return;
        if (whom.length === 1) pickWhom(Number(whom[0].MemberID), whom[0].Name);
        else push({ kind: 'whom' });
    };
    const pickWhom = (memberID: number, name: string) => {
        if (d?.event.Kind === 'doubles') push({ kind: 'partner', memberID, name });
        else push({ kind: 'enterAsk', memberID, name, partnerID: 0, partnerName: null });
    };
    const eventPage = (onBack: () => void) => {
        const a = d ? eventAnswer(d, t, lang) : null;
        const sections = d ? drawSections(d, t) : [];
        const entries = d ? shownEntries(d).filter((e) => e.Status === 'entered') : [];
        const minesOwn = d ? d.entries.filter((e) => Number(e.Mine) === 1 && e.Status !== 'withdrawn') : [];
        return (
            <View style={styles.container}>
                <Page header={header(d?.event.Name ?? t('tournament.title'), onBack)} refreshing={false} onRefresh={() => void loadEv(evID)} testID="tournament-event-page"
                    bottom={whom.length > 0 ? <BottomButton label={t('tournament.enter')} onPress={startEnter} testID="tournament-enter" /> : null}>
                    <ReadOnlyNote feature="tournaments" clubID={d?.event.ClubID} />
                    {loading(!!d, evError, () => void loadEv(evID), 'tournament-event-load-error')}
                    {d && a ? (
                        <>
                            <PageAnswer value={a.word} tone={a.tone ? { kind: a.tone, word: a.word } : null} line={a.line} testID="tournament-event-answer" />
                            <Text style={styles.line}>{d.event.TournamentName}</Text>
                            {minesOwn.length > 0 ? heading(t('tournament.myEntriesHeading')) : null}
                            {minesOwn.length > 0 ? <Facts items={minesOwn.map((e) => { const r = entryRow(e, t); return [r.title, [r.value, r.line || t('tournament.entryStatus.entered')].filter(Boolean).join(' · ')] as const; })}
                                testID="tournament-event-mine" /> : null}
                            {minesOwn.filter((e) => withdrawShown(d, e)).map((e) => (
                                <Row key={`w${String(e.EntryID)}`} title={t('tournament.withdraw')} line={entryLabel(e.Name, e.PartnerName)} danger
                                    onPress={() => push({ kind: 'withdrawAsk', entryID: Number(e.EntryID), name: entryLabel(e.Name, e.PartnerName) })}
                                    testID={`tournament-withdraw-${String(e.EntryID)}`} />
                            ))}
                            {sections.length > 0 ? heading(t('tournament.drawHeading')) : null}
                            {d.draw && sections.length > 0 ? <Text style={styles.line}>{t('tournament.drawLine', { v: Number(d.draw.Version), at: d.draw.MadeAt })}</Text> : null}
                            {sections.map((s) => {
                                const groupNo = s.key.startsWith('g') ? Number(s.key.slice(1)) : 0;
                                const table = groupNo ? d.tables.find((x) => Number(x.GroupNo) === groupNo) : undefined;
                                const byes = s.matches.filter((m) => m.Status === 'bye');
                                return (
                                    <View key={s.key} style={styles.section} testID={`tournament-draw-${s.key}`}>
                                        <Text style={styles.sectionTitle} accessibilityRole="header">{s.title}</Text>
                                        {table ? <Facts items={table.rows.map((r) => { const x = tableRow(r, t); return [x.title, `${x.value} · ${x.line}`] as const; })}
                                            testID={`tournament-table-${groupLetter(groupNo)}`} /> : null}
                                        {s.matches.filter((m) => m.Status !== 'bye').map((m) => {
                                            const row = matchRow(m, t, lang);
                                            const mineNow = Number(m.MySides) > 0;
                                            return matchOpens(m) ? (
                                                <Row key={m.MatchID} title={row.title} line={row.line} value={row.value} valueTone={row.tone} wrap strong={mineNow}
                                                    onPress={() => onOpenMatch(Number(m.MatchID))} testID={`tournament-match-${String(m.MatchID)}`} />
                                            ) : <Facts key={m.MatchID} items={[[row.title, row.line]]} />;
                                        })}
                                        {byes.length > 0 ? <Facts items={[[t('tournament.byes'), byes.map((m) => sideText(m, Number(m.Entry1ID) > 0 ? 1 : 2, t)).join(', ')]]}
                                            testID={`tournament-byes-${s.key}`} /> : null}
                                    </View>
                                );
                            })}
                            {entries.length > 0 ? heading(t('tournament.entriesHeading', { n: entries.length })) : null}
                            {entries.length > 0 ? <Facts items={entries.map((e) => { const r = entryRow(e, t); return [r.title, [r.value, r.line].filter(Boolean).join(' · ') || '—'] as const; })}
                                testID="tournament-entries" /> : null}
                            <Facts items={eventFacts(d, t, lang)} testID="tournament-event-facts" />
                            {errorLine(error, 'tournament-event-error')}
                            <WhatIsRow name="tournament.title" texts={[...TOURNAMENTS_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="tournament-event-what-is" />
                        </>
                    ) : null}
                </Page>
            </View>
        );
    };

    const renderLevel = (l: Level): React.ReactNode => {
        switch (l.kind) {
            case 'tournament': return tourPage(back);
            case 'event': return eventPage(back);
            case 'whom':
                return (
                    <Page header={header(d?.event.Name ?? t('tournament.title'), back)} testID="tournament-whom-page">
                        {question(t('tournament.whomQuestion'))}
                        {whom.map((w) => (
                            <Choice key={w.MemberID} label={w.Name} onPress={() => pickWhom(Number(w.MemberID), w.Name)} testID={`tournament-whom-${String(w.MemberID)}`} />
                        ))}
                    </Page>
                );
            case 'partner': {
                const choices = d ? partnerChoices(d, l.memberID) : [];
                return (
                    <Page header={header(d?.event.Name ?? t('tournament.title'), back)} testID="tournament-partner-page">
                        {question(t('tournament.partnerQuestion'))}
                        <Text style={styles.line}>{t('tournament.partnerLine')}</Text>
                        {choices.map((p) => (
                            <Choice key={p.MemberID} label={p.Name} onPress={() => push({ kind: 'enterAsk', memberID: l.memberID, name: l.name, partnerID: Number(p.MemberID), partnerName: p.Name })}
                                testID={`tournament-partner-${String(p.MemberID)}`} />
                        ))}
                        {choices.length === 0 ? <Text style={styles.line} testID="tournament-partner-none">{t('tournament.noPartner')}</Text> : null}
                    </Page>
                );
            }
            case 'enterAsk':
                return (
                    <Ask header={{ title: d?.event.Name ?? t('tournament.title'), back: { label: t('common.back'), onPress: back } }}
                        question={t('tournament.enterAsk')} body={d ? enterAskBody(d, l.name, l.partnerName, t, lang) : null}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'tournament-enter-no' },
                            { label: t('tournament.enterOk'), busy, onPress: () => { void run(() => svc.enter(evID, enterBody(l.memberID, l.partnerID)), 'event'); }, testID: 'tournament-enter-ok' },
                        ]}
                        error={error} testID="tournament-enter-ask" />
                );
            case 'withdrawAsk':
                return (
                    <Ask header={{ title: d?.event.Name ?? t('tournament.title'), back: { label: t('common.back'), onPress: back } }}
                        question={t('tournament.withdrawAsk')} body={t(Number(d?.event.FeeCents ?? 0) > 0 ? 'tournament.withdrawBodyFee' : 'tournament.withdrawBody', { name: l.name })}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'tournament-withdraw-no' },
                            { label: t('tournament.withdraw'), look: 'danger', busy, onPress: () => { void run(() => svc.withdraw(l.entryID), 'event'); }, testID: 'tournament-withdraw-ok' },
                        ]}
                        error={error} testID="tournament-withdraw-ask" />
                );
            case 'partnerAsk':
                return (
                    <Ask header={{ title: t('tournament.title'), back: { label: t('common.back'), onPress: back } }}
                        question={t('tournament.partnerAskQuestion', { name: l.name })} body={t('tournament.partnerAskBody', { where: l.where })}
                        actions={[
                            { label: t('tournament.partnerNo'), look: 'secondary', busy, onPress: () => { void run(() => svc.answer(l.entryID, false), 'page'); }, testID: 'tournament-partner-no' },
                            { label: t('tournament.partnerYes'), busy, onPress: () => { void run(() => svc.answer(l.entryID, true), 'page'); }, testID: 'tournament-partner-yes' },
                        ]}
                        error={error} testID="tournament-partner-ask" />
                );
        }
        return null;
    };

    const rootPage = root === 'list' ? listPage : root === 'tournament' ? tourPage(onClose) : eventPage(onClose);
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="tournaments-screen">
            <SwipeBackWrapper parent={rootPage} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 74: on the one-hand blocks; the fonts at Srednja, every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    section: { alignSelf: 'stretch', gap: spacing.sm },
    sectionTitle: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '700', color: c.textSecondary, marginTop: spacing.xs, marginHorizontal: spacing.xs },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
});
