import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { formatEur } from '@library/services/feesService';
import { useBookingsService, type BookingOptionsAnswer, type CourtDayAnswer } from '@library/services/bookingsService';
import { useLadderService } from '@library/services/ladderService';

import type { HelpArticleID } from '../../assets/helpContent';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { DateStep } from '../../components/DateStep';
import { Page } from '../../components/Page';
import { Facts } from '../../components/Facts';
import { PageAnswer } from '../../components/PageAnswer';
import { ReadOnlyNote } from '../../components/ReadOnlyNote';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import {
    BOOK_WHAT_IS, MAX_PLAYERS, bookBody, bookReason, bookSteps, clockOf, clubChoices, courtLine, dayAnswer, dayFree, emptyDraft, guestNameOk, isStaffIn,
    lengthWords, lengthsAt, membersPickable, nextStep, summaryRows, timeRange, whomChoices, withPlayer, addMinutes, draftPrice, priceLineWords, priceRow, stopOf,
    type BookDraft, type BookStep,
} from '../../utils/bookingView';
import { dateLocale } from '../../utils/dateLocale';
import { challengeBookingPreset } from '../../utils/ladderView';
import { dayMonthInWords, dayWordKey } from '../../utils/dateStep';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

interface BookCourtScreenProps {
    /** A club picked already (Klub › Tereni, a free row's tap); none = the clubs where I may book. */
    clubID?: number;
    day?: string;
    placeID?: number;
    start?: string;
    /** Task 73: Rezerviraj teren from an accepted ladder challenge -- my side's player, the opponent beside them, the agreed day; linked after. */
    challengeID?: number;
    onClose: () => void;
    onOpenBooking: (bookingID: number) => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The walk's pages and the small pages over them: a member found by name, a typed name, a guest's name, Dodaj suigrača. */
type Level = BookStep | 'findWhom' | 'typeWhom' | 'addPlayer' | 'findPlayer' | 'guest' | 'done';

/**
 * ☰ › REZERVIRAJ TEREN (/rezervacija; PLAN §4.18 step 6; task 70), also "Klub" › Tereni › Rezerviraj za nekoga: ONE QUESTION
 * PER SCREEN -- Koji klub? (several), Za koga? (my record, my child; staff also another member or a typed name), the day
 * (DateStep byDay) with each court's FREE TIMES as rows, Koliko dugo? (when more than one length fits), Suigrači (a member when
 * the club shows its list, else a guest's name; at most three), the summary, then **Rezerviraj**. The times offered are the
 * API's own rule (utils/bookingView.ts); the API decides again and locks the court, so a slot taken meanwhile comes back as its
 * sentence and the day is read again. No phone or e-mail of anybody: the players are names.
 */
export default function BookCourtScreen({ clubID: clubParam, day: dayParam, placeID: placeParam, start: startParam, challengeID, onClose, onOpenBooking, onOpenWhatIs, onOpenHelp }: BookCourtScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useBookingsService();
    const ladderSvc = useLadderService();
    const locale = dateLocale();

    const [options, setOptions] = useState<BookingOptionsAnswer | null>(null);
    const [optionsError, setOptionsError] = useState<string | null>(null);
    const [draft, setDraft] = useState<BookDraft>(() => emptyDraft(clubParam ?? 0, dayParam ?? ''));
    const [day, setDay] = useState<CourtDayAnswer | null>(null);
    const [dayError, setDayError] = useState<string | null>(null);
    const [dayLoading, setDayLoading] = useState(false);
    const [levels, setLevels] = useState<Level[]>([]);
    const [fromSummary, setFromSummary] = useState(false);
    const [typed, setTyped] = useState('');
    const [found, setFound] = useState<Array<{ MemberID: number; Name: string; Surname: string }>>([]);
    const [findError, setFindError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [doneID, setDoneID] = useState(0);
    const [doneBill, setDoneBill] = useState<{ price: number; charged: boolean } | null>(null);
    // Task 73: the challenge it is booked for (its preset), and whether linking it failed.
    const [preset, setPreset] = useState<ReturnType<typeof challengeBookingPreset> | 'none' | null>(challengeID ? null : 'none');
    const [linkError, setLinkError] = useState<string | null>(null);

    // ── reading ──────────────────────────────────────────────────────────────────────────────────────────────────────────
    const loadOptions = useCallback(async () => {
        setOptionsError(null);
        const r = await svc.options();
        if (r.success && r.data) setOptions(r.data); else setOptionsError(r.error ?? t('booking.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void loadOptions(); }, [loadOptions]);
    useEffect(() => {
        if (!challengeID) return;
        void ladderSvc.challengeGet(challengeID).then((r) => {
            const p = r.success && r.data ? challengeBookingPreset(r.data) : null;
            if (!p) setOptionsError(r.error ?? t('ladder.cannotBook'));
            setPreset(p ?? 'none');
        });
        // only once: the challenge's preset
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [challengeID]);
    const fromChallenge = !!preset && preset !== 'none';

    const loadDay = useCallback(async (clubID: number, d: string) => {
        if (!clubID) return;
        setDayLoading(true); setDayError(null);
        const r = await svc.day(clubID, d || undefined);
        setDayLoading(false);
        if (r.success && r.data) {
            setDay(r.data);
            if (!d) setDraft((x) => ({ ...x, day: r.data?.my.Day ?? x.day }));
        } else setDayError(r.error ?? t('booking.loadFailed'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void loadDay(draft.clubID, draft.day); }, [draft.clubID, draft.day, loadDay]);

    // The first page once the options are in: a club given or the only one is taken, my only record too.
    const clubs = clubChoices(options);
    const staff = isStaffIn(options, draft.clubID);
    const mine = whomChoices(options, draft.clubID);
    const whomCount = fromChallenge ? 1 : mine.length + (staff ? 2 : 0);
    const court = day?.courts.find((c) => Number(c.PlaceID) === draft.placeID) ?? null;
    const lengths = day && court && draft.start ? lengthsAt(day, court, draft.start) : [];
    const oneClub = !!clubParam || fromChallenge;
    const steps = bookSteps({ clubs: oneClub ? 1 : clubs.length, whom: whomCount, lengths: lengths.length });

    useEffect(() => {
        if (!options || levels.length > 0 || preset === null) return;
        let d = draft;
        if (preset !== 'none') {
            const me = whomChoices(options, preset.clubID).find((m) => Number(m.MemberID) === preset.forMemberID);
            d = {
                ...d, clubID: preset.clubID, forMemberID: preset.forMemberID, forName: me ? `${me.Name} ${me.Surname}`.trim() : '',
                day: preset.day ?? d.day, players: [{ kind: 'member', MemberID: preset.playerMemberID, Name: preset.playerName }],
            };
            setDraft(d);
            setLevels([bookSteps({ clubs: 1, whom: 1, lengths: 2 })[0]]);
            return;
        }
        if (!d.clubID && clubs.length === 1) d = { ...d, clubID: Number(clubs[0].ClubID) };
        const own = whomChoices(options, d.clubID);
        const st = isStaffIn(options, d.clubID);
        if (d.clubID && !d.forMemberID && own.length === 1 && !st) d = { ...d, forMemberID: Number(own[0].MemberID), forName: `${own[0].Name} ${own[0].Surname}`.trim() };
        if (placeParam && startParam) d = { ...d, placeID: placeParam, start: startParam };
        setDraft(d);
        const first = bookSteps({ clubs: clubParam ? 1 : clubs.length, whom: own.length + (st ? 2 : 0), lengths: 2 })[0];
        setLevels([first]);
        // only once, when the options (and a challenge's preset) arrive
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [options, preset]);

    // ── walking ──────────────────────────────────────────────────────────────────────────────────────────────────────────
    const top = levels[levels.length - 1];
    const set = (p: Partial<BookDraft>) => { setDraft((x) => ({ ...x, ...p })); setError(null); };
    const answered = (at: BookStep, p: Partial<BookDraft> = {}, ctx?: { lengths?: number }) => {
        const d = { ...draft, ...p };
        setDraft(d); setError(null);
        if (fromSummary && at !== 'club') { setLevels((l) => l.slice(0, l.lastIndexOf('summary') + 1)); setFromSummary(false); return; }
        setFromSummary(false);
        const walk = bookSteps({ clubs: oneClub ? 1 : clubs.length, whom: whomCount, lengths: ctx?.lengths ?? lengths.length });
        setLevels((l) => [...l, nextStep(walk, at)]);
    };
    const back = () => {
        if (levels.length <= 1) { onClose(); return; }
        setLevels((l) => l.slice(0, -1));
        setFindError(null);
    };
    const open = (l: Level) => { setTyped(''); setFound([]); setFindError(null); setLevels((x) => [...x, l]); };
    const openFromSummary = (s: BookStep) => { setFromSummary(true); setLevels((x) => [...x, s]); };

    // The members' search (Za koga? for staff, a player when the list is open): names only.
    useEffect(() => {
        if ((top !== 'findWhom' && top !== 'findPlayer') || typed.trim().length < 2 || !draft.clubID) { setFound([]); return; }
        let live = true;
        void svc.players(draft.clubID, typed.trim()).then((r) => {
            if (!live) return;
            if (r.success && r.data) { setFound(r.data.players ?? []); setFindError(null); } else setFindError(r.error ?? t('booking.loadFailed'));
        });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [typed, top, draft.clubID]);

    const lang: 'hr' | 'en' = locale.startsWith('en') ? 'en' : 'hr';
    // task 71: the overdue stop for the member it is for (the API's 118080, said before the walk ends)
    const stopped = stopOf(day, draft.forMemberID, t, lang);
    const book = async () => {
        if (busy || bookReason(draft) || stopped) return;
        setBusy(true); setError(null);
        const r = await svc.create(draft.clubID, bookBody(draft));
        setBusy(false);
        if (!r.success || !r.data) {
            setError(r.error ?? t('booking.failed'));
            void loadDay(draft.clubID, draft.day);
            return;
        }
        setDoneID(Number(r.data.BookingID));
        if (challengeID) {
            // the booking is the challenge's court: linked once made (LadderChallengeBookingSet checks both players are on it)
            const link = await ladderSvc.booking(challengeID, Number(r.data.BookingID));
            setLinkError(link.success ? null : (link.error ?? t('ladder.linkFailed')));
        }
        setDoneBill(Number(r.data.Priced) === 1 && Number(r.data.PriceCents) > 0 ? { price: Number(r.data.PriceCents), charged: !!r.data.ChargeID || draft.forMemberID > 0 } : null);
        setLevels((l) => [...l, 'done']);
    };

    // ── the words ──────────────────────────────────────────────────────────────────────────────────────────────────────
    const today = day?.my.Now.slice(0, 10) ?? draft.day;
    const dayWords = (iso: string) => { const k = dayWordKey(iso, today); return k ? t(k) : (dayMonthInWords(iso, locale) ?? iso); };
    const clubName = clubs.find((c) => Number(c.ClubID) === draft.clubID)?.ClubName ?? day?.my.ClubName ?? '';
    const header = (title: string) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: back }} />;
    const errorLine = (e: string | null, testID: string) => (e ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={testID}>{e}</Text>
    ) : null);
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;
    const input = (value: string, onChange: (v: string) => void, label: string, testID: string, placeholder?: string) => (
        <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={value} onChangeText={onChange} autoFocus maxLength={80}
            placeholder={placeholder} placeholderTextColor={colors.textSecondary} accessibilityLabel={label} testID={testID} />
    );

    const renderLevel = (l: Level): React.ReactNode => {
        switch (l) {
            case 'club':
                return (
                    <Page header={header(t('booking.title'))} testID="book-club-page">
                        {question(t('booking.whichClub'))}
                        {clubs.map((c) => (
                            <Choice key={c.ClubID} label={c.ClubName} chosen={draft.clubID === Number(c.ClubID)} testID={`book-club-${String(c.ClubID)}`}
                                onPress={() => {
                                    const own = whomChoices(options, Number(c.ClubID));
                                    const st = isStaffIn(options, Number(c.ClubID));
                                    const p: Partial<BookDraft> = { clubID: Number(c.ClubID), placeID: 0, start: '', length: 0, players: [], day: '' };
                                    if (own.length === 1 && !st) { p.forMemberID = Number(own[0].MemberID); p.forName = `${own[0].Name} ${own[0].Surname}`.trim(); } else { p.forMemberID = 0; p.forName = ''; }
                                    setDay(null);
                                    const walk = bookSteps({ clubs: clubs.length, whom: own.length + (st ? 2 : 0), lengths: 2 });
                                    setDraft((x) => ({ ...x, ...p })); setFromSummary(false);
                                    setLevels((x) => [...x.filter((y) => y === 'club').slice(0, 1), nextStep(walk, 'club')]);
                                }} />
                        ))}
                    </Page>
                );
            case 'whom':
                return (
                    <Page header={header(t('booking.title'))} testID="book-whom-page">
                        {question(t('booking.whomQuestion'))}
                        {mine.map((m) => (
                            <Choice key={m.MemberID} label={m.Level === 'own' ? t('booking.me', { name: `${m.Name} ${m.Surname}`.trim() }) : `${m.Name} ${m.Surname}`.trim()}
                                chosen={draft.forMemberID === Number(m.MemberID)} testID={`book-whom-${String(m.MemberID)}`}
                                onPress={() => answered('whom', { forMemberID: Number(m.MemberID), forName: `${m.Name} ${m.Surname}`.trim(), players: draft.players.filter((p) => p.kind !== 'member' || p.MemberID !== Number(m.MemberID)) })} />
                        ))}
                        {staff ? <Choice label={t('booking.otherMember')} line={t('booking.otherMemberLine')} onPress={() => open('findWhom')} testID="book-whom-find" /> : null}
                        {staff ? <Choice label={t('booking.notMember')} line={t('booking.notMemberLine')} onPress={() => { setTyped(draft.forMemberID ? '' : draft.forName); setLevels((x) => [...x, 'typeWhom']); }} testID="book-whom-type" /> : null}
                    </Page>
                );
            case 'findWhom':
            case 'findPlayer':
                return (
                    <Page header={header(t('booking.title'))} testID="book-find-page">
                        {question(l === 'findWhom' ? t('booking.findWhom') : t('booking.findPlayer'))}
                        {input(typed, setTyped, t('booking.findLabel'), 'book-find', t('booking.findPlaceholder'))}
                        {typed.trim().length >= 2 && found.length === 0 && !findError ? <Text style={styles.line}>{t('booking.nobodyFound')}</Text> : null}
                        {errorLine(findError, 'book-find-error')}
                        {found.map((m) => (
                            <Row key={m.MemberID} title={`${m.Name} ${m.Surname}`.trim()} testID={`book-found-${String(m.MemberID)}`}
                                onPress={() => {
                                    const name = `${m.Name} ${m.Surname}`.trim();
                                    if (l === 'findWhom') {
                                        setLevels((x) => x.slice(0, -1));
                                        answered('whom', { forMemberID: Number(m.MemberID), forName: name });
                                    } else {
                                        setDraft((x) => ({ ...x, players: withPlayer(x.players, { kind: 'member', MemberID: Number(m.MemberID), Name: name }, x.forMemberID) }));
                                        setLevels((x) => x.slice(0, x.lastIndexOf('players') + 1));
                                    }
                                }} />
                        ))}
                    </Page>
                );
            case 'typeWhom':
                return (
                    <Page header={header(t('booking.title'))} testID="book-type-page"
                        bottom={<BottomButton label={t('booking.next')} disabled={typed.trim().length < 2} reason={typed.trim().length < 2 ? t('booking.reasonWhom') : null}
                            onPress={() => { setLevels((x) => x.slice(0, -1)); answered('whom', { forMemberID: 0, forName: typed.trim() }); }} testID="book-type-next" />}>
                        {question(t('booking.typeWhom'))}
                        {input(typed, setTyped, t('booking.typeWhom'), 'book-type', t('booking.typePlaceholder'))}
                    </Page>
                );
            case 'day': {
                const free = day ? dayFree(day) : [];
                const a = dayAnswer(free, t);
                const max = day && Number(day.my.Staff) !== 1 ? day.my.LastDay : null;
                return (
                    <Page header={header(t('booking.title'))} testID="book-day-page" refreshing={false} onRefresh={() => void loadDay(draft.clubID, draft.day)}>
                        <ReadOnlyNote feature="booking" clubID={draft.clubID} />
                        {question(t('booking.whenQuestion'))}
                        <DateStep byDay value={draft.day || today} onChange={(v) => { if (v) set({ day: v, placeID: 0, start: '', length: 0 }); }} min={today} max={max} today={today}
                            testID="book-day-step" />
                        {dayLoading && !day ? <ActivityIndicator style={styles.loading} /> : null}
                        {dayError ? <Row title={dayError} line={t('schedule.retry')} wrap onPress={() => void loadDay(draft.clubID, draft.day)} testID="book-day-error" /> : null}
                        {day ? <PageAnswer tone={{ kind: a.tone, word: a.word }} line={`${clubName} · ${dayWords(day.my.Day)}`} testID="book-day-answer" /> : null}
                        {stopped ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} testID="book-stopped">{stopped}</Text> : null}
                        {free.map(({ court: c, starts }) => (
                            <View key={c.PlaceID} style={[styles.group, { gap: sizes.gap }]} testID={`book-court-${String(c.PlaceID)}`}>
                                <Text style={styles.heading} accessibilityRole="header">{c.Name}</Text>
                                <Text style={styles.line}>{courtLine(c, t)}</Text>
                                {starts.length === 0 ? <Text style={styles.line}>{t('booking.courtFull')}</Text> : starts.map((s) => (
                                    <Row key={s.start} title={clockOf(s.start)} line={t('booking.upTo', { time: clockOf(s.longestEnd, true) })}
                                        chosen={draft.placeID === s.PlaceID && draft.start === s.start} testID={`book-start-${String(s.PlaceID)}-${clockOf(s.start).replace(':', '')}`}
                                        onPress={() => {
                                            const fits = lengthsAt(day as CourtDayAnswer, c, s.start);
                                            const length = fits.includes(draft.length) ? draft.length : (fits[0] ?? 0);
                                            answered('day', { placeID: s.PlaceID, start: s.start, length }, { lengths: fits.length });
                                        }} />
                                ))}
                            </View>
                        ))}
                        {day && day.courts.length === 0 ? <Text style={styles.line}>{t('booking.noCourts')}</Text> : null}
                        <WhatIsRow name="booking.title" texts={[...BOOK_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="book-what-is" />
                    </Page>
                );
            }
            case 'length':
                return (
                    <Page header={header(t('booking.title'))} testID="book-length-page">
                        {question(t('booking.lengthQuestion'))}
                        {lengths.map((n) => (
                            <Choice key={n} label={lengthWords(n, t)} line={draft.start ? timeRange(draft.start, addMinutes(draft.start, n)) : null}
                                chosen={draft.length === n} onPress={() => answered('length', { length: n })} testID={`book-length-${String(n)}`} />
                        ))}
                    </Page>
                );
            case 'players':
                return (
                    <Page header={header(t('booking.title'))} testID="book-players-page"
                        bottom={<BottomButton label={fromSummary ? t('booking.done') : t('booking.next')} onPress={() => answered('players')} testID="book-players-next" />}>
                        {question(t('booking.playersQuestion'))}
                        <Text style={styles.line}>{t('booking.playersLine', { n: MAX_PLAYERS })}</Text>
                        {draft.players.map((p, i) => (
                            <Row key={`${p.kind}-${p.kind === 'member' ? String(p.MemberID) : p.Name}`} title={p.kind === 'guest' ? t('booking.guestName', { name: p.Name }) : p.Name}
                                value={t('booking.remove')} onPress={() => set({ players: draft.players.filter((_, j) => j !== i) })} testID={`book-player-${String(i)}`} />
                        ))}
                        {draft.players.length < MAX_PLAYERS ? (
                            <Row title={t('booking.addPlayer')} icon="＋" onPress={() => (membersPickable(day) ? open('addPlayer') : open('guest'))} testID="book-player-add" />
                        ) : null}
                    </Page>
                );
            case 'addPlayer':
                return (
                    <Page header={header(t('booking.title'))} testID="book-add-player-page">
                        {question(t('booking.addPlayer'))}
                        <Choice label={t('booking.playerMember')} onPress={() => open('findPlayer')} testID="book-add-member" />
                        <Choice label={t('booking.playerGuest')} onPress={() => open('guest')} testID="book-add-guest" />
                    </Page>
                );
            case 'guest':
                return (
                    <Page header={header(t('booking.title'))} testID="book-guest-page"
                        bottom={<BottomButton label={t('booking.add')} disabled={!guestNameOk(typed)} reason={guestNameOk(typed) ? null : t('booking.guestReason')}
                            onPress={() => { set({ players: withPlayer(draft.players, { kind: 'guest', Name: typed }, draft.forMemberID) }); setLevels((x) => x.slice(0, x.lastIndexOf('players') + 1)); }}
                            testID="book-guest-add" />}>
                        {question(t('booking.guestQuestion'))}
                        {input(typed, setTyped, t('booking.guestQuestion'), 'book-guest', t('booking.guestPlaceholder'))}
                        <Text style={styles.line}>{t('booking.guestLine')}</Text>
                    </Page>
                );
            case 'summary': {
                const why = bookReason(draft);
                const reasonText = why ? t(why) : stopped;
                const price = draftPrice(day, draft);
                const pr = price ? priceRow(price, day?.my.Billing, day?.my.DueDays, t, lang) : null;
                const pieces = price && price.lines.length > 1 ? price.lines.map((l) => priceLineWords(l, t, lang)).join('; ') : null;
                const rows = summaryRows(draft, { club: clubName, whom: draft.forName || '—', day: draft.day ? dayWords(draft.day) : '—', court: court?.Name ?? '—' }, t)
                    .filter((r) => steps.includes(r.step) || r.step === 'day');
                return (
                    <Page header={header(t('booking.title'))} testID="book-summary-page"
                        bottom={<BottomButton label={busy ? t('booking.booking') : t('booking.book')} busy={busy} disabled={!!reasonText} reason={reasonText}
                            onPress={() => { void book(); }} testID="book-send" />}>
                        <PageAnswer value={draft.start ? timeRange(draft.start, addMinutes(draft.start, draft.length)) : '—'}
                            line={[court?.Name, draft.day ? dayWords(draft.day) : null].filter(Boolean).join(' · ')} testID="book-summary-answer" />
                        {rows.map((r, i) => (
                            <Row key={`${r.step}-${String(i)}`} title={r.title} value={r.value} valueWrap onPress={() => openFromSummary(r.step)} testID={`book-sum-${r.step}-${String(i)}`} />
                        ))}
                        {pr ? (
                            <Facts items={[[pr.title, pr.value, null, 'book-price'], [t('booking.pricePays'), pr.line, null, 'book-price-line'],
                                ...(pieces ? [[t('booking.pricePieces'), pieces] as const] : [])]} testID="book-price-facts" />
                        ) : null}
                        {errorLine(error, 'book-error')}
                        {day ? <Text style={styles.line}>{t('booking.cancelRule', { n: day.my.CancelHours })}</Text> : null}
                        {day && pr && Number(day.my.FiscalNotice ?? 0) === 1 ? <Text style={styles.line} testID="book-fiscal">{t('treasury.fiscalNotice')}</Text> : null}
                    </Page>
                );
            }
            case 'done':
                return (
                    <Page header={<ScreenHeader title={t('booking.title')} back={{ label: t('common.back'), onPress: onClose }} />} testID="book-done-page"
                        bottom={<BottomButton label={t('booking.see')} onPress={() => { onClose(); onOpenBooking(doneID); }} testID="book-done-open"
                            beside={{ label: t('whatIs.done'), look: 'secondary', onPress: onClose, testID: 'book-done-close' }} />}>
                        <PageAnswer tone={{ kind: 'good', word: t('booking.bookedWord') }}
                            line={`${court?.Name ?? ''} · ${draft.day ? dayWords(draft.day) : ''} · ${timeRange(draft.start, addMinutes(draft.start, draft.length))}`} testID="book-done" />
                        <Text style={styles.line}>{t('booking.doneLine')}</Text>
                        {challengeID && !linkError ? <Text style={styles.line} testID="book-done-challenge">{t('ladder.bookedForChallenge')}</Text> : null}
                        {errorLine(linkError, 'book-done-link-error')}
                        {doneBill ? (
                            <Text style={styles.line} testID="book-done-price">
                                {!doneBill.charged ? t('booking.donePriceAtClub', { amount: formatEur(doneBill.price, lang) })
                                    : day?.my.Billing === 'monthly' ? t('booking.donePriceMonthly', { amount: formatEur(doneBill.price, lang) })
                                        : t('booking.donePriceBooking', { amount: formatEur(doneBill.price, lang) })}
                            </Text>
                        ) : null}
                    </Page>
                );
            default:
                return null;
        }
    };

    if (levels.length === 0) {
        return (
            <View style={styles.container} testID="book-screen">
                <Page header={<ScreenHeader title={t('booking.title')} back={{ label: t('common.back'), onPress: onClose }} />}>
                    {!options && !optionsError ? <ActivityIndicator style={styles.loading} /> : null}
                    {optionsError ? <Row title={optionsError} line={t('schedule.retry')} wrap onPress={() => void loadOptions()} testID="book-load-error" /> : null}
                    {options && clubs.length === 0 ? <Text style={styles.line} testID="book-no-club">{t('booking.noClub')}</Text> : null}
                </Page>
            </View>
        );
    }
    // Each page over the one before it, nested: the swipe, Android's back, Esc and VoiceOver's Z go back one at a time.
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="book-screen">
            <SwipeBackWrapper parent={null} onBack={onClose}>
                {options && clubs.length === 0 ? null : nest(0)}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 70: on the one-hand blocks; the fonts at Srednja (useThemedStyles scales them), every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    loading: { marginTop: spacing.xl },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
