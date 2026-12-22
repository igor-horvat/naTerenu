import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Linking } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@library/providers';
import { isUnreadAnnouncement, type AnnouncementRow } from '@library/services/clubAnnouncementsService';
import { isOpenForMe, type PollRow } from '@library/services/glasService';
import type { MyEventRow } from '@library/services/eventsService';
import { forPick, type HomeWarning } from '@library/services/homeService';
import { AppHeaderNav } from '../../components/AppHeaderNav';
import { AppFooterNav } from '../../components/AppFooterNav';
import type { HeaderNavAction } from '../../components/AppHeaderNav';
import type { ScreenNavigationProps, TabName } from '../../navigation/types';
import { useConsentsService, type LegalDoc } from '../../services/consentsService';
import { useAnnouncementsService } from '../../services/announcementsService';
import { useAnnouncementStore, visibleAnnouncement } from '../../stores/useAnnouncementStore';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useClubs } from '../../hooks/useClubs';
import { usePersons } from '../../hooks/usePersons';
import { useMemberships } from '../../hooks/useMemberships';
import { useMembershipsStore } from '../../stores/useMembershipsStore';
import { ClubInvitePage } from '../../components/ClubInvites';
import { money } from '../../utils/fees';
import { useClubsStore, klubClubs, activeClubOf } from '../../stores/useClubsStore';
import { usePersonsStore } from '../../stores/usePersonsStore';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import configEnv from '../../environment/configEnv';
import { makeStyles } from './styles';
import { useSchedule } from '../../hooks/useSchedule';
import { EVENT_KIND_ICON, dayTitle, instantText, personColor } from '../../utils/events';
import { useUpdateView, UpdatePage, UpdateTile } from './UpdateAvailableCard';
import { sortAnnouncements } from '../../components/AnnouncementRows';
import { sortPolls } from '../../components/PollRows';
import { useClubAnnouncementsStore } from '../../stores/useClubAnnouncementsStore';
import { useHomeStore } from '../../stores/useHomeStore';
import { useHome } from '../../hooks/useHome';
import { useSizes } from '../../hooks/useSizes';
import { Page } from '../../components/Page';
import { Tile, type TilePerson } from '../../components/Tile';
import { Row } from '../../components/Row';
import { Segment } from '../../components/Segment';
import { MoreGroup } from '../../components/MoreGroup';
import { WhatIsRow } from '../../components/WhatIsRow';
import { BottomButton } from '../../components/BottomButton';
import { RsvpButtons, RsvpReasonPage, type RsvpReasonAsk } from '../../components/RsvpButtons';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { annWhen } from '../../utils/announcements';
import { MEDICAL_STATUS_KEY, medicalLine } from '../../utils/medical';
import { dateLocale } from '../../utils/dateLocale';
import { clubInviteTile } from '../../utils/clubsView';
import { matchTileContext, matchTileValue } from '../../utils/tournamentView';
import type { Toned, ToneKind } from '../../utils/tone';
import {
    MAX_ANNOUNCEMENTS, MAX_POLLS, OCCURRENCE_STATE_KEY, clockOf, dayWord, homeTiles, nextOccurrences, occurrenceState, personPickView,
    pickNoteKey, tileKey, warningsView, type HomeTile,
} from '../../utils/homeTiles';

/** Početna's own pages (docs/LAYOUT-ONE-HAND.md §6 question 29): inner levels, since they live on Početna's data. */
type HomePage =
    | { kind: 'terms' }
    | { kind: 'announcement' }
    | { kind: 'update' }
    | { kind: 'clubInvite'; inviteID: number }
    | { kind: 'warnings' }
    | { kind: 'clubs' }
    // Task 49: Zašto ne dolazi? (Ne dolazim under an occurrence tile, when the event asks a reason).
    | { kind: 'reason'; ask: RsvpReasonAsk };

/** What a tile says and does, drawn as a Tile or (when it did not fit, R1) as a row under Više. */
interface TileParts {
    key: string;
    label: string;
    value?: string | null;
    tone?: Toned | null;
    context?: string | null;
    person?: TilePerson | null;
    onPress: () => void;
    busy?: boolean;
    disabled?: boolean;
    testID: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Početna, "Moje" mode's first tab (PLAN §2.3; task 48 rebuilt it for one hand, docs/LAYOUT-ONE-HAND.md §2 "Početna"). The
 * parent's question "is training on today, and is my child signed up?" is its first everyday tile, with Dolazim · Ne dolazim
 * right under it. Top to bottom:
 *
 *   - the greeting ("Dobrodošli, Ana"); **Za koga** (the row of people, real: "Svi · Luka · Ja" from the children I am tied
 *     to as a guardian or a helper, and my own person): a Segment with exactly three choices, else a row opening Za koga?
 *     (screens/PersonPickScreen); none without children. The pick is stores/usePersonsStore `selected`, shared with Raspored;
 *     its note ("Prikazano: Luka.", the helper's note) under it;
 *   - THE TILES (utils/homeTiles.ts decides which and in which order, at most five): the notices while needed -- Uvjeti
 *     (documents to accept), Obavijest (our announcement), Nova verzija (phones), Poziv kluba (one per club invitation, task
 *     10), Čeka vas poziv (an adult's invitation to a child -> Moja djeca) --, each opening its page (an inner level); then THE
 *     NEXT OCCURRENCE (task 16; at most two tiles with the person's name in words, Dolazim · Ne dolazim under each while the
 *     API lets me answer; a third a row; Cijeli raspored), ZA PLATITI per member (task 12), TREBA VAS (tasks 20 and 25: a
 *     medical certificate running out, ran out or missing, consents nobody answered: own / full guardian only), KLUB (a club
 *     role: "Klub" mode in the server's active club), IMAM KOD (the pick has no club);
 *   - the rows: the clubs' unopened announcements for the pick (task 19; AN IMPORTANT ONE ON TOP UNTIL OPENED, PLAN §4.10; at
 *     most four; Sve obavijesti), the open polls (task 24; the advisory notice; at most three; Sve ankete);
 *   - Više: what did not fit, Klubovi i članstva (the pick's memberships, task 10), Sve o djetetu (a picked child's page, task
 *     25), Moja djeca (no child yet); Što je ovo? (the pick's note, the no-child text, the helper's note).
 *
 * THE DATA IS AS BEFORE: the events, fees, announcements, polls and warnings come from ONE CALL, GET /home/mine
 * (stores/useHomeStore, hooks/useHome): the API reads each part through its own proc and access check and tags every row with
 * `PersonIDs`; the pick is `forPick`. So A HELPER'S HOME is what the API gave a helper: the child's events (with the RSVP
 * buttons) and the announcements of its groups -- no fees (unless the named payer), no polls, no medical data, no consents.
 * No new API call; no medical read of its own (the warnings are the answer's rows). "Moje" mode never has an active club: it
 * is all my people in all clubs.
 */
export default function HomeScreen({
    activeTab, onTabPress, onOpenAlerts, onOpenHelp, onOpenWhatIs, onOpenClubs, onOpenMode, onOpenChildren, onOpenMembership,
    onOpenClaim, onOpenConsents, onOpenFees, onOpenEvent, onOpenAnnouncement, onOpenPoll, onOpenPersonPick, onOpenBooking, onOpenTournamentMatch,
}: ScreenNavigationProps) {
    const { t, i18n } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const { getConsents, acceptConsent } = useConsentsService();
    // Documents published since this account last accepted them.
    const [owedDocs, setOwedDocs] = useState<LegalDoc[]>([]);
    const [accepting, setAccepting] = useState(false);
    const [acceptFailed, setAcceptFailed] = useState(false);
    const { user } = useAuth();
    const { loadMine, enterKlub } = useClubs();
    const { loadPersons } = usePersons();
    const { loadMemberships } = useMemberships();
    const { loadSchedule } = useSchedule();
    const { loadHome } = useHome();
    const home = useHomeStore((s) => s.home);
    const memberships = useMembershipsStore((s) => s.memberships);
    const me = usePersonsStore((s) => s.me);
    const clubs = useClubsStore((s) => s.clubs);
    const activeClub = useClubsStore((s) => activeClubOf(s));
    const children = usePersonsStore((s) => s.children);
    const received = usePersonsStore((s) => s.received);
    const clubInvites = usePersonsStore((s) => s.clubInvites);
    const selected = usePersonsStore((s) => s.selected);
    const setAnnSegment = useClubAnnouncementsStore((s) => s.setSegment);
    const isOffline = useOfflineModeStore((s) => s.isOffline);
    const updateView = useUpdateView();
    const [klubBusy, setKlubBusy] = useState(false);
    const [klubError, setKlubError] = useState<string | null>(null);
    const [page, setPage] = useState<HomePage | null>(null);
    const closePage = () => setPage(null);

    // The announcement written in the console: how a change is told to every build.
    const { getCurrent: getAnnouncement } = useAnnouncementsService();
    const announcement = useAnnouncementStore(visibleAnnouncement);
    const loadAnnouncement = useCallback(async () => {
        const res = await getAnnouncement();
        // A failed call (offline, an older API) keeps what was shown; only a real answer replaces it.
        if (res.success && res.data) useAnnouncementStore.getState().setCurrent(res.data.announcement ?? null);
        // getAnnouncement is a fresh closure each render; the call it makes never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void loadAnnouncement(); }, [loadAnnouncement]);
    const [refreshing, setRefreshing] = useState(false);

    // Which documents changed since this account accepted them. Asked of the API, never
    // decided here: an old build cannot know what is published now.
    useEffect(() => {
        void getConsents().then((res) => {
            if (res.success && res.data) setOwedDocs(res.data.outstanding);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Prihvaćam: each owed document accepted; a failure now says so (until task 48 it was silent).
    const acceptOwed = async () => {
        setAccepting(true);
        setAcceptFailed(false);
        let left = owedDocs;
        let failed = false;
        for (const doc of owedDocs) {
            const res = await acceptConsent(doc, i18n.language);
            if (res.success && res.data) left = res.data.outstanding;
            else failed = true;
        }
        setOwedDocs(left);
        setAccepting(false);
        if (failed || left.length > 0) setAcceptFailed(true);
        else closePage();
    };

    const refresh = useCallback(async () => {
        setRefreshing(true);
        await Promise.all([loadAnnouncement(), loadMine(), loadPersons(), loadMemberships(), loadSchedule(), loadHome()]);
        setRefreshing(false);
    }, [loadAnnouncement, loadMine, loadPersons, loadMemberships, loadSchedule, loadHome]);

    const goKlub = async () => {
        setKlubBusy(true);
        setKlubError(null);
        const r = await enterKlub(onOpenMode);
        setKlubBusy(false);
        if (r === 'pick') onOpenClubs();
        else if (r === 'none') setKlubError(t('klub.noRole'));
        else if (typeof r === 'object') setKlubError(r.error || t('klub.switchFailed'));
    };

    const headerActions: HeaderNavAction[] = [
        { key: 'help', label: t('menu.headerHelp'), icon: '❓' },
        { key: 'alerts', label: t('home.headerAlerts'), icon: '🔔' },
    ];

    const firstName = (user?.name ?? '').split(' ')[0];
    const mineKlub = klubClubs(clubs);
    // The club the switch names: the server's active one, else the only one, else none named.
    const named = activeClub ?? (mineKlub.length === 1 ? mineKlub[0] : null);

    const pickView = personPickView(children);
    const pickedChild = typeof selected === 'number' ? children.find((c) => c.PersonID === selected) ?? null : null;
    const asHelper = pickedChild?.Level === 'helper';
    const noteKey = pickNoteKey(selected);
    const note = `${t(noteKey, { name: pickedChild?.Name ?? '' })}${asHelper ? ` ${t('home.helperNote')}` : ''}`;
    const pickWord = selected === 'all' ? t('home.peopleAll') : selected === 'me' ? t('home.peopleMe') : pickedChild?.Name ?? t('home.peopleAll');

    // The pick's clubs: current memberships only (a former one is in "Moji klubovi").
    const current = memberships.filter((m) => m.HasLeft !== 1);
    const shown = selected === 'all' ? current
        : selected === 'me' ? current.filter((m) => m.Level === 'own' || (!!me && m.PersonID === me.PersonID))
            : current.filter((m) => m.PersonID === selected);
    // Task 25: the pick's rows of Početna's one answer (every row tagged by the API with the people it concerns).
    const myPID = me?.PersonID ?? null;
    const personOrder = [...(me ? [me.PersonID] : []), ...children.map((c) => c.PersonID)];
    // the pick's next occurrences (not over yet), three at most (task 16)
    const next = nextOccurrences(forPick(home?.events ?? [], selected, myPID), Date.now());
    // what is open (the API sent a row only where I may see the fees: never a child I only help with, unless I am the payer)
    const feeRows = forPick(home?.fees ?? [], selected, myPID);
    const annForPick = forPick(home?.announcements ?? [], selected, myPID);
    const pollsForPick = forPick(home?.polls ?? [], selected, myPID);
    const warnings = forPick(home?.warnings ?? [], selected, myPID);
    // task 70: the pick's court bookings today, still to end (the API's: an answer cached before task 70 has none)
    const todayBookings = forPick(home?.bookings ?? [], selected, myPID);
    // task 74: the pick's tournament matches today (Meč danas; the API's: an answer cached before task 74 has none)
    const todayMatches = forPick(home?.tournamentMatches ?? [], selected, myPID);
    const noClub = selected === 'all' ? t('home.noClubAll') : selected === 'me' ? t('home.noClubMe') : t('home.noClubChild', { name: pickedChild?.Name ?? '' });

    const view = homeTiles({
        consent: owedDocs.length > 0,
        announcement: !!announcement,
        update: !!updateView,
        clubInvites: clubInvites.map((i) => i.InviteID),
        childInvites: received.length,
        events: next.length,
        bookings: todayBookings.length,
        matches: todayMatches.length,
        fees: feeRows,
        warnings: warnings.length,
        klub: mineKlub.length > 0,
        noClub: shown.length === 0,
    });

    // ── the next occurrence's words ("DANAS · 17:00 · ⚽ Trening U11 · Luka: dolazi") ──────────────────────────────────
    const today = home?.today ?? '';
    const dayLabel = (day: string) => {
        const w = dayWord(day, today);
        if (w === 'today') return t('home.tile.today');
        if (w === 'tomorrow') return t('home.tile.tomorrow');
        const words = w === 'week' ? new Date(`${day}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'long' }) : dayTitle(day);
        // "Ponedjeljak 17:00 · …" at the start of a row (a tile's label is upper case anyway).
        return words.charAt(0).toLocaleUpperCase() + words.slice(1);
    };
    // The answer's deadline: the time alone on the occurrence's day, else the day and the time.
    const deadlineWords = (utc: string, day: string) => {
        const d = new Date(utc);
        if (Number.isNaN(d.getTime())) return '';
        const local = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        return local === day ? d.toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' }) : instantText(utc);
    };
    const occurrenceWords = (r: MyEventRow) => {
        const st = occurrenceState(r);
        const name = r.MemberName;
        const title = `${EVENT_KIND_ICON[r.Kind]} ${r.Title}`.trim();
        const state = st === 'cancelled' ? t('home.tile.cancelledLine', { name, reason: r.CancelReason || '—' })
            : st === 'open' ? t('home.tile.noAnswerBy', { name, when: deadlineWords(r.DeadlineUtc, r.OccurDate) })
                : t(OCCURRENCE_STATE_KEY[st], { name });
        const changed = st !== 'cancelled' && Number(r.Changed) === 1 ? ` · ${t('events.changed')}` : '';
        return { st, title, state, changed, clock: clockOf(r.StartLocal) };
    };
    const occurrenceID = (r: MyEventRow) => `event-${String(r.EventID)}-${r.OccurDate}-${String(r.MemberID)}`;

    const eventTile = (r: MyEventRow) => {
        const id = occurrenceID(r);
        const w = occurrenceWords(r);
        const cancelled = w.st === 'cancelled';
        return (
            <View key={id} testID={id}>
                <Tile
                    label={dayLabel(r.OccurDate)}
                    value={cancelled ? null : w.clock}
                    tone={cancelled ? { kind: 'alert', word: t('home.tile.cancelled') } : null}
                    context={cancelled ? `${w.clock} · ${w.title} · ${w.state}` : `${w.title} · ${w.state}${w.changed}`}
                    person={{ name: r.MemberName, color: personColor(r.PersonID, personOrder) }}
                    onPress={() => onOpenEvent(r.EventID, r.OccurDate)}
                    testID={`${id}-open`}
                />
                {!cancelled && Number(r.RsvpOn) === 1 ? (
                    <RsvpButtons eventID={r.EventID} date={r.OccurDate} memberID={r.MemberID} answer={r.Answer}
                        reasonNeeded={Number(r.RsvpReasonNeeded) === 1} canAnswer={Number(r.CanAnswer) === 1}
                        onDone={() => { void loadHome(); void loadSchedule(); }} onAskReason={(ask) => setPage({ kind: 'reason', ask })}
                        about={[r.MemberName, w.title, `${dayLabel(r.OccurDate)} ${w.clock}`].join(' · ')} testID={`${id}-rsvp`} />
                ) : null}
            </View>
        );
    };
    const eventRow = (r: MyEventRow) => {
        const id = occurrenceID(r);
        const w = occurrenceWords(r);
        return (
            <Row key={id} title={`${dayLabel(r.OccurDate)} ${w.clock} · ${w.title}`} line={`${w.state}${w.changed}`}
                value={w.st === 'cancelled' ? t('home.tile.cancelled') : null} valueTone={w.st === 'cancelled' ? 'bad' : null}
                onPress={() => onOpenEvent(r.EventID, r.OccurDate)} testID={`${id}-open`} />
        );
    };

    // ── Treba vas ──────────────────────────────────────────────────────────────────────────────────────────────────────
    // "Liječnička svjedodžba: nema svjedodžbe, uskoro istječe · Privole bez odgovora" (each state's word in lower case after the name).
    const warningsWords = warningsView(warnings);
    const lower = (w: string) => w.charAt(0).toLocaleLowerCase() + w.slice(1);
    const statusWord = (status: string) => t(MEDICAL_STATUS_KEY[status as keyof typeof MEDICAL_STATUS_KEY] ?? 'app:medical.status.missing');
    const warningPhrases = [
        ...(warningsWords.medical.length ? [t('home.tile.medical', { state: warningsWords.medical.map((st) => lower(statusWord(st))).join(', ') })] : []),
        ...(warningsWords.consent ? [t('home.tile.consentsMissing')] : []),
    ];
    const openWarning = (w: HomeWarning) => (w.Kind === 'medical' ? onOpenMembership(w.MemberID) : onOpenConsents(w.MemberID));
    const warningTestID = (w: HomeWarning) => (w.Kind === 'medical' ? `home-medical-${w.MemberID}` : `home-consents-${String(w.MemberID)}`);
    const medicalTone = (status: string): ToneKind => (status === 'expiring' ? 'warn' : status === 'valid' ? 'good' : 'bad');

    // ── each tile's words and what it does ───────────────────────────────────────────────────────────────────────────────
    const partsOf = (x: HomeTile): TileParts | null => {
        const key = tileKey(x);
        switch (x.kind) {
            case 'consent':
                return { key, label: t('home.tile.terms'), value: t('home.consentTitle'), context: t('home.tile.termsLine'), onPress: () => setPage({ kind: 'terms' }), testID: 'home-consent' };
            case 'announcement':
                return announcement ? {
                    key, label: t('home.tile.announcement'), value: announcement.Title, context: (announcement.Body ?? '').split('\n')[0] || null,
                    onPress: () => setPage({ kind: 'announcement' }), testID: 'home-platform-announcement',
                } : null;
            case 'update':
                return updateView ? {
                    key, label: t('home.tile.update'), value: updateView.tone ? null : updateView.latest, tone: updateView.tone,
                    context: updateView.deadlineText ?? t('appUpdate.title'), onPress: () => setPage({ kind: 'update' }), testID: 'home-update',
                } : null;
            case 'clubInvite': {
                const inv = clubInvites.find((i) => i.InviteID === x.inviteID);
                if (!inv) return null;
                // Task 60: the same words as Moji klubovi' and Moja djeca's tiles (utils/clubsView.ts).
                return { key, ...clubInviteTile(inv, t), onPress: () => setPage({ kind: 'clubInvite', inviteID: x.inviteID }), testID: `home-club-invite-${x.inviteID}` };
            }
            case 'childInvites':
                return { key, label: t('home.invitesTitle'), value: String(x.n), context: t('home.invitesBody', { n: x.n }), onPress: () => onOpenChildren(), testID: 'home-invites' };
            case 'event':
                return null;
            case 'booking': {
                const b = todayBookings[0];
                if (!b) return null;
                const more = todayBookings.length > 1 ? ` · ${t('home.tile.bookingMore', { n: todayBookings.length - 1 })}` : '';
                return {
                    key, label: t('home.tile.booking'), value: `${b.StartLocal.slice(11, 16)}–${b.EndLocal.slice(11, 16)}`,
                    context: `🎾 ${[b.Court, b.ForName, b.ClubName].filter(Boolean).join(' · ')}${more}`,
                    onPress: () => onOpenBooking(b.BookingID), testID: 'home-booking',
                };
            }
            case 'match': {
                const m = todayMatches[0];
                if (!m) return null;
                const more = todayMatches.length > 1 ? ` · ${t('home.tile.matchMore', { n: todayMatches.length - 1 })}` : '';
                return {
                    key, label: t('home.tile.match'), value: matchTileValue(m, t),
                    context: `🏆 ${matchTileContext(m)}${more}`,
                    onPress: () => onOpenTournamentMatch(m.MatchID), testID: 'home-tournament-match',
                };
            }
            case 'fees': {
                const f = feeRows.find((r) => r.MemberID === x.memberID);
                if (!f) return null;
                const owes = f.FeeState !== 'ok';
                const amount = money(f.OpenCents);
                return {
                    key, label: t('home.tile.fees'), value: amount,
                    tone: f.FeeState === 'bad' ? { kind: 'alert', word: amount } : f.FeeState === 'warn' ? { kind: 'notice', word: amount } : null,
                    context: [f.Name, f.ClubName, owes ? t('fees.overdueLine', { amount: money(f.OverdueCents) }) : null].filter(Boolean).join(' · '),
                    onPress: () => onOpenFees(f.MemberID), testID: `home-fees-${f.MemberID}`,
                };
            }
            case 'warnings': {
                const single = warnings.length === 1 ? warnings[0] : null;
                const bad = warnings.some((w) => w.Kind === 'medical' && w.Status !== 'expiring');
                const words = warningPhrases.join(' · ');
                return {
                    key, label: t('home.tile.warnings'), tone: { kind: bad ? 'alert' : 'notice', word: String(x.n) },
                    context: single ? `${single.Name}: ${words}` : words,
                    onPress: () => (single ? openWarning(single) : setPage({ kind: 'warnings' })),
                    testID: single ? warningTestID(single) : 'home-warnings',
                };
            }
            case 'klub':
                return {
                    key, label: t('klub.mojeNow'), value: named ? t('klub.switchTo', { club: named.ShortName }) : t('klub.switchToPick'),
                    context: isOffline ? t('klub.offline') : klubError ?? t('home.tile.klubLine'),
                    onPress: () => { void goKlub(); }, busy: klubBusy, disabled: isOffline, testID: 'home-klub-switch',
                };
            case 'claim':
                return { key, label: t('home.tile.claim'), value: t('home.haveCode'), context: noClub, onPress: onOpenClaim, testID: 'home-claim' };
        }
    };
    const asTile = (p: TileParts) => (
        <Tile key={p.key} label={p.label} value={p.value} tone={p.tone} context={p.context} person={p.person} onPress={p.onPress}
            busy={p.busy} disabled={p.disabled} testID={p.testID} />
    );
    const asRow = (p: TileParts) => (
        <Row key={p.key} title={p.label} value={p.tone?.word ?? p.value} valueTone={p.tone?.kind ?? null} line={p.context}
            onPress={p.onPress} disabled={p.disabled || p.busy} testID={p.testID} />
    );
    const drawTile = (x: HomeTile) => {
        if (x.kind === 'update' && updateView) return <UpdateTile key="update" view={updateView} onPress={() => setPage({ kind: 'update' })} />;
        const p = partsOf(x);
        return p ? asTile(p) : null;
    };
    const firstEvent = view.tiles.findIndex((x) => x.kind === 'event');
    const before = firstEvent < 0 ? view.tiles : view.tiles.slice(0, firstEvent);
    const after = firstEvent < 0 ? [] : view.tiles.slice(firstEvent).filter((x) => x.kind !== 'event');

    // ── the rows under the tiles ─────────────────────────────────────────────────────────────────────────────────────────
    const annRow = (a: AnnouncementRow) => {
        const important = a.IsImportant === 1;
        const marks = [a.CorrectedAt ? t('ann.correctedShort') : '', a.WithdrawnAt ? t('ann.withdrawnShort') : ''].filter(Boolean).join(' · ');
        const detail = [a.ClubName, a.AuthorName, annWhen(a.SentAt), marks].filter(Boolean).join(' · ');
        return (
            <Row key={a.AnnouncementID} icon={important ? '❗' : '📣'} title={`${a.Title}${a.Files > 0 ? ' 📎' : ''}`} strong={isUnreadAnnouncement(a)}
                line={a.WithdrawnAt ? detail : `${detail}${a.Excerpt ? `\n${a.Excerpt.replace(/\s+/g, ' ')}` : ''}`}
                value={important ? t('home.important') : t('home.new')} valueTone={important ? 'bad' : null}
                onPress={() => onOpenAnnouncement(a.AnnouncementID)} testID={`home-ann-${a.AnnouncementID}`} />
        );
    };
    const pollRow = (p: PollRow) => {
        const open = isOpenForMe(p);
        const state = p.IsClosed === 1 ? t('polls.closed') : p.AnsweredAt ? t('polls.answered') : t('polls.openUntil', { when: annWhen(p.ClosesAt) });
        return (
            <Row key={p.PollID} icon="🗳️" title={p.Question} strong={open}
                line={[open ? t('polls.toAnswer') : '', p.ClubName, p.AuthorName, state, t('polls.advisoryShort')].filter(Boolean).join(' · ')}
                value={open ? t('home.new') : null}
                onPress={() => onOpenPoll(p.PollID)} testID={`home-poll-${p.PollID}`} />
        );
    };

    const homeLevel = (
        <View style={styles.container}>
            <Page
                header={(
                    <AppHeaderNav
                        title={t('home.headerTitle')}
                        actions={headerActions}
                        onActionPress={(key) => {
                            if (key === 'alerts') onOpenAlerts?.();
                            if (key === 'help') onOpenHelp?.();
                        }}
                    />
                )}
                inTab
                refreshing={refreshing}
                onRefresh={() => void refresh()}
                testID="home-screen"
            >
                <Text style={styles.greeting} testID="home-greeting">
                    {firstName ? t('home.welcomeNamed', { name: firstName }) : t('home.welcome')}
                </Text>

                {/* Za koga (§6, 5): Svi · Luka · Ja as a Segment, more people a row -> Za koga?; none without a child. */}
                {pickView.kind === 'segment' ? (
                    <View style={[styles.group, { gap: sizes.gap }]}>
                        <View testID="home-people">
                            <Segment
                                options={[
                                    ['all', t('home.peopleAll')],
                                    [pickView.choices[1], children[0].Name],
                                    ['me', t('home.peopleMe')],
                                ]}
                                value={selected}
                                onChange={(v) => usePersonsStore.getState().setSelected(v)}
                                label={t('home.forWhom')}
                                testID="person-chip"
                            />
                        </View>
                        <Text style={styles.note} testID="home-for">{note}</Text>
                    </View>
                ) : pickView.kind === 'row' ? (
                    <View testID="home-for">
                        <Row title={t('home.forWhomTitle', { who: pickWord })} line={note} wrap value={t('home.forWhomCount', { n: pickView.choices.length - 1 })}
                            onPress={onOpenPersonPick} testID="home-people" />
                    </View>
                ) : null}

                {before.map(drawTile)}

                {/* Task 16: the pick's next occurrences, the first two as tiles with Dolazim · Ne dolazim, a third as a row. */}
                {next.length > 0 ? (
                    <View style={[styles.group, { gap: sizes.gap }]} testID="home-events">
                        {view.tiles.filter((x): x is Extract<HomeTile, { kind: 'event' }> => x.kind === 'event').map((x) => eventTile(next[x.index]))}
                        {view.eventRows.map((i) => (next[i] ? eventRow(next[i]) : null))}
                        <Row title={t('home.allEvents')} onPress={() => onTabPress('schedule')} testID="home-events-all" />
                    </View>
                ) : null}

                {after.map(drawTile)}

                {/* Task 19: the announcements not opened yet for the pick; an important one on top until opened. */}
                {annForPick.length > 0 ? (
                    <View style={[styles.group, { gap: sizes.gap }]} testID="home-announcements">
                        <Text style={styles.heading} accessibilityRole="header">{t('home.card.announcements')} ({annForPick.length})</Text>
                        {sortAnnouncements(annForPick).slice(0, MAX_ANNOUNCEMENTS).map(annRow)}
                        <Row title={t('home.allAnnouncements')} onPress={() => { setAnnSegment('announcements'); onTabPress('messages'); }} testID="home-announcements-all" />
                    </View>
                ) : null}

                {/* Task 24: the open polls for the pick (one answer per account: a poll through two children is one poll). */}
                {pollsForPick.length > 0 ? (
                    <View style={[styles.group, { gap: sizes.gap }]} testID="home-polls">
                        <Text style={styles.heading} accessibilityRole="header">{t('home.card.polls')} ({pollsForPick.length})</Text>
                        <Text style={styles.headingLine}>{t('polls.notice')}</Text>
                        {sortPolls(pollsForPick).slice(0, MAX_POLLS).map(pollRow)}
                        <Row title={t('home.allPolls')} onPress={() => { setAnnSegment('polls'); onTabPress('messages'); }} testID="home-polls-all" />
                    </View>
                ) : null}

                <MoreGroup>
                    {view.more.map((x) => {
                        const p = partsOf(x);
                        return p ? asRow(p) : null;
                    })}
                    {shown.length > 0 ? (
                        <Row title={t('home.clubsRow')} value={String(shown.length)}
                            line={shown.slice(0, 2).map((m) => (selected === 'all' ? `${m.Name} · ${m.ClubName}` : m.ClubName)).join(', ')}
                            onPress={() => setPage({ kind: 'clubs' })} testID="home-clubs" />
                    ) : null}
                    {pickedChild ? (
                        <Row title={t('home.childAll', { name: pickedChild.Name })} onPress={() => onOpenChildren(pickedChild.PersonID)} testID="home-child-page" />
                    ) : null}
                    {children.length === 0 ? (
                        <Row title={t('menu.children')} line={t('home.noChildren')} wrap onPress={() => onOpenChildren()} testID="home-open-children" />
                    ) : null}
                </MoreGroup>

                <WhatIsRow
                    name="nav.tabHome"
                    texts={[
                        { key: noteKey, vars: { name: pickedChild?.Name ?? '' } },
                        children.length === 0 ? 'home.noChildren' : null,
                        children.some((c) => c.Level === 'helper') ? 'home.helperNote' : null,
                    ]}
                    onOpenWhatIs={onOpenWhatIs}
                    onOpenHelp={onOpenHelp}
                    testID="home-what-is"
                />
            </Page>
            <AppFooterNav activeKey={activeTab} onTabPress={(key) => onTabPress(key as TabName)} />
        </View>
    );

    // ── Početna's pages (inner levels: the swipe, Android's back, Esc and VoiceOver's Z go back to Početna) ───────────────
    const pageHeader = (title: string) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: closePage }} />;
    const renderPage = (p: HomePage): React.ReactNode => {
        switch (p.kind) {
            case 'terms':
                return (
                    <Page
                        header={pageHeader(t('home.tile.terms'))}
                        bottom={<BottomButton label={t('home.consentAccept')} busy={accepting} disabled={owedDocs.length === 0} onPress={() => { void acceptOwed(); }} testID="home-consent-accept" />}
                    >
                        <Text style={styles.pageHeading} accessibilityRole="header">{t('home.consentTitle')}</Text>
                        <Text style={styles.pageText}>{t('home.consentBody')}</Text>
                        {owedDocs.map((doc) => (
                            <Row key={doc} external title={doc === 'terms' ? t('home.consentTerms') : t('home.consentPrivacy')}
                                onPress={() => { void Linking.openURL(`${configEnv().web.siteUrl}/${doc}`).catch(() => {}); }} testID={`home-consent-${doc}`} />
                        ))}
                        {acceptFailed ? <Text style={styles.pageError} accessibilityLiveRegion="polite">{t('home.consentFailed')}</Text> : null}
                    </Page>
                );
            case 'announcement':
                return (
                    <Page
                        header={pageHeader(t('home.tile.announcement'))}
                        bottom={announcement ? (
                            <BottomButton label={t('home.announcementDismiss')} look="secondary"
                                onPress={() => { useAnnouncementStore.getState().dismiss(announcement.AnnouncementID); closePage(); }} testID="home-announcement-dismiss" />
                        ) : null}
                    >
                        {announcement ? (
                            <>
                                <Text style={styles.pageHeading} accessibilityRole="header">{announcement.Title}</Text>
                                {announcement.Body ? <Text style={styles.pageText}>{announcement.Body}</Text> : null}
                            </>
                        ) : null}
                    </Page>
                );
            case 'update':
                return updateView ? <UpdatePage view={updateView} onClose={closePage} /> : <Page header={pageHeader(t('home.tile.update'))}>{null}</Page>;
            case 'clubInvite':
                // Task 60: the invitation's page (Ja sam, Je li to isto dijete?, Odbijte · Prihvatite; Odbijte asks on it).
                return <ClubInvitePage inviteID={p.inviteID} onBack={closePage} />;
            case 'warnings':
                return (
                    <Page header={pageHeader(t('home.tile.warnings'))}>
                        {warnings.map((w) => (w.Kind === 'medical' ? (
                            <Row key={`m-${w.MemberID}`} title={selected === 'all' ? `${w.Name} · ${w.ClubName}` : w.ClubName}
                                line={`${t('medical.title')}: ${medicalLine(t, w)}`} wrap value={t(MEDICAL_STATUS_KEY[w.Status])} valueTone={medicalTone(w.Status)} valueWrap
                                onPress={() => openWarning(w)} testID={warningTestID(w)} />
                        ) : (
                            <Row key={`c-${w.MemberID}`} title={t('home.consentsTitle', { name: w.Name })} line={t('home.consentsBody', { club: w.ClubName, n: w.Count })} wrap
                                value={t('home.tile.consentsMissing')} valueTone="warn" valueWrap onPress={() => openWarning(w)} testID={warningTestID(w)} />
                        )))}
                    </Page>
                );
            case 'reason':
                return <RsvpReasonPage ask={p.ask} onBack={closePage} />;
            case 'clubs':
                return (
                    <Page header={pageHeader(t('home.clubsTitle'))}>
                        {shown.map((m) => (
                            <Row key={m.MemberID} title={selected === 'all' ? `${m.Name} · ${m.ClubName}` : m.ClubName} line={m.Groups || t('memberships.noGroup')}
                                onPress={() => onOpenMembership(m.MemberID)} testID={`home-membership-${m.MemberID}`} />
                        ))}
                        {shown.length === 0 ? <Text style={styles.pageText} testID="home-no-club">{noClub}</Text> : null}
                    </Page>
                );
        }
    };

    return (
        <SwipeBackWrapper parent={homeLevel} onBack={closePage}>
            {page ? <View style={styles.container} onAccessibilityEscape={closePage}>{renderPage(page)}</View> : null}
        </SwipeBackWrapper>
    );
}
