import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@library/providers';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Facts } from '../../components/Facts';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { PrivateImage } from '../../components/PrivateImage';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { Tile } from '../../components/Tile';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useProfileService, type ProfileEntity } from '../../services/profileService';
import { useSessionsService, type SessionRow } from '../../services/sessionsService';
import { useClubsStore, rolesOf } from '../../stores/useClubsStore';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { usePersonsStore } from '../../stores/usePersonsStore';
import { LANG_MAP } from '../../stores/useUserSettingsStore';
import { dateLocale } from '../../utils/dateLocale';
import { ROLE_KEY } from '../../utils/labels';
import { pickPhoto } from '../../utils/pickAttachment';
import {
    PROFILE_WHAT_IS, afterSave, afterSignOut, avatarOf, badNotice, clubFacts, deviceLine, deviceName, devicesRow, devicesSplit, editsOff,
    goodNotice, languageWord, nameBody, passwordProblem, phoneBody, phoneKeptShown, phoneValue, photoOff, photoRows, photoValue,
    profileAnswer, profileBack, profileFacts, profileInitial, profileName, saveProblem, signOutOthersShown,
    type ProfileLevel, type ProfileNotice,
} from '../../utils/profileView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/**
 * ☰'s account tile, Postavke' account card › PROFIL (`profile`, `/profil`; everyone signed in): everything about you, the
 * identity first. The e-mail is shown, never edited: invitations to a club role and to a child match it (the API refuses a
 * change with 107003). The photo: taken or chosen (square, sent at 1024 px) or removed; avatars are private (PrivateImage).
 * My roles per club (one account, a role per club, PLAN §2.1; being a parent is not a club role: the children are in "Moja
 * djeca"); where this account is signed in (the sessions, DB 21: sign out the phone you gave away); the password.
 * Offline: what the persisted stores hold is still shown, the profile's card falls back to the session's name and e-mail, and
 * the edits and the photo are off (a save would be refused); the sessions are not shown.
 *
 * **Task 64 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć", Appendix A.36 items 322–329; its
 * rules utils/profileView.ts, every page an inner level, nested): the root `profile-screen`; THE ANSWER (`profile-answer`: the name,
 * "Djeca: 2"); the photo a TILE (`profile-photo`, off offline) → **Fotografija profila** (`profile-photo-page`: Fotografirajte
 * `profile-photo-take`, Odaberite iz fotografija `profile-photo-choose`, Ukloni fotografiju `profile-photo-remove` → asking on the
 * page `profile-photo-remove-ask` / `-ok` / `-no` (it removed at once), Odustani at the bottom `profile-photo-cancel`: Android's
 * system sheet dropped it); the notice in ITS TONE (`profile-notice`: every message was green); `Facts` (`profile-facts`: E-pošta,
 * Član od, Broj računa, **Jezik in words**: it said "hr") and Moje uloge u klubovima (`profile-clubs`, `profile-clubs-none`); rows
 * **Ime i prezime** (`profile-name-row` → `profile-name-page`: `profile-name`, `profile-surname`, Spremi `profile-name-save`) and
 * **Telefon** (`profile-phone-row` → `profile-phone-page`: `profile-phone`, Spremi `profile-phone-save`; the API keeps the number when
 * the field is empty, and the page says so: `profile-phone-kept`), both off offline as the Uredi pill was; **Promijeni lozinku**
 * (`profile-password-row` → `profile-password-page`: `profile-password-current|new|again`, Spremi `profile-password-save`); **Više ›
 * Prijavljeni uređaji (2)** (`profile-devices-row`, not offline; a failed read a retry: it hid) → their page (`profile-devices-page`:
 * this device a fact, each other a row `profile-device-<id>` → its question `profile-device-ask` / `-ok` / `-no`; **Odjavi sve
 * ostale uređaje** at the bottom `profile-devices-others` → `profile-others-ask` / `-ok` / `-no`); Što je ovo? (`profile-what-is`:
 * why the e-mail does not change). A failed save in the bad tone on its page (`profile-name-error` …).
 */
interface ProfileScreenProps {
    onClose: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

export default function ProfileScreen({ onClose, onOpenWhatIs, onOpenHelp }: ProfileScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const { t } = useTranslation('app');
    const { user, refreshUser } = useAuth();
    const { getMyProfile, updateProfile, updatePassword, uploadAvatar, removeAvatar } = useProfileService();
    const { getSessions, revokeSession, revokeOthers } = useSessionsService();
    const clubs = useClubsStore((s) => s.clubs);
    const childCount = usePersonsStore((s) => s.children.length);
    const isOffline = useOfflineModeStore((s) => s.isOffline);

    const [profile, setProfile] = useState<ProfileEntity | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [levels, setLevels] = useState<ProfileLevel[]>([]);
    const [notice, setNotice] = useState<ProfileNotice | null>(null);
    const [avatarBusy, setAvatarBusy] = useState(false);
    // the pages' answers, each filled from the profile when its page opens
    const [name, setName] = useState('');
    const [surname, setSurname] = useState('');
    const [phone, setPhone] = useState('');
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [saving, setSaving] = useState(false);
    const [pageError, setPageError] = useState<string | null>(null);
    const [sessions, setSessions] = useState<SessionRow[] | null>(null);
    const [sessionsFailed, setSessionsFailed] = useState(false);

    const loadSessions = useCallback(async () => {
        setSessionsFailed(false);
        const res = await getSessions();
        if (res.success && Array.isArray(res.data)) setSessions(res.data); else { setSessions(null); setSessionsFailed(true); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const load = useCallback(async () => {
        const res = await getMyProfile();
        if (res.success && res.data) setProfile(res.data);
        setLoading(false);
        void loadSessions();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);

    const onRefresh = async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    };

    const push = (l: ProfileLevel) => {
        setPageError(null);
        if (l.kind === 'name') { setName(profile?.Name ?? ''); setSurname(profile?.Surname ?? ''); }
        if (l.kind === 'phone') setPhone(profile?.Phone ?? '');
        if (l.kind === 'password') { setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); }
        setLevels((ls) => [...ls, l]);
    };
    /** Back one level; not while a save runs (its button is busy then). */
    const back = () => {
        if (saving) return;
        const b = profileBack(levels);
        if (b === 'close') onClose(); else { setPageError(null); setLevels(b); }
    };

    // ── The saves: the old form's body, the old checks ────────────────────────────────────────────────────────────────────
    const save = async (body: ReturnType<typeof nameBody>) => {
        const problem = saveProblem(body);
        if (problem) { setPageError(t(problem)); return; }
        setSaving(true); setPageError(null);
        const res = await updateProfile(body);
        setSaving(false);
        if (!res.success) { setPageError(res.error ?? t('profile.saveFailed')); return; }
        setLevels(afterSave());
        setNotice(goodNotice(t('profile.saved')));
        await load();
        // The header, the Menu and Home greet by the session's name.
        void refreshUser();
    };
    const savePassword = async () => {
        const problem = passwordProblem(currentPassword, newPassword, confirmPassword);
        if (problem) { setPageError(t(problem)); return; }
        setSaving(true); setPageError(null);
        const res = await updatePassword(currentPassword, newPassword);
        setSaving(false);
        if (!res.success) { setPageError(res.error ?? t('profile.passwordFailed')); return; }
        setLevels(afterSave());
        setNotice(goodNotice(t('profile.passwordChanged')));
        // The API signs the other devices out with it.
        void loadSessions();
    };

    // ── The photo ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const setAvatar = async (how: 'camera' | 'library') => {
        const picked = await pickPhoto(how, { square: true, maxSide: 1024 });
        if (!picked.ok) {
            if (picked.reason === 'denied') setNotice(badNotice(t('profile.photoDenied')));
            else if (picked.reason === 'failed') setNotice(badNotice(t('profile.photoFailed')));
            return;
        }
        setAvatarBusy(true);
        const res = await uploadAvatar(picked.file);
        setAvatarBusy(false);
        if (!res.success) { setNotice(badNotice(res.error ?? t('profile.photoFailed'))); return; }
        setProfile((p) => (p ? { ...p, ProfilePicture: res.data?.profilePicture ?? null } : p));
        setNotice(null);
        setLevels(afterSave());
        void refreshUser?.();
    };
    const dropAvatar = async () => {
        if (avatarBusy) return;
        setAvatarBusy(true); setPageError(null);
        const res = await removeAvatar();
        setAvatarBusy(false);
        if (!res.success) { setPageError(res.error ?? t('profile.photoFailed')); return; }
        setProfile((p) => (p ? { ...p, ProfilePicture: null } : p));
        setNotice(null);
        setLevels(afterSave());
        void refreshUser?.();
    };

    // ── The devices ───────────────────────────────────────────────────────────────────────────────────────────────────────
    const signOut = async (sessionID: number | 'others') => {
        if (saving) return;
        setSaving(true); setPageError(null);
        const res = sessionID === 'others' ? await revokeOthers() : await revokeSession(sessionID);
        setSaving(false);
        if (!res.success) { setPageError(res.error ?? t('profile.deviceSignOutFailed')); return; }
        setLevels(afterSignOut);
        await loadSessions();
    };

    const formatDate = (iso: string | null | undefined): string => {
        if (!iso) return '—';
        const d = new Date(iso.replace(' ', 'T'));
        return Number.isNaN(d.getTime()) ? iso.slice(0, 10) : d.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
    };

    const fullName = profileName(profile, user ?? null);
    const avatarUrl = avatarOf(profile, user ?? null);
    const picture = (side: number) => {
        const box = { width: side, height: side, borderRadius: side / 2 };
        return avatarBusy ? <View style={[styles.avatar, box]}><ActivityIndicator /></View>
            : avatarUrl?.startsWith('/api/') ? <PrivateImage path={avatarUrl} style={[styles.avatar, box]} />
            : avatarUrl ? <Image source={{ uri: avatarUrl }} style={[styles.avatar, box]} />
            : <View style={[styles.avatar, box]}><Text style={styles.avatarText}>{profileInitial(fullName, user?.email)}</Text></View>;
    };
    const header = (onBack: () => void) => <ScreenHeader title={t('profile.title')} back={{ label: t('profile.back'), onPress: onBack }} />;
    const toned = (n: ProfileNotice | null, testID: string) => (n
        ? <Text style={[styles.note, { color: toneColors(colors, n.tone).text }]} accessibilityLiveRegion="polite" testID={testID}>{n.tone === 'good' ? `✓ ${n.text}` : n.text}</Text>
        : null);
    const pageErrorLine = (testID: string) => toned(pageError ? badNotice(pageError) : null, testID);
    const field = { minHeight: sizes.heights.bottomButton };
    const off = editsOff(isOffline, profile);
    const answer = profileAnswer(fullName, childCount, t);
    const myClubs = clubs.map((c) => ({ ClubID: c.ClubID, ShortName: c.ShortName, roles: rolesOf(c) }));
    const devices = devicesRow(isOffline, sessions, sessionsFailed);

    // ── Profil ────────────────────────────────────────────────────────────────────────────────────────────────────────────
    const mainLevel = (
        <View style={styles.container}>
            <Page header={header(onClose)} refreshing={refreshing} onRefresh={() => { void onRefresh(); }} testID="profile-screen">
                {loading ? <ActivityIndicator style={styles.loading} /> : (
                    <>
                        <PageAnswer value={answer.value} line={answer.line} testID="profile-answer" />
                        <Tile label={t('profile.photoTitle')} value={photoValue(!!avatarUrl, t)} picture={picture(sizes.heights.row)}
                            disabled={photoOff(isOffline, profile, false)} busy={avatarBusy} onPress={() => push({ kind: 'photo' })} testID="profile-photo" />
                        {toned(notice, 'profile-notice')}
                        <Facts items={profileFacts(profile, user ?? null, formatDate(profile?.FirstDate), languageWord(profile, LANG_MAP), t)} selectable testID="profile-facts" />
                        <Text style={styles.heading} accessibilityRole="header">{t('profile.sectionClubs')}</Text>
                        {myClubs.length > 0
                            ? <Facts items={clubFacts(myClubs, ROLE_KEY, t)} testID="profile-clubs" />
                            : <Text style={styles.line} testID="profile-clubs-none">{t('profile.clubsNone')}</Text>}
                        <Row title={t('profile.nameRow')} line={fullName || null} disabled={off} onPress={() => push({ kind: 'name' })} testID="profile-name-row" />
                        <Row title={t('profile.phone')} value={phoneValue(profile, t)} disabled={off} onPress={() => push({ kind: 'phone' })} testID="profile-phone-row" />
                        <Row title={t('profile.changePassword')} disabled={isOffline} onPress={() => push({ kind: 'password' })} testID="profile-password-row" />
                        {isOffline ? <Text style={styles.line} testID="profile-offline">{t('profile.offlineHint')}</Text> : null}
                        <MoreGroup>
                            {devices.kind === 'list' ? (
                                <Row title={t('profile.devicesRow', { n: devices.n })} onPress={() => push({ kind: 'devices' })} testID="profile-devices-row" />
                            ) : devices.kind === 'failed' ? (
                                <Row title={t('profile.devicesTitle')} line={t('profile.devicesFailed')} wrap onPress={() => { void loadSessions(); }} testID="profile-devices-row" />
                            ) : null}
                        </MoreGroup>
                        <WhatIsRow name="profile.title" texts={PROFILE_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="profile-what-is" />
                    </>
                )}
            </Page>
        </View>
    );

    // ── Fotografija profila, and its question ─────────────────────────────────────────────────────────────────────────────
    const photoLevel = (
        <View style={styles.container}>
            <Page header={header(back)} bottom={<BottomButton label={t('profile.cancel')} look="secondary" onPress={back} testID="profile-photo-cancel" />}
                testID="profile-photo-page">
                <Text style={styles.question} accessibilityRole="header">{t('profile.photoTitle')}</Text>
                <View style={styles.photoBox}>{picture(Math.round(sizes.heights.tile * 1.4))}</View>
                {toned(notice && notice.tone === 'bad' ? notice : null, 'profile-photo-notice')}
                {photoRows(!!avatarUrl).map((r) => (r === 'remove'
                    ? <Row key={r} title={t('profile.photoRemove')} danger disabled={avatarBusy} onPress={() => push({ kind: 'photoRemove' })} testID="profile-photo-remove" />
                    : <Row key={r} icon={r === 'take' ? '📷' : '🖼'} title={t(r === 'take' ? 'profile.photoTake' : 'profile.photoChoose')} disabled={avatarBusy}
                        onPress={() => { void setAvatar(r === 'take' ? 'camera' : 'library'); }} testID={`profile-photo-${r}`} />))}
            </Page>
        </View>
    );
    const photoRemoveLevel = (
        <Ask header={{ title: t('profile.title'), back: { label: t('profile.back'), onPress: back } }}
            question={t('profile.photoRemoveAsk')} body={t('profile.photoRemoveAskBody')} error={pageError}
            actions={[
                { label: t('profile.cancel'), look: 'secondary', onPress: back, testID: 'profile-photo-remove-no' },
                { label: t('profile.photoRemove'), look: 'danger', busy: avatarBusy, onPress: () => { void dropAvatar(); }, testID: 'profile-photo-remove-ok' },
            ]}
            testID="profile-photo-remove-ask" />
    );

    // ── Ime i prezime; Telefon; Promijeni lozinku: each its question, Spremi at the bottom ────────────────────────────────────
    const nameLevel = (
        <View style={styles.container}>
            <Page header={header(back)} bottom={<BottomButton label={t('profile.save')} busy={saving} onPress={() => { void save(nameBody(profile, name, surname)); }} testID="profile-name-save" />}
                testID="profile-name-page">
                <Text style={styles.question} accessibilityRole="header">{t('profile.nameRow')}</Text>
                <Text style={styles.label}>{t('profile.name')}</Text>
                <TextInput style={[styles.input, field]} value={name} onChangeText={setName} autoCapitalize="words" autoFocus
                    accessibilityLabel={t('profile.name')} testID="profile-name" />
                <Text style={styles.label}>{t('profile.surname')}</Text>
                <TextInput style={[styles.input, field]} value={surname} onChangeText={setSurname} autoCapitalize="words"
                    accessibilityLabel={t('profile.surname')} testID="profile-surname" />
                {pageErrorLine('profile-name-error')}
            </Page>
        </View>
    );
    const phoneLevel = (
        <View style={styles.container}>
            <Page header={header(back)} bottom={<BottomButton label={t('profile.save')} busy={saving} onPress={() => { void save(phoneBody(profile, phone)); }} testID="profile-phone-save" />}
                testID="profile-phone-page">
                <Text style={styles.question} accessibilityRole="header">{t('profile.phone')}</Text>
                <TextInput style={[styles.input, field]} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoFocus placeholder="+385…"
                    placeholderTextColor={colors.textSecondary} accessibilityLabel={t('profile.phone')} testID="profile-phone" />
                <Text style={styles.line}>{t('profile.phoneHint')}</Text>
                {phoneKeptShown(profile, phone) ? <Text style={styles.line} testID="profile-phone-kept">{t('profile.phoneKept', { phone: profile?.Phone ?? '' })}</Text> : null}
                {pageErrorLine('profile-phone-error')}
            </Page>
        </View>
    );
    const passwordLevel = (
        <View style={styles.container}>
            <Page header={header(back)} bottom={<BottomButton label={t('profile.save')} busy={saving} onPress={() => { void savePassword(); }} testID="profile-password-save" />}
                testID="profile-password-page">
                <Text style={styles.question} accessibilityRole="header">{t('profile.changePassword')}</Text>
                <Text style={styles.label}>{t('profile.currentPassword')}</Text>
                <TextInput style={[styles.input, field]} value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry autoCapitalize="none" autoComplete="password"
                    textContentType="password" autoFocus accessibilityLabel={t('profile.currentPassword')} testID="profile-password-current" />
                <Text style={styles.label}>{t('profile.newPassword')}</Text>
                <TextInput style={[styles.input, field]} value={newPassword} onChangeText={setNewPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password"
                    textContentType="newPassword" accessibilityLabel={t('profile.newPassword')} testID="profile-password-new" />
                <Text style={styles.label}>{t('profile.confirmPassword')}</Text>
                <TextInput style={[styles.input, field]} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password"
                    textContentType="newPassword" accessibilityLabel={t('profile.confirmPassword')} testID="profile-password-again" />
                <Text style={styles.line}>{t('profile.passwordHint')}</Text>
                {pageErrorLine('profile-password-error')}
            </Page>
        </View>
    );

    // ── Prijavljeni uređaji; a device's question; the others' question ───────────────────────────────────────────────────
    const split = devicesSplit(sessions ?? []);
    const devicesLevel = (
        <View style={styles.container}>
            <Page header={header(back)}
                bottom={sessions && signOutOthersShown(sessions)
                    ? <BottomButton label={t('profile.devicesSignOutOthers')} onPress={() => push({ kind: 'others' })} testID="profile-devices-others" /> : null}
                testID="profile-devices-page">
                <PageAnswer value={t('profile.devicesTitle')} line={t('profile.devicesHint')} />
                {!sessions && !sessionsFailed ? <ActivityIndicator style={styles.loading} /> : null}
                {sessionsFailed ? <Row title={t('profile.devicesTitle')} line={t('profile.devicesFailed')} wrap onPress={() => { void loadSessions(); }} testID="profile-devices-error" /> : null}
                {split.mine.length > 0
                    ? <Facts items={split.mine.map((s) => [deviceName(s, t), deviceLine(s, formatDate, t), null, `profile-device-${String(s.SessionID)}`] as const)} testID="profile-device-this" />
                    : null}
                {split.others.map((s) => (
                    <Row key={s.SessionID} title={deviceName(s, t)} line={deviceLine(s, formatDate, t)} onPress={() => push({ kind: 'device', id: s.SessionID })}
                        testID={`profile-device-${String(s.SessionID)}`} />
                ))}
            </Page>
        </View>
    );
    const deviceLevel = (id: number) => {
        const s = sessions?.find((x) => x.SessionID === id) ?? null;
        return (
            <Ask header={{ title: t('profile.devicesTitle'), back: { label: t('profile.back'), onPress: back } }}
                question={s ? deviceName(s, t) : t('profile.devicesTitle')}
                body={s ? `${deviceLine(s, formatDate, t)}\n${t('profile.deviceSignOutConfirm')}` : t('profile.deviceSignOutConfirm')} error={pageError}
                actions={[
                    { label: t('profile.cancel'), look: 'secondary', onPress: back, testID: 'profile-device-no' },
                    { label: t('profile.deviceSignOut'), look: 'danger', busy: saving, onPress: () => { void signOut(id); }, testID: 'profile-device-ok' },
                ]}
                testID="profile-device-ask" />
        );
    };
    const othersLevel = (
        <Ask header={{ title: t('profile.devicesTitle'), back: { label: t('profile.back'), onPress: back } }}
            question={t('profile.devicesSignOutOthersConfirm')} error={pageError}
            actions={[
                { label: t('profile.cancel'), look: 'secondary', onPress: back, testID: 'profile-others-no' },
                { label: t('profile.devicesSignOutOthers'), look: 'danger', busy: saving, onPress: () => { void signOut('others'); }, testID: 'profile-others-ok' },
            ]}
            testID="profile-others-ask" />
    );

    const levelOf = (l: ProfileLevel): React.ReactNode => {
        switch (l.kind) {
            case 'photo': return photoLevel;
            case 'photoRemove': return photoRemoveLevel;
            case 'name': return nameLevel;
            case 'phone': return phoneLevel;
            case 'password': return passwordLevel;
            case 'devices': return devicesLevel;
            case 'device': return deviceLevel(l.id);
            case 'others': return othersLevel;
        }
    };
    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={levelOf(levels[i])} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container}>
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
