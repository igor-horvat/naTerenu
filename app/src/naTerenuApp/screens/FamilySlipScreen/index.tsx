import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, useWindowDimensions, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { useApiClient, useRealtime } from '@library/providers';
import { formatIban } from '@library/services/clubsService';
import {
    familySlipPdfPath, familySlipPngPath, useFamilyFeesService, type FamilySlipOptions, type FamilySlipView,
} from '@library/services/familyFeesService';
import { appAlert } from '@library/utils/appAlert';

import type { HelpArticleID } from '../../assets/helpContent';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { CopyRow } from '../../components/CopyRow';
import { Facts } from '../../components/Facts';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SlipBarcode } from '../../components/SlipBarcode';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import configEnv from '../../environment/configEnv';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { spacing } from '../../stylesheets/shared';
import { levelBack } from '../../utils/announcementView';
import { dateLocale } from '../../utils/dateLocale';
import {
    FAMILY_SLIP_WHAT_IS, familyAnswer, familyChargeLines, familyClubs, familyFileName, familyShownState, makeLabel, makeReason, pickedOf, pickRow,
    pickStart, remakeShown, slipRowView, type FamilyClub,
} from '../../utils/familySlipView';
import { chargeTitle, feesLang, money } from '../../utils/fees';
import { COPIED_MS, slipCopyRows, type Fmt } from '../../utils/feesView';
import { shareSlipFile } from '../../utils/slipFiles';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { appWidthAt } from '../../utils/wideLayout';
import { makeStyles } from './styles';

interface FamilySlipScreenProps {
    /** A slip made before (/clanarine/zajednicka/<id>); none = the pick (/clanarine/zajednicka). */
    familySlipID?: number;
    onClose: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The inner levels: a club's charges to pick, a slip (made now, or one of mine). */
type Level = { kind: 'charges'; clubID: number } | { kind: 'slip'; id: number };

/**
 * ČLANARINE I UPLATE › ZAJEDNIČKA UPLATNICA (/clanarine/zajednicka, /clanarine/zajednicka/<id>; PLAN §4.22 steps 1-2; task 77): ONE
 * SLIP FOR SEVERAL CHILDREN of one club -- one amount, one reference, one barcode -- while each charge keeps its own reference (a
 * payment to that one still closes only it). One question a page: "Za koji klub?" (only when several clubs have two or more open
 * charges), then "Što plaćate jednom uplatnicom?" -- each charge a switch row, Napravite uplatnicu · <the sum> the bottom button,
 * off with its reason under two. THE SLIP: the amount as the answer, the charges it pays as lines, the barcode black on white as
 * wide as the app, Podaci za plaćanje as copy rows, Podijeli PDF the bottom button, Više › Podijeli sliku barkoda. When a charge was
 * paid separately the slip SAYS SO (its state as the answer, each changed line marked) and offers Napravite novu uplatnicu (the old
 * one is replaced). My slips are mine alone: the other parent sees each child's charges and who paid them on Članarine, never
 * this slip. Nothing is paid through the app: the money goes to the club. Its rules: utils/familySlipView.ts.
 */
export default function FamilySlipScreen({ familySlipID, onClose, onOpenWhatIs, onOpenHelp }: FamilySlipScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const svc = useFamilyFeesService();
    const api = useApiClient();
    const realtime = useRealtime();
    const width = appWidthAt(useWindowDimensions().width);

    const [options, setOptions] = useState<FamilySlipOptions | null>(null);
    const [views, setViews] = useState<Record<number, FamilySlipView>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [levels, setLevels] = useState<Level[]>([]);
    const [picked, setPicked] = useState<Record<number, boolean>>({});
    const [busy, setBusy] = useState(false);
    const [sharing, setSharing] = useState<'pdf' | 'png' | null>(null);
    const [copied, setCopied] = useState<string | null>(null);
    const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const loadSlip = useCallback(async (id: number) => {
        const r = await svc.slipGet(id);
        if (r.success && r.data) { const v = r.data; setViews((x) => ({ ...x, [id]: v })); setError(null); } else setError(r.error ?? t('familySlip.failed'));
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const load = useCallback(async () => {
        setLoading(true);
        if (familySlipID) await loadSlip(familySlipID);
        else {
            const r = await svc.slipOptions();
            if (r.success && r.data) { setOptions(r.data); setError(null); } else setError(r.error ?? t('familySlip.failed'));
        }
        setLoading(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [familySlipID, loadSlip]);
    useEffect(() => { void load(); }, [load]);
    // A payment reached the club, or the club changed a charge: the slip's state may have changed (paid, paid separately).
    const shownSlip = levels.length > 0 && levels[levels.length - 1].kind === 'slip' ? (levels[levels.length - 1] as { id: number }).id : familySlipID ?? 0;
    useEffect(() => realtime.on('fees:changed', () => { void load(); if (shownSlip && shownSlip !== familySlipID) void loadSlip(shownSlip); }),
        [realtime, load, loadSlip, shownSlip, familySlipID]);
    useEffect(() => realtime.on('club:changed', (p) => {
        if ((p as { What?: string } | null)?.What !== 'fees') return;
        void load();
        if (shownSlip && shownSlip !== familySlipID) void loadSlip(shownSlip);
    }), [realtime, load, loadSlip, shownSlip, familySlipID]);
    useEffect(() => () => { if (copiedTimer.current) clearTimeout(copiedTimer.current); }, []);

    const fmt: Fmt = {
        money,
        day: (v) => (v ? new Date(`${v.slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) : ''),
    };
    const clubs = familyClubs(options?.charges ?? []);
    const start = pickStart(clubs);
    const back = () => {
        const b = levelBack(levels);
        if (b === 'close') onClose(); else { setLevels(b); setActionError(null); }
    };
    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const errorLine = actionError ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="family-slip-error">{actionError}</Text>
    ) : null;

    const make = async (club: FamilyClub) => {
        if (busy) return;
        const p = pickedOf(club, picked);
        if (makeReason(p.ids.length)) return;
        setBusy(true); setActionError(null);
        const r = await svc.slipMake(p.ids);
        setBusy(false);
        const id = r.data?.slip?.FamilySlipID ?? 0;
        if (!r.success || !r.data || !id) { setActionError(r.error ?? t('familySlip.failed')); return; }
        const v = r.data;
        setViews((x) => ({ ...x, [id]: v }));
        setPicked({});
        setLevels((x) => [...x, { kind: 'slip', id }]);
        void load();
    };
    const remake = async (id: number) => {
        if (busy) return;
        setBusy(true); setActionError(null);
        const r = await svc.slipRemake(id);
        setBusy(false);
        const nid = r.data?.slip?.FamilySlipID ?? 0;
        if (!r.success || !r.data || !nid) { setActionError(r.error ?? t('familySlip.failed')); return; }
        const v = r.data;
        setViews((x) => ({ ...x, [nid]: v }));
        // the new slip takes the old one's place on this level
        setLevels((x) => (x.length > 0 ? [...x.slice(0, -1), { kind: 'slip', id: nid }] : [{ kind: 'slip', id: nid }]));
        if (!familySlipID) void load();
    };
    const copy = async (key: string, value: string) => {
        await Clipboard.setStringAsync(value);
        setCopied(key);
        if (copiedTimer.current) clearTimeout(copiedTimer.current);
        copiedTimer.current = setTimeout(() => setCopied((k) => (k === key ? null : k)), COPIED_MS);
    };
    const share = async (id: number, kind: 'pdf' | 'png') => {
        const slip = views[id]?.slip;
        if (!slip || sharing) return;
        setSharing(kind);
        try {
            const url = configEnv().api.baseUrl + (kind === 'pdf' ? familySlipPdfPath(id, feesLang()) : familySlipPngPath(id));
            const done = await shareSlipFile(url, familyFileName(slip, kind), kind === 'pdf' ? 'application/pdf' : 'image/png', api.authHeaders(), t('familySlip.title'));
            if (done === 'unavailable') appAlert(t('familySlip.title'), t('slip.shareUnavailable'));
        } catch {
            appAlert(t('familySlip.title'), t('slip.shareFailed'));
        } finally {
            setSharing(null);
        }
    };

    // ── a club's charges: "Što plaćate jednom uplatnicom?" ─────────────────────────────────────────────────────────────────
    const chargesPage = (club: FamilyClub, onBack: () => void, mine: React.ReactNode = null) => {
        const p = pickedOf(club, picked);
        const reason = makeReason(p.ids.length);
        return (
            <Page header={header(t('familySlip.title'), onBack)} testID={`family-slip-club-${String(club.clubID)}`}
                bottom={<BottomButton label={makeLabel(p.cents, t, fmt)} busy={busy} disabled={!!reason} reason={reason ? t(reason) : null}
                    onPress={() => { void make(club); }} testID="family-slip-make" />}>
                <PageAnswer value={fmt.money(p.cents)} line={club.clubName} testID="family-slip-sum" />
                <Text style={styles.question} accessibilityRole="header">{t('familySlip.question')}</Text>
                {club.charges.map((c) => {
                    const r = pickRow(c, chargeTitle(t, c), t, fmt);
                    return (
                        <Row key={c.ChargeID} title={r.title} line={`${r.value} · ${r.line}`} wrap
                            toggle={{ on: !!picked[c.ChargeID], onChange: (on) => { setPicked((x) => ({ ...x, [c.ChargeID]: on })); setActionError(null); } }}
                            testID={`family-slip-charge-${String(c.ChargeID)}`} />
                    );
                })}
                {errorLine}
                {mine}
                <WhatIsRow name="familySlip.title" texts={FAMILY_SLIP_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="family-slip-what-is" />
            </Page>
        );
    };

    // ── a slip ───────────────────────────────────────────────────────────────────────────────────────────────────────────
    const slipPage = (id: number, onBack: () => void) => {
        const v = views[id] ?? null;
        const slip = v?.slip ?? null;
        const state = v ? familyShownState(v) : null;
        const open = state === 'open' && !!v?.copy && !!v.barcode;
        const a = slip && state ? familyAnswer(slip, v?.charges ?? [], state, t, fmt) : null;
        const barcodeWidth = Math.min(width - 2 * spacing.lg - 2 * spacing.md, 640);
        let bottom: React.ReactNode;
        if (open) {
            bottom = <BottomButton label={t('slip.sharePdf')} busy={sharing === 'pdf'} disabled={sharing !== null} onPress={() => { void share(id, 'pdf'); }} testID="family-slip-share-pdf" />;
        } else if (state && remakeShown(state, v?.charges ?? [])) {
            bottom = <BottomButton label={t('familySlip.remake')} busy={busy} onPress={() => { void remake(id); }} testID="family-slip-remake" />;
        }
        return (
            <Page header={header(t('familySlip.title'), onBack)} bottom={bottom} testID={`family-slip-${String(id)}`}
                refreshing={false} onRefresh={() => { void loadSlip(id); }}>
                {!v && loading ? <ActivityIndicator style={styles.loading} /> : null}
                {slip && state && a ? (
                    <>
                        <View testID={`family-slip-state-${state}`}>
                            {a.value ? <PageAnswer value={a.value} line={a.line} testID="family-slip-amount" />
                                : <PageAnswer tone={{ kind: a.kind ?? 'notice', word: a.word ?? '' }} line={a.line} />}
                        </View>
                        <Facts items={familyChargeLines(v?.charges ?? [], (c) => chargeTitle(t, c), t, fmt).map(([label, value, changed], i) => (
                            [label, value, changed ? 'warn' : null, `family-slip-line-${String(v?.charges[i]?.ChargeID ?? i)}`] as const))} testID="family-slip-lines" />
                        {open && v?.copy && v.barcode ? (
                            <>
                                <View style={styles.barcodeCard}>
                                    <SlipBarcode barcode={v.barcode} width={barcodeWidth} testID="family-slip-barcode" />
                                </View>
                                <Text style={styles.heading} accessibilityRole="header">{t('slip.copyTitle')}</Text>
                                {slipCopyRows(v.copy, t, formatIban).map((r) => (
                                    <CopyRow key={r.key} label={r.label} shown={r.shown} copied={copied === r.key} onCopy={() => { void copy(r.key, r.value); }}
                                        testID={`family-${r.testID}`} valueTestID={`family-${r.testID}-value`} />
                                ))}
                                <Text style={styles.line} testID="family-slip-own-reference">{t('familySlip.ownReference')}</Text>
                                <Text style={styles.line} testID="family-slip-footnote">{t('slip.footnote', { club: slip.ClubName })}</Text>
                                <MoreGroup>
                                    <Row title={t('slip.sharePng')} line={sharing === 'png' ? t('slip.sharing') : null} external disabled={sharing !== null}
                                        onPress={() => { void share(id, 'png'); }} testID="family-slip-share-png" />
                                </MoreGroup>
                            </>
                        ) : null}
                        {errorLine}
                        <WhatIsRow name="familySlip.title" texts={FAMILY_SLIP_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="family-slip-what-is" />
                    </>
                ) : null}
            </Page>
        );
    };

    // ── the main level ───────────────────────────────────────────────────────────────────────────────────────────────────
    const errorRow = error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="family-slip-load-error" /> : null;
    const mySlips = (options?.slips ?? []).map((s) => {
        const r = slipRowView(s, t, fmt);
        return (
            <Row key={s.FamilySlipID} title={r.title} line={r.line} value={r.value} valueTone={r.tone} wrap
                onPress={() => { setLevels((x) => [...x, { kind: 'slip', id: s.FamilySlipID }]); void loadSlip(s.FamilySlipID); }}
                testID={`family-slip-mine-${String(s.FamilySlipID)}`} />
        );
    });
    // My slips (the newest ten not replaced) sit under the pick, in Više.
    const mine = mySlips.length > 0 ? <View testID="family-slip-mine"><MoreGroup>{mySlips}</MoreGroup></View> : null;
    let mainLevel: React.ReactNode;
    if (familySlipID) mainLevel = <View style={styles.container}>{slipPage(familySlipID, onClose)}</View>;
    else if (start === 'charges') {
        mainLevel = (
            <View style={styles.container}>
                {chargesPage(clubs[0], onClose, mine)}
            </View>
        );
    } else {
        mainLevel = (
            <View style={styles.container}>
                <Page header={header(t('familySlip.title'), onClose)}>
                    {loading && !options ? <ActivityIndicator style={styles.loading} /> : null}
                    {errorRow}
                    {options && start === 'none' ? (
                        <View testID="family-slip-none"><PageAnswer tone={{ kind: 'notice', word: t('familySlip.noneTitle') }} line={t('familySlip.noneLine')} /></View>
                    ) : null}
                    {start === 'club' ? (
                        <>
                            <Text style={styles.question} accessibilityRole="header">{t('familySlip.clubQuestion')}</Text>
                            {clubs.map((c) => (
                                <Choice key={c.clubID} label={c.clubName} line={t('familySlip.openCharges', { count: c.charges.length })}
                                    onPress={() => { setPicked({}); setLevels([{ kind: 'charges', clubID: c.clubID }]); }} testID={`family-slip-pick-club-${String(c.clubID)}`} />
                            ))}
                        </>
                    ) : null}
                    {mine}
                    <WhatIsRow name="familySlip.title" texts={FAMILY_SLIP_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="family-slip-what-is" />
                </Page>
            </View>
        );
    }

    const renderLevel = (l: Level): React.ReactNode => {
        if (l.kind === 'charges') {
            const club = clubs.find((c) => c.clubID === l.clubID);
            return club ? chargesPage(club, back) : null;
        }
        return slipPage(l.id, back);
    };
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="family-slip-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
