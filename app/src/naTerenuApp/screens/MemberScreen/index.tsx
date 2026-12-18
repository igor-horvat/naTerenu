import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { appAlert } from '@library/utils/appAlert';
import { useRealtime } from '@library/providers';
import { parseRoles } from '@library/services/clubsService';
import { useMembersService, type MemberGetReturn } from '@library/services/membersService';
import type { MemberMedical } from '@library/services/medicalService';

import type { HelpArticleID } from '../../assets/helpContent';
import { AttendanceNumbers, useMemberAttendance } from '../../components/AttendanceBlock';
import { BottomButton } from '../../components/BottomButton';
import { ChatMemberButton } from '../../components/ChatLinks';
import { Facts } from '../../components/Facts';
import { MedicalBlock } from '../../components/MedicalBlock';
import { MemberFeesBlock, useMemberFees } from '../../components/MemberFeesBlock';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useClubsStore, activeClubOf } from '../../stores/useClubsStore';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { formatBirthDate } from '../../utils/birthDate';
import { money } from '../../utils/fees';
import { CATEGORY_KEY, CONTACT_RELATION_KEY } from '../../utils/labels';
import { ageOf, fullName } from '../../utils/members';
import {
    attendanceRowValue, cashShown, chatRowShown, contactActions, feesRowView, memberBlocksFor, memberFacts, memberGroups, memberWhatIs,
} from '../../utils/rosterView';
import type { WhatIsParams } from '../../utils/whatIsView';

/**
 * A member's page in "Klub" mode (/klub/clanovi/<id>; task 08, PLAN §2.2), opened from a roster and from the member search.
 * READ ONLY: the record is edited in the console.
 *
 * IT SHOWS WHAT ARRIVED AND ASKS FOR NOTHING MORE (GET /members/:id sends each role its own columns): a coach gets the number,
 * the name, the birth date, the current groups and the contacts; the treasurer the number, the name, the category, the groups
 * and the payer contacts; the president and the secretary the whole record (OIB, address, dates, note, the history of groups).
 * A line is drawn only when its field is in the answer, so nothing here knows the roles. A phone number dials and an e-mail
 * address opens the mail app.
 *
 * **Task 52 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "The member", §6 question 19; A.11 items 115-121; its rules in
 * utils/rosterView.ts): the answer (the name, "Članski broj 12 · bivši član") and `Facts` for each field that arrived; then rows
 * -- **Poruka igraču i roditeljima** (a current member), **Članarine** with the state in its word -> its page (MemberFeesBlock;
 * **Naplati gotovinu** the page's bottom button on the card), **Dolasci** "Ovaj mjesec: 7 od 8" -> its page (AttendanceBlock's
 * numbers; PR SE C TM as before), **Liječnička svjedodžba** -> its page, THE ROW BEING TODAY'S "Prikaži" (PR SE C as before:
 * one logged look on the first tap per opening of this page, what it read kept for the next tap), **Nazovi** and **Pošalji
 * e-poštu** per contact (56 pt rows; they were 29 pt links with no gap); **Više**: Grupe, Povijest grupa (PR SE); **Što je
 * ovo?**. The same reads at the same times as before: the record on opening, on a pull and on `club:changed`; the fees on
 * opening and on `club:changed` 'fees'; the attendance on opening and on the bump; the medical certificate only on the row's tap.
 */
interface MemberScreenProps {
    memberID: number;
    onClose: () => void;
    /** "Naplati gotovinu" on the fees (the treasurer, the president). */
    onOpenCash: (memberID: number) => void;
    /** "Poruka igraču i roditeljima": Poruke with that conversation open. */
    onOpenConversation: (conversationID: number) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    /** A help article from Što je ovo? (AppContent's `onOpenHelp`). */
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The member's own pages (inner levels). */
type MemberPage = 'fees' | 'attendance' | 'medical' | 'groups' | 'history';

export default function MemberScreen({ memberID, onClose, onOpenCash, onOpenConversation, onOpenWhatIs, onOpenHelp }: MemberScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const api = useMembersService();
    const realtime = useRealtime();
    const [data, setData] = useState<MemberGetReturn | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [page, setPage] = useState<MemberPage | null>(null);
    const closePage = () => setPage(null);
    // Which blocks my roles get: THE APP'S OWN ROLE LISTS, as before (the API decides again inside each).
    const myRoles = useClubsStore((s) => activeClubOf(s)?.Roles ?? '');
    const blocks = memberBlocksFor(parseRoles(myRoles));
    // Task 12: the fees as my role sees them; task 17: the attendance (the president, the secretary, a coach, a team manager).
    // Both read once the record is there (the blocks were drawn, and read, under it before), then as before.
    const fees = useMemberFees(memberID, !!data?.member);
    const attendance = useMemberAttendance(memberID, blocks.attendance && !!data?.member);
    // Task 20: what the medical page read, kept here (no second look while this page stays open).
    const [medicalKept, setMedicalKept] = useState<MemberMedical | null>(null);

    const load = useCallback(async () => {
        const res = await api.get(memberID);
        if (res.success && res.data?.member) { setData(res.data); setError(null); }
        else setError(res.error ?? t('member.loadFailed'));
        // api is a fresh object every render; the calls never change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID, t]);

    useEffect(() => { void load(); }, [load]);
    const clubID = data?.member?.ClubID ?? null;
    useEffect(() => realtime.on('club:changed', (p) => {
        if (clubID !== null && Number((p as { ClubID?: number } | null)?.ClubID) === clubID) void load();
    }), [realtime, clubID, load]);
    const retry = () => { setError(null); void load(); };

    const open = (url: string) => {
        void Linking.openURL(url).catch(() => appAlert(t('member.cantOpenTitle'), t('member.cantOpen')));
    };

    const m = data?.member ?? null;
    const { current, past } = memberGroups(data?.groups);
    const contacts = data?.contacts ?? [];
    const facts = m ? memberFacts(t, m, { day: formatBirthDate, age: ageOf(m.BirthDate), categoryKey: CATEGORY_KEY[m.Category ?? ''] ?? 'app:category.active' }) : [];
    const chat = !!m && chatRowShown(m);
    const feesView = fees.data ? feesRowView(fees.data) : null;
    const month = attendanceRowValue(attendance.data);
    const groupWords = (g: { SeasonName: string; FromDate: string | null }) =>
        [g.SeasonName, g.FromDate ? t('member.since', { date: formatBirthDate(g.FromDate) }) : ''].filter(Boolean).join(' · ');
    const name = m ? fullName(m) : t('member.title');

    // ── The member ───────────────────────────────────────────────────────────────────────────────────────────────────────
    const memberLevel = (
        <View style={styles.container} testID="member-screen">
            <Page
                header={<ScreenHeader title={t('member.title')} back={{ label: t('common.back'), onPress: onClose }} />}
                refreshing={refreshing}
                onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }}
            >
                {!data && !error ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={retry} testID="member-error" /> : null}
                {m ? (
                    <>
                        <View style={[styles.group, { gap: sizes.gap }]} testID="member-record">
                            <PageAnswer value={fullName(m)} line={`${t('member.number', { n: m.MemberNo })}${m.LeftDate ? ` · ${t('member.former')}` : ''}`} />
                            <Facts items={facts.map((f) => [f.label, f.value, null, f.testID] as const)} selectable />
                        </View>

                        {/* Task 18: "Poruka igraču i roditeljima" -- never a private chat with a minor (rule 1); the API decides who may. */}
                        {chat ? <ChatMemberButton memberID={memberID} onOpenConversation={onOpenConversation} /> : null}

                        {/* Task 12: the fees as far as my role sees them; a refusal draws nothing, a failure says so. */}
                        {fees.data && feesView ? (
                            <Row icon="💶" title={t('fees.klub.title')}
                                value={t(feesView.wordKey)} valueTone={feesView.tone}
                                valueLine={feesView.balanceCents !== null ? t('fees.klub.balance', { amount: money(feesView.balanceCents) }) : null}
                                onPress={() => setPage('fees')} testID="member-fees-open" />
                        ) : null}
                        {fees.state === 'failed' ? (
                            <Row icon="💶" title={t('fees.klub.title')} line={fees.error} wrap value={t('schedule.retry')} onPress={fees.retry} testID="member-fees-error" />
                        ) : null}

                        {/* Task 17: the player's attendance for staff (the board, the coaches of the player's groups; the API says who). */}
                        {blocks.attendance && attendance.data ? (
                            <Row icon="📋" title={t('attendance.memberTitle')}
                                value={month ? `${t('attendance.thisMonth')}: ${t('attendance.cameOf', { came: month.came, of: month.of })}` : null}
                                valueWrap onPress={() => setPage('attendance')} testID="member-attendance-open" />
                        ) : null}
                        {blocks.attendance && attendance.state === 'failed' ? (
                            <Row icon="📋" title={t('attendance.memberTitle')} line={attendance.error} wrap value={t('schedule.retry')} onPress={attendance.retry}
                                testID="member-attendance-error" />
                        ) : null}

                        {/* Task 20: the medical certificate -- THE ROW IS TODAY'S "Prikaži": its page reads once (a look the API logs). */}
                        {blocks.medical ? (
                            <Row icon="🩺" title={t('medical.title')} line={medicalKept ? null : t('medical.closedNote')} wrap
                                onPress={() => setPage('medical')} testID="member-medical-open" />
                        ) : null}

                        {contacts.length > 0 ? (
                            <View style={[styles.group, { gap: sizes.gap }]} testID="member-contacts">
                                <Text style={styles.heading} accessibilityRole="header">{t('member.contactsTitle')}</Text>
                                {contacts.map((c, i) => {
                                    const who = [c.Name, t(CONTACT_RELATION_KEY[c.Relation] ?? 'app:contactRelation.other'), c.IsPayer === 1 ? t('member.payer') : '']
                                        .filter(Boolean).join(' · ');
                                    const actions = contactActions(c);
                                    return (
                                        <View key={c.ContactID ?? i} style={[styles.group, { gap: sizes.gap }]} testID={`member-contact-${i}`}>
                                            {actions.length === 0 ? <Facts items={[[c.Name, who]]} /> : null}
                                            {actions.map((a) => (
                                                <Row key={a.kind} icon={a.kind === 'call' ? '📞' : '✉️'} external
                                                    title={a.kind === 'call' ? t('member.callRow', { phone: a.shown }) : t('member.mailRow')}
                                                    line={a.kind === 'call' ? who : `${a.shown} · ${who}`} wrap
                                                    accessibilityLabel={a.kind === 'call' ? t('member.call', { phone: a.shown }) : t('member.mail', { email: a.shown })}
                                                    onPress={() => open(a.url)} testID={`member-contact-${a.kind}-${i}`} />
                                            ))}
                                        </View>
                                    );
                                })}
                            </View>
                        ) : (
                            <Text style={styles.empty} testID="member-contacts">{t('member.contactsNone')}</Text>
                        )}

                        <MoreGroup>
                            <Row title={t('member.groupsTitle')} line={current.length ? current.map((g) => g.Name).join(', ') : t('member.groupsNone')} wrap
                                onPress={() => setPage('groups')} testID="member-groups-open" />
                            {past.length > 0 ? (
                                <Row title={t('member.historyTitle')} line={past.map((g) => g.Name).join(', ')} wrap onPress={() => setPage('history')} testID="member-history-open" />
                            ) : null}
                        </MoreGroup>

                        <WhatIsRow name="member.title"
                            texts={memberWhatIs({ canEdit: data?.my?.CanEdit === 1, feesView: fees.data?.View ?? null, chat })}
                            onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="member-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    // ── The pages (inner levels) ─────────────────────────────────────────────────────────────────────────────────────────
    const pageHeader = (title: string) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: closePage }} />;
    const levelOf = (p: MemberPage): React.ReactNode => {
        switch (p) {
            case 'fees':
                return (
                    <Page header={pageHeader(t('fees.klub.title'))}
                        bottom={cashShown(fees.data, true) ? <BottomButton label={t('cash.open')} onPress={() => onOpenCash(memberID)} testID="member-fees-cash" /> : null}>
                        <PageAnswer value={name} />
                        {fees.data ? <MemberFeesBlock data={fees.data} /> : null}
                        {/* Who sees amounts, and what is the console's: the money's own words stay with the money (as in the block before). */}
                        {fees.data ? (
                            <Text style={styles.empty} testID="member-fees-hint">{t(fees.data.View === 'card' ? 'fees.klub.cardHint' : 'fees.klub.narrowHint')}</Text>
                        ) : null}
                    </Page>
                );
            case 'attendance':
                return (
                    <Page header={pageHeader(t('attendance.memberTitle'))}>
                        <PageAnswer value={name} />
                        {attendance.data ? (
                            <View style={styles.card} testID="member-attendance">
                                <AttendanceNumbers data={attendance.data} testID="member-attendance" />
                            </View>
                        ) : null}
                    </Page>
                );
            case 'medical':
                // Task 59: the block is the whole page (its exams' pages and questions are its own levels); what it read stays kept here.
                return (
                    <MedicalBlock memberID={memberID} variant="staff" testID="member-medical" title={t('medical.title')} onBack={closePage} name={name}
                        kept={{ data: medicalKept, keep: setMedicalKept }} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} />
                );
            case 'groups':
                return (
                    <Page header={pageHeader(t('member.groupsTitle'))}>
                        <PageAnswer value={name} />
                        {current.length === 0 ? <Text style={styles.empty} testID="member-groups">{t('member.groupsNone')}</Text> : null}
                        {current.length > 0 ? <Facts items={current.map((g) => [g.Name, groupWords(g)] as const)} testID="member-groups" /> : null}
                    </Page>
                );
            case 'history':
                return (
                    <Page header={pageHeader(t('member.historyTitle'))}>
                        <PageAnswer value={name} />
                        <Facts items={past.map((g) => [g.Name, [g.SeasonName, `${formatBirthDate(g.FromDate)} – ${formatBirthDate(g.ToDate)}`].filter(Boolean).join(' · ')] as const)}
                            testID="member-history" />
                    </Page>
                );
        }
    };

    // The pages are inner levels: Natrag, the swipe, Android's back, Esc and VoiceOver's Z (App's top layer) go back to the member.
    return (
        <SwipeBackWrapper parent={memberLevel} onBack={closePage}>
            {page ? <View style={styles.container} testID={`member-page-${page}`}>{levelOf(page)}</View> : null}
        </SwipeBackWrapper>
    );
}

// Task 52: the member on the one-hand blocks. The fonts at Srednja: useThemedStyles scales them; every height and gap is the
// blocks' own (useSizes), none here. Words in textSecondary, never textMuted.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    loading: { marginTop: spacing.xl },
    // A list's heading ("Kontakti"): a tile's label, as MoreGroup's.
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
    empty: { fontSize: FONTS.body, lineHeight: 22, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A block's card on its page (the attendance's numbers; the medical certificate draws its own page since task 59).
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        ...sharedShadows.card,
    },
});
