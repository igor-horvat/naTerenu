import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useApiClient } from '@library/providers';
import { useFamilyFeesService, type FamilyAnswer, type FamilyCashAnswer } from '@library/services/familyFeesService';
import { paymentConfirmationPath } from '@library/services/statementsService';
import { appAlert } from '@library/utils/appAlert';

import type { HelpArticleID } from '../../assets/helpContent';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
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
import { cashAmountRow, cashPayerValue, type CashFmt } from '../../utils/cashView';
import { dateLocale } from '../../utils/dateLocale';
import {
    FAMILY_CASH_WHAT_IS, creditMemberName, familyCashBody, familyCashCents, familyCashFileName, familyDoneAnswer, familyGroups, familyMemberLine,
    familyPickedSum, familySendReason, hasSiblings,
} from '../../utils/familyCashView';
import { chargeTitle, feesLang, money } from '../../utils/fees';
import { shareSlipFile } from '../../utils/slipFiles';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

interface KlubCashFamilyScreenProps {
    /** The member whose card it was opened from (their brothers and sisters come with them). */
    memberID: number;
    onClose: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The page's inner levels: the amount and the payer typed, whose credit the rest is. */
type CashLevel = 'amount' | 'payer' | 'credit';

/**
 * "KLUB" MODE › A MEMBER › NAPLATA U GOTOVINI › ZA CIJELU OBITELJ (/klub/clanovi/<id>/gotovina-obitelj; PLAN §4.22 step 7; task 77):
 * cash a parent hands over for SEVERAL CHILDREN, IN ONE ENTRY WITH ONE CONFIRMATION. The treasurer or the president (the API's;
 * anybody else gets its sentence). The members are the ones a common payer ties to this one (the API's `family`), each with their
 * open charges as switch rows; Iznos (blank = the picked sum) and Tko je uplatio typed on their pages; Pretplata ide when the amount
 * is more than the picked charges (the member whose card it is, by default); **Upiši uplatu · 75,00 €** unasked, as Naplata u
 * gotovini. The API makes one payment per child under ONE confirmation number and mails it to the payers of all of them (not while
 * the club is in setup); the done state shares it. Its rules: utils/familyCashView.ts.
 */
export default function KlubCashFamilyScreen({ memberID, onClose, onOpenWhatIs, onOpenHelp }: KlubCashFamilyScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const api = useApiClient();
    const svc = useFamilyFeesService();
    const [data, setData] = useState<FamilyAnswer | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [picked, setPicked] = useState<Record<number, boolean>>({});
    const [amount, setAmount] = useState('');
    const [payer, setPayer] = useState('');
    const [creditMember, setCreditMember] = useState(memberID);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<FamilyCashAnswer | null>(null);
    const [sharing, setSharing] = useState(false);
    const [levels, setLevels] = useState<CashLevel[]>([]);

    const load = useCallback(async () => {
        setLoading(true);
        const r = await svc.family(memberID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('cash.failed'));
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID]);
    useEffect(() => { void load(); }, [load]);

    const f: CashFmt = {
        money,
        day: (v) => (typeof v === 'string' && v ? new Date(`${v.slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) : ''),
    };
    const groups = familyGroups(data);
    const charges = groups.flatMap((g) => g.charges);
    const sum = familyPickedSum(charges, picked);
    const cents = familyCashCents(amount, sum);
    const over = cents !== null && cents > sum && sum > 0;
    const reasonKey = familySendReason(charges, picked, amount);

    const record = async () => {
        if (busy) return;
        const b = familyCashBody(charges, picked, amount, payer, creditMember);
        if (!b.ok) { setError(t(b.reason)); return; }
        setBusy(true); setError(null);
        const r = await svc.cashFamily(memberID, b.body);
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
            // the group's first payment: the API answers with the group's one confirmation
            const url = configEnv().api.baseUrl + paymentConfirmationPath(done.PaymentID, feesLang());
            const r = await shareSlipFile(url, familyCashFileName(done), 'application/pdf', api.authHeaders(), t('cashFamily.title'));
            if (r === 'unavailable') appAlert(t('cashFamily.title'), t('cash.shareUnavailable'));
        } catch {
            appAlert(t('cashFamily.title'), t('cash.shareFailed'));
        } finally {
            setSharing(false);
        }
    };

    const back = () => {
        const b = levelBack(levels);
        if (b === 'close') onClose(); else setLevels(b);
    };
    const header = (onBack: () => void) => <ScreenHeader title={t('cashFamily.title')} back={{ label: t('common.back'), onPress: onBack }} />;
    const errorLine = error ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="klub-cash-family-error">{error}</Text>
    ) : null;

    let bottom: React.ReactNode = null;
    if (done) {
        bottom = (
            <BottomButton label={t('cash.share')} busy={sharing} onPress={() => { void share(); }} testID="klub-cash-family-share"
                beside={{ label: t('whatIs.done'), look: 'secondary', onPress: onClose, testID: 'klub-cash-family-close' }} />
        );
    } else if (data && hasSiblings(groups)) {
        bottom = (
            <BottomButton label={busy ? t('cash.sending') : cents !== null && !reasonKey ? t('cash.sendAmount', { amount: f.money(cents) }) : t('cash.send')}
                busy={busy} disabled={!!reasonKey} reason={reasonKey ? t(reasonKey) : null} onPress={() => { void record(); }} testID="klub-cash-family-send" />
        );
    }

    const doneState = done ? (() => {
        const a = familyDoneAnswer(done, t, f);
        return (
            <>
                <View testID="klub-cash-family-done">
                    <PageAnswer tone={{ kind: 'good', word: a.word }} line={a.line} />
                </View>
                <Row title={t('cash.again')} onPress={() => setDone(null)} testID="klub-cash-family-again" />
            </>
        );
    })() : null;

    const form = data && !done ? (
        hasSiblings(groups) ? (
            <>
                <PageAnswer value={t('cash.answer', { amount: f.money(cents ?? 0) })} line={t('cashFamily.line', { count: groups.length })} testID="klub-cash-family-answer" />
                {groups.map((g) => (
                    <View key={g.member.MemberID} testID={`klub-cash-family-member-${String(g.member.MemberID)}`}>
                        <Text style={styles.heading} accessibilityRole="header">{familyMemberLine(g.member, t)}</Text>
                        {g.charges.length === 0 ? <Text style={styles.line}>{t('cash.nothingOpen')}</Text> : null}
                        {g.charges.map((c) => (
                            <Row key={c.ChargeID} title={chargeTitle(t, c)} line={`${f.money(c.OpenCents)} · ${f.day(c.DueDate)}`} wrap
                                toggle={{ on: !!picked[c.ChargeID], onChange: (on) => { setPicked((p) => ({ ...p, [c.ChargeID]: on })); setError(null); } }}
                                testID={`klub-cash-family-charge-${String(c.ChargeID)}`} />
                        ))}
                    </View>
                ))}
                {(() => {
                    const r = cashAmountRow(amount, sum, t, f);
                    return <Row title={t('cash.amountRow')} line={r.line} value={r.value} onPress={() => setLevels(['amount'])} testID="klub-cash-family-amount-row" />;
                })()}
                {over ? (
                    <Row title={t('cashFamily.creditTo')} line={t('cashFamily.creditLine', { amount: f.money((cents ?? 0) - sum) })}
                        value={creditMemberName(groups, creditMember)} onPress={() => setLevels(['credit'])} testID="klub-cash-family-credit-row" />
                ) : null}
                <Row title={t('cash.payer')} value={cashPayerValue(payer, t)} onPress={() => setLevels(['payer'])} testID="klub-cash-family-payer-row" />
                {errorLine}
                <WhatIsRow name="cashFamily.title" texts={FAMILY_CASH_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-cash-family-what-is" />
            </>
        ) : (
            <View testID="klub-cash-family-alone">
                <PageAnswer tone={{ kind: 'notice', word: t('cashFamily.aloneTitle') }} line={t('cashFamily.aloneLine')} />
            </View>
        )
    ) : null;

    const mainLevel = (
        <View style={styles.container}>
            <Page header={<>{header(onClose)}<KlubBar /></>} bottom={bottom}>
                {loading && !data ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? (
                    <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => { setLoadError(null); void load(); }} testID="klub-cash-family-load-error" />
                ) : null}
                {doneState ?? form}
            </Page>
        </View>
    );

    // ── Its levels: the amount and the payer typed, whose credit the rest is ─────────────────────────────────────────────────
    const level = (l: CashLevel) => (
        <View style={styles.container}>
            <Page header={header(back)} bottom={l === 'credit' ? undefined : <BottomButton label={t('common.save')} onPress={back} testID={`klub-cash-family-${l}-done`} />}
                testID={`klub-cash-family-${l}-page`}>
                {l === 'amount' ? (
                    <>
                        <Text style={styles.question} accessibilityRole="header">{t('cash.amountQuestion')}</Text>
                        <Text style={styles.line}>{t('cash.amount')}</Text>
                        <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={amount}
                            onChangeText={(v) => { setAmount(v); setError(null); }} keyboardType="decimal-pad" autoFocus
                            placeholder={sum > 0 ? money(sum) : '0,00'} placeholderTextColor={colors.textSecondary}
                            accessibilityLabel={t('cash.amountQuestion')} testID="klub-cash-family-amount" />
                    </>
                ) : l === 'payer' ? (
                    <>
                        <Text style={styles.question} accessibilityRole="header">{t('cash.payer')}</Text>
                        <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={payer} onChangeText={setPayer} maxLength={140}
                            autoFocus placeholder={t('cash.payerPlaceholder')} placeholderTextColor={colors.textSecondary}
                            accessibilityLabel={t('cash.payer')} testID="klub-cash-family-payer" />
                    </>
                ) : (
                    <>
                        <Text style={styles.question} accessibilityRole="header">{t('cashFamily.creditQuestion')}</Text>
                        {groups.map((g) => (
                            <Choice key={g.member.MemberID} label={`${g.member.Name} ${g.member.Surname}`.trim()} chosen={creditMember === g.member.MemberID}
                                onPress={() => { setCreditMember(g.member.MemberID); back(); }} testID={`klub-cash-family-credit-${String(g.member.MemberID)}`} />
                        ))}
                    </>
                )}
            </Page>
        </View>
    );

    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={level(levels[i])} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="klub-cash-family-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
