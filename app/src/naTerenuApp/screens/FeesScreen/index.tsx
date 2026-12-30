import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { useApiClient, useRealtime } from '@library/providers';
import { formatIban } from '@library/services/clubsService';
import { formatCents, formatReference, useFeesService, type Charge, type MyMemberFees } from '@library/services/feesService';
import { useFamilyFeesService } from '@library/services/familyFeesService';
import { confirmationNumber, paymentMineConfirmationPath } from '@library/services/statementsService';
import { appAlert } from '@library/utils/appAlert';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { CopyRow } from '../../components/CopyRow';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Stepper } from '../../components/Stepper';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import configEnv from '../../environment/configEnv';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useFeesStore } from '../../stores/useFeesStore';
import { levelBack } from '../../utils/announcementView';
import { dateLocale } from '../../utils/dateLocale';
import { CHARGE_STATUS_KEY, chargeTitle, feesLang, money } from '../../utils/fees';
import {
    COPIED_MS, FEES_MEMBER_WHAT_IS, FEES_WHAT_IS, chargeOpens, chargeRow, feesMore, leftCents, ledgerLineView, memberAnswer, memberRowView, openCharges,
    otherChargeLine, otherCharges, payDataRows, paymentView, type Fmt,
} from '../../utils/feesView';
import { familyRowShown } from '../../utils/familySlipView';
import {
    INSTALMENTS_WHAT_IS, NOTE_MAX, PARTS_DEFAULT, PARTS_RANGE, askBody, askableCharges, instalmentsShown, partHint, partsWord, requestAnswer, requestRow,
} from '../../utils/instalmentRequestView';
import { fullName } from '../../utils/members';
import { shareSlipFile } from '../../utils/slipFiles';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

interface FeesScreenProps {
    /** One member's page (/clanarine/<id>); none = the list of everybody whose fees I may see. */
    memberID?: number;
    onClose: () => void;
    /** A row of the list: that member's page. */
    onOpenMember: (memberID: number) => void;
    /** An open charge with a reference: its Uplatnica (it was "Plati"). */
    onOpenSlip: (memberID: number, chargeID: number) => void;
    /** Task 77: the list's Zajednička uplatnica (one slip for several children of one club). */
    onOpenFamilySlip: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The member's page's inner levels: a charge's pay data, Ostala terećenja, Uplate, Kartica. */
type FeesStep = { kind: 'pay'; chargeID: number } | { kind: 'earlier' } | { kind: 'payments' } | { kind: 'card' }
    // task 77: Plaćanje na rate -- my requests and what I may ask for; one question a page (how many parts, a note); a request; its withdrawal
    | { kind: 'instalments' } | { kind: 'askParts'; chargeID: number } | { kind: 'askNote'; chargeID: number } | { kind: 'request'; requestID: number }
    | { kind: 'withdraw'; requestID: number };

/**
 * ☰ › ČLANARINE I UPLATE (/clanarine, /clanarine/<member>; PLAN §4.3 step 7 "in the app for the guardians"; task 12; task 14's
 * payments; rebuilt for one hand in task 58: docs/LAYOUT-ONE-HAND.md §2 "Članarine, Uplatnica, Privole", §4, §6 21, Appendix A.20
 * items 196–202).
 *
 * THE LIST: me, each child I am a GUARDIAN of, and a member whose NAMED PAYER I am -- a row each with what is open and whether
 * something is overdue ("Otvoreno: 45,00 €" · "dospjelo 20,00 €"). A child I only help with is not here unless a guardian named
 * me the payer: the API sends no row (and refuses the page with its own sentence). The footnote "Novac ide izravno na račun
 * kluba …" stays on the page (§4); the lead is in Što je ovo?.
 *
 * ONE MEMBER: the answer "Ukupno za platiti: 55,00 €" and the state's word ("duguje dugo: 20,00 €"); EACH OPEN CHARGE A ROW --
 * the amount left its value, the due day its word -- that opens its **Uplatnica** where it has a reference (it was the 40 pt
 * "Plati"; screens/SlipScreen: the barcode and the values as Kopiraj rows) or its **Podaci za uplatu** page where it has none
 * (§6 21: the pay box's values, each a row that copies; they could only be selected by a long press). **Više**: Ostala
 * terećenja, Uplate (a cash payment's "Potvrda o uplati (PDF)" a row), Kartica (n) -- each its own level, nested so Back walks
 * one level. Only ISSUED charges are here; a draft is the club's own. A payment the club records shows AT ONCE (task 14: the
 * API's `fees:changed` on my own socket). Nothing is changed on this screen and nothing is paid through the app. Its rules:
 * utils/feesView.ts.
 */
export default function FeesScreen({ memberID, onClose, onOpenMember, onOpenSlip, onOpenFamilySlip, onOpenWhatIs, onOpenHelp }: FeesScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const svc = useFeesService();
    const family = useFamilyFeesService();
    const sizes = useSizes();
    const realtime = useRealtime();
    const api = useApiClient();
    const members = useFeesStore((s) => s.members);
    const listLoaded = useFeesStore((s) => s.loaded);

    const [one, setOne] = useState<MyMemberFees | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [steps, setSteps] = useState<FeesStep[]>([]);
    const [sharing, setSharing] = useState<number | null>(null);
    const [copied, setCopied] = useState<string | null>(null);
    // task 77: an instalments request being written
    const [parts, setParts] = useState(PARTS_DEFAULT);
    const [note, setNote] = useState('');
    const [asking, setAsking] = useState(false);
    const [askError, setAskError] = useState<string | null>(null);
    const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        if (memberID) {
            const r = await svc.mineGet(memberID);
            if (r.success && r.data) { setOne(r.data); setError(null); } else setError(r.error ?? t('fees.failed'));
        } else {
            const r = await svc.mine();
            if (r.success && r.data) { useFeesStore.getState().setMine(r.data.members ?? []); setError(null); } else setError(r.error ?? t('fees.failed'));
        }
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID]);
    useEffect(() => { void load(); }, [load]);
    // The club issued, cancelled or changed a charge: read again.
    useEffect(() => realtime.on('club:changed', (p) => {
        if ((p as { What?: string } | null)?.What === 'fees') void load();
    }), [realtime, load]);
    // task 14: a payment reached the club for a member whose fees I see (my own room): "Plaćeno" at once.
    useEffect(() => realtime.on('fees:changed', () => { void load(); }), [realtime, load]);
    useEffect(() => () => { if (copiedTimer.current) clearTimeout(copiedTimer.current); }, []);

    const confirmation = async (paymentID: number, no: string) => {
        setSharing(paymentID);
        try {
            const url = configEnv().api.baseUrl + paymentMineConfirmationPath(paymentID, feesLang());
            const r = await shareSlipFile(url, `Potvrda-o-uplati-${no.replace('/', '-')}.pdf`, 'application/pdf', api.authHeaders(), t('fees.payments.title'));
            if (r === 'unavailable') appAlert(t('fees.payments.title'), t('slip.shareUnavailable'));
        } catch {
            appAlert(t('fees.payments.title'), t('slip.shareFailed'));
        } finally {
            setSharing(null);
        }
    };
    const copy = async (key: string, value: string) => {
        await Clipboard.setStringAsync(value);
        setCopied(key);
        if (copiedTimer.current) clearTimeout(copiedTimer.current);
        copiedTimer.current = setTimeout(() => setCopied((k) => (k === key ? null : k)), COPIED_MS);
    };

    const fmt: Fmt = {
        money,
        day: (v) => (typeof v === 'string' && v ? new Date(`${v.slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) : ''),
    };
    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const pull = () => { setRefreshing(true); void load().finally(() => setRefreshing(false)); };
    const errorRow = error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="fees-error" /> : null;

    // ---- the list ---------------------------------------------------------------------------------------------------
    if (!memberID) {
        return (
            <View style={styles.container} testID="fees-screen">
                <Page header={header(t('fees.title'), onClose)} refreshing={refreshing} onRefresh={pull}>
                    {loading && !listLoaded ? <ActivityIndicator style={styles.loading} /> : null}
                    {errorRow}
                    {listLoaded && members.length === 0 ? <Text style={styles.line} testID="fees-empty">{t('fees.empty')}</Text> : null}
                    {members.map((m) => {
                        const r = memberRowView(m, t, fmt);
                        return (
                            <Row key={m.MemberID} title={r.title} line={r.line} value={r.value} valueLine={r.valueLine} valueTone={r.valueTone} valueWrap
                                onPress={() => onOpenMember(m.MemberID)} testID={`fees-member-${String(m.MemberID)}`} />
                        );
                    })}
                    {familyRowShown(members) ? (
                        <Row title={t('familySlip.title')} line={t('familySlip.rowLine')} wrap onPress={onOpenFamilySlip} testID="fees-family-slip" />
                    ) : null}
                    <Text style={styles.line} testID="fees-footnote">{t('fees.footnote')}</Text>
                    <WhatIsRow name="fees.title" texts={FEES_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="fees-what-is" />
                </Page>
            </View>
        );
    }

    // ---- one member ---------------------------------------------------------------------------------------------------
    const m = one?.member ?? null;
    const open = openCharges(one?.charges ?? []);
    const rest = otherCharges(one?.charges ?? []);
    const answer = one ? memberAnswer(one.state, t, fmt) : null;
    const more = one ? feesMore(one) : [];
    const requests = one?.instalmentRequests ?? [];
    const askable = one ? askableCharges(one.charges, requests) : [];
    const push = (s: FeesStep) => setSteps((x) => [...x, s]);
    const back = () => {
        const b = levelBack(steps);
        if (b === 'close') onClose(); else setSteps(b);
    };
    // task 77: Pošaljite zahtjev (one call, from the note's page) and Povucite zahtjev (from its asking page)
    const ask = async (chargeID: number) => {
        setAsking(true); setAskError(null);
        const body = askBody(parts, note);
        const r = await family.instalmentAsk(chargeID, body.Parts, body.Note);
        setAsking(false);
        if (!r.success) { setAskError(r.error ?? t('instalments.failed')); return; }
        setNote(''); setParts(PARTS_DEFAULT);
        setSteps((x) => [...x.filter((y) => y.kind !== 'askParts' && y.kind !== 'askNote')]);
        void load();
    };
    const withdraw = async (requestID: number) => {
        setAsking(true); setAskError(null);
        const r = await family.instalmentWithdraw(requestID);
        setAsking(false);
        if (!r.success) { setAskError(r.error ?? t('instalments.failed')); return; }
        setSteps((x) => x.filter((y) => y.kind !== 'withdraw'));
        void load();
    };
    const startAsk = (chargeID: number) => { setParts(PARTS_DEFAULT); setNote(''); setAskError(null); push({ kind: 'askParts', chargeID }); };
    const openCharge = (c: Charge) => {
        if (!m) return;
        if (chargeOpens(c) === 'slip') onOpenSlip(m.MemberID, c.ChargeID); else push({ kind: 'pay', chargeID: c.ChargeID });
    };

    const mainLevel = (
        <View style={styles.container}>
            <Page header={header(t('fees.title'), onClose)} refreshing={refreshing} onRefresh={pull}>
                {loading && !one ? <ActivityIndicator style={styles.loading} /> : null}
                {errorRow}
                {one && m && answer ? (
                    <>
                        <PageAnswer value={answer.value} line={`${fullName(m)} · ${m.ClubName}`} testID="fees-balance" />
                        {answer.state ? (
                            <Text style={[styles.state, { color: toneColors(colors, answer.state.kind).text }]} testID="fees-state">{answer.state.word}</Text>
                        ) : null}

                        <Text style={styles.heading} accessibilityRole="header">{t('fees.openTitle')}</Text>
                        {open.length === 0 ? <Text style={styles.line} testID="fees-none-open">{t('fees.noneOpen')}</Text> : null}
                        {open.map((c) => {
                            const r = chargeRow(c, chargeTitle(t, c), t, fmt);
                            return (
                                <View key={c.ChargeID} testID={`fees-charge-${String(c.ChargeID)}`}>
                                    <Row title={r.title} line={r.line} wrap value={r.value} valueLine={r.valueLine} valueTone={r.valueTone} valueWrap
                                        onPress={() => openCharge(c)} testID={`fees-plati-${String(c.ChargeID)}`} />
                                </View>
                            );
                        })}
                        {open.length > 0 && !one.payee ? <Text style={styles.line} testID="fees-no-account">{t('fees.noAccount')}</Text> : null}

                        <MoreGroup>
                            {more.includes('earlier') ? (
                                <Row title={t('fees.earlierTitle')} value={String(rest.length)} onPress={() => push({ kind: 'earlier' })} testID="fees-earlier-open" />
                            ) : null}
                            {more.includes('payments') ? (
                                <Row title={t('fees.payments.title')} value={String((one.payments ?? []).length)} onPress={() => push({ kind: 'payments' })} testID="fees-payments-open" />
                            ) : null}
                            {more.includes('card') ? (
                                <Row title={t('fees.cardTitle')} value={String(one.ledger.length)} onPress={() => push({ kind: 'card' })} testID="fees-card-toggle" />
                            ) : null}
                            {instalmentsShown(one.charges, requests) ? (
                                <Row title={t('instalments.title')} value={requests.some((r) => r.Status === 'open') ? t('instalments.state.open') : null}
                                    onPress={() => push({ kind: 'instalments' })} testID="fees-instalments-open" />
                            ) : null}
                        </MoreGroup>
                        <WhatIsRow name="fees.title" texts={FEES_MEMBER_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="fees-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    // ---- its levels ---------------------------------------------------------------------------------------------------
    const renderStep = (s: FeesStep): React.ReactNode => {
        if (!one || !m) return null;
        switch (s.kind) {
            case 'pay': {
                // Podaci za uplatu (§6 21): a charge with no reference has no slip; its pay data, each value a row that copies.
                const c = open.find((x) => x.ChargeID === s.chargeID) ?? one.charges.find((x) => x.ChargeID === s.chargeID);
                if (!c) return null;
                const r = chargeRow(c, chargeTitle(t, c), t, fmt);
                return (
                    <Page header={header(t('fees.payTitle'), back)} testID={`fees-pay-${String(c.ChargeID)}`}>
                        <PageAnswer value={fmt.money(leftCents(c))} line={`${r.title} · ${r.valueLine ?? ''}`} />
                        {!one.payee ? <Text style={styles.line} testID={`fees-pay-no-account-${String(c.ChargeID)}`}>{t('fees.noAccount')}</Text> : null}
                        {payDataRows(one.payee, c, t, fmt, { iban: formatIban, reference: formatReference, amount: (cents) => formatCents(cents, feesLang()) }).map((x) => (
                            <CopyRow key={x.key} label={x.label} shown={x.shown} copied={copied === `${String(c.ChargeID)}-${x.key}`}
                                onCopy={() => { void copy(`${String(c.ChargeID)}-${x.key}`, x.value); }} testID={x.testID} valueTestID={`${x.testID}-value`} />
                        ))}
                    </Page>
                );
            }
            case 'earlier':
                return (
                    <Page header={header(t('fees.earlierTitle'), back)} testID="fees-earlier">
                        <View style={styles.card}>
                            {rest.map((c, i) => {
                                const l = otherChargeLine(c, t(CHARGE_STATUS_KEY[c.Status]), fmt);
                                return (
                                    <View key={c.ChargeID} style={[styles.item, i > 0 && styles.divider]} accessible
                                        accessibilityLabel={`${chargeTitle(t, c)}, ${l.line}, ${l.amount}`} testID={`fees-earlier-${String(c.ChargeID)}`}>
                                        <View style={styles.flex}>
                                            <Text style={[styles.itemTitle, l.cancelled && styles.struck]}>{chargeTitle(t, c)}</Text>
                                            <Text style={styles.itemLine}>{l.line}</Text>
                                        </View>
                                        <Text style={[styles.itemAmount, l.cancelled && styles.struck]}>{l.amount}</Text>
                                    </View>
                                );
                            })}
                        </View>
                    </Page>
                );
            case 'payments': {
                const payments = one.payments ?? [];
                return (
                    <Page header={header(t('fees.payments.title'), back)} testID="fees-payments">
                        {Number(one.state.CreditCents ?? 0) > 0 ? <Text style={styles.line} testID="fees-credit">{t('fees.payments.credit', { amount: money(one.state.CreditCents) })}</Text> : null}
                        <View style={styles.card}>
                            {payments.map((p, i) => {
                                const v = paymentView(p, confirmationNumber(p), t, fmt);
                                return (
                                    <View key={p.PaymentID} style={[styles.item, i > 0 && styles.divider]} accessible
                                        accessibilityLabel={`${v.title}, ${v.line}, ${v.amount}`} testID={`fees-payment-${String(p.PaymentID)}`}>
                                        <View style={styles.flex}>
                                            <Text style={[styles.itemTitle, v.undone && styles.struck]}>{v.title}</Text>
                                            <Text style={styles.itemLine}>{v.line}</Text>
                                        </View>
                                        <Text style={[styles.itemAmount, v.undone && styles.struck]}>{v.amount}</Text>
                                    </View>
                                );
                            })}
                        </View>
                        {/* each cash payment's confirmation, a row (it was a 32 pt link inside the payment) */}
                        {payments.map((p) => {
                            const v = paymentView(p, confirmationNumber(p), t, fmt);
                            return v.pdf ? (
                                <Row key={`pdf-${String(p.PaymentID)}`} title={t('fees.payments.pdf')} line={sharing === p.PaymentID ? t('slip.sharing') : v.line} external
                                    disabled={sharing === p.PaymentID} onPress={() => { void confirmation(p.PaymentID, confirmationNumber(p)); }}
                                    testID={`fees-payment-pdf-${String(p.PaymentID)}`} />
                            ) : null;
                        })}
                    </Page>
                );
            }
            case 'card':
                return (
                    <Page header={header(t('fees.cardTitle'), back)} testID="fees-card">
                        {one.ledger.length === 0 ? <Text style={styles.line}>{t('fees.klub.noLines')}</Text> : (
                            <View style={styles.card}>
                                {one.ledger.map((l, i) => {
                                    const v = ledgerLineView(l, t, fmt);
                                    return (
                                        <View key={`${l.EntryKind}-${String(l.RefID)}`} style={[styles.item, i > 0 && styles.divider]} accessible
                                            accessibilityLabel={`${chargeTitle(t, l)}, ${v.line}, ${v.amount}, ${v.balance}`}>
                                            <View style={styles.flex}>
                                                <Text style={[styles.itemTitle, v.struck && styles.struck]}>{chargeTitle(t, l)}</Text>
                                                <Text style={styles.itemLine}>{v.line}</Text>
                                            </View>
                                            <View style={styles.right}>
                                                <Text style={styles.itemAmount}>{v.amount}</Text>
                                                <Text style={styles.itemLine}>{v.balance}</Text>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </Page>
                );
            case 'instalments':
                // Plaćanje na rate: my requests, then what I may ask for (each a row to its question)
                return (
                    <Page header={header(t('instalments.title'), back)} testID="fees-instalments">
                        <PageAnswer value={String(askable.length)} line={t('instalments.answerLine')} />
                        {requests.length > 0 ? <Text style={styles.heading} accessibilityRole="header">{t('instalments.mine')}</Text> : null}
                        {requests.map((r) => {
                            const c = one.charges.find((x) => x.ChargeID === r.ChargeID) ?? null;
                            const v = requestRow(r, c ? chargeTitle(t, c) : null, t, fmt);
                            return (
                                <Row key={r.RequestID} title={v.title} line={v.line} wrap value={v.value} valueTone={v.tone}
                                    onPress={() => push({ kind: 'request', requestID: r.RequestID })} testID={`fees-instalment-request-${String(r.RequestID)}`} />
                            );
                        })}
                        {askable.length > 0 ? <Text style={styles.heading} accessibilityRole="header">{t('instalments.askTitle')}</Text> : null}
                        {askable.map((c) => {
                            const r = chargeRow(c, chargeTitle(t, c), t, fmt);
                            return (
                                <Row key={c.ChargeID} title={r.title} line={r.line} wrap value={r.value} valueLine={r.valueLine} valueWrap
                                    onPress={() => startAsk(c.ChargeID)} testID={`fees-instalment-ask-${String(c.ChargeID)}`} />
                            );
                        })}
                        <WhatIsRow name="instalments.title" texts={INSTALMENTS_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="fees-instalments-what-is" />
                    </Page>
                );
            case 'askParts': {
                const c = one.charges.find((x) => x.ChargeID === s.chargeID);
                if (!c) return null;
                return (
                    <Page header={header(t('instalments.title'), back)} testID="fees-instalment-parts"
                        bottom={<BottomButton label={t('instalments.next')} onPress={() => push({ kind: 'askNote', chargeID: c.ChargeID })} testID="fees-instalment-parts-next" />}>
                        <Text style={styles.question} accessibilityRole="header">{t('instalments.partsQuestion')}</Text>
                        <Text style={styles.line}>{`${chargeTitle(t, c)} · ${fmt.money(leftCents(c))}`}</Text>
                        <Stepper value={parts} onChange={(v) => setParts(typeof v === 'number' ? v : PARTS_DEFAULT)} min={PARTS_RANGE.min} max={PARTS_RANGE.max}
                            format={(n) => partsWord(n, t)} label={t('instalments.partsQuestion')} testID="fees-instalment-parts-stepper" />
                        <Text style={styles.line} testID="fees-instalment-part-hint">{partHint(c, parts, t, fmt)}</Text>
                    </Page>
                );
            }
            case 'askNote': {
                const c = one.charges.find((x) => x.ChargeID === s.chargeID);
                if (!c) return null;
                return (
                    <Page header={header(t('instalments.title'), back)} testID="fees-instalment-note"
                        bottom={<BottomButton label={t('instalments.send')} busy={asking} onPress={() => { void ask(c.ChargeID); }} testID="fees-instalment-send" />}>
                        <Text style={styles.question} accessibilityRole="header">{t('instalments.noteQuestion')}</Text>
                        <Text style={styles.line}>{`${chargeTitle(t, c)} · ${partsWord(parts, t)}`}</Text>
                        <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton * 2 }]} value={note} onChangeText={setNote} maxLength={NOTE_MAX}
                            multiline placeholder={t('instalments.notePlaceholder')} placeholderTextColor={colors.textSecondary}
                            accessibilityLabel={t('instalments.noteQuestion')} testID="fees-instalment-note-input" />
                        {askError ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} testID="fees-instalment-error">{askError}</Text> : null}
                    </Page>
                );
            }
            case 'request': {
                const r = requests.find((x) => x.RequestID === s.requestID);
                if (!r) return null;
                const c = one.charges.find((x) => x.ChargeID === r.ChargeID) ?? null;
                const a = requestAnswer(r, t);
                return (
                    <Page header={header(t('instalments.title'), back)} testID={`fees-instalment-page-${String(r.RequestID)}`}>
                        <PageAnswer tone={{ kind: a.kind, word: a.word }} line={a.line} testID="fees-instalment-answer" />
                        <Text style={styles.line}>{`${c ? chargeTitle(t, c) : t('instalments.charge')} · ${partsWord(r.Parts, t)}`}</Text>
                        {r.Note ? <Text style={styles.line}>{t('instalments.yourNote', { note: r.Note })}</Text> : null}
                        {r.Status === 'open' ? (
                            <Row title={t('instalments.withdraw')} danger onPress={() => { setAskError(null); push({ kind: 'withdraw', requestID: r.RequestID }); }}
                                testID="fees-instalment-withdraw" />
                        ) : null}
                    </Page>
                );
            }
            case 'withdraw':
                return (
                    <Ask header={{ title: t('instalments.title'), back: { label: t('common.back'), onPress: back } }}
                        question={t('instalments.withdrawQuestion')} body={t('instalments.withdrawBody')} error={askError}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back },
                            { label: t('instalments.withdrawYes'), look: 'danger', busy: asking, onPress: () => { void withdraw(s.requestID); } },
                        ]}
                        testID="fees-instalment-withdraw-ask" />
                );
        }
    };

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderStep(steps[i])}</View>} onBack={back}>
            {i + 1 < steps.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="fees-member-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {steps.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
