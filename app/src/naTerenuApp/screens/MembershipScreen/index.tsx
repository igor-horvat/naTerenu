import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRealtime } from '@library/providers';
import { CORRECTION_FIELDS, useMembersService, type MyMemberRequest, type MyMemberReturn } from '@library/services/membersService';
import { isValidOib } from '@library/services/clubRequestsService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { AttendanceNumbers, useMemberAttendance } from '../../components/AttendanceBlock';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
import { MedicalBlock, useMemberMedical } from '../../components/MedicalBlock';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useMemberships } from '../../hooks/useMemberships';
import { usePersons } from '../../hooks/usePersons';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useMembershipsStore } from '../../stores/useMembershipsStore';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { usePersonsStore } from '../../stores/usePersonsStore';
import { formatBirthDate, parseBirthDate } from '../../utils/birthDate';
import {
    ADULT_RELATION_KEY, CATEGORY_KEY, CORRECTION_FIELD_KEY, LEVEL_KEY, MEMBERSHIP_LEVEL_KEY, REQUEST_STATUS_KEY,
} from '../../utils/labels';
import { MEDICAL_STATUS_KEY, medicalLine } from '../../utils/medical';
import { statusTone } from '../../utils/medicalView';
import { fullName } from '../../utils/members';
import {
    answerLine, canSeeList, contactDraftOf, contactPatch, correctionDraftOf, correctionReason, correctionSteps, correctionsOf, keepOffAsks,
    leaveWaiting, membershipRows, membershipWhatIs, namedPayer, payableAdults, payerValue, recordFacts, requestTone, toggleField, wholeRecord,
    type ContactDraft, type CorrectionDraft,
} from '../../utils/membershipView';
import { attendanceRowValue } from '../../utils/rosterView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/** The part of the screen a message belongs to: it is shown there. */
type Section = 'payer' | 'contact' | 'correction' | 'leave' | 'keep';

/** Članstvo's pages (inner levels). */
type MembershipLevel =
    | { kind: 'groups' } | { kind: 'attendance' } | { kind: 'medical' } | { kind: 'adults' } | { kind: 'payer' } | { kind: 'contact' }
    | { kind: 'correction'; index: number } | { kind: 'requests' } | { kind: 'keepAsk' } | { kind: 'leave' } | { kind: 'leaveAsk' };

/**
 * One of my memberships, or my child's (/klubovi/clanstvo/<id>; task 08, made to act by task 10), opened from "Moji klubovi",
 * Početna, a finished claim or an answered request: GET /members/mine/:id. THE SCREEN SHOWS WHAT ARRIVED AND DECIDES NO ROLE: the
 * API's MemberAccessCheck does, on every call, and its sentence is shown.
 *
 * **Task 59 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova", Appendix A.26 items
 * 243–255; its rules utils/membershipView.ts): the answer (the name, "članstvo vašeg djeteta · NK Primjer") and `Facts` of what the
 * API sent (NEVER AN OIB, only "klub ga ima"); then ROWS → PAGES (inner levels), each for whom it showed before: **Grupe**,
 * **Dolasci** (AttendanceBlock's numbers; own, full and helper), **Liječnička svjedodžba** (MedicalBlock's parent page: own / full,
 * never a helper; READ AT ONCE when this screen opens, as the block on this page was, so the row says the status in words),
 * **Odrasle osobe** and **Tko plaća članarinu** (a tap saves, as before), **Moji kontakt podaci** (Spremite kontakt podatke: only
 * the changes), **Ispravak podataka** (ONE QUESTION PER SCREEN: Što ispravljate? → each value → Napomena → Pošaljite ispravak
 * tajniku; the same call), **Moji zahtjevi**, **Pristup roditelja** (my own record, adults tied to me: a switch row; off of age
 * asks on the page with the old alert's words), **Popis članova** (`CanSeeList`), **Istupanje iz kluba** (its page; the request
 * asks on the page with the old alert's words); Što je ovo? (the record's footnote, the adults' note). A helper sees only what the
 * API sends a helper: name, club, groups, attendance, and the payer's line when named. The reads as before: the record on
 * opening, on a pull and on `club:changed` / an answered request; the attendance on opening and the bump; the certificate once.
 */
interface MembershipScreenProps {
    memberID: number;
    onClose: () => void;
    /** The club's members list, for a member of that club. */
    onOpenMembersList: (clubID: number) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

export default function MembershipScreen({ memberID, onClose, onOpenMembersList, onOpenWhatIs, onOpenHelp }: MembershipScreenProps) {
    const { t } = useTranslation('app');
    const { colors } = useTheme();
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const api = useMembersService();
    const realtime = useRealtime();
    const { loadMemberships } = useMemberships();
    const { loadPersons } = usePersons();
    const row = useMembershipsStore((s) => s.memberships.find((m) => m.MemberID === memberID) ?? null);
    const me = usePersonsStore((s) => s.me);
    const isOffline = useOfflineModeStore((s) => s.isOffline);
    const [data, setData] = useState<MyMemberReturn | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [saving, setSaving] = useState<Section | null>(null);
    const [msg, setMsg] = useState<{ where: Section; ok: boolean; text: string } | null>(null);
    const [levels, setLevels] = useState<MembershipLevel[]>([]);
    const [contact, setContact] = useState<ContactDraft>({ phone: '', email: '', address: '', postalCode: '', city: '' });
    const [fix, setFix] = useState<CorrectionDraft | null>(null);
    const [leaveNote, setLeaveNote] = useState('');

    const load = useCallback(async (refill: boolean): Promise<void> => {
        const res = await api.mineGet(memberID);
        if (res.success && res.data?.member) {
            setData(res.data);
            setError(null);
            if (refill) setContact(contactDraftOf(res.data));
        } else setError(res.error ?? t('memberships.loadFailed'));
        // api is a fresh object every render; the calls never change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID, t]);

    // The row (whose it is, CanSeeList) comes with the list, and my own person (the rule at 18) with my people: read again when the
    // screen opens (a cold load of the address has neither).
    useEffect(() => { void load(true); void loadMemberships(); void loadPersons(); }, [load, loadMemberships, loadPersons]);
    // The secretary answered a request, the club changed the record, another adult changed the payer: what is shown is read again;
    // what I am typing stays.
    useEffect(() => {
        const offClub = realtime.on('club:changed', () => { void load(false); });
        const offAlert = realtime.on('notification:new', (p: { Type?: string } | null | undefined) => {
            if (p?.Type === 'member_request_decided') void load(false);
        });
        return () => { offClub(); offAlert(); };
    }, [realtime, load]);

    const m = data?.member ?? null;
    const whole = wholeRecord(m);
    const adults = data?.adults ?? [];
    const requests: MyMemberRequest[] = data?.requests ?? [];
    const off = saving !== null || isOffline;
    // Task 17: the attendance (own, guardian, helper: the API answers only for my own people), read once the record is there and on
    // the bump, as the block did. Task 20: the certificate (own / full: never a helper), READ AT ONCE, once, as the block did.
    const attendance = useMemberAttendance(memberID, !!data);
    const medical = useMemberMedical(memberID, !!m && m.Level !== 'helper');

    const push = (l: MembershipLevel) => { setMsg(null); setLevels((x) => [...x, l]); };
    const back = () => {
        if (saving) return;
        setMsg(null);
        if (levels.length === 0) onClose(); else setLevels((x) => x.slice(0, -1));
    };
    const say = (where: Section, ok: boolean, text: string) => setMsg({ where, ok, text });
    const note = (where: Section) => (msg && msg.where === where
        ? <Text style={[styles.note, { color: toneColors(colors, msg.ok ? 'good' : 'bad').text }]} accessibilityLiveRegion="polite"
            testID={`membership-${where}-${msg.ok ? 'ok' : 'error'}`}>{msg.text}</Text>
        : null);

    /** One write: the section's spinner, the API's sentence on a refusal, a fresh read after it. */
    const run = async (where: Section, call: () => Promise<{ success: boolean; error?: string }>, done: string, refill = false): Promise<boolean> => {
        setSaving(where);
        setMsg(null);
        const res = await call();
        if (!res.success) {
            setSaving(null);
            say(where, false, res.error ?? t('membership.saveFailed'));
            return false;
        }
        await load(refill);
        setSaving(null);
        say(where, true, done);
        return true;
    };

    // ── the writes, as before ─────────────────────────────────────────────────────────────────────────────────────────────
    const nameOf = (a: { Name: string; Surname: string; IsMe: number }) => `${fullName(a)}${Number(a.IsMe) === 1 ? ` (${t('children.you')})` : ''}`;
    const setPayer = (guardianID: number, name: string) => {
        if (guardianID === namedPayer(adults)) return;
        void run('payer', () => api.payerSet(memberID, guardianID), guardianID === 0 ? t('membership.payerSavedAll') : t('membership.payerSaved', { name }));
    };
    const saveContact = () => {
        if (!data) return;
        const r = contactPatch(contact, data);
        if ('error' in r) { say('contact', false, t(r.error)); return; }
        void run('contact', () => api.contactMineSet(memberID, r.patch), t('membership.contactSaved'), true);
    };
    const openCorrection = () => { if (m) { setFix(correctionDraftOf(m)); push({ kind: 'correction', index: 0 }); } };
    const sendCorrection = () => {
        if (!m || !fix) return;
        const r = correctionsOf(fix, m, isValidOib, parseBirthDate);
        if ('error' in r) { say('correction', false, t(r.error)); return; }
        void run('correction', () => api.correctionRequest(memberID, r.corrections, fix.note.trim() || undefined), t('membership.correctionSent'), true)
            .then((ok) => { if (ok) { setFix(null); setLevels([]); setMsg({ where: 'correction', ok: true, text: t('membership.correctionSent') }); } });
    };
    const keeps = Number(me?.KeepGuardians ?? 0) === 1;
    const applyKeep = (keep: boolean) => {
        void run('keep', async () => {
            const res = await api.keepGuardians(keep);
            if (res.success) await loadPersons();
            return res;
        }, keep ? t('membership.keepOn') : t('membership.keepOff')).then(() => setLevels([]));
    };
    const toggleKeep = (keep: boolean) => {
        // Of full age already: switching it off ends the parents' access NOW -- asked on the page (it was an alert).
        if (keepOffAsks(keep, m)) { push({ kind: 'keepAsk' }); return; }
        applyKeep(keep);
    };
    const sendLeave = () => {
        void run('leave', () => api.leaveRequest(memberID, leaveNote.trim() || undefined), t('membership.leaveSent'))
            .then((ok) => { if (ok) { setLeaveNote(''); setLevels((x) => x.filter((l) => l.kind !== 'leaveAsk')); } });
    };
    const requestTitle = (r: MyMemberRequest): string => {
        if (r.Kind === 'leave') return t('membership.requestLeave');
        const field = t(CORRECTION_FIELD_KEY[r.Field] ?? 'app:membership.field.Name');
        // An OIB I sent is never echoed.
        const value = r.Field === 'BirthDate' ? formatBirthDate(r.NewValue) : r.NewValue;
        return value ? t('membership.requestCorrectionValue', { field, value }) : t('membership.requestCorrection', { field });
    };

    // ── the main page ─────────────────────────────────────────────────────────────────────────────────────────────────────
    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const rows = membershipRows({ member: m, adults, requests: requests.length, myAdults: Number(me?.Adults ?? 0), canSeeList: canSeeList(row) });
    const month = attendanceRowValue(attendance.data);
    const status = medical.data?.status ?? null;
    const groups = data?.groups ?? [];
    const factsWords = { day: formatBirthDate, category: (c: string) => t(CATEGORY_KEY[c] ?? 'app:category.active') };

    const mainRow = (r: (typeof rows)[number]): React.ReactNode => {
        switch (r) {
            case 'groups':
                return (
                    <Row key={r} icon="👥" title={t('member.groupsTitle')} line={groups.length ? groups.map((g) => g.Name).join(', ') : t('member.groupsNone')} wrap
                        onPress={() => push({ kind: 'groups' })} testID="membership-row-groups" />
                );
            case 'attendance':
                if (attendance.state === 'failed') {
                    return <Row key={r} icon="📋" title={t('attendance.memberTitle')} line={attendance.error} wrap value={t('schedule.retry')} onPress={attendance.retry} testID="membership-attendance-error" />;
                }
                return attendance.data ? (
                    <Row key={r} icon="📋" title={t('attendance.memberTitle')}
                        value={month ? `${t('attendance.thisMonth')}: ${t('attendance.cameOf', { came: month.came, of: month.of })}` : null} valueWrap
                        onPress={() => push({ kind: 'attendance' })} testID="membership-row-attendance" />
                ) : null;
            case 'medical':
                if (medical.refused) {
                    return <Row key={r} icon="🩺" title={t('medical.title')} line={medical.refused} wrap value={t('schedule.retry')} onPress={medical.retry} testID="membership-medical-error" />;
                }
                return (
                    <Row key={r} icon="🩺" title={t('medical.title')} disabled={!medical.data}
                        value={status ? t(MEDICAL_STATUS_KEY[status.Status]) : null} valueTone={statusTone(status)}
                        line={status ? medicalLine(t, status) : null} wrap onPress={() => push({ kind: 'medical' })}
                        testID={medical.data ? 'membership-row-medical' : 'membership-row-medical-loading'} />
                );
            case 'adults':
                return <Row key={r} icon="👨‍👩‍👧" title={t('membership.adultsTitle')} value={String(adults.length)} line={adults.map(nameOf).join(', ')} wrap onPress={() => push({ kind: 'adults' })} testID="membership-row-adults" />;
            case 'payer':
                return <Row key={r} icon="💶" title={t('membership.payerTitle')} line={payerValue(adults, t, fullName)} wrap onPress={() => push({ kind: 'payer' })} testID="membership-row-payer" />;
            case 'contact':
                return <Row key={r} icon="📞" title={t('membership.contactTitle')} line={[contact.phone, contact.email].filter(Boolean).join(' · ') || null} wrap onPress={() => push({ kind: 'contact' })} testID="membership-row-contact" />;
            case 'correction':
                return <Row key={r} icon="✏️" title={t('membership.correctionTitle')} disabled={isOffline} onPress={openCorrection} testID="membership-correction-open" />;
            case 'requests':
                return <Row key={r} icon="📨" title={t('membership.requestsTitle')} value={String(requests.length)} onPress={() => push({ kind: 'requests' })} testID="membership-row-requests" />;
            case 'keep':
                return (
                    <View key={r} style={[styles.flow, { gap: sizes.gap }]} testID="membership-keep">
                        <Row title={t('membership.keepLabel')} disabled={off}
                            toggle={{ on: keeps, busy: saving === 'keep', onChange: toggleKeep }} testID="membership-keep-switch" />
                        {note('keep')}
                    </View>
                );
            case 'list':
                return m ? <Row key={r} icon="📋" title={t('membersList.title')} onPress={() => onOpenMembersList(m.ClubID)} testID="membership-list" /> : null;
            case 'leave':
                return <Row key={r} icon="🚪" title={t('membership.leaveTitle')} line={leaveWaiting(requests) ? t('membership.leaveWaiting') : null} wrap onPress={() => push({ kind: 'leave' })} testID="membership-row-leave" />;
        }
    };

    const mainLevel = (
        <View style={styles.container} testID="membership-screen">
            <Page
                header={header(t('memberships.recordTitle'), onClose)}
                refreshing={refreshing}
                onRefresh={() => { setRefreshing(true); void Promise.all([load(false), loadMemberships(), loadPersons()]).finally(() => setRefreshing(false)); }}
            >
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(true); }} testID="membership-error" /> : null}
                {!data && !error ? <ActivityIndicator style={styles.loading} /> : null}
                {m ? (
                    <>
                        <View style={[styles.flow, { gap: sizes.gap }]} testID="membership-record">
                            <PageAnswer value={fullName(m)} line={answerLine(m, t(MEMBERSHIP_LEVEL_KEY[m.Level] ?? 'app:memberships.own'), t)} />
                            <Facts items={recordFacts(m, t, factsWords)} />
                            {m.Level === 'helper' ? (
                                <View style={styles.noteBox} testID="membership-helper-note"><Text style={styles.noteText}>{t('memberships.helperNote')}</Text></View>
                            ) : null}
                            {m.Level === 'helper' && Number(m.IsPayer) === 1 ? (
                                <View style={styles.noteBox} testID="membership-helper-payer"><Text style={styles.noteText}>{t('membership.helperPayer')}</Text></View>
                            ) : null}
                        </View>
                        {note('correction')}
                        {rows.map(mainRow)}
                        <WhatIsRow name="memberships.recordTitle" texts={membershipWhatIs(whole, rows.includes('adults'), rows.includes('keep'))} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="membership-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    // ── the pages ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const name = m ? fullName(m) : '';
    const input = (label: string, value: string, set: (v: string) => void, testID: string, extra: Partial<React.ComponentProps<typeof TextInput>> = {}) => (
        <>
            <Text style={styles.label}>{label}</Text>
            <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton * (extra.multiline ? 2 : 1) }, extra.multiline ? styles.multiline : null]} value={value} onChangeText={set}
                placeholderTextColor={colors.textSecondary} accessibilityLabel={label} testID={testID} {...extra} />
        </>
    );
    const correctionLevel = (index: number) => {
        if (!fix || !m) return null;
        const steps = correctionSteps(fix);
        const s = steps[Math.min(index, steps.length - 1)];
        const reasonKey = correctionReason(s, fix, isValidOib, parseBirthDate);
        const last = index >= steps.length - 1;
        const bottom = last
            ? <BottomButton label={t('membership.correctionSend')} busy={saving === 'correction'} disabled={off} reason={isOffline ? t('profile.offlineHint') : null}
                onPress={sendCorrection} testID="membership-correction-send" />
            : <BottomButton label={t('blocks.next')} disabled={!!reasonKey} reason={reasonKey ? t(reasonKey) : null} onPress={() => push({ kind: 'correction', index: index + 1 })}
                testID={`membership-fix-next-${s.kind === 'value' ? s.field : s.kind}`} />;
        const stepOf = <Text style={styles.line}>{t('children.stepOf', { n: index + 1, of: steps.length })}</Text>;
        let body: React.ReactNode = null;
        if (s.kind === 'which') {
            body = (
                <>
                    {stepOf}
                    <Text style={styles.question} accessibilityRole="header">{t('membership.correctionWhich')}</Text>
                    <Text style={styles.line}>{t('membership.correctionLead')}</Text>
                    {CORRECTION_FIELDS.map((f) => (
                        <Row key={f} title={t(CORRECTION_FIELD_KEY[f])} chosen={fix.fields.includes(f)} onPress={() => setFix(toggleField(fix, f))} testID={`membership-fix-field-${f}`} />
                    ))}
                </>
            );
        } else if (s.kind === 'value') {
            const key = { Name: 'name', Surname: 'surname', Oib: 'oib', BirthDate: 'birth' }[s.field];
            const extra: Partial<React.ComponentProps<typeof TextInput>> = s.field === 'Oib'
                ? { keyboardType: 'number-pad', maxLength: 11, placeholder: t('membership.oibPlaceholder') }
                : s.field === 'BirthDate' ? { keyboardType: 'numbers-and-punctuation', maxLength: 12, placeholder: t('children.birthPlaceholder') }
                    : { autoCapitalize: 'words', maxLength: 50 };
            body = (
                <>
                    {stepOf}
                    <Text style={styles.question} accessibilityRole="header">{t(CORRECTION_FIELD_KEY[s.field])}</Text>
                    <Text style={styles.line}>{t('membership.correctionValueLine')}</Text>
                    {input(t(CORRECTION_FIELD_KEY[s.field]), fix[s.field], (v) => setFix({ ...fix, [s.field]: v }), `membership-fix-${key}`, { ...extra, autoFocus: true })}
                </>
            );
        } else {
            body = (
                <>
                    {stepOf}
                    <Text style={styles.question} accessibilityRole="header">{t('membership.noteLabel')}</Text>
                    {input(t('membership.noteLabel'), fix.note, (v) => setFix({ ...fix, note: v }), 'membership-fix-note', { multiline: true, maxLength: 500 })}
                    {note('correction')}
                </>
            );
        }
        return <Page header={header(t('membership.correctionTitle'), back)} bottom={bottom} testID="membership-correction">{body}</Page>;
    };

    const renderLevel = (l: MembershipLevel): React.ReactNode => {
        if (!m || !data) return null;
        switch (l.kind) {
            case 'groups':
                return (
                    <Page header={header(t('member.groupsTitle'), back)}>
                        <PageAnswer value={name} line={m.ClubName} />
                        {groups.length === 0 ? <Text style={styles.line} testID="membership-groups">{t('member.groupsNone')}</Text> : (
                            <Facts testID="membership-groups"
                                items={groups.map((g) => [g.Name, [g.Sport, g.PlaceName, g.FromDate ? t('member.since', { date: formatBirthDate(g.FromDate) }) : ''].filter(Boolean).join(' · ')] as const)} />
                        )}
                    </Page>
                );
            case 'attendance':
                return (
                    <Page header={header(t('attendance.memberTitle'), back)}>
                        <PageAnswer value={name} line={m.ClubName} />
                        {attendance.data ? <View style={styles.card} testID="membership-attendance"><AttendanceNumbers data={attendance.data} testID="membership-attendance" /></View> : null}
                    </Page>
                );
            case 'medical':
                return (
                    <MedicalBlock memberID={memberID} variant="parent" testID="membership-medical" title={t('medical.title')} onBack={back} name={name}
                        kept={{ data: medical.data, keep: medical.set }} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} />
                );
            case 'adults':
                return (
                    <Page header={header(t('membership.adultsTitle'), back)}>
                        <PageAnswer value={name} line={m.ClubName} />
                        <Facts testID="membership-adults" items={adults.map((a, i) => [
                            nameOf(a),
                            [t(ADULT_RELATION_KEY[a.Relation] ?? 'app:relation.other'), a.Relation === 'self' ? '' : t(LEVEL_KEY[a.Level] ?? 'app:level.helper'),
                                Number(a.IsPayer) === 1 ? t('member.payer') : ''].filter(Boolean).join(' · '),
                            null, `membership-adult-${i}`,
                        ] as const)} />
                        <Text style={styles.line}>{t('membership.adultsNote')}</Text>
                    </Page>
                );
            case 'payer': {
                const named = namedPayer(adults);
                return (
                    <Page header={header(t('membership.payerTitle'), back)} testID="membership-payer">
                        <PageAnswer value={payerValue(adults, t, fullName)} line={name} />
                        <Choice label={t('membership.payerAll')} chosen={named === 0} disabled={off && named !== 0} onPress={() => setPayer(0, '')} testID="membership-payer-0" />
                        {payableAdults(adults).map((a) => (
                            <Choice key={a.GuardianID} label={nameOf(a)} chosen={named === a.GuardianID} disabled={off && named !== a.GuardianID}
                                onPress={() => setPayer(a.GuardianID, fullName(a))} testID={`membership-payer-${a.GuardianID}`} />
                        ))}
                        {saving === 'payer' ? <ActivityIndicator /> : null}
                        {note('payer')}
                        <Text style={styles.line}>{t('membership.payerHint')}</Text>
                    </Page>
                );
            }
            case 'contact':
                return (
                    <Page header={header(t('membership.contactTitle'), back)} testID="membership-contact"
                        bottom={<BottomButton label={t('membership.contactSave')} busy={saving === 'contact'} disabled={off} reason={isOffline ? t('profile.offlineHint') : null}
                            onPress={saveContact} testID="membership-contact-save" />}>
                        {input(t('membership.contactPhone'), contact.phone, (v) => setContact({ ...contact, phone: v }), 'membership-phone', { keyboardType: 'phone-pad', maxLength: 30 })}
                        {input(t('membership.contactEmail'), contact.email, (v) => setContact({ ...contact, email: v }), 'membership-email', { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false, maxLength: 100 })}
                        {input(t('membership.contactAddress'), contact.address, (v) => setContact({ ...contact, address: v }), 'membership-address', { maxLength: 150 })}
                        {input(t('membership.contactPostalCode'), contact.postalCode, (v) => setContact({ ...contact, postalCode: v }), 'membership-postal', { keyboardType: 'numbers-and-punctuation', maxLength: 10 })}
                        {input(t('membership.contactCity'), contact.city, (v) => setContact({ ...contact, city: v }), 'membership-city', { maxLength: 80 })}
                        {note('contact')}
                        <Text style={styles.line}>{t('membership.contactHint')}</Text>
                    </Page>
                );
            case 'correction':
                return correctionLevel(l.index);
            case 'requests':
                return (
                    <Page header={header(t('membership.requestsTitle'), back)} testID="membership-requests">
                        <View style={styles.card}>
                            {requests.map((r, i) => {
                                const tone = requestTone(r.Status);
                                const state = [t(REQUEST_STATUS_KEY[r.Status] ?? 'app:membership.requestStatus.open'), t('membership.requestSent', { date: formatBirthDate(r.CreatedAt) })].join(' · ');
                                return (
                                    <View key={r.RequestID} style={[styles.item, i > 0 && styles.divider]} accessible testID={`membership-request-${r.RequestID}`}>
                                        <Text style={styles.itemTitle}>{requestTitle(r)}</Text>
                                        <Text style={[styles.itemLine, tone ? { color: toneColors(colors, tone).text } : null]}>{state}</Text>
                                        {r.Note ? <Text style={styles.itemLine}>{t('membership.requestNote', { note: r.Note })}</Text> : null}
                                        {r.DecideReason ? <Text style={styles.itemLine}>{t('membership.requestReason', { reason: r.DecideReason })}</Text> : null}
                                    </View>
                                );
                            })}
                        </View>
                    </Page>
                );
            case 'keepAsk':
                return (
                    <Ask header={{ title: t('membership.keepTitle'), back: { label: t('common.back'), onPress: back } }} question={t('membership.keepOffTitle')} body={t('membership.keepOffBody')}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'membership-keep-no' },
                            { label: t('membership.keepOffConfirm'), look: 'danger', busy: saving === 'keep', disabled: isOffline, onPress: () => applyKeep(false), testID: 'membership-keep-ok' },
                        ]}
                        testID="membership-keep-ask" />
                );
            case 'leave': {
                const waiting = leaveWaiting(requests);
                return (
                    <Page header={header(t('membership.leaveTitle'), back)} testID="membership-leave"
                        bottom={waiting ? null : (
                            <BottomButton label={t('membership.leaveButton')} look="danger" disabled={off} reason={isOffline ? t('profile.offlineHint') : null}
                                onPress={() => push({ kind: 'leaveAsk' })} testID="membership-leave-send" />
                        )}>
                        <PageAnswer value={name} line={m.ClubName} />
                        <Text style={styles.line}>{t('membership.leaveLead')}</Text>
                        {waiting ? (
                            <View style={styles.noteBox} testID="membership-leave-open"><Text style={styles.noteText}>{t('membership.leaveWaiting')}</Text></View>
                        ) : input(t('membership.noteLabel'), leaveNote, setLeaveNote, 'membership-leave-note', { multiline: true, maxLength: 500 })}
                        {note('leave')}
                    </Page>
                );
            }
            case 'leaveAsk':
                return (
                    <Ask header={{ title: t('membership.leaveTitle'), back: { label: t('common.back'), onPress: back } }}
                        question={t('membership.leaveConfirmTitle')} body={t('membership.leaveConfirmBody', { name, club: m.ClubName })}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'membership-leave-no' },
                            { label: t('membership.leaveSend'), look: 'danger', busy: saving === 'leave', disabled: isOffline, onPress: sendLeave, testID: 'membership-leave-ok' },
                        ]}
                        error={msg && msg.where === 'leave' && !msg.ok ? msg.text : null}
                        testID="membership-leave-ask" />
                );
        }
    };

    // The pages nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <SwipeBackWrapper parent={mainLevel} onBack={back}>
            {levels.length > 0 ? nest(0) : null}
        </SwipeBackWrapper>
    );
}
