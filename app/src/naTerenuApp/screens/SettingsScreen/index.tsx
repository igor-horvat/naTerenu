import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, Text, TextInput, View } from 'react-native';
import { appAlert } from '@library/utils/appAlert';
import type { Release } from '@library/utils/changelogView';
import { useTranslation } from 'react-i18next';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useUserSettingsStore, LANG_MAP, LANG_ORDER } from '../../stores/useUserSettingsStore';
import type { UserSettingsData } from '../../stores/useUserSettingsStore';
import { useSettingsService } from '../../services/settingsService';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { useAttendanceOutboxStore } from '../../stores/useAttendanceOutboxStore';
import { useAccountService, type DeletionRequest } from '../../services/accountService';
import { clearAllAppData } from '../../utils/clearAllAppData';
import { pushAvailable, getPushPermission } from '../../services/pushNotifications';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import type { HelpArticleID } from '../../assets/helpContent';
import changelog from '../../assets/changelog.json';
import { makeStyles } from './styles';
import { ScreenHeader } from '../../components/ScreenHeader';
import { ClubAnnouncementPrefs } from '../../components/ClubAnnouncementPrefs';
import { dateLocale } from '../../utils/dateLocale';
import { useUpdateReady } from '../../hooks/useAppUpdates';
import { OTA_LABEL } from '../AboutScreen/UpdatesRow';
import { AccountCard } from './AccountCard';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { Segment } from '../../components/Segment';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import type { WhatIsParams } from '../../utils/whatIsView';
import {
    aboutRowView, afterDeletionRequest, afterSwitchSave, afterWithdraw, CONTACT_EMAIL, clearDataBody, DELETE_WHAT_IS, DELETE_WHAT_KEYS,
    deletePage, deleteWordOk, inSentence, languageChoices, offlineLine, openRequestOf, permissionLines, SETTINGS_WHAT_IS_ARTICLE, settingsBack,
    settingsPush, settingsSections, sizeValue, themeOptions, toThemeStep, unsentTaps, whatsNewHint, YOUR_DATA_KEYS,
    type PermissionState, type SettingsLevel, type SettingsRow,
} from '../../utils/settingsView';

interface SettingsScreenProps {
    onClose: () => void;
    /** Odjava: App.tsx's sign-out question (the library's DialogScreen, with the unsent attendance). */
    onLogout: () => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`): Postavke' own and Obriši račun's. */
    onOpenWhatIs: (params: WhatIsParams) => void;
    /** The account tile's tap and Profil: the name, the phone, the photo, the password, the signed-in devices. */
    onOpenProfile: () => void;
    /** Privatnost › Privole (☰ › Privole's screen). */
    onOpenConsents: () => void;
    /** The last section: O aplikaciji Na Terenu (the version, the updates, the legal pages, contact) and Novosti. */
    onOpenAbout: () => void;
    onOpenWhatsNew: () => void;
    /** Prikaz › Veličina (task 46): Koliko veliko? (screens/SizeScreen, NavScreen `size`). */
    onOpenSize: () => void;
}

/** The two push switches: the setting each saves. */
type PushSwitch = 'PushNotifications' | 'AlertSounds';

/**
 * Every setting, in weAndMe's order since task 39 (its task 38, tempoLab's task 66; busLine's order before that; no plans
 * and no store billing in Na Terenu, PLAN §1.6):
 *
 *   the account tile (AccountCard.tsx: who; the active club and my roles, the clubs I play for, my children → Profil) ·
 *   Profil · How to · Jezik · Prikaz · Obavijesti · Obavijesti klubova · Dopuštenja · Izvanmrežni način ·
 *   Privatnost (Vaši podaci, Privole, Pošalji mi moje podatke) · Račun · Odjava · O aplikaciji (O aplikaciji Na Terenu, Novosti)
 *
 * The order and which rows show are utils/settingsView.ts (tested); this screen draws each row. O aplikaciji Na Terenu is
 * its own pushed screen (screens/AboutScreen: the version with which code runs, the over-the-air updates, the privacy
 * policy, the terms, the DPA, contact), and so is Novosti (screens/AboutScreen/WhatsNewScreen).
 *
 * The API stores the language, the theme, the text size and the two push switches
 * (shown only where this build does push: services/pushNotifications `pushAvailable`,
 * as naRedu restored it). Offline mode is this phone's own switch. Sessions (this
 * phone and the others signed in) are on the Profile, as in weAndMe.
 *
 * **Task 65 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Postavke, O aplikaciji, Obriši račun", Appendix A.32 items
 * 296–309), on a `Page` (`settings-screen`), the sections and their order unchanged (the help's paths name them):
 * - the account TILE (`settings-account-card`); every row a `Row` (`settings-profile`, `settings-help`, `settings-language`,
 *   `settings-size`, `settings-permissions`, `settings-your-data`, `settings-consents`, `settings-export`, `settings-clear-data`,
 *   `settings-delete-account`, `settings-logout`, `settings-about`, `settings-whatsnew`); Tema the Segment of task 46;
 * - **SWITCH ROWS**: Push obavijesti (`settings-push`) and Zvukovi upozorenja (`settings-sounds`), each saved at once; **a failed
 *   save goes back and says so** (`settings-alerts-error`: it stayed flipped, silently undone at the next sign-in); Obavijesti
 *   klubova' the same (components/ClubAnnouncementPrefs); Izvanmrežni način (`settings-offline`) with its warning as the
 *   row's second line while on;
 * - **EVERY QUESTION ON THE PAGE** (`Ask`, in today's alert's words): turning offline mode on (`settings-offline-ask`; off at
 *   once), Pošalji mi moje podatke (`settings-export-ask`), **Obriši podatke aplikacije saying the unsent attendance**
 *   (`settings-clear-ask`: THE SIGN-OUT QUESTION'S COUNT, `unsentTaps`), Obriši račun's "Obrisati račun?" and Povuci zahtjev's
 *   (it withdrew unasked);
 * - **Obriši račun one question per screen** (`settings-delete-page` → `settings-delete-reason-page` → `settings-delete-word-page`
 *   → `settings-delete-ask`); its Pošalji mi moje podatke asks as the Privatnost row does (it sent at once); what is sent is
 *   today's request; an open request its answer and Povuci zahtjev at the bottom; our admin's account its text only;
 * - **Odjava a danger row**; its question stays App.tsx's DialogScreen;
 * - Jezik (`Choice`s), Dopuštenja (each permission's state in words; on the web "Ne koristi se" and no button, which did
 *   nothing there) and Vaši podaci (the five texts as cards to read, Pišite nam ↗) pages; the "Kako" links in Što je ovo? (`settings-what-is`,
 *   `settings-delete-what-is`).
 *
 * The pages are an inner level of this screen rather than nav-stack entries, nested (SwipeBackWrapper), so Back, the edge
 * swipe, Android's back, Esc and VoiceOver's Z go back one at a time (pages since 2026-10-22, not pageSheet modals: a modal
 * is its own window, out of reach of the app's left-edge swipe).
 */
export default function SettingsScreen({
    onClose, onLogout, onOpenHelp, onOpenWhatIs, onOpenProfile, onOpenConsents, onOpenAbout, onOpenWhatsNew, onOpenSize,
}: SettingsScreenProps) {
    const { colors } = useTheme();
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const { t } = useTranslation('app');
    const settings = useUserSettingsStore();
    const { setSingleSetting } = useUserSettingsStore();
    const { saveUserSettings } = useSettingsService();
    const { isOffline, offlineSince, setOffline } = useOfflineModeStore();
    // The attendance taps not sent yet: the same count the sign-out question says (App.tsx `unsentAttendance`).
    const unsent = useAttendanceOutboxStore((s) => unsentTaps(s.sheets));
    const { getDeletionState, requestDeletion, withdrawDeletion, emailMyData } = useAccountService();
    const [levels, setLevels] = useState<SettingsLevel[]>([]);
    // A downloaded fix waiting for a restart: the About row says so (Restart is on the About page).
    const updateReady = useUpdateReady();

    // ── deletion request ─────────────────────────────────────────────────────
    const [openRequest, setOpenRequest] = useState<DeletionRequest | null>(null);
    // 0 = may ask; any other code (our admin's staff account, 115613) cannot ask here.
    const [blockedCode, setBlockedCode] = useState(0);
    const [deleteReason, setDeleteReason] = useState('');
    const [deleteWord, setDeleteWord] = useState('');
    const [deleteBusy, setDeleteBusy] = useState(false);
    const [exportBusy, setExportBusy] = useState(false);
    // A failure on an asking page (the export, the request, the withdrawal), said on it in the danger colour.
    const [askError, setAskError] = useState<string | null>(null);
    // The push switch being saved, and a save that failed (said under the section).
    const [switchBusy, setSwitchBusy] = useState<PushSwitch | null>(null);
    const [switchError, setSwitchError] = useState<string | null>(null);

    const loadDeletion = useCallback(async () => {
        const res = await getDeletionState();
        if (res.success && res.data) {
            setOpenRequest(openRequestOf(res.data.requests));
            setBlockedCode(Number(res.data.blockedCode ?? 0));
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!isOffline) void loadDeletion();
    }, [isOffline, loadDeletion]);

    const push = (l: SettingsLevel) => { setAskError(null); setLevels((ls) => settingsPush(ls, l)); };
    /** Back one level; not while what an asking page started runs (its button is busy then). */
    const back = () => {
        if (deleteBusy || exportBusy) return;
        const b = settingsBack(levels);
        setAskError(null);
        if (b === 'close') onClose(); else setLevels(b);
    };

    // Optimistic: flip the store first so the UI (and the theme) reacts at once,
    // then persist. A failed save leaves the local value ahead of the server until
    // the next login re-reads it — acceptable for the theme and the language, which
    // this phone shows at once (the Size step does the same). Offline, the refused save is the same case.
    const update = useCallback(<K extends keyof UserSettingsData>(key: K, value: UserSettingsData[K]) => {
        setSingleSetting(key, value);
        const next = { ...useUserSettingsStore.getState() } as unknown as UserSettingsData;
        void saveUserSettings({
            LangID: next.LangID,
            ThemeID: next.ThemeID,
            PushNotifications: next.PushNotifications,
            AlertSounds: next.AlertSounds,
        });
    }, [setSingleSetting, saveUserSettings]);

    // The push switches (task 65): flipped at once and saved with the same four fields; a save that fails goes back to what
    // the account keeps and says so (it stayed flipped, undone silently at the next sign-in).
    const saveSwitch = async (key: PushSwitch, on: boolean) => {
        const before = useUserSettingsStore.getState()[key];
        const wanted = on ? 1 : 0;
        setSingleSetting(key, wanted);
        setSwitchBusy(key);
        setSwitchError(null);
        const next = { ...useUserSettingsStore.getState() } as unknown as UserSettingsData;
        const res = await saveUserSettings({
            LangID: next.LangID,
            ThemeID: next.ThemeID,
            PushNotifications: next.PushNotifications,
            AlertSounds: next.AlertSounds,
        });
        setSwitchBusy(null);
        setSingleSetting(key, afterSwitchSave(res.success, wanted, before));
        if (!res.success) setSwitchError(res.error ?? t('settings.saveFailed'));
    };

    const toggleOffline = (on: boolean) => {
        if (!on) {
            setOffline(false);
            return;
        }
        push({ kind: 'offlineAsk' });
    };

    const formatDate = (iso: string | null | undefined): string => {
        if (!iso) return '—';
        const d = new Date(String(iso).replace(' ', 'T'));
        return Number.isNaN(d.getTime())
            ? String(iso).slice(0, 10)
            : d.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
    };

    // The export is offered BEFORE the request (busLine's order): once an account is
    // erased there is nothing left to ask for. Mailed, because the app cannot save a file.
    // Asked on the page first (Privatnost's row and Obriši račun's first step); "Šaljemo" stays an alert that only reports.
    const sendMyData = async () => {
        setExportBusy(true);
        setAskError(null);
        const res = await emailMyData();
        setExportBusy(false);
        if (res.success && res.data?.sent) {
            setLevels((ls) => ls.slice(0, -1));
            appAlert(t('settings.exportSentTitle'), t('settings.exportSentMsg'));
        } else {
            setAskError(res.error ?? t('settings.exportFailed'));
        }
    };

    // A typed word, not a second tap: the request is reversible, but nobody should
    // file it by brushing a button.
    const wordOk = deleteWordOk(deleteWord, t('settings.deleteWord'));

    const submitDeletion = async () => {
        setDeleteBusy(true);
        setAskError(null);
        const res = await requestDeletion(deleteReason);
        setDeleteBusy(false);
        if (res.success && res.data) {
            setOpenRequest(res.data);
            setDeleteReason('');
            setDeleteWord('');
            setLevels(afterDeletionRequest());
        } else {
            setAskError(res.error ?? t('settings.deleteFailed'));
        }
    };

    const submitWithdraw = async () => {
        setDeleteBusy(true);
        setAskError(null);
        const res = await withdrawDeletion();
        setDeleteBusy(false);
        if (res.success) {
            setOpenRequest(null);
            setLevels(afterWithdraw());
            appAlert(t('settings.deleteWithdrawnTitle'), t('settings.deleteWithdrawnMsg'));
        } else {
            setAskError(res.error ?? t('settings.deleteFailed'));
        }
    };

    const lang = LANG_MAP[settings.LangID] ?? LANG_MAP[5];
    const hasPush = pushAvailable();
    const top = levels.length > 0 ? levels[levels.length - 1] : null;

    // The notification permission as the phone has it, read each time the Permissions
    // page opens (naRedu).
    const [notifPerm, setNotifPerm] = useState<PermissionState>(null);
    const onPermissions = top?.kind === 'permissions';
    useEffect(() => {
        if (!onPermissions || !hasPush) return;
        void getPushPermission()
            .then((p) => setNotifPerm(p?.status ?? null))
            .catch(() => setNotifPerm(null));
    }, [onPermissions, hasPush]);

    // ── Postavke ─────────────────────────────────────────────────────────────

    const sections = settingsSections({ offline: isOffline, push: hasPush });
    const about = aboutRowView(t, settings.appVersion, OTA_LABEL, updateReady);
    const whatsNewLine = whatsNewHint(t, changelog as Release<unknown>[]);
    const offlineSinceText = isOffline && offlineSince
        ? new Date(offlineSince).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
        : null;

    /** One row. */
    const renderRow = (key: SettingsRow): React.ReactNode => {
        switch (key) {
            // ── Profil: the name, the phone, the photo, the password, where I am signed in (the sessions, PLAN §2.3) ──
            case 'profile':
                return <Row icon="👤" title={t('menu.profile')} line={t('menu.desc.profile')} onPress={onOpenProfile} testID="settings-profile" />;

            // ── How to: high on purpose. Somebody stuck opens Postavke looking for it, and it is no use to them under
            //    eight sections of switches. Works offline: the articles are bundled. ──
            case 'howTo':
                return <Row icon="❓" title={t('settingsRow', { ns: 'help' })} onPress={() => onOpenHelp()} testID="settings-help" />;

            case 'language':
                return <Row title={t('settings.appLanguage')} value={lang.nativeLabel} onPress={() => push({ kind: 'language' })} testID="settings-language" />;

            // ── Prikaz (task 46, docs/LAYOUT-ONE-HAND.md §7.2): Tema a Segment of three (44 pt) on its own card, and
            //    Veličina a Row with the step as its value, opening Koliko veliko? (screens/SizeScreen). ──
            case 'theme':
                return (
                    <View style={styles.themeCard}>
                        <Text style={styles.fieldLabel}>{t('settings.theme')}</Text>
                        <Segment
                            options={themeOptions(t)}
                            value={toThemeStep(settings.ThemeID)}
                            onChange={(id) => update('ThemeID', id)}
                            label={t('settings.theme')}
                            testID="settings-theme"
                        />
                    </View>
                );
            case 'textSize':
                // Veličina (Veličina teksta's three buttons until task 46): the stored step in words; its page changes every
                // screen at once and saves it on the account, as the buttons did.
                return <Row title={t('settings.textSize')} value={sizeValue(t, settings.FontSizeID)} onPress={onOpenSize} testID="settings-size" />;

            // ── Obavijesti: what the server's pushes do on this phone; only where this build does push (settingsView) ──
            case 'pushNotifications':
                return (
                    <Row
                        title={t('settings.pushNotifications')}
                        toggle={{ on: settings.PushNotifications === 1, busy: switchBusy === 'PushNotifications', onChange: (on) => { void saveSwitch('PushNotifications', on); } }}
                        testID="settings-push"
                    />
                );
            case 'alertSounds':
                return (
                    <Row
                        title={t('settings.alertSounds')}
                        toggle={{ on: settings.AlertSounds === 1, busy: switchBusy === 'AlertSounds', onChange: (on) => { void saveSwitch('AlertSounds', on); } }}
                        testID="settings-sounds"
                    />
                );
            // Task 19: each club's announcements, push and e-mail (both on until switched off; important ones always by
            // e-mail). Its own title and rows; nothing when no club's announcements reach me; a failed load says so (task 65).
            case 'clubAnnouncements':
                return <ClubAnnouncementPrefs />;

            case 'permissions':
                return <Row title={t('settings.appPermissions')} onPress={() => push({ kind: 'permissions' })} testID="settings-permissions" />;

            // Off at once; on asks on the page first (offlineAsk). While on, since when and its warning as the second line.
            case 'offlineMode':
                return (
                    <Row
                        title={t('settings.goOffline')}
                        line={offlineLine(t, isOffline, offlineSinceText)}
                        wrap
                        toggle={{ on: isOffline, onChange: toggleOffline }}
                        testID="settings-offline"
                    />
                );

            // ── Privatnost (the policy and the terms are on the About page since task 39) ──
            case 'yourData':
                return <Row title={t('settings.yourData')} line={t('settings.yourDataRowHint')} onPress={() => push({ kind: 'yourData' })} testID="settings-your-data" />;
            case 'consents':
                // ☰ › Privole's screen (task 11): what was signed, for me and for each child, by purpose.
                return <Row title={t('menu.consents')} line={t('menu.desc.consents')} onPress={onOpenConsents} testID="settings-consents" />;
            case 'exportData':
                // Hidden offline (settingsView): it asks the server to mail the file. Mailed, because the app cannot save one.
                return <Row title={t('settings.exportButton')} line={t('settings.exportRowHint')} onPress={() => push({ kind: 'exportAsk' })} testID="settings-export" />;

            // ── Račun ──
            case 'clearData':
                return <Row title={t('settings.clearData')} onPress={() => push({ kind: 'clearAsk' })} testID="settings-clear-data" />;
            case 'deleteAccount':
                // Required in the app by App Store guideline 5.1.1(v). Hidden offline (settingsView): it files a
                // server-side request. Its steps open from here (›).
                return (
                    <Row
                        title={t('settings.deleteAccount')}
                        line={openRequest ? t('settings.deletePendingBadge', { date: formatDate(openRequest.DueAt) }) : null}
                        danger
                        chevron
                        onPress={() => { void loadDeletion(); push({ kind: 'delete' }); }}
                        testID="settings-delete-account"
                    />
                );
            // Odjava: a danger row (a button of its own until task 65); App.tsx asks (the library's DialogScreen).
            case 'logout':
                return <Row title={t('settings.logout')} danger onPress={onLogout} testID="settings-logout" />;

            // ── O aplikaciji, last: its own page (the version with " · 1a2b3c4d" while an over-the-air update runs, which
            //    code runs, Provjeri ažuriranja / Ponovno pokreni, the privacy policy, the terms, the DPA, contact), and
            //    Novosti ──
            case 'about':
                return <Row icon="ℹ️" title={t('settings.aboutRow')} line={about.hint} value={about.value} onPress={onOpenAbout} testID="settings-about" />;
            case 'whatsNew':
                return <Row icon="✨" title={t('settings.whatsNewRow')} line={whatsNewLine} onPress={onOpenWhatsNew} testID="settings-whatsnew" />;
        }
    };

    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('settings.back'), onPress: onBack }} />;

    const settingsLevel = (
        <View style={styles.container}>
            <Page header={header(t('settings.title'), onClose)} testID="settings-screen">
                {/* The account on top: who, the active club and my roles, the clubs I play for, my children (task 39). */}
                <AccountCard onOpenProfile={onOpenProfile} />

                {sections.map(({ section, title, rows }) => (section === 'clubAlerts'
                    // Its own title and rows, and nothing at all when no club's announcements reach me.
                    ? <ClubAnnouncementPrefs key={section} />
                    : (
                        <View key={section} style={{ gap: sizes.gap }} testID={`settings-section-${section}`}>
                            {title ? <Text style={styles.heading} accessibilityRole="header">{t(title)}</Text> : null}
                            {rows.map((r) => <React.Fragment key={r}>{renderRow(r)}</React.Fragment>)}
                            {section === 'alerts' && switchError
                                ? <Text style={styles.error} accessibilityLiveRegion="polite" testID="settings-alerts-error">{switchError}</Text>
                                : null}
                        </View>
                    )))}
                {/* The offline card's "Kako: Koristite aplikaciju bez mreže" (task 47's HelpLink) moved here (R7). */}
                <WhatIsRow name="settings.title" texts={[]} article={SETTINGS_WHAT_IS_ARTICLE} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp}
                    testID="settings-what-is" />
            </Page>
        </View>
    );

    // ── Jezik, Dopuštenja, Vaši podaci ───────────────────────────────────────

    const languageLevel = (
        <View style={styles.container}>
            <Page header={header(t('settings.language'), back)} testID="settings-language-page">
                <Text style={styles.question} accessibilityRole="header">{t('settings.appLanguage')}</Text>
                {languageChoices(LANG_ORDER, LANG_MAP, settings.LangID).map((c) => (
                    <Choice key={c.langID} label={c.label} line={c.line} chosen={c.chosen}
                        onPress={() => { update('LangID', c.langID); back(); }} testID={`settings-language-${c.line.toLowerCase()}`} />
                ))}
            </Page>
        </View>
    );

    // The camera: only for a profile photo (and, task 10, a claim code's QR); the phone asks the first time.
    const perms = permissionLines({ web: Platform.OS === 'web', push: hasPush, notifications: notifPerm });
    const permissionsLevel = (
        <View style={styles.container}>
            <Page
                header={header(t('settings.permissionsTitle'), back)}
                bottom={perms.phoneSettings
                    ? <BottomButton label={t('settings.openPhoneSettings')} look="secondary" onPress={() => { void Linking.openSettings(); }} testID="settings-phone-settings" />
                    : null}
                testID="settings-permissions-page"
            >
                <PageAnswer value={t('settings.permissionsSection')} line={t('settings.permissionsLead')} />
                {perms.phoneSettings
                    // A phone: each permission a row with its state in words; a tap opens the phone's settings, as the button.
                    ? perms.lines.map((l) => (
                        <Row key={l.key} title={t(l.label)} line={t(l.hint)} wrap value={t(l.state)} valueWrap external
                            onPress={() => { void Linking.openSettings(); }} testID={`settings-perm-${l.key}`} />
                    ))
                    // The web: nothing to give and nothing to open, so lines to read and no button.
                    : <Facts items={perms.lines.map((l) => [t(l.label), t(l.state), null, `settings-perm-${l.key}`] as const)} testID="settings-perms" />}
            </Page>
        </View>
    );

    const yourDataLevel = (
        <View style={styles.container}>
            <Page header={header(t('settings.yourData'), back)} testID="settings-your-data-page">
                <PageAnswer value={t('settings.yourData')} line={t('settings.yourDataRowHint')} />
                {/* The five texts to read, a card each (Facts' label column squeezed them): its title, then its words. */}
                {YOUR_DATA_KEYS.map((k) => (
                    <View key={k} style={styles.entry} testID={`settings-your-data-${k}`}>
                        <Text style={styles.entryTitle} accessibilityRole="header">{t(`settings.${k}Title`)}</Text>
                        <Text style={styles.entryLine}>{t(`settings.${k}Body`, { email: CONTACT_EMAIL })}</Text>
                    </View>
                ))}
                {/* The copy of your data is its own row under Vaši podaci since task 39 (Pošalji mi moje podatke). */}
                <Row title={t('settings.yourDataWrite')} line={CONTACT_EMAIL} external
                    onPress={() => { void Linking.openURL(`mailto:${CONTACT_EMAIL}`).catch(() => {}); }} testID="settings-your-data-write" />
            </Page>
        </View>
    );

    // ── The questions on the page ────────────────────────────────────────────

    const offlineAskLevel = (
        <Ask header={{ title: t('settings.offlineSection'), back: { label: t('settings.back'), onPress: back } }}
            question={t('settings.offlineConfirmTitle')} body={t('settings.offlineConfirmMsg')}
            actions={[
                { label: t('settings.cancel'), look: 'secondary', onPress: back, testID: 'settings-offline-no' },
                { label: t('settings.offlineConfirm'), onPress: () => { setOffline(true); back(); }, testID: 'settings-offline-ok' },
            ]}
            testID="settings-offline-ask" />
    );
    const exportAskLevel = (
        <Ask header={{ title: t('settings.sectionPrivacy'), back: { label: t('settings.back'), onPress: back } }}
            question={t('settings.exportTitle')} body={t('settings.exportBody')} error={askError}
            actions={[
                { label: t('settings.cancel'), look: 'secondary', onPress: back, testID: 'settings-export-no' },
                { label: t('settings.exportConfirm'), busy: exportBusy, onPress: () => { void sendMyData(); }, testID: 'settings-export-ok' },
            ]}
            testID="settings-export-ask" />
    );
    const clearAskLevel = (
        <Ask header={{ title: t('settings.account'), back: { label: t('settings.back'), onPress: back } }}
            question={t('settings.clearDataTitle')} body={clearDataBody(t, unsent)}
            actions={[
                { label: t('settings.cancel'), look: 'secondary', onPress: back, testID: 'settings-clear-no' },
                { label: t('settings.clearDataConfirm'), look: 'danger', onPress: () => { void clearAllAppData({ keepAuth: true }); }, testID: 'settings-clear-ok' },
            ]}
            testID="settings-clear-ask" />
    );

    // ── Obriši račun: what happens → Zašto odlazite? → Upišite OBRIŠI → Obrisati račun? ──

    const deleteWhatIs = (
        <WhatIsRow name="settings.deleteAccount" texts={DELETE_WHAT_IS} article="deleteAccount" onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp}
            testID="settings-delete-what-is" />
    );
    const page = deletePage(openRequest, blockedCode);
    const deleteLevel = (
        <View style={styles.container}>
            <Page
                header={header(t('settings.deleteAccount'), back)}
                bottom={page === 'pending'
                    ? <BottomButton label={t('settings.deleteWithdraw')} look="danger" onPress={() => push({ kind: 'withdrawAsk' })} testID="settings-delete-withdraw" />
                    : page === 'steps'
                        ? <BottomButton label={t('blocks.next')} onPress={() => push({ kind: 'deleteReason' })} testID="settings-delete-next" />
                        : null}
                testID="settings-delete-page"
            >
                {page === 'pending' ? (
                    <PageAnswer
                        tone={{ kind: 'warn', word: t('settings.deletePendingTitle') }}
                        line={t('settings.deletePendingBody', { requested: inSentence(formatDate(openRequest?.RequestedAt)), due: inSentence(formatDate(openRequest?.DueAt)) })}
                        testID="settings-delete-pending"
                    />
                ) : page === 'blocked' ? (
                    <Text style={styles.body} testID="settings-delete-blocked">{t('settings.deleteBlockedStaff')}</Text>
                ) : (
                    <>
                        <Text style={styles.question} accessibilityRole="header">{t('settings.deleteWhatQuestion')}</Text>
                        <Text style={styles.body}>{t('settings.deleteLead')}</Text>
                        {DELETE_WHAT_KEYS.map((k) => <Text key={k} style={styles.bullet}>•  {t(k)}</Text>)}
                        <Text style={styles.heading} accessibilityRole="header">{t('settings.deleteExportFirstTitle')}</Text>
                        <Row title={t('settings.exportButton')} line={t('settings.deleteExportFirst')} wrap onPress={() => push({ kind: 'exportAsk' })}
                            testID="settings-delete-export" />
                    </>
                )}
                {deleteWhatIs}
            </Page>
        </View>
    );
    const field = { minHeight: sizes.heights.bottomButton };
    const deleteReasonLevel = (
        <View style={styles.container}>
            <Page header={header(t('settings.deleteAccount'), back)}
                bottom={<BottomButton label={t('blocks.next')} onPress={() => push({ kind: 'deleteWord' })} testID="settings-delete-reason-next" />}
                testID="settings-delete-reason-page">
                <Text style={styles.question} accessibilityRole="header">{t('settings.deleteReason')}</Text>
                <TextInput
                    style={[styles.input, styles.inputMultiline, { minHeight: sizes.heights.tile }]}
                    value={deleteReason}
                    onChangeText={setDeleteReason}
                    placeholder={t('settings.deleteReasonPlaceholder')}
                    placeholderTextColor={colors.textSecondary}
                    accessibilityLabel={t('settings.deleteReason')}
                    multiline
                    maxLength={500}
                    testID="settings-delete-reason"
                />
            </Page>
        </View>
    );
    const deleteWordLevel = (
        <View style={styles.container}>
            <Page header={header(t('settings.deleteAccount'), back)}
                bottom={<BottomButton label={t('settings.deleteRequest')} look="danger" disabled={!wordOk} onPress={() => push({ kind: 'deleteAsk' })}
                    testID="settings-delete-request" />}
                testID="settings-delete-word-page">
                <Text style={styles.question} accessibilityRole="header">{t('settings.deleteTypeWord', { word: t('settings.deleteWord') })}</Text>
                <TextInput
                    style={[styles.input, field]}
                    value={deleteWord}
                    onChangeText={setDeleteWord}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    placeholder={t('settings.deleteWord')}
                    placeholderTextColor={colors.textSecondary}
                    accessibilityLabel={t('settings.deleteTypeWord', { word: t('settings.deleteWord') })}
                    testID="settings-delete-word"
                />
            </Page>
        </View>
    );
    const deleteAskLevel = (
        <Ask header={{ title: t('settings.deleteAccount'), back: { label: t('settings.back'), onPress: back } }}
            question={t('settings.deleteConfirmTitle')} body={t('settings.deleteConfirmMsg')} error={askError}
            actions={[
                { label: t('settings.cancel'), look: 'secondary', onPress: back, testID: 'settings-delete-no' },
                { label: t('settings.deleteConfirm'), look: 'danger', busy: deleteBusy, onPress: () => { void submitDeletion(); }, testID: 'settings-delete-ok' },
            ]}
            testID="settings-delete-ask" />
    );
    const withdrawAskLevel = (
        <Ask header={{ title: t('settings.deleteAccount'), back: { label: t('settings.back'), onPress: back } }}
            question={t('settings.deleteWithdrawAsk')} body={t('settings.deleteWithdrawAskBody')} error={askError}
            actions={[
                { label: t('settings.cancel'), look: 'secondary', onPress: back, testID: 'settings-withdraw-no' },
                { label: t('settings.deleteWithdraw'), look: 'danger', busy: deleteBusy, onPress: () => { void submitWithdraw(); }, testID: 'settings-withdraw-ok' },
            ]}
            testID="settings-withdraw-ask" />
    );

    const levelOf = (l: SettingsLevel): React.ReactNode => {
        switch (l.kind) {
            case 'language': return languageLevel;
            case 'permissions': return permissionsLevel;
            case 'yourData': return yourDataLevel;
            case 'offlineAsk': return offlineAskLevel;
            case 'exportAsk': return exportAskLevel;
            case 'clearAsk': return clearAskLevel;
            case 'delete': return deleteLevel;
            case 'deleteReason': return deleteReasonLevel;
            case 'deleteWord': return deleteWordLevel;
            case 'deleteAsk': return deleteAskLevel;
            case 'withdrawAsk': return withdrawAskLevel;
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
            <SwipeBackWrapper parent={settingsLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
