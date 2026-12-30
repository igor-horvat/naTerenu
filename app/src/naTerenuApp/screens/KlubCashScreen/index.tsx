import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useApiClient } from '@library/providers';
import { useFeesService, type ClubMemberFees } from '@library/services/feesService';
import { paymentConfirmationPath, useStatementsService, type CashAnswer } from '@library/services/statementsService';
import { appAlert } from '@library/utils/appAlert';

import type { HelpArticleID } from '../../assets/helpContent';
import { BottomButton } from '../../components/BottomButton';
import { KlubBar } from '../../components/KlubBar';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import configEnv from '../../environment/configEnv';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { levelBack } from '../../utils/announcementView';
import {
    CASH_WHAT_IS, cashAmountRow, cashAnswer, cashBody, cashChargeLine, cashDoneAnswer, cashFileName, cashMemberLine, cashOpenCharges, cashPayerValue,
    cashPickedSum, cashSendLabel, cashSendReason, type CashFmt,
} from '../../utils/cashView';
import { dateLocale } from '../../utils/dateLocale';
import { chargeTitle, feesLang, money } from '../../utils/fees';
import { fullName } from '../../utils/members';
import { shareSlipFile } from '../../utils/slipFiles';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

interface KlubCashScreenProps {
    memberID: number;
    onClose: () => void;
    /** Task 77: Naplata za cijelu obitelj (one entry for the brothers and sisters by a common payer, one confirmation). */
    onOpenFamily: (memberID: number) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The page's inner levels: the amount's and the payer's typed pages. */
type CashLevel = 'amount' | 'payer';

/**
 * "KLUB" MODE › A MEMBER › ČLANARINE › NAPLATI GOTOVINU (/klub/clanovi/<id>/gotovina; PLAN §4.5 step 5, §9 question 13: only the
 * TREASURER and the PRESIDENT record cash -- a coach who takes cash on the field hands it to them; task 14). The member's
 * open charges to tick (none = the oldest first, the rest a credit), the amount (the ticked ones' sum unless typed), who
 * handed it over -> the payment with the CONFIRMATION'S NUMBER (the API's gapless counter); the API mails the confirmation
 * (PDF) to the member's payers (not while the club is in setup) and this screen can share it. The API decides who may:
 * anybody else gets its sentence.
 *
 * **Task 62 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "The board's money", Appendix A.29 items 268–270; its rules
 * utils/cashView.ts): ONE PAGE (the treasurer's money step: §6 9), the club bar on top (it had none); the answer "Upisujete: 45,00
 * €" with the member as its line; Što se plaća: each charge a SWITCH ROW (the whole row flips it; it was a 31 pt switch); Iznos
 * and Tko je uplatio ROWS → typed on their own pages (inner levels); **Upiši uplatu · 45,00 €** the bottom button, unasked (§6 24),
 * off with the old sentence above it while there is nothing to record; then THE DONE STATE AS THE ANSWER ("Upisano …, potvrda br.
 * 12/2026.", mailed or not) with Gotovo · **Podijeli potvrdu (PDF)** at the bottom (the done card sat at the top, out of sight
 * after a tap at the bottom) and Upišite još jednu uplatu. THE BODY IS THE OLD ONE (`cashBody`). testIDs `klub-cash-*` kept
 * (`api/bin/e2eTask14ui.sh`; `klub-cash-amount` / `klub-cash-payer` are the fields on their pages, reached through
 * `klub-cash-amount-row` / `klub-cash-payer-row`).
 */
export default function KlubCashScreen({ memberID, onClose, onOpenFamily, onOpenWhatIs, onOpenHelp }: KlubCashScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const api = useApiClient();
    const fees = useFeesService();
    const svc = useStatementsService();
    const [data, setData] = useState<ClubMemberFees | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [picked, setPicked] = useState<Record<number, boolean>>({});
    const [amount, setAmount] = useState('');
    const [payer, setPayer] = useState('');
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<CashAnswer | null>(null);
    const [sharing, setSharing] = useState(false);
    const [levels, setLevels] = useState<CashLevel[]>([]);

    const load = useCallback(async () => {
        setLoading(true);
        const r = await fees.memberFees(memberID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('cash.failed'));
        // fees is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID]);
    useEffect(() => { void load(); }, [load]);

    const f: CashFmt = {
        money,
        day: (v) => (typeof v === 'string' && v ? new Date(`${v.slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) : ''),
    };
    const open = cashOpenCharges(data?.charges);
    const sum = cashPickedSum(open, picked);

    const record = async () => {
        if (busy) return;
        const b = cashBody(open, picked, amount, payer);
        if (!b.ok) { setError(t(b.reason)); return; }
        setBusy(true); setError(null);
        const r = await svc.cash(memberID, b.body);
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('cash.failed')); return; }
        setDone(r.data);
        setPicked({}); setAmount(''); setPayer('');
        void load();
    };
    const share = async () => {
        if (!done || sharing) return;
        setSharing(true);
        try {
            const url = configEnv().api.baseUrl + paymentConfirmationPath(done.PaymentID, feesLang());
            const r = await shareSlipFile(url, cashFileName(done), 'application/pdf', api.authHeaders(), t('cash.title'));
            if (r === 'unavailable') appAlert(t('cash.title'), t('cash.shareUnavailable'));
        } catch {
            appAlert(t('cash.title'), t('cash.shareFailed'));
        } finally {
            setSharing(false);
        }
    };

    const back = () => {
        const b = levelBack(levels);
        if (b === 'close') onClose(); else setLevels(b);
    };
    const header = (onBack: () => void) => <ScreenHeader title={t('cash.title')} back={{ label: t('common.back'), onPress: onBack }} />;
    const m = data?.member;
    const card = !!m && data?.View === 'card';
    const reasonKey = cashSendReason(amount, sum);
    const errorLine = error ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="klub-cash-error">{error}</Text>
    ) : null;

    // ── The page ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    let bottom: React.ReactNode = null;
    if (card && done) {
        bottom = (
            <BottomButton label={t('cash.share')} busy={sharing} onPress={() => { void share(); }} testID="klub-cash-share"
                beside={{ label: t('whatIs.done'), look: 'secondary', onPress: onClose, testID: 'klub-cash-close' }} />
        );
    } else if (card) {
        bottom = (
            <BottomButton label={busy ? t('cash.sending') : cashSendLabel(amount, sum, t, f)} busy={busy} disabled={!!reasonKey}
                reason={reasonKey ? t(reasonKey) : null} onPress={() => { void record(); }} testID="klub-cash-send" />
        );
    }

    const doneState = done && m ? (() => {
        const a = cashDoneAnswer(done, t, f);
        return (
            <>
                <View testID="klub-cash-done">
                    <PageAnswer tone={{ kind: 'good', word: a.word }} line={a.line} />
                </View>
                <Text style={styles.line} testID="klub-cash-member">{cashMemberLine(fullName(m), m.MemberNo, data?.state.CreditCents, t, f)}</Text>
                <Row title={t('cash.again')} onPress={() => setDone(null)} testID="klub-cash-again" />
            </>
        );
    })() : null;

    const form = card && m && !done ? (
        <>
            <PageAnswer value={cashAnswer(amount, sum, t, f)} line={cashMemberLine(fullName(m), m.MemberNo, data?.state.CreditCents, t, f)} testID="klub-cash-member" />
            <Text style={styles.heading} accessibilityRole="header">{t('cash.charges')}</Text>
            {open.length === 0 ? <Text style={styles.line} testID="klub-cash-nothing">{t('cash.nothingOpen')}</Text> : null}
            {open.map((c) => (
                <Row key={c.ChargeID} title={chargeTitle(t, c)} line={cashChargeLine(c, f)} wrap
                    toggle={{ on: !!picked[c.ChargeID], onChange: (on) => { setPicked((p) => ({ ...p, [c.ChargeID]: on })); setError(null); } }}
                    testID={`klub-cash-charge-${String(c.ChargeID)}`} />
            ))}
            {(() => {
                const r = cashAmountRow(amount, sum, t, f);
                return <Row title={t('cash.amountRow')} line={r.line} value={r.value} onPress={() => setLevels(['amount'])} testID="klub-cash-amount-row" />;
            })()}
            <Row title={t('cash.payer')} value={cashPayerValue(payer, t)} onPress={() => setLevels(['payer'])} testID="klub-cash-payer-row" />
            {errorLine}
            <Row title={t('cashFamily.title')} line={t('cashFamily.rowLine')} wrap onPress={() => onOpenFamily(memberID)} testID="klub-cash-family" />
            <WhatIsRow name="cash.title" texts={CASH_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-cash-what-is" />
        </>
    ) : null;

    const mainLevel = (
        <View style={styles.container}>
            <Page header={<>{header(onClose)}<KlubBar /></>} bottom={bottom}>
                {loading && !data ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? (
                    <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => { setLoadError(null); void load(); }} testID="klub-cash-load-error" />
                ) : null}
                {doneState ?? form}
                {data && data.View !== 'card' ? <Text style={styles.line} testID="klub-cash-not-yours">{t('cash.notYours')}</Text> : null}
            </Page>
        </View>
    );

    // ── Its levels: the amount and the payer, typed ───────────────────────────────────────────────────────────────────────
    const typedLevel = (l: CashLevel) => (
        <View style={styles.container}>
            <Page header={header(back)} bottom={<BottomButton label={t('common.save')} onPress={back} testID={l === 'amount' ? 'klub-cash-amount-done' : 'klub-cash-payer-done'} />}
                testID={l === 'amount' ? 'klub-cash-amount-page' : 'klub-cash-payer-page'}>
                {l === 'amount' ? (
                    <>
                        <Text style={styles.question} accessibilityRole="header">{t('cash.amountQuestion')}</Text>
                        <Text style={styles.line}>{t('cash.amount')}</Text>
                        <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={amount}
                            onChangeText={(v) => { setAmount(v); setError(null); }} keyboardType="decimal-pad" autoFocus
                            placeholder={sum > 0 ? money(sum) : '0,00'} placeholderTextColor={colors.textSecondary}
                            accessibilityLabel={t('cash.amountQuestion')} testID="klub-cash-amount" />
                    </>
                ) : (
                    <>
                        <Text style={styles.question} accessibilityRole="header">{t('cash.payer')}</Text>
                        <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={payer} onChangeText={setPayer} maxLength={140}
                            autoFocus placeholder={t('cash.payerPlaceholder')} placeholderTextColor={colors.textSecondary}
                            accessibilityLabel={t('cash.payer')} testID="klub-cash-payer" />
                    </>
                )}
            </Page>
        </View>
    );

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={typedLevel(levels[i])} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="klub-cash-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
