import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRealtime } from '@library/providers';
import {
    usePersonsService, GUARDIAN_RELATIONS, RELATIONS, LEVELS, MAX_ADULTS_PER_CHILD, type GuardianLevel, type MyChild, type PersonGetReturn, type ReceivedInvite,
} from '@library/services/personsService';

import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { ChildClubAttendance, ChildClubPage, ChildClubTiles, useChildOverview } from '../../components/ChildOverview';
import { Choice } from '../../components/Choice';
import { ClubInvitePage, ClubInviteTiles } from '../../components/ClubInvites';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { useRsvpReason } from '../../components/RsvpButtons';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { Tile } from '../../components/Tile';
import { WhatIsRow } from '../../components/WhatIsRow';
import type { HelpArticleID } from '../../assets/helpContent';
import { usePersons } from '../../hooks/usePersons';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { usePersonsStore } from '../../stores/usePersonsStore';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { formatBirthDate, parseBirthDate } from '../../utils/birthDate';
import {
    ADD_CHILD_STEPS, INVITE_STEPS, LIST_WHAT_IS, addChildBody, addChildReason, adultActions, adultAsk, adultLine, adultName, adultsRow, adultsWhatIs,
    childAnswer, childParts, childRow, emptyChild, emptyInvite, inviteBody, inviteChildren, inviteReason, myLinkLine, nextStep, ownLine, ownState,
    pendingRow, pickRelation, receivedPage, receivedTile, stepLine, toggleChild, EMAIL,
    type AddChildDraft, type AddChildStep, type AdultAction, type InviteDraft, type InviteStep, type Words,
} from '../../utils/childrenView';
import { LEVEL_KEY, RELATION_KEY } from '../../utils/labels';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './pageStyles';

interface ChildrenScreenProps {
    onClose: () => void;
    /** Open this child's page straight away (Home's link, an alert). */
    childID?: number;
    onOpenHelp: (articleId?: HelpArticleID) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    /** The child's page opens its schedule, card, membership and consents (task 25: components/ChildOverview). */
    onOpenEvent: (eventID: number, date?: string) => void;
    onOpenFees: (memberID: number) => void;
    onOpenMembership: (memberID: number) => void;
    onOpenConsents: (memberID: number) => void;
}

/** The screen's inner levels, over the list. */
type Level =
    | { kind: 'clubInvite'; inviteID: number }
    | { kind: 'received'; inviteID: number }
    | { kind: 'refuse'; inviteID: number }
    | { kind: 'child'; childID: number }
    | { kind: 'club'; memberID: number }
    | { kind: 'clubAttendance'; memberID: number }
    | { kind: 'adults' }
    | { kind: 'adult'; guardianID: number }
    | { kind: 'adultAsk'; guardianID: number; action: AdultAction }
    | { kind: 'pending'; inviteID: number }
    | { kind: 'revoke'; inviteID: number }
    | { kind: 'own' }
    | { kind: 'ownForm' }
    | { kind: 'add'; step: AddChildStep }
    | { kind: 'invite'; step: InviteStep };

/**
 * "Moja djeca" (PLAN §3.2 steps 4-5, §8 decision 9; weAndMe's people screens as the base: the list -> one person -> a form, each a
 * SwipeBackWrapper level).
 *
 * THERE IS NO FAMILY SCREEN: each adult is tied to each child separately, and two adults of one child share only that child. The
 * API (api/src/modules/core/persons) decides everything; this screen offers what the caller's level allows and shows the API's
 * sentence otherwise.
 *
 * **Task 59 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova", §6 24 and 25, Appendix
 * A.23 items 224–233; its rules utils/childrenView.ts), every page an inner level of this screen (nested, so Back walks one):
 *   the list     the clubs' invitations, each a TILE → its page (components/ClubInvites, task 60), each invitation I received a TILE → its page
 *                (Prihvati; **Odbij asks on the page**: it did not ask), each child a ROW, **Dodaj dijete** the bottom button (the
 *                header's "+" went); Što je ovo?: "Nema obiteljskog računa …" and Kako: Dodajte dijete …
 *   a child      the answer (the name, "9 g. · 4. 3. 2015."), "Vi ste: mama (roditelj / skrbnik)", a helper's note; per club a
 *                TILE → the club's page (components/ChildOverview: the next occurrences with Dolazim · Ne dolazim in the child's
 *                colour, Dolasci, and for a guardian Članarina, Liječnička svjedodžba with its word, Privole); **Odrasle osobe uz
 *                dijete** → its page (each adult a row → the adult's page: Postavi kao roditelja / skrbnika and Ukloni on a helper
 *                for a guardian, Ukloni mene on myself, EACH ASKING ON THE PAGE WITH TODAY'S WORDS; Pozivi koji čekaju → each
 *                its page with Povuci asking; **Dodaj odraslu osobu** the bottom button below six adults; a failed read said:
 *                it spun forever); for a guardian **Vlastiti račun djeteta** → its page (from 16 the invitation, under 16 why)
 *   the forms    ONE QUESTION PER SCREEN: Dodaj dijete (Ime i prezime → Datum rođenja → Ja sam, none preselected) and Dodaj
 *                odraslu osobu (E-pošta → Ime → Tko je djetetu? → Razina → Za koju djecu); they send TODAY'S BODIES
 * A helper (pratnja) sees the note, the adults by name and relation and Ukloni mene, and nothing a guardian does, as before.
 */
export default function ChildrenScreen({ onClose, childID: openChildID, onOpenHelp, onOpenWhatIs, onOpenEvent, onOpenFees, onOpenMembership, onOpenConsents }: ChildrenScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const { t } = useTranslation('app');
    const api = usePersonsService();
    const { loadPersons } = usePersons();
    const realtime = useRealtime();
    const children = usePersonsStore((s) => s.children);
    const received = usePersonsStore((s) => s.received);
    const loadedAt = usePersonsStore((s) => s.loadedAt);
    const isOffline = useOfflineModeStore((s) => s.isOffline);

    const [levels, setLevels] = useState<Level[]>(openChildID ? [{ kind: 'child', childID: openChildID }] : []);
    const [detail, setDetail] = useState<PersonGetReturn | null>(null);
    const [detailFailed, setDetailFailed] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    // the forms (component state, as before)
    const [childDraft, setChildDraft] = useState<AddChildDraft>(emptyChild);
    const [inviteDraft, setInviteDraft] = useState<InviteDraft>(() => emptyInvite(null));
    const [ownEmail, setOwnEmail] = useState('');

    const childID = levels.find((l): l is Extract<Level, { kind: 'child' }> => l.kind === 'child')?.childID ?? null;
    const child = childID ? children.find((c) => c.PersonID === childID) ?? null : null;
    const overview = useChildOverview(childID);

    const loadChild = useCallback(async (id: number) => {
        const res = await api.get(id);
        if (res.success && res.data) { setDetail(res.data); setDetailFailed(null); } else setDetailFailed(res.error ?? t('children.loadFailed'));
        // api is a fresh object every render; the calls never change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [t]);

    const reload = useCallback(async () => {
        await loadPersons();
        if (childID) await loadChild(childID);
    }, [loadPersons, loadChild, childID]);

    useEffect(() => { void loadPersons(); }, [loadPersons]);
    useEffect(() => {
        setDetail(null); setDetailFailed(null);
        if (childID) void loadChild(childID);
    }, [childID, loadChild]);
    // Another adult accepted, was removed, a level changed: the open child reads again.
    useEffect(() => realtime.on('persons:changed', () => { if (childID) void loadChild(childID); }), [realtime, childID, loadChild]);
    // The child is gone from my list (my link ended elsewhere): back to the list.
    useEffect(() => {
        if (childID && loadedAt > 0 && !child) setLevels([]);
    }, [childID, child, loadedAt]);

    const fail = (res: { error?: string }) => { setSaving(false); setError(res.error ?? t('children.saveFailed')); };
    // Task 49: Zašto ne dolazi? (Ne dolazim with a reason on the club's page) is an inner level over it.
    const rsvpReason = useRsvpReason();

    const push = (l: Level) => { setError(null); setNotice(null); setLevels((x) => [...x, l]); };
    /** Back to the last level of a kind (after a write), or the list. */
    const popTo = (kind: Level['kind'] | null) => setLevels((x) => {
        if (!kind) return [];
        const i = x.map((l) => l.kind).lastIndexOf(kind);
        return i >= 0 ? x.slice(0, i + 1) : x;
    });
    const back = () => {
        if (rsvpReason.ask) { rsvpReason.close(); return; }
        if (saving) return;
        setError(null);
        if (levels.length === 0) { onClose(); return; }
        setNotice(null);
        setLevels((x) => x.slice(0, -1));
    };

    const words: Words = {
        relation: (r) => t(RELATION_KEY[r ?? ''] ?? 'app:relation.other'),
        level: (l) => t(LEVEL_KEY[l ?? ''] ?? 'app:level.helper'),
        day: formatBirthDate,
    };

    // ── the writes ────────────────────────────────────────────────────────────────────────────────────────────────────────
    const openAddChild = () => { setChildDraft(emptyChild()); push({ kind: 'add', step: 'name' }); };
    const saveChild = async () => {
        const body = addChildBody(childDraft, parseBirthDate);
        if (!body) return;
        setSaving(true);
        setError(null);
        const res = await api.childAdd(body);
        if (!res.success || !res.data) { fail(res); return; }
        await loadPersons();
        setSaving(false);
        setLevels([{ kind: 'child', childID: Number(res.data.PersonID) }]);
        setNotice(t('children.added', { name: body.Name }));
    };

    const openInvite = () => { setInviteDraft(emptyInvite(childID)); push({ kind: 'invite', step: 'email' }); };
    const sendInvite = async () => {
        const body = inviteBody(inviteDraft);
        if (!body) return;
        setSaving(true);
        setError(null);
        const res = await api.invite(body);
        if (!res.success || !res.data) { fail(res); return; }
        await reload();
        setSaving(false);
        popTo('adults');
        setNotice(Number(res.data.HasAccount) === 1 ? t('children.inviteSentAccount', { email: body.Email }) : t('children.inviteSentNew', { email: body.Email }));
    };

    const sendOwnAccount = async () => {
        const mail = ownEmail.trim().toLowerCase();
        if (!EMAIL.test(mail) || !childID) return;
        setSaving(true);
        setError(null);
        const res = await api.invite({ Kind: 'own_account', Email: mail, ChildIDs: [childID] });
        if (!res.success || !res.data) { fail(res); return; }
        await reload();
        setSaving(false);
        popTo('child');
        setNotice(t('children.ownSent', { email: mail }));
    };

    /** One write with a reload after it; back to `to` with its sentence. */
    const run = async (call: () => Promise<{ success: boolean; error?: string }>, to: Level['kind'] | null, done: string, reloadAll = true): Promise<void> => {
        setSaving(true);
        setError(null);
        const res = await call();
        if (!res.success) { fail(res); return; }
        if (reloadAll) await reload(); else await loadPersons();
        setSaving(false);
        popTo(to);
        setNotice(done);
    };

    const decide = (inv: ReceivedInvite, accept: boolean) => run(
        () => api.inviteDecide(inv.InviteID, accept), null,
        accept ? t('children.inviteAccepted', { children: inv.Children ?? '' }) : t('children.inviteRefused'), false,
    );

    // ── pieces ────────────────────────────────────────────────────────────────────────────────────────────────────────────
    const header = (title: string) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: back }} />;
    /** The sentence of the last write, or its refusal: on the page on top only. */
    const messages = (top: boolean) => (top ? (
        <>
            {error ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="children-error">{error}</Text> : null}
            {notice ? <Text style={[styles.note, { color: toneColors(colors, 'good').text }]} accessibilityLiveRegion="polite" testID="children-notice">{notice}</Text> : null}
        </>
    ) : null);
    const question = (q: string, line: string | null) => (
        <>
            {line ? <Text style={styles.line}>{line}</Text> : null}
            <Text style={styles.question} accessibilityRole="header">{q}</Text>
        </>
    );
    const field = (label: string | null, value: string, set: (v: string) => void, testID: string, extra: Partial<React.ComponentProps<typeof TextInput>> = {}) => (
        <>
            {label ? <Text style={styles.label}>{label}</Text> : null}
            <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={value} onChangeText={set} placeholderTextColor={colors.textSecondary}
                accessibilityLabel={label ?? undefined} testID={testID} {...extra} />
        </>
    );
    const offReason = isOffline ? t('profile.offlineHint') : null;

    // ── the list ──────────────────────────────────────────────────────────────────────────────────────────────────────────
    const listLevel = (
        <View style={styles.container} testID="children-screen">
            <Page
                header={header(t('children.title'))}
                refreshing={refreshing}
                onRefresh={() => { setRefreshing(true); void loadPersons().finally(() => setRefreshing(false)); }}
                bottom={<BottomButton label={t('children.addButton')} disabled={isOffline} reason={offReason} onPress={openAddChild} testID="children-add" />}
            >
                {messages(levels.length === 0)}
                <ClubInviteTiles onOpen={(inviteID) => push({ kind: 'clubInvite', inviteID })} />
                {received.map((inv) => {
                    const tile = receivedTile(inv, t, words);
                    return <Tile key={inv.InviteID} label={tile.label} value={tile.value} context={tile.context} onPress={() => push({ kind: 'received', inviteID: inv.InviteID })} testID="received-invite" />;
                })}
                {loadedAt === 0 && children.length === 0 ? <ActivityIndicator style={styles.loading} /> : null}
                {loadedAt > 0 && children.length === 0 ? <Text style={styles.line} testID="children-empty">{t('children.empty')}</Text> : null}
                {children.map((c) => {
                    const r = childRow(c, t, words);
                    return <Row key={c.PersonID} title={r.title} line={r.line} wrap onPress={() => push({ kind: 'child', childID: c.PersonID })} testID={`child-row-${c.PersonID}`} />;
                })}
                <WhatIsRow name="menu.children" texts={[...LIST_WHAT_IS]} article="children" onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="children-what-is" />
            </Page>
        </View>
    );

    // ── the levels ────────────────────────────────────────────────────────────────────────────────────────────────────────
    const adults = detail?.adults ?? [];
    const invites = detail?.invites ?? [];
    const guardians = adults.filter((a) => a.Level === 'full').length;

    const childLevel = (c: MyChild, top: boolean) => {
        const parts = childParts(c.Level, adults.length);
        const a = childAnswer(c, t, words);
        const row = adultsRow(detail ? adults : null, t);
        const own = ownState(Number(detail?.person?.HasAccount ?? c.HasAccount) === 1, detail?.person?.Age ?? c.Age, invites);
        return (
            <Page header={header(c.Name)} refreshing={refreshing}
                onRefresh={() => { setRefreshing(true); void Promise.all([reload(), overview.load()]).finally(() => setRefreshing(false)); }} testID="child-page">
                {messages(top)}
                <PageAnswer value={a.value} line={a.line} />
                <Text style={styles.line} testID="child-my-link">{myLinkLine(c, t, words)}</Text>
                {parts.helperNote ? <View style={styles.noteBox} testID="helper-note"><Text style={styles.noteText}>{t('children.helperNote')}</Text></View> : null}

                <Text style={styles.heading} accessibilityRole="header">{t('childOverview.title')}</Text>
                <ChildClubTiles data={overview.data} error={overview.error} onRetry={overview.retry} onOpenClub={(memberID) => push({ kind: 'club', memberID })} />

                {detailFailed ? (
                    <Row icon="👥" title={t('children.adultsTitle')} line={`${detailFailed} ${t('schedule.retry')}`} wrap
                        onPress={() => { setDetailFailed(null); if (childID) void loadChild(childID); }} testID="child-adults-error" />
                ) : (
                    <Row icon="👥" title={t('children.adultsTitle')} value={row.value} line={row.line} wrap onPress={() => push({ kind: 'adults' })} testID="child-adults-open" />
                )}
                {parts.guardian ? (
                    <Row icon="🔑" title={t('children.ownSection')} line={ownLine(own, c.Name, t)} wrap onPress={() => push({ kind: 'own' })} testID="child-own" />
                ) : null}
                <WhatIsRow name="children.adultsTitle" texts={adultsWhatIs(parts.guardian)} article="children" onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="child-what-is" />
            </Page>
        );
    };

    const adultsLevel = (c: MyChild, top: boolean) => {
        const parts = childParts(c.Level, adults.length);
        return (
            <Page header={header(t('children.adultsTitle'))}
                bottom={parts.invite ? <BottomButton label={t('children.inviteButton')} disabled={isOffline} reason={offReason} onPress={openInvite} testID="child-invite" /> : null}>
                {messages(top)}
                <View style={[styles.flow, { gap: sizes.gap }]} testID="child-adults">
                    <PageAnswer value={`${c.Name} ${c.Surname ?? ''}`.trim()} line={myLinkLine(c, t, words)} />
                    {!detail && !detailFailed ? <ActivityIndicator style={styles.loading} /> : null}
                    {detailFailed ? (
                        <Row title={detailFailed} line={t('schedule.retry')} wrap onPress={() => { setDetailFailed(null); if (childID) void loadChild(childID); }} testID="child-adults-error" />
                    ) : null}
                    {adults.map((a, i) => (
                        <Row key={a.GuardianID} title={adultName(a, t)} line={adultLine(a, words)} onPress={() => push({ kind: 'adult', guardianID: a.GuardianID })} testID={`adult-${i}`} />
                    ))}
                    {parts.full ? <Text style={styles.line} testID="child-adults-full">{t('children.adultsFull', { n: MAX_ADULTS_PER_CHILD })}</Text> : null}
                </View>
                {parts.guardian && invites.length > 0 ? (
                    <View style={[styles.flow, { gap: sizes.gap }]} testID="child-pending">
                        <Text style={styles.heading} accessibilityRole="header">{t('children.pendingTitle')}</Text>
                        {invites.map((inv, i) => {
                            const r = pendingRow(inv, t, words);
                            return <Row key={inv.InviteID} title={r.title} line={r.line} wrap onPress={() => push({ kind: 'pending', inviteID: inv.InviteID })} testID={`child-pending-${i}`} />;
                        })}
                    </View>
                ) : null}
                <WhatIsRow name="children.adultsTitle" texts={adultsWhatIs(parts.guardian)} article="children" onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="child-adults-what-is" />
            </Page>
        );
    };

    const adultLevel = (c: MyChild, guardianID: number, top: boolean) => {
        const i = adults.findIndex((x) => x.GuardianID === guardianID);
        const a = adults[i];
        if (!a) return <Page header={header(t('children.adultsTitle'))}>{messages(top)}</Page>;
        const acts = adultActions(a, c.Level);
        const off = saving || isOffline;
        return (
            <Page header={header(adultName(a, t))} testID={`adult-page-${i}`}>
                {messages(top)}
                <PageAnswer value={adultName(a, t)} line={adultLine(a, words)} />
                {acts.includes('makeGuardian') ? (
                    <Row title={t('children.makeGuardian')} disabled={off} onPress={() => push({ kind: 'adultAsk', guardianID, action: 'makeGuardian' })} testID={`adult-make-guardian-${i}`} />
                ) : null}
                {acts.includes('remove') ? (
                    <Row title={t('children.remove')} danger disabled={off} onPress={() => push({ kind: 'adultAsk', guardianID, action: 'remove' })} testID={`adult-remove-${i}`} />
                ) : null}
                {acts.includes('removeMe') ? (
                    <Row title={t('children.removeMe')} danger disabled={off} onPress={() => push({ kind: 'adultAsk', guardianID, action: 'removeMe' })} testID="adult-remove-me" />
                ) : null}
                <Text style={styles.line}>{c.Level === 'full' ? t('children.adultsNoteGuardian') : t('children.adultsNote')}</Text>
            </Page>
        );
    };

    const adultAskLevel = (guardianID: number, action: AdultAction) => {
        const a = adults.find((x) => x.GuardianID === guardianID);
        if (!a) return null;
        const w = adultAsk(action, a, guardians, t);
        const name = `${a.Name} ${a.Surname ?? ''}`.trim();
        const ok = () => {
            if (action === 'makeGuardian') void run(() => api.guardianLevel(a.GuardianID, 'full'), 'adults', t('children.levelChanged', { name }));
            else if (action === 'remove') void run(() => api.guardianRemove(a.GuardianID), 'adults', t('children.removed', { name }));
            // My link is gone: the child is no longer mine to open (back to the list).
            else void run(() => api.guardianRemove(a.GuardianID), null, t('children.removedMe'), false);
        };
        return (
            <Ask header={{ title: adultName(a, t), back: { label: t('common.back'), onPress: back } }} question={w.title} body={w.body}
                actions={[
                    { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'adult-ask-no' },
                    { label: w.action, look: w.danger ? 'danger' : 'primary', busy: saving, disabled: isOffline, onPress: ok, testID: 'adult-ask-ok' },
                ]}
                error={error} testID="adult-ask" />
        );
    };

    const pendingLevel = (inviteID: number, top: boolean) => {
        const i = invites.findIndex((x) => x.InviteID === inviteID);
        const inv = invites[i];
        if (!inv) return <Page header={header(t('children.pendingTitle'))}>{messages(top)}</Page>;
        const r = pendingRow(inv, t, words);
        return (
            <Page header={header(t('children.pendingTitle'))}
                bottom={<BottomButton label={t('children.revoke')} look="danger" disabled={saving || isOffline} onPress={() => push({ kind: 'revoke', inviteID })} testID={`invite-revoke-${i}`} />}>
                {messages(top)}
                <PageAnswer value={r.title} line={r.line} />
            </Page>
        );
    };

    const revokeLevel = (inviteID: number) => (
        <Ask header={{ title: t('children.pendingTitle'), back: { label: t('common.back'), onPress: back } }} question={t('children.revokeTitle')} body={t('children.revokeBody')}
            actions={[
                { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'invite-revoke-no' },
                { label: t('children.revoke'), look: 'danger', busy: saving, disabled: isOffline, onPress: () => { void run(() => api.inviteRevoke(inviteID), 'adults', t('children.revoked')); }, testID: 'invite-revoke-ok' },
            ]}
            error={error} testID="invite-revoke-ask" />
    );

    const ownLevel = (c: MyChild, top: boolean) => {
        const own = ownState(Number(detail?.person?.HasAccount ?? c.HasAccount) === 1, detail?.person?.Age ?? c.Age, invites);
        return (
            <Page header={header(t('children.ownSection'))}
                bottom={own === 'may' ? (
                    <BottomButton label={t('children.ownButton')} disabled={isOffline} reason={offReason} onPress={() => { setOwnEmail(''); push({ kind: 'ownForm' }); }} testID="child-own-invite" />
                ) : null}>
                {messages(top)}
                <PageAnswer value={`${c.Name} ${c.Surname ?? ''}`.trim()} line={t('children.ownSection')} />
                <View style={styles.noteBox} testID={own === 'under16' ? 'child-own-under16' : 'child-own-state'}>
                    <Text style={styles.noteText}>{ownLine(own, c.Name, t)}</Text>
                </View>
            </Page>
        );
    };

    const ownFormLevel = (c: MyChild, top: boolean) => {
        const valid = EMAIL.test(ownEmail.trim().toLowerCase());
        return (
            <View style={styles.container} testID="own-form">
                <Page header={header(t('children.ownSection'))}
                    bottom={<BottomButton label={t('children.ownSend')} busy={saving} disabled={!valid || isOffline} reason={offReason ?? (valid ? null : t('children.errEmail'))}
                        onPress={() => { void sendOwnAccount(); }} testID="own-send" />}>
                    {messages(top)}
                    {question(t('children.fieldChildEmail'), null)}
                    <Text style={styles.line}>{t('children.ownLead', { name: c.Name })}</Text>
                    {field(null, ownEmail, setOwnEmail, 'own-email', { autoCapitalize: 'none', autoCorrect: false, keyboardType: 'email-address', maxLength: 100, autoFocus: true })}
                </Page>
            </View>
        );
    };

    const addLevel = (step: AddChildStep, top: boolean) => {
        const reasonKey = addChildReason(step, childDraft, parseBirthDate);
        const reason = offReason ?? (reasonKey ? t(reasonKey) : null);
        const next = nextStep(ADD_CHILD_STEPS, step);
        const bottom = next
            ? <BottomButton label={t('blocks.next')} disabled={!!reasonKey} reason={reasonKey ? t(reasonKey) : null} onPress={() => push({ kind: 'add', step: next })} testID={`child-next-${step}`} />
            : <BottomButton label={t('children.addSave')} busy={saving} disabled={!!reasonKey || isOffline} reason={reason} onPress={() => { void saveChild(); }} testID="child-save" />;
        const line = stepLine(ADD_CHILD_STEPS, step, t);
        return (
            <View style={styles.container} testID="child-form">
                <Page header={header(t('children.addButton'))} bottom={bottom} testID={`child-form-${step}`}>
                    {messages(top)}
                    {step === 'name' ? (
                        <>
                            {question(t('children.qName'), line)}
                            {field(t('children.fieldName'), childDraft.name, (v) => setChildDraft({ ...childDraft, name: v }), 'child-name', { autoCapitalize: 'words', maxLength: 50, autoFocus: true })}
                            {field(t('children.fieldSurname'), childDraft.surname, (v) => setChildDraft({ ...childDraft, surname: v }), 'child-surname', { autoCapitalize: 'words', maxLength: 50 })}
                        </>
                    ) : null}
                    {step === 'birth' ? (
                        <>
                            {question(t('children.qBirth'), line)}
                            {field(t('children.fieldBirth'), childDraft.birth, (v) => setChildDraft({ ...childDraft, birth: v }), 'child-birth', {
                                placeholder: t('children.birthPlaceholder'), keyboardType: 'numbers-and-punctuation', maxLength: 12, autoFocus: true,
                            })}
                        </>
                    ) : null}
                    {step === 'iAm' ? (
                        <>
                            {question(t('children.qIAm'), line)}
                            {GUARDIAN_RELATIONS.map((r) => (
                                <Choice key={r} label={words.relation(r)} chosen={childDraft.iAm === r} onPress={() => setChildDraft({ ...childDraft, iAm: r })} testID={`chip-iam-${r}`} />
                            ))}
                            <Text style={styles.line}>{t('children.addHint')}</Text>
                        </>
                    ) : null}
                </Page>
            </View>
        );
    };

    const inviteLevel = (step: InviteStep, top: boolean) => {
        const reasonKey = inviteReason(step, inviteDraft);
        const next = nextStep(INVITE_STEPS, step);
        const bottom = next
            ? <BottomButton label={t('blocks.next')} disabled={!!reasonKey} reason={reasonKey ? t(reasonKey) : null} onPress={() => push({ kind: 'invite', step: next })} testID={`invite-next-${step}`} />
            : <BottomButton label={t('children.inviteSend')} busy={saving} disabled={!!reasonKey || isOffline} reason={offReason ?? (reasonKey ? t(reasonKey) : null)}
                onPress={() => { void sendInvite(); }} testID="invite-send" />;
        const line = stepLine(INVITE_STEPS, step, t);
        const pickAndGo = (d: InviteDraft) => { setInviteDraft(d); if (next) push({ kind: 'invite', step: next }); };
        return (
            <View style={styles.container} testID="invite-form">
                <Page header={header(t('children.inviteButton'))} bottom={bottom} testID={`invite-form-${step}`}>
                    {messages(top)}
                    {step === 'email' ? (
                        <>
                            {question(t('children.qEmail'), line)}
                            {field(t('children.fieldEmail'), inviteDraft.email, (v) => setInviteDraft({ ...inviteDraft, email: v }), 'invite-email', {
                                autoCapitalize: 'none', autoCorrect: false, keyboardType: 'email-address', maxLength: 100, autoFocus: true,
                            })}
                        </>
                    ) : null}
                    {step === 'name' ? (
                        <>
                            {question(t('children.qInviteName'), line)}
                            <Text style={styles.line}>{t('children.optional')}</Text>
                            {field(t('children.fieldInviteName'), inviteDraft.name, (v) => setInviteDraft({ ...inviteDraft, name: v }), 'invite-name', { autoCapitalize: 'words', maxLength: 100, autoFocus: true })}
                        </>
                    ) : null}
                    {step === 'relation' ? (
                        <>
                            {question(t('children.qRelation'), line)}
                            {RELATIONS.map((r) => (
                                <Choice key={r} label={words.relation(r)} chosen={inviteDraft.relation === r} onPress={() => pickAndGo(pickRelation(inviteDraft, r))} testID={`chip-rel-${r}`} />
                            ))}
                        </>
                    ) : null}
                    {step === 'level' ? (
                        <>
                            {question(t('children.qLevel'), line)}
                            {LEVELS.map((l: GuardianLevel) => (
                                <Choice key={l} label={words.level(l)} line={l === 'full' ? t('children.levelFullHint') : t('children.levelHelperHint')}
                                    chosen={inviteDraft.level === l} onPress={() => pickAndGo({ ...inviteDraft, level: l })} testID={`chip-level-${l}`} />
                            ))}
                        </>
                    ) : null}
                    {step === 'children' ? (
                        <>
                            {question(t('children.qForChildren'), line)}
                            {inviteChildren(children).map((c) => (
                                <Row key={c.PersonID} title={c.Name} chosen={inviteDraft.forChildren.includes(c.PersonID)}
                                    onPress={() => setInviteDraft(toggleChild(inviteDraft, c.PersonID))} testID={`chip-for-${c.PersonID}`} />
                            ))}
                            <Text style={styles.line}>{t('children.inviteHint')}</Text>
                        </>
                    ) : null}
                </Page>
            </View>
        );
    };

    const receivedLevel = (inviteID: number, top: boolean) => {
        const inv = received.find((x) => x.InviteID === inviteID);
        if (!inv) return <Page header={header(t('children.inviteTileLabel'))}>{messages(top)}</Page>;
        const p = receivedPage(inv, t, words);
        return (
            <Page header={header(t('children.inviteTileLabel'))}
                bottom={<BottomButton label={t('children.accept')} busy={saving} disabled={isOffline} reason={offReason} onPress={() => { void decide(inv, true); }} testID="received-accept"
                    beside={{ label: t('children.refuse'), look: 'danger', disabled: saving || isOffline, onPress: () => push({ kind: 'refuse', inviteID }), testID: 'received-refuse' }} />}
                testID="received-page">
                {messages(top)}
                <PageAnswer value={p.answer} line={p.as} />
                {p.hint ? <Text style={styles.line}>{p.hint}</Text> : null}
            </Page>
        );
    };

    const refuseLevel = (inviteID: number) => {
        const inv = received.find((x) => x.InviteID === inviteID);
        if (!inv) return null;
        return (
            <Ask header={{ title: t('children.inviteTileLabel'), back: { label: t('common.back'), onPress: back } }} question={t('children.refuseTitle')} body={t('children.refuseBody')}
                actions={[
                    { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'received-refuse-no' },
                    { label: t('children.refuse'), look: 'danger', busy: saving, disabled: isOffline, onPress: () => { void decide(inv, false); }, testID: 'received-refuse-ok' },
                ]}
                error={error} testID="received-refuse-ask" />
        );
    };

    const renderLevel = (l: Level, top: boolean): React.ReactNode => {
        switch (l.kind) {
            // Task 60: a club's invitation, its own page (components/ClubInvites).
            case 'clubInvite': return <ClubInvitePage inviteID={l.inviteID} onBack={back} />;
            case 'received': return receivedLevel(l.inviteID, top);
            case 'refuse': return refuseLevel(l.inviteID);
            case 'add': return addLevel(l.step, top);
            default: break;
        }
        if (!child) return null;
        switch (l.kind) {
            case 'child': return childLevel(child, top);
            case 'club':
                return (
                    <Page header={header(child.Name)}>
                        {messages(top)}
                        {overview.data ? (
                            <ChildClubPage data={overview.data} memberID={l.memberID} onOpenEvent={onOpenEvent} onOpenFees={onOpenFees} onOpenMembership={onOpenMembership}
                                onOpenConsents={onOpenConsents} onAskReason={rsvpReason.open} onAnswered={() => { void overview.load(); }}
                                onOpenAttendance={(memberID) => push({ kind: 'clubAttendance', memberID })} />
                        ) : <ActivityIndicator style={styles.loading} />}
                    </Page>
                );
            case 'clubAttendance':
                return <Page header={header(t('childOverview.attendance'))}>{overview.data ? <ChildClubAttendance data={overview.data} memberID={l.memberID} /> : null}</Page>;
            case 'adults': return adultsLevel(child, top);
            case 'adult': return adultLevel(child, l.guardianID, top);
            case 'adultAsk': return adultAskLevel(l.guardianID, l.action);
            case 'pending': return pendingLevel(l.inviteID, top);
            case 'revoke': return revokeLevel(l.inviteID);
            case 'own': return ownLevel(child, top);
            case 'ownForm': return ownFormLevel(child, top);
            case 'invite': return inviteLevel(l.step, top);
        }
    };

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z);
    // Zašto ne dolazi? is the last one when it is open.
    const nest = (i: number): React.ReactNode => {
        const lastLevel = i === levels.length - 1;
        const over = !lastLevel ? nest(i + 1) : rsvpReason.page;
        return (
            <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i], lastLevel && !rsvpReason.page)}</View>} onBack={back}>
                {over}
            </SwipeBackWrapper>
        );
    };
    return (
        <SwipeBackWrapper parent={listLevel} onBack={back}>
            {levels.length > 0 ? nest(0) : null}
        </SwipeBackWrapper>
    );
}
