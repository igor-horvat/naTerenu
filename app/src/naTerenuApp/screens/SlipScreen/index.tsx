import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, useWindowDimensions, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { useApiClient, useRealtime } from '@library/providers';
import { formatIban } from '@library/services/clubsService';
import { slipMinePdfPath, slipMinePngPath, useSlipsService, type SlipView } from '@library/services/slipsService';
import { appAlert } from '@library/utils/appAlert';

import type { HelpArticleID } from '../../assets/helpContent';
import { BottomButton } from '../../components/BottomButton';
import { CopyRow } from '../../components/CopyRow';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SlipBarcode } from '../../components/SlipBarcode';
import { WhatIsRow } from '../../components/WhatIsRow';
import configEnv from '../../environment/configEnv';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { spacing } from '../../stylesheets/shared';
import { dateLocale } from '../../utils/dateLocale';
import { chargeTitle, feesLang, money } from '../../utils/fees';
import { COPIED_MS, SLIP_WHAT_IS, slipAnswer, slipCopyRows, slipDeadAnswer, slipFileName, slipShownState, type Fmt } from '../../utils/feesView';
import { shareSlipFile } from '../../utils/slipFiles';
import type { WhatIsParams } from '../../utils/whatIsView';
import { appWidthAt } from '../../utils/wideLayout';
import { makeStyles } from './styles';

interface Props {
    chargeID: number;
    onClose: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/**
 * UPLATNICA (/clanarine/<member>/uplatnica/<charge>; PLAN §4.4 step 5; task 13; rebuilt for one hand in task 58:
 * docs/LAYOUT-ONE-HAND.md §2 "Članarine, Uplatnica, Privole", §4, §6 21, Appendix A.20 items 203–207): one open charge's HUB-3A
 * slip for whoever pays it. The answer is the amount left (32) with "Rok plaćanja: …"; the club, the member and the charge
 * under it; THE BARCODE AS BEFORE, black on white whatever the theme, as wide as the app (the API draws the symbol; another
 * phone, a bank or a post office scans it); **Podaci za plaćanje**: the five values the barcode carries, EACH A ROW THAT COPIES
 * ("Kopirano" for 2 s; the IBAN shown in groups, copied raw; it was a 32 pt button beside an 11 pt label); "Šifra namjene: OTHR";
 * the footnote "Novac ide izravno na račun kluba …" stays on the page (§4: money words where they show); **Podijeli PDF** the
 * bottom button, **Više › Podijeli sliku barkoda**, the barcode's hint in Što je ovo?. The API decides who may (the member, a
 * guardian, a helper only as the named payer) and whether there is anything to pay: a paid, cancelled, written-off or replaced
 * charge shows its state as the page's answer, in its words. Nothing is paid through the app: the money goes to the club.
 */
export default function SlipScreen({ chargeID, onClose, onOpenWhatIs, onOpenHelp }: Props) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const svc = useSlipsService();
    const api = useApiClient();
    const realtime = useRealtime();
    // The app's width, not the window's: in a wide window the app is a 600 pt column (task 47, utils/wideLayout.ts).
    const width = appWidthAt(useWindowDimensions().width);
    const [view, setView] = useState<SlipView | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [copied, setCopied] = useState<string | null>(null);
    const [sharing, setSharing] = useState<'pdf' | 'png' | null>(null);
    const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        const r = await svc.mine(chargeID);
        if (r.success && r.data) { setView(r.data); setError(null); } else setError(r.error ?? t('slip.failed'));
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chargeID]);
    useEffect(() => { void load(); }, [load]);
    // The club cancelled, changed or wrote the charge off: read again (the slip may be dead now).
    useEffect(() => realtime.on('club:changed', (p) => {
        if ((p as { What?: string } | null)?.What === 'fees') void load();
    }), [realtime, load]);
    useEffect(() => () => { if (copiedTimer.current) clearTimeout(copiedTimer.current); }, []);

    const copy = async (key: string, value: string) => {
        await Clipboard.setStringAsync(value);
        setCopied(key);
        if (copiedTimer.current) clearTimeout(copiedTimer.current);
        copiedTimer.current = setTimeout(() => setCopied((k) => (k === key ? null : k)), COPIED_MS);
    };
    const share = async (kind: 'pdf' | 'png') => {
        const slip = view?.slip;
        if (!slip || sharing) return;
        setSharing(kind);
        try {
            const url = configEnv().api.baseUrl + (kind === 'pdf' ? slipMinePdfPath(chargeID, feesLang()) : slipMinePngPath(chargeID));
            const done = await shareSlipFile(url, slipFileName(slip, kind), kind === 'pdf' ? 'application/pdf' : 'image/png', api.authHeaders(), t('slip.title'));
            if (done === 'unavailable') appAlert(t('slip.title'), t('slip.shareUnavailable'));
        } catch {
            appAlert(t('slip.title'), t('slip.shareFailed'));
        } finally {
            setSharing(null);
        }
    };

    const fmt: Fmt = {
        money,
        day: (v) => (v ? new Date(`${v.slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) : ''),
    };
    const slip = view?.slip ?? null;
    const state = view ? slipShownState(view) : null;
    const open = state === 'open' && !!view?.copy && !!view.barcode;
    const dead = view && slip && state && state !== 'open' ? slipDeadAnswer(state, slip.ClubName, t) : null;
    const answer = slip && open ? slipAnswer(slip, t, fmt) : null;
    // The barcode inside its white card: the app's width less the page's and the card's padding, at most 640.
    const barcodeWidth = Math.min(width - 2 * spacing.lg - 2 * spacing.md, 640);

    return (
        <View style={styles.container} testID="slip-screen">
            <Page
                header={<ScreenHeader title={t('slip.title')} back={{ label: t('common.back'), onPress: onClose }} />}
                refreshing={refreshing}
                onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }}
                bottom={open ? (
                    <BottomButton label={t('slip.sharePdf')} busy={sharing === 'pdf'} disabled={sharing !== null} onPress={() => { void share('pdf'); }} testID="slip-share-pdf" />
                ) : undefined}
            >
                {loading && !view ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="slip-error" /> : null}

                {/* a dead slip: its state is the answer, in its words */}
                {dead && state ? (
                    <View testID={`slip-state-${state}`}>
                        <PageAnswer tone={{ kind: dead.kind, word: dead.word }} line={dead.body} />
                    </View>
                ) : null}

                {open && slip && view?.copy && view.barcode && answer ? (
                    <>
                        <PageAnswer value={answer.value} line={answer.line} testID="slip-amount" />
                        <View style={styles.card} testID="slip-head">
                            <Text style={styles.cardLine}>{slip.ClubName}</Text>
                            <Text style={styles.cardTitle}>{[slip.MemberName, slip.MemberSurname].filter(Boolean).join(' ') || slip.Member}</Text>
                            <Text style={styles.cardText}>{chargeTitle(t, { Kind: slip.Kind, PlanName: slip.PlanName ?? '', Period: slip.Period ?? '' })}</Text>
                            {Number(slip.PaidCents) > 0 ? <Text style={styles.cardLine}>{t('slip.paidSoFar', { paid: money(slip.PaidCents) })}</Text> : null}
                        </View>

                        {/* Black on white in any theme: a scanner needs the contrast and the quiet zone. */}
                        <View style={styles.barcodeCard}>
                            <SlipBarcode barcode={view.barcode} width={barcodeWidth} testID="slip-barcode" />
                        </View>

                        <Text style={styles.heading} accessibilityRole="header">{t('slip.copyTitle')}</Text>
                        {slipCopyRows(view.copy, t, formatIban).map((r) => (
                            <CopyRow key={r.key} label={r.label} shown={r.shown} copied={copied === r.key} onCopy={() => { void copy(r.key, r.value); }}
                                testID={r.testID} valueTestID={`${r.testID}-value`} />
                        ))}
                        <Text style={styles.line} testID="slip-purpose">{t('slip.purpose', { code: slip.Purpose ?? 'OTHR' })}</Text>
                        <Text style={styles.line} testID="slip-footnote">{t('slip.footnote', { club: slip.ClubName })}</Text>

                        <MoreGroup>
                            <Row title={t('slip.sharePng')} line={sharing === 'png' ? t('slip.sharing') : null} external disabled={sharing !== null}
                                onPress={() => { void share('png'); }} testID="slip-share-png" />
                        </MoreGroup>
                        <WhatIsRow name="slip.title" texts={SLIP_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="slip-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );
}
