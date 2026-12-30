import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useApiClient } from '@library/providers';
import {
    treasuryDocumentPath, treasuryFileUploadPath, useTreasuryService, type TreasuryAnswer, type TreasuryEntry, type TreasuryWriteAnswer,
} from '@library/services/treasuryService';
import { appAlert } from '@library/utils/appAlert';

import type { HelpArticleID } from '../../assets/helpContent';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { KlubBar } from '../../components/KlubBar';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { ReadOnlyNote } from '../../components/ReadOnlyNote';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Segment } from '../../components/Segment';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import configEnv from '../../environment/configEnv';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { levelBack } from '../../utils/announcementView';
import { dateLocale } from '../../utils/dateLocale';
import { feesLang, money } from '../../utils/fees';
import { pickPhoto, type PickedFile } from '../../utils/pickAttachment';
import { shareSlipFile } from '../../utils/slipFiles';
import { toneColors } from '../../utils/tone';
import {
    TREASURY_WHAT_IS, cashBoxOf, entryRow, fiscalNoticeShown, inPairs, lastEntries, negativeLine, partnerKey, photoLine, quickEntryShown, quickTypes,
    suggestedLine, treasuryAnswer, treasuryBody, treasuryDone, treasuryFileName, treasuryReason, typedValue, zagrebDay, type CashKind, type TreasuryFmt,
} from '../../utils/treasuryView';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

interface KlubTreasuryScreenProps {
    onClose: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The page's inner levels: Opis and the partner typed, the bill's photo, the last entries. */
type TreasuryLevel = 'description' | 'partner' | 'photo' | 'last';

/**
 * "KLUB" MODE › ☰ › BLAGAJNA (/klub/blagajna; PLAN §2.2 "the treasurer: the cash balance", §4.14 steps 2-5; task 22): THE CASH BOX'S
 * BALANCE today (and the warning when it went below zero on a day), the last cash entries, and A QUICK CASH ENTRY with a PHOTO
 * OF THE BILL from the phone's camera (or the library): out or in, the amount, the type, what for, from whom -> the entry with
 * its isplatnica / uplatnica number (the API's gapless counter), the photo attached, the PDF to share. The treasurer and the
 * president; the API decides again (anybody else gets its sentence). Corrections, storno, closing and the export are the console's.
 *
 * **Task 62 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "The board's money", §4, Appendix A.29 items 274–278; its rules
 * utils/treasuryView.ts): the answer (the balance, 32 pt; `klub-treasury-balance`), the warnings in their tones, **the fiscal
 * notice word for word** (`klub-treasury-fiscal`); **Brzi unos gotovine on the page** (`CanWrite`): Izdatak · Primitak a
 * `Segment` (`klub-treasury-kind-out|in`, they were 32 pt chips), Iznos (€) a 50 pt field (`klub-treasury-amount`), Vrsta the
 * codebook's kinds as half-width `Choice`s (`klub-treasury-type-<code>`, they were 32 pt chips), Opis and the partner rows →
 * typed on their pages (`klub-treasury-description-row` → `klub-treasury-description`, `-partner-row` → `-partner`), Fotografija
 * računa a row → its page (Fotografirajte račun `klub-treasury-camera`, Odaberite sliku `-library`, **Ukloni** `-photo-remove`:
 * there was no remove); **Spremite unos** the bottom button (`klub-treasury-save`), unasked (§6 24), off with the old sentence
 * above it; the done state as the page's notice (`klub-treasury-done`), scrolled into view, with the share a row that says it is
 * busy (`klub-treasury-share`); **Više › Zadnji unosi blagajne** (`klub-treasury-last` → `klub-treasury-rows`, each
 * `klub-treasury-row-<id>` sharing its PDF). THE BODY AND THE UPLOAD ARE THE OLD ONES (`treasuryBody`). From Danas' Blagajna tile
 * an expense with its kind is 4 taps (the tile, Iznos, the kind, Spremite unos).
 */
export default function KlubTreasuryScreen({ onClose, onOpenWhatIs, onOpenHelp }: KlubTreasuryScreenProps) {
    const { t, i18n } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const api = useApiClient();
    const svc = useTreasuryService();
    const clubID = useClubsStore((s) => activeClubOf(s)?.ClubID ?? 0);
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const scrollRef = useRef<ScrollView>(null);
    const [head, setHead] = useState<TreasuryAnswer | null>(null);
    const [rows, setRows] = useState<TreasuryEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [kind, setKind] = useState<CashKind>('out');
    const [amount, setAmount] = useState('');
    const [type, setType] = useState('');
    const [desc, setDesc] = useState('');
    const [partner, setPartner] = useState('');
    const [photo, setPhoto] = useState<PickedFile | null>(null);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<{ answer: TreasuryWriteAnswer; photo: boolean } | null>(null);
    const [sharing, setSharing] = useState<number | null>(null);
    const [levels, setLevels] = useState<TreasuryLevel[]>([]);

    const cash = cashBoxOf(head);
    const load = useCallback(async () => {
        if (!clubID) { setLoading(false); return; }
        const r = await svc.get(clubID);
        if (r.success && r.data) {
            setHead(r.data); setLoadError(null);
            const box = cashBoxOf(r.data);
            if (box) {
                const l = await svc.entries(clubID, { AccountID: box.AccountID });
                if (l.success && l.data) setRows(lastEntries(l.data.entries));
            }
        } else { setHead(null); setLoadError(r.error ?? t('treasury.failed')); }
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load, bump]);

    const f: TreasuryFmt = {
        money,
        day: (v) => (typeof v === 'string' && v ? new Date(`${v.slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) : ''),
    };
    const lang = i18n.language;
    const types = quickTypes(head?.types, kind);
    const back = () => {
        const b = levelBack(levels);
        if (b === 'close') onClose(); else setLevels(b);
    };

    const takePhoto = async (source: 'camera' | 'library') => {
        const r = await pickPhoto(source);
        if (r.ok) { setPhoto(r.file); back(); }
        else if (r.reason === 'denied') appAlert(t('treasury.title'), t(source === 'camera' ? 'treasury.cameraDenied' : 'treasury.libraryDenied'));
        else if (r.reason === 'failed') appAlert(t('treasury.title'), t('treasury.photoFailed'));
    };
    const uploadPhoto = async (entryID: number, file: PickedFile): Promise<boolean> => {
        // in a browser a picked photo is a blob: / data: URI -- FormData wants the File itself
        const sent = Platform.OS === 'web'
            ? await (async () => { const blob = await (await fetch(file.uri)).blob(); return new File([blob], file.name, { type: file.type || blob.type || 'image/jpeg' }); })()
            : file;
        const r = await api.upload(treasuryFileUploadPath(entryID), sent as unknown as PickedFile, undefined, undefined, { timeoutMs: 120000 });
        return r.success;
    };
    const save = async () => {
        if (!cash || busy) return;
        const b = treasuryBody(cash.AccountID, zagrebDay(new Date()), kind, amount, type, desc, partner);
        if (!b.ok) { setError(t(b.reason)); return; }
        setBusy(true); setError(null);
        const r = await svc.add(clubID, b.body);
        if (!r.success || !r.data) { setBusy(false); setError(r.error ?? t('treasury.failed')); return; }
        const withPhoto = photo ? await uploadPhoto(r.data.entry.EntryID, photo) : false;
        setBusy(false);
        setDone({ answer: r.data, photo: withPhoto });
        if (photo && !withPhoto) appAlert(t('treasury.title'), t('treasury.photoNotSaved'));
        setAmount(''); setDesc(''); setPartner(''); setPhoto(null);
        // The notice is under the answer: bring it into view (the old card sat at the top, out of sight after the tap).
        scrollRef.current?.scrollTo({ y: 0, animated: false });
        void load();
    };
    const share = async (entryID: number, label: string) => {
        if (sharing !== null) return;
        setSharing(entryID);
        try {
            const url = configEnv().api.baseUrl + treasuryDocumentPath(entryID, feesLang());
            const r = await shareSlipFile(url, treasuryFileName(label), 'application/pdf', api.authHeaders(), t('treasury.title'));
            if (r === 'unavailable') appAlert(t('treasury.title'), t('treasury.shareUnavailable'));
        } catch {
            appAlert(t('treasury.title'), t('treasury.shareFailed'));
        } finally {
            setSharing(null);
        }
    };

    const header = (onBack: () => void) => <ScreenHeader title={t('treasury.title')} back={{ label: t('common.back'), onPress: onBack }} />;
    const toned = (kindOf: 'good' | 'warn' | 'bad') => ({ color: toneColors(colors, kindOf).text });
    const writes = quickEntryShown(head);
    const reasonKey = treasuryReason(amount, type);

    // ── The page ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const answer = cash ? treasuryAnswer(cash, t, f) : null;
    const negative = cash ? negativeLine(cash, t, f) : null;
    const suggested = cash && head ? suggestedLine(head, t) : null;
    const doneView = done ? treasuryDone(done.answer, done.photo, t, f) : null;
    const mainLevel = (
        <View style={styles.container}>
            <Page header={<>{header(onClose)}<KlubBar /></>} scrollRef={scrollRef}
                bottom={writes ? (
                    <BottomButton label={busy ? t('treasury.saving') : t('treasury.save')} busy={busy} disabled={!!reasonKey} reason={reasonKey ? t(reasonKey) : null}
                        onPress={() => { void save(); }} testID="klub-treasury-save" />
                ) : null}>
                <ReadOnlyNote feature="treasury" />
                {loading && !head ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? (
                    <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => { setLoadError(null); void load(); }} testID="klub-treasury-load-error" />
                ) : null}
                {answer ? <PageAnswer value={answer.value} line={answer.line} testID="klub-treasury-balance" /> : null}
                {negative ? <Text style={[styles.note, toned('bad')]} testID="klub-treasury-negative">{negative}</Text> : null}
                {suggested ? <Text style={[styles.note, toned('warn')]} testID="klub-treasury-suggested">{suggested}</Text> : null}
                {fiscalNoticeShown(head) ? (
                    <View style={styles.noticeBox}>
                        <Text style={styles.noticeText} testID="klub-treasury-fiscal">{t('treasury.fiscalNotice')}</Text>
                    </View>
                ) : null}

                {done && doneView ? (
                    <View style={[styles.group, { gap: sizes.gap }]}>
                        <View style={styles.doneBox} testID="klub-treasury-done" accessibilityLiveRegion="polite">
                            <Text style={[styles.doneTitle, toned('good')]}>{doneView.saved}</Text>
                            {doneView.photo ? <Text style={styles.line}>{doneView.photo}</Text> : null}
                            {doneView.negative ? <Text style={[styles.note, toned('bad')]} testID="klub-treasury-done-negative">{doneView.negative}</Text> : null}
                        </View>
                        <Row title={t(doneView.shareKey)} line={sharing === done.answer.entry.EntryID ? t('slip.sharing') : done.answer.entry.CashDoc} external
                            disabled={sharing !== null} onPress={() => { void share(done.answer.entry.EntryID, done.answer.entry.CashDoc); }} testID="klub-treasury-share" />
                    </View>
                ) : null}

                {writes ? (
                    <>
                        <Text style={styles.heading} accessibilityRole="header">{t('treasury.newTitle')}</Text>
                        <Segment options={[['out', t('treasury.kindOut')], ['in', t('treasury.kindIn')]]} value={kind}
                            onChange={(k) => { setKind(k); setType(''); setError(null); }} label={t('treasury.newTitle')} testID="klub-treasury-kind" />
                        <Text style={styles.label}>{t('treasury.amount')}</Text>
                        <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={amount}
                            onChangeText={(v) => { setAmount(v); setError(null); }} keyboardType="decimal-pad" placeholder="0,00"
                            placeholderTextColor={colors.textSecondary} accessibilityLabel={t('treasury.amount')} testID="klub-treasury-amount" />
                        <Text style={styles.label}>{t('treasury.type')}</Text>
                        {inPairs(types).map((pair) => (
                            <View key={pair[0].Code} style={[styles.pair, { gap: sizes.gap }]}>
                                {pair.map((x) => (
                                    <Choice key={x.Code} half label={lang.startsWith('en') ? x.NameEn : x.NameHr} chosen={type === x.Code}
                                        onPress={() => { setType(x.Code); setError(null); }} testID={`klub-treasury-type-${x.Code}`} />
                                ))}
                                {pair.length === 1 ? <View style={styles.spacer} /> : null}
                            </View>
                        ))}
                        <Row title={t('treasury.description')} value={typedValue(desc, t)} onPress={() => setLevels(['description'])} testID="klub-treasury-description-row" />
                        <Row title={t(partnerKey(kind))} value={typedValue(partner, t)} onPress={() => setLevels(['partner'])} testID="klub-treasury-partner-row" />
                        <Row title={t('treasury.photoTitle')} line={photoLine(photo?.name ?? null, t)} wrap onPress={() => setLevels(['photo'])}
                            testID="klub-treasury-photo-row" />
                        {error ? <Text style={[styles.note, toned('bad')]} accessibilityLiveRegion="polite" testID="klub-treasury-error">{error}</Text> : null}
                    </>
                ) : null}

                {rows.length > 0 ? (
                    <MoreGroup>
                        <Row title={t('treasury.last')} value={String(rows.length)} onPress={() => setLevels(['last'])} testID="klub-treasury-last" />
                    </MoreGroup>
                ) : null}
                <WhatIsRow name="treasury.title" texts={[writes ? TREASURY_WHAT_IS[0] : null, rows.length > 0 ? TREASURY_WHAT_IS[1] : null]}
                    onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-treasury-what-is" />
            </Page>
        </View>
    );

    // ── Its levels ───────────────────────────────────────────────────────────────────────────────────────────────────────
    const typed = (key: 'description' | 'partner') => (
        <View style={styles.container}>
            <Page header={header(back)} bottom={<BottomButton label={t('common.save')} onPress={back}
                testID={key === 'description' ? 'klub-treasury-description-done' : 'klub-treasury-partner-done'} />}
                testID={key === 'description' ? 'klub-treasury-description-page' : 'klub-treasury-partner-page'}>
                <Text style={styles.question} accessibilityRole="header">{t(key === 'description' ? 'treasury.description' : partnerKey(kind))}</Text>
                {key === 'description' ? (
                    <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={desc} onChangeText={setDesc} maxLength={300} autoFocus
                        placeholder={t('treasury.descriptionPh')} placeholderTextColor={colors.textSecondary} accessibilityLabel={t('treasury.description')}
                        testID="klub-treasury-description" />
                ) : (
                    <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={partner} onChangeText={setPartner} maxLength={140} autoFocus
                        placeholderTextColor={colors.textSecondary} accessibilityLabel={t(partnerKey(kind))} testID="klub-treasury-partner" />
                )}
            </Page>
        </View>
    );
    const levelOf = (l: TreasuryLevel): React.ReactNode => {
        switch (l) {
            case 'description':
            case 'partner':
                return typed(l);
            case 'photo':
                return (
                    <View style={styles.container}>
                        <Page header={header(back)} bottom={<BottomButton label={t('whatIs.done')} look="secondary" onPress={back} testID="klub-treasury-photo-done" />}
                            testID="klub-treasury-photo-page">
                            <Text style={styles.question} accessibilityRole="header">{t('treasury.photoTitle')}</Text>
                            {photo ? <Text style={styles.line} testID="klub-treasury-photo">{t('treasury.photoReady', { name: photo.name })}</Text> : null}
                            <Row icon="📷" title={t('treasury.camera')} onPress={() => { void takePhoto('camera'); }} testID="klub-treasury-camera" />
                            <Row icon="🖼️" title={t('treasury.library')} onPress={() => { void takePhoto('library'); }} testID="klub-treasury-library" />
                            {photo ? <Row title={t('treasury.photoRemove')} danger onPress={() => setPhoto(null)} testID="klub-treasury-photo-remove" /> : null}
                        </Page>
                    </View>
                );
            case 'last':
                return (
                    <View style={styles.container}>
                        <Page header={header(back)} testID="klub-treasury-last-page">
                            <Text style={styles.question} accessibilityRole="header">{t('treasury.last')}</Text>
                            <View style={[styles.group, { gap: sizes.gap }]} testID="klub-treasury-rows">
                                {rows.map((e) => {
                                    const r = entryRow(e, head?.types, lang, t, f);
                                    return (
                                        <Row key={e.EntryID} title={r.title} line={sharing === e.EntryID ? t('slip.sharing') : r.line} wrap value={r.value}
                                            valueLine={r.valueLine} valueTone={r.valueTone} external={r.shares} chevron={false}
                                            disabled={!r.shares || sharing !== null} onPress={() => { void share(e.EntryID, e.CashDoc); }}
                                            testID={`klub-treasury-row-${String(e.EntryID)}`} />
                                    );
                                })}
                            </View>
                        </Page>
                    </View>
                );
        }
    };

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={levelOf(levels[i])} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="klub-treasury-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
