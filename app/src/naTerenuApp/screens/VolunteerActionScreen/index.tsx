import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useApiClient } from '@library/providers';
import {
    useVolunteersService, volunteerContractPdfPath, type VolunteerActionMine, type VolunteerActionPerson, type VolunteerLedHours, type VolunteerLedRow,
} from '@library/services/volunteersService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { DateStep } from '../../components/DateStep';
import { Facts } from '../../components/Facts';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { TimeStep } from '../../components/TimeStep';
import { VolunteerConsent } from '../../components/VolunteerConsent';
import { WhatIsRow } from '../../components/WhatIsRow';
import configEnv from '../../environment/configEnv';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import { shareSlipFile } from '../../utils/slipFiles';
import { toneColors } from '../../utils/tone';
import {
    ACTION_WHAT_IS, EMPTY_DRAFT, actionFacts, actionWhen, contractLine, contractReasons, dayText, fullName, hoursProblem, hoursText, lastHoursDay, ledHoursRow,
    ledRow, personView, signAskBody, signSteps, signUpBody, spanMinutes, spotsWords, zagrebToday, type Lang, type SignDraft, type SignStep,
} from '../../utils/volunteerView';
import type { WhatIsParams } from '../../utils/whatIsView';

interface VolunteerActionScreenProps {
    actionID: number;
    onClose: () => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/**
 * The page's inner levels: Za koga? (several of mine), the sign-up's questions one per page (`sign:<i>`), Odustati?, a minor's
 * consent; the leader's: one volunteer, Odbiti?, the hours' Koji dan? · Od? · Do? · Spremiti?, Obrisati unos?
 */
type Level = 'who' | `sign:${number}` | 'withdraw' | 'consent' | 'volunteer' | 'decline' | 'hDay' | 'hFrom' | 'hTo' | 'hAsk' | 'hDelete';

/**
 * VOLONTERSKA AKCIJA (/volontiranje/<id>; PLAN §4.28; task 83): one action of my club --
 *   * what, when, where, how many people, what is expected, the leader, and WHEN THE CLUB WRITES A CONTRACT (Zakon o volonterstvu
 *     čl. 26(3): long-term, with children, abroad, higher risk; a foreign citizen; on request);
 *   * each person I may sign up (me, my own record, a child of mine) with their state, or why not in the age rule's words (čl. 12, 13:
 *     15-17 only with the written consent, under 15 only an educational action inside 06-23, nobody under 18 on a higher-risk one);
 *     **Prijavi se** asks a question per page (the birth date and the sex only when the club does not know them, the citizenship the
 *     first time, whether a written contract is wanted) and ends on "Prijaviti …?"; an open sign-up's **Odustani** asks first;
 *     **Privola** for a minor of mine opens the consent's text; an accepted sign-up with a contract to sign: its PDF;
 *   * THE LEADER's part: the volunteers on it, a waiting one's **Prihvati · Odbij** (the API checks the age again and, with children,
 *     the criminal-record check: 118307), an accepted one's **Upiši sate** (Koji dan? Od? Do?: the volunteer confirms them) and the
 *     hours entered with Ispravi / Obriši while they wait.
 * Nothing here decides: VolunteerActionMine, VolunteerSignUp, VolunteerWithdraw, ClubVolunteerDecide, VolunteerHoursSave and
 * VolunteerHoursDelete do; a refusal shows the API's code in words. Its rules: utils/volunteerView.ts.
 */
export default function VolunteerActionScreen({ actionID, onClose, onOpenWhatIs, onOpenHelp }: VolunteerActionScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const svc = useVolunteersService();
    const api = useApiClient();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const lang: Lang = dateLocale().startsWith('en') ? 'en' : 'hr';
    const today = zagrebToday();

    const [data, setData] = useState<VolunteerActionMine | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [levels, setLevels] = useState<Level[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState<string | null>(null);
    const [person, setPerson] = useState<VolunteerActionPerson | null>(null);
    const [draft, setDraft] = useState<SignDraft>(EMPTY_DRAFT);
    const [led, setLed] = useState<VolunteerLedRow | null>(null);
    const [editing, setEditing] = useState<VolunteerLedHours | null>(null);
    const [hDay, setHDay] = useState<string>(today);
    const [hFrom, setHFrom] = useState('09:00');
    const [hTo, setHTo] = useState('12:00');
    const [opening, setOpening] = useState(0);

    const load = useCallback(async () => {
        const r = await svc.action(actionID);
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('volunteer.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [actionID]);
    useEffect(() => { void load(); }, [load, bump]);

    const push = (l: Level) => { setError(null); setLevels((x) => [...x, l]); };
    const back = () => { setError(null); setLevels((x) => x.slice(0, -1)); };
    const run = async (call: () => Promise<{ success: boolean; error?: string | null }>, done: string, keep: Level[] = []) => {
        if (busy) return;
        setBusy(true); setError(null);
        const r = await call();
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('volunteer.failed')); return; }
        setLevels(keep); setSent(done);
        void load();
    };
    const openContract = async (signupID: number) => {
        if (opening) return;
        setOpening(signupID); setError(null);
        try {
            const done = await shareSlipFile(configEnv().api.baseUrl + volunteerContractPdfPath(signupID), `ugovor-o-volontiranju-${signupID}.pdf`, 'application/pdf',
                api.authHeaders(), t('volunteer.contractTitle'));
            if (done === 'unavailable') setError(t('volunteer.fileUnavailable'));
        } catch {
            setError(t('volunteer.fileFailed'));
        } finally {
            setOpening(0);
        }
    };

    const a = data?.action ?? null;
    const people = data?.people ?? [];
    const views = a ? people.map((p) => ({ p, v: personView(p, a, t) })) : [];
    const canSign = views.filter((x) => x.v.action === 'signUp').map((x) => x.p);
    const leader = Number(a?.Leader ?? 0) === 1;
    const volunteers = data?.volunteers ?? [];
    const steps: SignStep[] = person && a ? signSteps(person, a) : [];
    const nameOf = (p: VolunteerActionPerson) => (p.Level === 'own' ? t('volunteer.me') : fullName(p));
    const header = (onBack: () => void) => <ScreenHeader title={t('volunteer.actionTitle')} back={{ label: t('common.back'), onPress: onBack }} />;
    const heading = (s: string) => <Text style={styles.heading} accessibilityRole="header">{s}</Text>;
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;
    const note = (s: string | null, tone: 'good' | 'bad', testID: string) => (s ? (
        <Text style={[styles.note, { color: toneColors(colors, tone).text }]} accessibilityLiveRegion="polite" testID={testID}>{s}</Text>
    ) : null);

    const startSign = (p: VolunteerActionPerson) => { setPerson(p); setDraft(EMPTY_DRAFT); setSent(null); push('sign:0'); };
    const tapPerson = (p: VolunteerActionPerson, action: string | null) => {
        setSent(null);
        if (action === 'signUp') startSign(p);
        else if (action === 'withdraw') { setPerson(p); push('withdraw'); } else if (action === 'consent') { setPerson(p); push('consent'); }
    };
    const startHours = (v: VolunteerLedRow, h: VolunteerLedHours | null) => {
        setLed(v); setEditing(h);
        setHDay(h?.Day ?? lastHoursDay(a?.EndsOn ?? today, today));
        setHFrom(h?.FromTime?.slice(0, 5) ?? a?.StartTime?.slice(0, 5) ?? '09:00');
        setHTo(h?.ToTime?.slice(0, 5) ?? a?.EndTime?.slice(0, 5) ?? '12:00');
        push('hDay');
    };
    const ledHours = (v: VolunteerLedRow | null) => (v ? (data?.hours ?? []).filter((h) => h.SignupID === v.SignupID) : []);

    const bottom = a && canSign.length > 0
        ? <BottomButton label={t('volunteer.signUp')} onPress={() => { if (canSign.length === 1) startSign(canSign[0]); else { setSent(null); push('who'); } }} testID="volunteer-action-sign-up" />
        : null;
    const spots = a ? spotsWords(a, t) : null;
    const mainLevel = (
        <View style={styles.container}>
            <Page header={header(onClose)} refreshing={false} onRefresh={() => void load()} bottom={bottom} testID="volunteer-action-page">
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="volunteer-action-error" /> : null}
                {a ? (
                    <>
                        <PageAnswer value={a.Title} line={[actionWhen(a, lang), spots?.word ?? ''].filter(Boolean).join(' · ')} testID="volunteer-action-answer" />
                        {a.Status === 'cancelled' && a.CancelReason ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} testID="volunteer-action-cancelled">{a.CancelReason}</Text> : null}
                        {note(sent, 'good', 'volunteer-action-sent')}
                        {levels.length === 0 ? note(error, 'bad', 'volunteer-action-list-error') : null}
                        <Facts items={actionFacts(a, t, lang)} testID="volunteer-action-facts" />
                        {contractLine(contractReasons(a, { foreign: false, asked: false }), t) ? (
                            <Text style={styles.line} testID="volunteer-action-contract">{contractLine(contractReasons(a, { foreign: false, asked: false }), t)}</Text>
                        ) : null}
                        {views.length ? heading(t('volunteer.peopleHeading')) : null}
                        {views.map(({ p, v }) => (
                            <React.Fragment key={`p-${p.MemberID}-${p.VolunteerID}`}>
                                {v.action ? (
                                    <Row title={v.title} line={v.line} value={v.value} valueTone={v.tone} wrap
                                        onPress={() => tapPerson(p, v.action)} testID={`volunteer-person-${p.MemberID}`} />
                                ) : (
                                    <Facts items={[[v.title, [v.value, v.line].filter(Boolean).join('. '), v.tone, `volunteer-person-${p.MemberID}`]]} />
                                )}
                                {v.contract && p.SignupID ? (
                                    <Row title={t('volunteer.contractRow', { name: v.title })} line={opening === p.SignupID ? t('volunteer.fileOpening') : (p.ContractSigned ? t('volunteer.contractSignedOn', { day: dayText(p.ContractSigned, lang) }) : t('volunteer.contractToSign'))}
                                        external wrap onPress={() => { void openContract(p.SignupID); }} testID={`volunteer-contract-${p.SignupID}`} />
                                ) : null}
                            </React.Fragment>
                        ))}
                        {leader ? (
                            <>
                                {heading(t('volunteer.ledHeading'))}
                                {volunteers.length === 0 ? <Text style={styles.line} testID="volunteer-led-none">{t('volunteer.ledNone')}</Text> : null}
                                {volunteers.map((v) => {
                                    const r = ledRow(v, t);
                                    return <Row key={`v-${v.SignupID}`} title={r.title} line={r.line} value={r.value} valueTone={r.tone} wrap
                                        onPress={() => { setLed(v); setSent(null); push('volunteer'); }} testID={`volunteer-led-${v.SignupID}`} />;
                                })}
                            </>
                        ) : null}
                        <WhatIsRow name="volunteer.actionTitle" texts={ACTION_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="volunteer-action-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    const askHeader = { title: t('volunteer.actionTitle'), back: { label: t('common.back'), onPress: back } };
    const nextSign = (i: number) => push(`sign:${i + 1}`);
    const signPage = (i: number): React.ReactNode => {
        const step = steps[i];
        if (!person || !a || !step) return null;
        const name = nameOf(person);
        if (step === 'birth') {
            return (
                <Page header={header(back)} testID="volunteer-sign-birth"
                    bottom={<BottomButton label={t('blocks.next')} disabled={!draft.birth} reason={draft.birth ? null : t('volunteer.birthReason')} onPress={() => nextSign(i)} testID="volunteer-sign-birth-next" />}>
                    {question(t('volunteer.birthQuestion'))}
                    <Text style={styles.line}>{t('volunteer.birthLine')}</Text>
                    <DateStep value={draft.birth} onChange={(v) => setDraft((d) => ({ ...d, birth: v }))} max={today} min="1900-01-01" today={today} testID="volunteer-sign-birth-date" />
                </Page>
            );
        }
        if (step === 'sex') {
            const pick = (sex: '' | 'm' | 'f') => { setDraft((d) => ({ ...d, sex })); nextSign(i); };
            return (
                <Page header={header(back)} testID="volunteer-sign-sex">
                    {question(t('volunteer.sexQuestion'))}
                    <Text style={styles.line}>{t('volunteer.sexLine')}</Text>
                    <Choice label={t('volunteer.sexF')} chosen={draft.sex === 'f'} onPress={() => pick('f')} testID="volunteer-sign-sex-f" />
                    <Choice label={t('volunteer.sexM')} chosen={draft.sex === 'm'} onPress={() => pick('m')} testID="volunteer-sign-sex-m" />
                    <Choice label={t('volunteer.sexNone')} chosen={draft.sex === ''} onPress={() => pick('')} testID="volunteer-sign-sex-none" />
                </Page>
            );
        }
        if (step === 'foreign') {
            const pick = (foreign: 0 | 1) => { setDraft((d) => ({ ...d, foreign })); nextSign(i); };
            return (
                <Page header={header(back)} testID="volunteer-sign-foreign">
                    {question(t(person.Level === 'own' ? 'volunteer.foreignQuestionOwn' : 'volunteer.foreignQuestion', { name }))}
                    <Text style={styles.line}>{t('volunteer.foreignLine')}</Text>
                    <Choice label={t('volunteer.croatian')} chosen={draft.foreign === 0} onPress={() => pick(0)} testID="volunteer-sign-foreign-no" />
                    <Choice label={t('volunteer.foreign')} chosen={draft.foreign === 1} onPress={() => pick(1)} testID="volunteer-sign-foreign-yes" />
                </Page>
            );
        }
        if (step === 'contract') {
            const pick = (wants: 0 | 1) => { setDraft((d) => ({ ...d, wants })); nextSign(i); };
            return (
                <Page header={header(back)} testID="volunteer-sign-contract">
                    {question(t('volunteer.contractQuestion'))}
                    <Text style={styles.line}>{t('volunteer.contractQuestionLine')}</Text>
                    <Choice label={t('volunteer.contractNo')} chosen={draft.wants === 0} onPress={() => pick(0)} testID="volunteer-sign-contract-no" />
                    <Choice label={t('volunteer.contractYes')} chosen={draft.wants === 1} onPress={() => pick(1)} testID="volunteer-sign-contract-yes" />
                </Page>
            );
        }
        return (
            <Ask header={askHeader} question={t('volunteer.signAsk', { name })} body={signAskBody(name, a, draft, t, lang)}
                actions={[
                    { label: t('common.cancel'), look: 'secondary', onPress: () => setLevels([]), testID: 'volunteer-sign-no' },
                    { label: t('volunteer.signSend'), busy, onPress: () => { void run(() => svc.signUp(a.ActionID, signUpBody(person, draft)), t('volunteer.signedLine', { name })); }, testID: 'volunteer-sign-ok' },
                ]}
                error={error} testID="volunteer-sign-ask" />
        );
    };

    const hoursWhy = (): string | null => {
        if (!a || !led) return null;
        const code = hoursProblem({ day: hDay, from: hFrom, to: hTo, startsOn: a.StartsOn, endsOn: a.EndsOn, today, under15: Number(led.Under15) === 1 });
        return code ? t(`volunteer.hoursWhy.${code}`) : null;
    };
    const saveHours = () => {
        if (!led) return;
        const input = { Day: hDay, FromTime: hFrom, ToTime: hTo };
        void run(() => (editing ? svc.hoursUpdate(editing.HoursID, input) : svc.hoursAdd(led.SignupID, input)), t('volunteer.hoursSavedLine', { name: fullName(led) }), ['volunteer']);
    };

    const renderLevel = (l: Level): React.ReactNode => {
        if (l.startsWith('sign:')) return signPage(Number(l.slice(5)));
        switch (l) {
            case 'who':
                return (
                    <Page header={header(back)} testID="volunteer-who-page">
                        {question(t('volunteer.whoQuestion'))}
                        {canSign.map((p) => (
                            <Choice key={`w-${p.MemberID}`} label={nameOf(p)} onPress={() => startSign(p)} testID={`volunteer-who-${p.MemberID}`} />
                        ))}
                    </Page>
                );
            case 'withdraw':
                return (
                    <Ask header={askHeader} question={t('volunteer.withdrawAsk', { name: person ? nameOf(person) : '' })} body={t('volunteer.withdrawBody')}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'volunteer-withdraw-no' },
                            { label: t('volunteer.withdraw'), look: 'danger', busy, onPress: () => { if (person?.SignupID) void run(() => svc.withdraw(person.SignupID), t('volunteer.withdrawnLine')); }, testID: 'volunteer-withdraw-ok' },
                        ]}
                        error={error} testID="volunteer-withdraw" />
                );
            case 'consent':
                return person ? (
                    <VolunteerConsent memberID={person.MemberID} lang={lang} mine={null} onBack={back}
                        onDone={() => { setLevels([]); setSent(t('volunteer.consentSaved')); void load(); }} />
                ) : null;
            case 'volunteer': {
                if (!led) return null;
                const cur = volunteers.find((v) => v.SignupID === led.SignupID) ?? led;
                const r = ledRow(cur, t);
                const hours = ledHours(cur);
                const vBottom = cur.Status === 'signed'
                    ? <BottomButton label={t('volunteer.accept')} busy={busy} onPress={() => { void run(() => svc.decide(cur.SignupID, 'accept'), t('volunteer.acceptedLine', { name: fullName(cur) }), ['volunteer']); }} testID="volunteer-led-accept"
                        beside={{ label: t('volunteer.decline'), look: 'secondary', onPress: () => push('decline'), testID: 'volunteer-led-decline' }} />
                    : cur.Status === 'accepted'
                        ? <BottomButton label={t('volunteer.enterHours')} onPress={() => startHours(cur, null)} testID="volunteer-led-hours" />
                        : null;
                return (
                    <Page header={header(back)} bottom={vBottom} testID="volunteer-led-page">
                        <PageAnswer value={r.title} line={[r.value, r.line].filter(Boolean).join(' · ')} testID="volunteer-led-answer" />
                        {note(sent, 'good', 'volunteer-led-sent')}
                        {note(error, 'bad', 'volunteer-led-error')}
                        {Number(cur.Under15) === 1 ? <Text style={styles.line}>{t('volunteer.under15Line')}</Text> : null}
                        {hours.length ? heading(t('volunteer.hoursHeading')) : null}
                        {hours.map((h) => {
                            const hr = ledHoursRow(h, t, lang);
                            return h.Status === 'confirmed' ? (
                                <Facts key={`lh-${h.HoursID}`} items={[[hr.title, hr.value, hr.tone, `volunteer-led-hours-${h.HoursID}`]]} />
                            ) : (
                                <Row key={`lh-${h.HoursID}`} title={hr.title} line={hr.line} value={hr.value} valueTone={hr.tone} wrap
                                    onPress={() => startHours(cur, h)} testID={`volunteer-led-hours-${h.HoursID}`} />
                            );
                        })}
                        {Number(cur.Minutes) ? <Text style={styles.line}>{t('volunteer.ledTotal', { hours: hoursText(cur.Minutes) })}</Text> : null}
                    </Page>
                );
            }
            case 'decline':
                return led ? (
                    <Ask header={askHeader} question={t('volunteer.declineAsk', { name: fullName(led) })} body={t('volunteer.declineBody')}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'volunteer-decline-no' },
                            { label: t('volunteer.decline'), look: 'danger', busy, onPress: () => { void run(() => svc.decide(led.SignupID, 'decline'), t('volunteer.declinedLine', { name: fullName(led) })); }, testID: 'volunteer-decline-ok' },
                        ]}
                        error={error} testID="volunteer-decline" />
                ) : null;
            case 'hDay':
                return a ? (
                    <Page header={header(back)} testID="volunteer-hours-day"
                        bottom={<BottomButton label={t('blocks.next')} onPress={() => push('hFrom')} testID="volunteer-hours-day-next"
                            beside={editing ? { label: t('volunteer.hoursDelete'), look: 'danger', onPress: () => push('hDelete'), testID: 'volunteer-hours-delete' } : undefined} />}>
                        {question(t('volunteer.hoursDayQuestion', { name: led ? fullName(led) : '' }))}
                        <DateStep value={hDay} onChange={(v) => { if (v) setHDay(v); }} byDay min={a.StartsOn} max={lastHoursDay(a.EndsOn, today)} today={today} testID="volunteer-hours-day-step" />
                    </Page>
                ) : null;
            case 'hFrom':
                return (
                    <Page header={header(back)} testID="volunteer-hours-from"
                        bottom={<BottomButton label={t('blocks.next')} onPress={() => push('hTo')} testID="volunteer-hours-from-next" />}>
                        {question(t('volunteer.hoursFromQuestion'))}
                        <TimeStep value={hFrom} onChange={setHFrom} minuteStep={15} label={t('volunteer.hoursFrom')} testID="volunteer-hours-from-step" />
                    </Page>
                );
            case 'hTo': {
                const why = hoursWhy();
                return (
                    <Page header={header(back)} testID="volunteer-hours-to"
                        bottom={<BottomButton label={t('blocks.next')} disabled={!!why} reason={why} onPress={() => push('hAsk')} testID="volunteer-hours-to-next" />}>
                        {question(t('volunteer.hoursToQuestion'))}
                        <TimeStep value={hTo} onChange={setHTo} minuteStep={15} label={t('volunteer.hoursTo')} testID="volunteer-hours-to-step" />
                        <Text style={styles.line} testID="volunteer-hours-span">{hoursText(spanMinutes(hFrom, hTo))}</Text>
                    </Page>
                );
            }
            case 'hAsk':
                return led ? (
                    <Ask header={askHeader} question={t(editing ? 'volunteer.hoursAskEdit' : 'volunteer.hoursAsk', { name: fullName(led) })}
                        body={t('volunteer.hoursAskBody', { day: dayText(hDay, lang), from: hFrom, to: hTo, hours: hoursText(spanMinutes(hFrom, hTo)) })}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: () => setLevels(['volunteer']), testID: 'volunteer-hours-no' },
                            { label: t('volunteer.hoursSave'), busy, disabled: !!hoursWhy(), onPress: saveHours, testID: 'volunteer-hours-ok' },
                        ]}
                        error={error} testID="volunteer-hours-ask" />
                ) : null;
            case 'hDelete':
                return editing ? (
                    <Ask header={askHeader} question={t('volunteer.hoursDeleteAsk')} body={t('volunteer.hoursDeleteBody', { day: dayText(editing.Day, lang), hours: hoursText(editing.Minutes) })}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'volunteer-hours-delete-no' },
                            { label: t('volunteer.hoursDelete'), look: 'danger', busy, onPress: () => { void run(() => svc.hoursDelete(editing.HoursID), t('volunteer.hoursDeletedLine'), ['volunteer']); }, testID: 'volunteer-hours-delete-ok' },
                        ]}
                        error={error} testID="volunteer-hours-delete-ask" />
                ) : null;
        }
        return null;
    };

    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="volunteer-action-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 83: on the one-hand blocks; the fonts at Srednja (useThemedStyles scales them), every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
});
