import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useApiClient } from '@library/providers';
import {
    ANNOUNCEMENT_LIMITS, announcementFormFields, clubAnnouncementsSendPath, useClubAnnouncementsService, type AnnouncementOptions,
    type AnnouncementPreview, type AnnouncementScope, type AnnouncementSent,
} from '@library/services/clubAnnouncementsService';
import { appAlert } from '@library/utils/appAlert';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Segment, type SegmentOptions } from '../../components/Segment';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useClubAnnouncements } from '../../hooks/useClubAnnouncements';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { ANN_AUDIENCE_HINT_KEY, ANN_AUDIENCE_KEY, ANN_SCOPE_KEY } from '../../utils/announcements';
import {
    audienceOf, audienceWhatIs, blockedReason, emptyAudience, formWhatIs, komeValue, leaveAsks, levelBack, photosLeft, photosValue, prefillAudience,
    previewLines, previewWanted, scopesOf, shownAudiences, toggleID, withoutPhoto, withPicked, type AudienceState,
} from '../../utils/announcementView';
import { pickPhotos, type PickedFile } from '../../utils/pickAttachment';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/** Pictures over a slow line take a while; the default timeout is for JSON. */
const UPLOAD_TIMEOUT_MS = 120000;
const toWebFile = async (f: PickedFile): Promise<File> => {
    const blob = await (await fetch(f.uri)).blob();
    return new File([blob], f.name, { type: f.type || blob.type || 'image/jpeg' });
};

/** The page's own pages (inner levels: they live on the form's answers); Natrag goes back one. */
type FormStep = 'audience' | 'photos';

/**
 * "NOVA OBAVIJEST" in "Klub" mode (/klub/obavijesti/nova; PLAN §4.10 step 1; task 19; rebuilt for one hand in task 56:
 * docs/LAYOUT-ONE-HAND.md §2 "Announcements", §6 13, Appendix A.18 items 179–182) for the active club. **One question, the
 * message**: Naslov (the keyboard up by itself) and Tekst on the page, **Pošalji** the bottom button above the keyboard, with why
 * it is off above it. **Kome** a row with the audience prefilled as before (the whole club where the API offers it, else a coach's
 * only group; Roditelji i pratnja on) and the live preview as its value ("U11 · roditelji · 14 osoba") → **Kome?** (Cijeli klub ·
 * Sekcije · Grupe where offered, the sections or groups as chosen rows, the audiences as switch rows with their hints, Uprava only
 * with `MayBoard`, the preview's two lines, Gotovo). **Više**: Slike (0 od 5) → its page (Odaberite slike, each picture a row
 * with Ukloni; PDFs are attached in the console), Važno a switch row. "Pošalji" sends at once (alert, push by each person's
 * switch, mail) EXACTLY the old form's fields (`announcementFormFields`, the pictures through `uploadFiles`, 120 s), then the
 * announcement opens. With an announcement's id it is THE CORRECTION (/obavijest/<id>/ispravak): Naslov and Tekst only and
 * Spremi ispravak, never silent (the old text is kept and the announcement says "ispravljeno"). Leaving with something typed (or
 * a picture picked) asks. Its rules: utils/announcementView.ts; who may write and to whom is the API's (`options`, its send).
 */
interface KlubAnnouncementFormScreenProps {
    announcementID?: number;
    onClose: () => void;
    /** After "Pošalji": the form goes, the announcement sent opens. */
    onOpenAnnouncement: (announcementID: number) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

export default function KlubAnnouncementFormScreen({ announcementID, onClose, onOpenAnnouncement, onOpenWhatIs, onOpenHelp }: KlubAnnouncementFormScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const { t } = useTranslation('app');
    const api = useApiClient();
    const svc = useClubAnnouncementsService();
    const { loadAnnouncements } = useClubAnnouncements();
    const club = useClubsStore((s) => activeClubOf(s));
    const clubID = club?.ClubID ?? 0;
    const correcting = (announcementID ?? 0) > 0;

    const [opts, setOpts] = useState<AnnouncementOptions | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [loaded, setLoaded] = useState(false);
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    // What the page started with (a correction: the announcement's own texts), so leaving asks only when something changed.
    const [start, setStart] = useState({ title: '', body: '' });
    const [aud, setAud] = useState<AudienceState>(emptyAudience);
    const [photos, setPhotos] = useState<PickedFile[]>([]);
    const [preview, setPreview] = useState<AnnouncementPreview | null>(null);
    const [busy, setBusy] = useState(false);
    const [sendError, setSendError] = useState<string | null>(null);
    const [steps, setSteps] = useState<FormStep[]>([]);
    const [leaving, setLeaving] = useState(false);
    const titleRef = useRef<TextInput>(null);
    const bodyRef = useRef<TextInput>(null);
    // Naslov takes the keyboard as the form opens (§2: the quick announcement's tap fewer). `autoFocus` does it on a phone (the
    // native focus comes after App's "a push dismisses the keyboard"); on the web that layout effect runs after the field's own
    // mount focus and blurs it, so the form focuses it once more from its mount effect, which runs after every layout effect.
    useEffect(() => {
        if (!correcting) titleRef.current?.focus();
        // Once, at the opening.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const load = useCallback(() => {
        setLoadError(null);
        if (correcting) {
            setLoaded(false);
            void svc.get(announcementID ?? 0).then((r) => {
                setLoaded(true);
                if (r.success && r.data?.announcement) {
                    const a = r.data.announcement;
                    setTitle(a.Title); setBody(a.Body); setStart({ title: a.Title, body: a.Body });
                } else setLoadError(r.error ?? t('ann.loadFailed'));
            });
            return;
        }
        if (!clubID) { setLoaded(true); return; }
        void svc.options(clubID).then((r) => {
            setLoaded(true);
            if (r.success && r.data) {
                const o = r.data;
                setOpts(o);
                setAud((s) => prefillAudience(s, o));
            } else setLoadError(r.error ?? t('ann.loadFailed'));
        });
        // svc is a fresh object every render; the calls never change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, announcementID]);
    useEffect(() => { load(); }, [load]);

    // The live preview, 300 ms after the last change of the audience (as before).
    const audienceKey = JSON.stringify(audienceOf(aud));
    useEffect(() => {
        if (!previewWanted(correcting, opts, aud)) { setPreview(null); return undefined; }
        const h = setTimeout(() => {
            void svc.preview(clubID, audienceOf(aud)).then((r) => setPreview(r.success && r.data ? r.data.preview : null));
        }, 300);
        return () => clearTimeout(h);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [opts, audienceKey, correcting]);

    const blocked = blockedReason(title, body, correcting, aud, preview, t);
    const push = (s: FormStep) => setSteps((x) => [...x, s]);
    const pop = () => setSteps((x) => x.slice(0, -1));
    // Leaving: asks when something typed (or a picture) would be lost; else the screen closes. Never while a send runs.
    const leave = () => {
        if (busy) return;
        if (leaveAsks(start, { title, body, photos: photos.length })) setLeaving(true);
        else onClose();
    };
    const back = () => {
        const b = levelBack(steps);
        if (b === 'close') leave(); else setSteps(b);
    };

    const addPhotos = async () => {
        const r = await pickPhotos('library', photosLeft(photos.length));
        if (r.ok) setPhotos((p) => withPicked(p, r.files));
        else if (r.reason === 'denied') appAlert(t('ann.form.title'), t('ann.form.photosDenied'));
    };

    const submit = async () => {
        if (blocked || busy) return;
        setBusy(true); setSendError(null);
        if (correcting) {
            const r = await svc.correct(announcementID ?? 0, title.trim(), body);
            setBusy(false);
            if (!r.success) { setSendError(r.error ?? t('ann.saveFailed')); return; }
            void loadAnnouncements();
            onClose();
            return;
        }
        const fields = announcementFormFields(title.trim(), body, audienceOf(aud));
        const list = Platform.OS === 'web' ? await Promise.all(photos.map(toWebFile)) : photos;
        const r = await api.uploadFiles<AnnouncementSent>(clubAnnouncementsSendPath(clubID), list as unknown as PickedFile[], 'files', fields, undefined, { timeoutMs: UPLOAD_TIMEOUT_MS });
        setBusy(false);
        if (!r.success || !r.data) { setSendError(r.error ?? t('ann.saveFailed')); return; }
        void loadAnnouncements();
        const id = r.data.announcement.AnnouncementID;
        onClose();
        onOpenAnnouncement(id);
    };

    const formTitle = correcting ? t('ann.form.correctTitle') : t('ann.form.title');
    const header = (title_: string, onBack: () => void) => <ScreenHeader title={title_} back={{ label: t('common.back'), onPress: onBack }} />;
    const ready = correcting ? loaded && !loadError : !!opts;
    const fieldsShown = correcting ? loaded && !loadError : true;
    const scopes = scopesOf(opts);
    const scopeOptions = scopes.length > 1
        ? (scopes.slice(0, 3).map((s) => [s, t(ANN_SCOPE_KEY[s])] as const) as unknown as SegmentOptions<AnnouncementScope>)
        : null;

    // ── the page: the message ──────────────────────────────────────────────────────────────────────────────────────────
    const mainLevel = (
        <View style={styles.container}>
            <Page
                header={header(formTitle, leave)}
                bottom={ready ? (
                    <>
                        {sendError ? <Text style={[styles.state, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="klub-announcement-error">{sendError}</Text> : null}
                        {blocked ? <Text style={styles.reason} accessibilityLiveRegion="polite" testID="klub-announcement-blocked">{blocked}</Text> : null}
                        <BottomButton label={correcting ? t('ann.form.saveCorrection') : t('ann.form.send')} busy={busy} disabled={!!blocked}
                            onPress={() => void submit()} testID="klub-announcement-send" />
                    </>
                ) : undefined}
                testID="klub-announcement-message"
            >
                {!loaded ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={load} testID="klub-announcement-load-error" /> : null}
                {correcting && ready ? <Text style={styles.line} testID="klub-announcement-correct-note">{t('ann.form.correctNote')}</Text> : null}
                {!correcting && opts && opts.access.CanSend !== 1 ? <Text style={styles.line} testID="klub-announcement-setup">{t('ann.setupNote')}</Text> : null}
                {fieldsShown ? (
                    <>
                        <Text style={styles.label}>{t('ann.form.titleLabel')}</Text>
                        <TextInput
                            ref={titleRef}
                            style={[styles.input, { minHeight: sizes.heights.bottomButton }]}
                            value={title}
                            onChangeText={(v) => setTitle(v.replace(/[\r\n]+/g, ' '))}
                            maxLength={ANNOUNCEMENT_LIMITS.titleMax}
                            autoFocus={!correcting}
                            returnKeyType="next"
                            blurOnSubmit={false}
                            onSubmitEditing={() => bodyRef.current?.focus()}
                            accessibilityLabel={t('ann.form.titleLabel')}
                            placeholderTextColor={colors.textSecondary}
                            testID="klub-announcement-title"
                        />
                        <Text style={styles.label}>{t('ann.form.bodyLabel')}</Text>
                        <TextInput
                            ref={bodyRef}
                            style={[styles.input, styles.textArea, { minHeight: sizes.heights.row * 2.5 }]}
                            value={body}
                            onChangeText={setBody}
                            multiline
                            maxLength={ANNOUNCEMENT_LIMITS.bodyMax}
                            accessibilityLabel={t('ann.form.bodyLabel')}
                            placeholderTextColor={colors.textSecondary}
                            testID="klub-announcement-body"
                        />
                    </>
                ) : null}
                {!correcting && opts ? (
                    <>
                        <Row title={t('ann.form.audience')} value={komeValue(opts, aud, preview, t)} valueWrap onPress={() => push('audience')} testID="klub-announcement-audience" />
                        <MoreGroup>
                            <Row title={t('ann.form.photosTitle')} value={photosValue(photos.length, t)} onPress={() => push('photos')} testID="klub-announcement-photos-row" />
                            <Row title={t('ann.form.important')} line={t('ann.form.importantHint')} wrap
                                toggle={{ on: aud.important, onChange: (on) => setAud((s) => ({ ...s, important: on })) }} testID="klub-announcement-important" />
                        </MoreGroup>
                    </>
                ) : null}
                <WhatIsRow name="ann.form.title" texts={formWhatIs(correcting)} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-announcement-what-is" />
            </Page>
        </View>
    );

    // ── its pages ──────────────────────────────────────────────────────────────────────────────────────────────────────
    const renderStep = (s: FormStep): React.ReactNode => {
        if (!opts) return null;
        switch (s) {
            case 'audience': {
                const lines = preview ? previewLines(preview, t) : null;
                return (
                    <Page header={header(t('ann.form.audienceAsk'), back)}
                        bottom={<BottomButton label={t('ann.form.done')} onPress={pop} testID="klub-announcement-audience-done" />}
                        testID="klub-announcement-audience-page">
                        <Text style={styles.question} accessibilityRole="header">{t('ann.form.audienceAsk')}</Text>
                        {scopeOptions ? (
                            <Segment options={scopeOptions} value={aud.scope} onChange={(v) => setAud((x) => ({ ...x, scope: v }))}
                                label={t('ann.form.audience')} testID="klub-announcement-scope" />
                        ) : null}
                        {aud.scope === 'sections' ? opts.sections.map((x) => (
                            <Row key={x.SectionID} title={x.Sport} chosen={aud.sectionIDs.includes(x.SectionID)}
                                onPress={() => setAud((a) => ({ ...a, sectionIDs: toggleID(a.sectionIDs, x.SectionID) }))} testID={`klub-announcement-section-${x.SectionID}`} />
                        )) : null}
                        {aud.scope === 'groups' && opts.groups.length === 0 ? <Text style={styles.line} testID="klub-announcement-no-groups">{t('ann.form.noGroups')}</Text> : null}
                        {aud.scope === 'groups' ? opts.groups.map((g) => (
                            <Row key={g.GroupID} title={g.Name} line={t('ann.form.groupMembers', { n: g.Members })} chosen={aud.groupIDs.includes(g.GroupID)}
                                onPress={() => setAud((a) => ({ ...a, groupIDs: toggleID(a.groupIDs, g.GroupID) }))} testID={`klub-announcement-group-${g.GroupID}`} />
                        )) : null}
                        {shownAudiences(opts).map((k) => (
                            <Row key={k} title={t(ANN_AUDIENCE_KEY[k])} line={t(ANN_AUDIENCE_HINT_KEY[k])} wrap
                                toggle={{ on: aud.to[k], onChange: (on) => setAud((a) => ({ ...a, to: { ...a.to, [k]: on } })) }} testID={`klub-announcement-${k}`} />
                        ))}
                        {lines ? (
                            <View style={styles.card} accessible accessibilityLabel={lines.join(' ')} testID="klub-announcement-preview">
                                <Text style={styles.cardTitle}>{lines[0]}</Text>
                                <Text style={styles.cardLine}>{lines[1]}</Text>
                            </View>
                        ) : null}
                        <WhatIsRow name="ann.form.audienceAsk" texts={audienceWhatIs(opts)} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-announcement-audience-what-is" />
                    </Page>
                );
            }
            case 'photos': {
                const full = photosLeft(photos.length) === 0;
                const thumb = sizes.heights.row - 2 * sizes.gap;
                return (
                    <Page header={header(t('ann.form.photosTitle'), back)}
                        bottom={(
                            <>
                                {full ? <Text style={styles.reason} accessibilityLiveRegion="polite">{t('ann.form.photosFull', { max: ANNOUNCEMENT_LIMITS.files })}</Text> : null}
                                <BottomButton label={t('ann.form.photosPick')} disabled={full} onPress={() => void addPhotos()} testID="klub-announcement-photos" />
                            </>
                        )}
                        testID="klub-announcement-photos-page">
                        <Text style={styles.question} accessibilityRole="header">{t('ann.form.photosTitle')}</Text>
                        <Text style={styles.line}>{photosValue(photos.length, t)}</Text>
                        {photos.map((p, i) => (
                            <Row key={`${String(i)}:${p.uri}`} title={p.name} value={t('ann.form.photoRemove')} valueTone="bad" chevron={false}
                                picture={<Image source={{ uri: p.uri }} style={{ width: thumb, height: thumb, borderRadius: sizes.gap }} accessibilityIgnoresInvertColors />}
                                accessibilityLabel={t('ann.form.photoRemoveSaid', { name: p.name })}
                                onPress={() => setPhotos((x) => withoutPhoto(x, i))} testID={`klub-announcement-photo-${String(i)}`} />
                        ))}
                    </Page>
                );
            }
        }
    };

    // The pages nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderStep(steps[i])}</View>} onBack={back}>
            {i + 1 < steps.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    const formLevels = (
        <SwipeBackWrapper parent={mainLevel} onBack={back}>
            {steps.length > 0 ? nest(0) : null}
        </SwipeBackWrapper>
    );

    // The form is a level over an empty one: Back on the message (the button, the swipe, Android's, Esc, VoiceOver's Z) is `leave`,
    // which asks first when something typed would be lost (Odbaciti obavijest?, a level over the form), else closes.
    return (
        <View style={styles.root} testID="klub-announcement-form">
            <SwipeBackWrapper parent={null} onBack={leave}>
                <SwipeBackWrapper parent={formLevels} onBack={() => setLeaving(false)}>
                    {leaving ? (
                        <Ask
                            header={{ title: formTitle, back: { label: t('common.back'), onPress: () => setLeaving(false) } }}
                            question={correcting ? t('ann.form.leaveEditTitle') : t('ann.form.leaveNewTitle')}
                            body={correcting ? t('ann.form.leaveEditBody') : t('ann.form.leaveNewBody')}
                            actions={[
                                { label: t('common.cancel'), look: 'secondary', onPress: () => setLeaving(false), testID: 'klub-announcement-leave-no' },
                                { label: t('ann.form.leaveOk'), look: 'danger', onPress: onClose, testID: 'klub-announcement-leave-ok' },
                            ]}
                            testID="klub-announcement-leave-ask"
                        />
                    ) : null}
                </SwipeBackWrapper>
            </SwipeBackWrapper>
        </View>
    );
}
