import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRealtime } from '@library/providers';
import { useMembersService, bornLabel, type GroupRow, type MemberRow } from '@library/services/membersService';
import { isoDay, useEventsService, type EventKind, type RsvpAnswer } from '@library/services/eventsService';
import { useCoachesService, type CoachWarning } from '@library/services/backgroundService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { GroupChatRows, useGroupChats } from '../../components/ChatLinks';
import { Facts } from '../../components/Facts';
import { KlubBar } from '../../components/KlubBar';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { RosterStatusIcons } from '../../components/RosterStatusIcons';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { Tile } from '../../components/Tile';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useMedicalIcons } from '../../hooks/useMedicalIcons';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useClubsStore, activeClubOf } from '../../stores/useClubsStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import { EVENT_KIND_ICON, dayTitle } from '../../utils/events';
import { clockOf, dayWord } from '../../utils/homeTiles';
import { ageOf, birthYear, fullName } from '../../utils/members';
import {
    attentionLine, feesStatus, listState, medicalStatus, memberAttention, memberRowSaid, parentsSwitchStep, rsvpStatus, warningsRowShown,
    type MemberDots,
} from '../../utils/rosterView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

/**
 * A group's roster (/klub/grupe/<id>; task 08, PLAN §2.2): the members now in the group (GET /clubs/:id/members?GroupID=), each
 * with the year of birth and the age when the API sent a birth date (a coach and the office get it; the treasurer does not), and
 * the three status icons: FEES (task 12: green paid, orange owes, red owes long -- one icon, never an amount); RSVP (task 16: the
 * group's next event with RSVP on -- green coming, red not, orange no answer, grey not on its list or no such event in 14 days);
 * MEDICAL (task 20: green valid, orange runs out within 30 days or a new member's grace month, red expired or missing; grey for
 * a role that does not see it -- READ ONCE WHEN THE ROSTER OPENS AND ON A PULL TO REFRESH, never on a socket event: each read is
 * a look the API logs). A tap opens the member's page. The group's own line comes from the groups call (the address only has
 * its id).
 *
 * **Task 52 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Grupe, the roster, the member, Članovi", §6 question 18; A.10
 * items 106-114; its rules in utils/rosterView.ts): the answer (the group, its facts); **Sljedeći termin** a tile -> Termin (it
 * was a line); **Razgovor grupe** and **Razgovor roditelja** rows (components/ChatLinks); the board's **Upozorenja registra
 * trenera** a row -> its page (an inner level; the lines as before, the API's `my.CanSee`); each member a `Row` -- the name,
 * the birth line, and under them the three dots WITH THE LINE THAT SAYS IN WORDS WHAT NEEDS ATTENTION ("🩺 istekla · 💶
 * duguje", "sve u redu"; VoiceOver reads each dot with its own words); **Više**: the parents' chat as a switch row -- turning it
 * off ASKS ON THE PAGE (an inner level, `Ask`) --, "Članova u grupi"; **Što je ovo?** the legend. The reads are the same as
 * before: the roster, the groups, the next event's answers and the warnings on opening, on a pull and on `club:changed`; the
 * medical icons ONCE PER OPENING AND ON A PULL, NEVER ON `club:changed`.
 */
interface RosterScreenProps {
    groupID: number;
    onClose: () => void;
    onOpenMember: (memberID: number) => void;
    /** The group's chats: Poruke with that conversation open. */
    onOpenConversation: (conversationID: number) => void;
    /** Sljedeći termin: that occurrence's Termin. */
    onOpenEvent: (eventID: number, date?: string) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    /** A help article from Što je ovo? (AppContent's `onOpenHelp`). */
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The roster's own pages (inner levels): the coach register's warnings, the question before the parents' chat closes. */
type RosterPage = 'warnings' | 'parentsAsk';

interface NextEvent { EventID: number; OccurDate: string; Title: string; Kind: EventKind; StartLocal: string }

const capital = (w: string) => w.charAt(0).toLocaleUpperCase() + w.slice(1);

export default function RosterScreen({ groupID, onClose, onOpenMember, onOpenConversation, onOpenEvent, onOpenWhatIs, onOpenHelp }: RosterScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const api = useMembersService();
    const realtime = useRealtime();
    const clubID = useClubsStore((s) => activeClubOf(s)?.ClubID ?? null);
    const [group, setGroup] = useState<GroupRow | null>(null);
    const [members, setMembers] = useState<MemberRow[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const events = useEventsService();
    const [rsvp, setRsvp] = useState<{ next: NextEvent; answers: Map<number, RsvpAnswer | null> } | null>(null);
    // Task 20: read ONCE per opening (and on a pull below): each read is a logged look.
    const medical = useMedicalIcons({ groupID });
    // Task 21: the coach register's warnings of this group, for the board (the API answers CanSee 0 to everybody else)
    const coachesSvc = useCoachesService();
    const [warnings, setWarnings] = useState<CoachWarning[]>([]);
    const [canSeeWarnings, setCanSeeWarnings] = useState(0);
    // Task 18: the group's conversations and the parents' switch.
    const chats = useGroupChats(clubID, groupID);
    const [page, setPage] = useState<RosterPage | null>(null);
    const closePage = () => setPage(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        void events.groupNext(groupID).then((r) => {
            setRsvp(r.success && r.data?.next ? { next: r.data.next, answers: new Map(r.data.replies.map((x) => [x.MemberID, x.Answer])) } : null);
        });
        void coachesSvc.groupWarnings(groupID).then((r) => {
            const sees = r.success && r.data ? Number(r.data.my.CanSee) : 0;
            setCanSeeWarnings(sees);
            setWarnings(r.success && r.data && sees === 1 ? r.data.warnings : []);
        });
        const [g, m] = await Promise.all([api.groups(clubID), api.list(clubID, { GroupID: groupID })]);
        if (g.success && g.data) setGroup(g.data.groups.find((x) => x.GroupID === groupID) ?? null);
        if (m.success && m.data) { setMembers(m.data.members ?? []); setError(null); }
        else setError(m.error ?? t('roster.loadFailed'));
        // api is a fresh object every render; the calls never change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, groupID, t]);

    useEffect(() => { void load(); }, [load]);
    // The roster, the next event and the warnings read again; never the medical icons (a logged look).
    useEffect(() => realtime.on('club:changed', (p) => {
        if (Number((p as { ClubID?: number } | null)?.ClubID) === clubID) void load();
    }), [realtime, clubID, load]);
    // A pull: the roster and the medical icons' one re-read (a logged look, as before).
    const refresh = () => { setRefreshing(true); void Promise.all([load(), medical.reload()]).finally(() => setRefreshing(false)); };
    const retry = () => { setError(null); void load(); };

    const born = group ? bornLabel(group.BornFrom, group.BornTo) : '';
    const facts = group ? [group.Sport, born ? t('groups.born', { years: born }) : '', group.PlaceName].filter(Boolean).join(' · ') : '';
    const state = listState(members, error);

    const today = isoDay(new Date());
    const dayLabel = (day: string) => {
        const w = dayWord(day, today);
        if (w === 'today') return t('home.tile.today');
        if (w === 'tomorrow') return t('home.tile.tomorrow');
        return capital(w === 'week' ? new Date(`${day}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'long' }) : dayTitle(day));
    };
    const birthLine = (m: MemberRow): string => {
        const year = birthYear(m.BirthDate);
        const age = ageOf(m.BirthDate);
        return [year !== null ? t('roster.bornYear', { year }) : '', age !== null ? t('roster.age', { n: age }) : ''].filter(Boolean).join(' · ');
    };
    const title = group?.Name ?? t('roster.title');

    // Turning the parents' chat on goes at once; turning it off asks on the page first.
    const switchParents = (want: boolean) => {
        if (parentsSwitchStep(want) === 'ask') setPage('parentsAsk');
        else void chats.setParents(true);
    };
    const closeParents = async () => { if (await chats.setParents(false)) closePage(); };

    // ── The roster ───────────────────────────────────────────────────────────────────────────────────────────────────────
    const rosterLevel = (
        <View style={styles.container} testID="roster-screen">
            <Page
                header={(
                    <>
                        <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onClose }} />
                        <KlubBar />
                    </>
                )}
                refreshing={refreshing}
                onRefresh={refresh}
            >
                {group ? <PageAnswer value={group.Name} line={facts || null} testID="roster-group" /> : null}

                {rsvp ? (
                    <Tile label={t('klubToday.nextTile')} value={`${dayLabel(rsvp.next.StartLocal.slice(0, 10))} ${clockOf(rsvp.next.StartLocal)}`}
                        context={`${EVENT_KIND_ICON[rsvp.next.Kind] ?? ''} ${rsvp.next.Title}`.trim()}
                        onPress={() => onOpenEvent(rsvp.next.EventID, rsvp.next.OccurDate)} testID="roster-next-event" />
                ) : null}

                {group && clubID ? <GroupChatRows group={chats.group} parents={chats.parents} onOpenConversation={onOpenConversation} /> : null}

                {/* Task 21: the coach register's warnings (the board only, the API's CanSee); they block nothing. */}
                {warningsRowShown(canSeeWarnings, warnings.length) ? (
                    <Row icon="⚠️" title={t('roster.coachWarningsRow', { n: warnings.length })} onPress={() => setPage('warnings')} testID="roster-coach-warnings" />
                ) : null}

                {state === 'loading' ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={retry} testID="roster-error" /> : null}
                {state === 'empty' ? <Text style={styles.empty} testID="roster-empty">{t('roster.empty')}</Text> : null}

                {members && members.length > 0 ? (
                    <View style={[styles.group, { gap: sizes.gap }]} testID="roster-members">
                        {members.map((m) => {
                            const dots: MemberDots = { rsvp: rsvpStatus(rsvp?.answers, m.MemberID), medical: medical.icons?.get(m.MemberID), fees: feesStatus(m) };
                            const attention = memberAttention(dots);
                            const words = attentionLine(t, attention);
                            const line = birthLine(m);
                            return (
                                <Row key={m.MemberID} title={fullName(m)} line={line || null} wrap
                                    accessibilityLabel={memberRowSaid(t, fullName(m), [line, words].filter(Boolean).join(' · '), dots)}
                                    onPress={() => onOpenMember(m.MemberID)} testID={`roster-row-${m.MemberID}`}>
                                    {/* The three dots (a picture) and, beside them, what needs attention in words, in its tone. */}
                                    <View style={styles.dotsLine}>
                                        <RosterStatusIcons rsvp={dots.rsvp} medical={medicalStatus(dots.medical?.Icon)} fees={dots.fees} testID={`roster-icons-${m.MemberID}`} />
                                        {/* Each part in its own tone with its word (orange "bez odgovora", red "istekla"); all fine in green. */}
                                        {words && attention ? (
                                            <Text style={styles.words} testID={`roster-attention-${m.MemberID}`}>
                                                {attention.parts.length === 0
                                                    ? <Text style={{ color: toneColors(colors, attention.tone).text }}>{words}</Text>
                                                    : attention.parts.map((part, i) => (
                                                        <Text key={part.kind}>
                                                            {i > 0 ? <Text style={styles.dot}>{' · '}</Text> : null}
                                                            <Text style={{ color: toneColors(colors, part.tone).text }}>{`${part.icon} ${t(part.key)}`}</Text>
                                                        </Text>
                                                    ))}
                                            </Text>
                                        ) : null}
                                    </View>
                                </Row>
                            );
                        })}
                    </View>
                ) : null}

                <MoreGroup>
                    {/* Task 18: the parents' conversation, shown to all as before; the API decides who may switch it (117841). */}
                    <Row title={t('chat.parentsChatSwitch')} line={chats.error} wrap
                        toggle={{ on: !!chats.parents, busy: chats.busy, onChange: switchParents }} testID="roster-parents-switch" />
                    {members ? <Text style={styles.count} testID="roster-count">{t('roster.count', { n: members.length })}</Text> : null}
                </MoreGroup>

                <WhatIsRow name="roster.title" texts={['roster.legend']} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="roster-what-is" />
            </Page>
        </View>
    );

    // ── Upozorenja registra trenera (the board) ──────────────────────────────────────────────────────────────────────────
    const warningsLevel = (
        <View style={styles.container} testID="roster-coach-warnings-page">
            <Page header={<ScreenHeader title={title} back={{ label: t('common.back'), onPress: closePage }} />}>
                <Text style={styles.question} accessibilityRole="header">{t('roster.coachWarnings')}</Text>
                <Facts items={warnings.map((w) => [
                    `⚠️ ${`${w.Name ?? ''} ${w.Surname ?? ''}`.trim()}`,
                    w.Kind === 'licence' ? t('roster.coachWarning.licence', { n: w.DaysLeft ?? 0 })
                        : w.Kind === 'notInRegister' && Number(w.Unknown) === 1 ? t('roster.coachWarning.notInRegisterUnknown')
                            : t(COACH_WARNING_KEY[w.Kind] ?? 'app:roster.coachWarning.noCheck'),
                    'warn',
                    `roster-coach-warning-${w.Kind}-${String(w.UserID)}`,
                ] as const)} />
            </Page>
        </View>
    );

    // ── Zatvoriti razgovor roditelja? (it closed at once until task 52) ──────────────────────────────────────────────────
    const askLevel = (
        <Ask
            header={{ title, back: { label: t('common.back'), onPress: closePage } }}
            question={t('chat.parentsCloseTitle')}
            body={t('chat.parentsCloseBody')}
            actions={[
                { label: t('common.cancel'), look: 'secondary', onPress: closePage, testID: 'roster-parents-no' },
                { label: t('chat.parentsCloseOk'), look: 'danger', busy: chats.busy, onPress: () => { void closeParents(); }, testID: 'roster-parents-ok' },
            ]}
            error={chats.error}
            testID="roster-parents-ask"
        />
    );

    // The pages are inner levels: Natrag, the swipe, Android's back, Esc and VoiceOver's Z (App's top layer) go back to the roster.
    return (
        <SwipeBackWrapper parent={rosterLevel} onBack={closePage}>
            {page === 'warnings' ? warningsLevel : page === 'parentsAsk' ? <View style={styles.container}>{askLevel}</View> : null}
        </SwipeBackWrapper>
    );
}

/** Task 21: the coach register's warnings, spelled out for the i18n scan. */
const COACH_WARNING_KEY: Record<string, string> = {
    noCheck: 'app:roster.coachWarning.noCheck', level1Alone: 'app:roster.coachWarning.level1Alone',
    notInRegister: 'app:roster.coachWarning.notInRegister', licence: 'app:roster.coachWarning.licence',
};

// Task 52: the roster on the one-hand blocks. The fonts at Srednja: useThemedStyles scales them; every height and gap is the
// blocks' own (useSizes), none here. Words in textSecondary, never textMuted.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    loading: { marginTop: spacing.xl },
    empty: { fontSize: FONTS.body, lineHeight: 22, color: c.textSecondary, textAlign: 'center', marginTop: spacing.lg, marginHorizontal: spacing.xs },
    // A member's dots and the words beside them, under the name.
    dotsLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    words: { flex: 1, minWidth: 0, fontSize: FONTS.second, lineHeight: 20, fontWeight: '700' },
    dot: { color: c.textSecondary, fontWeight: '400' },
    count: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A page's one heading (the warnings' "Upozorenja registra trenera (ništa ne priječe)").
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
});
