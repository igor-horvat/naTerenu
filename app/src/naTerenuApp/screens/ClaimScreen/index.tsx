import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
    CLAIM_RELATIONS, formatClaimCode, isClaimCode, useMembersService, type ClaimCheck, type ClaimRelation,
} from '@library/services/membersService';

import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { CodeScanner, scannerAvailable } from '../../components/CodeScanner';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper, useSwipeBackLive } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import type { HelpArticleID } from '../../assets/helpContent';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useClaimDraftStore } from '../../stores/useClaimDraftStore';
import { useConsentsStore } from '../../stores/useConsentsStore';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { usePersons } from '../../hooks/usePersons';
import { useMemberships } from '../../hooks/useMemberships';
import { RELATION_KEY } from '../../utils/labels';
import { formatBirthDate } from '../../utils/birthDate';
import { fullName } from '../../utils/members';
import { bareClaimCode, claimCodeFrom } from '../../utils/claimCode';
import {
    CLAIM_WHAT_IS, canGuardianOf, canSelfOf, claimAsk, claimCall, claimReason, claimSteps, isMineOf, mayGoOn, memberNoteKey, nextClaimStep,
    presetAs, showClaimed, type ClaimAs, type ClaimStep,
} from '../../utils/claimView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

interface ClaimScreenProps {
    /** The code from the address /p/<code> (the letter's QR, a typed link); '' = opened from a button. */
    code: string;
    onClose: () => void;
    /** The claimed member's Privole. */
    onOpenConsents: (memberID: number) => void;
    onOpenMembership: (memberID: number) => void;
    onOpenClubs: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/**
 * Claiming a member with the personal code from the club's letter, /p/<code> (task 10; PLAN §3.2). The address, the universal
 * link and the sign-in on the way are task 06's: signed out, sign-in opens first and comes back here with the code.
 *
 * **Task 60 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Moji klubovi, Kod za povezivanje, Prijava kluba, the
 * invitations", §6 24, Appendix A.25 items 238–242; its rules utils/claimView.ts): ONE QUESTION PER SCREEN, each step an inner level
 * over the code (nested, so Back walks one):
 *   the code      typed (XXXXX-XXXXX, as printed) or -- on a phone -- **Skenirajte QR kod** (components/CodeScanner; on the web the
 *                 phone's own camera opens the link); **Provjerite kod** at the bottom; the address' code checked at once
 *   member        POST /members/claim/check: "Član iz pisma" -- the club, the member's full name and date of birth, TO CHECK.
 *                 `Claimed`: other adults are tied already, I become one more parent; `Mine`: I am tied already -> "Moji klubovi"
 *   who           "Tko ste ovom članu?": Ovo je moje dijete (`CanGuardian`) · To sam ja (`CanSelf`: an adult member, a child's own
 *                 account from 16); SKIPPED when only one is possible (it was preselected)
 *   relation      a guardian's "Ja sam:" mama · tata · skrbnik
 *   same          with `matches` -- children I already have with that name and birth date -- "is it the same child?": yes ties
 *                 the record to that person, no makes a new one
 *   the question  ON THE PAGE before the permanent tie: "Povezati se s članom Luka Horvat (NK Primjer)?", "Kod vrijedi jednom;
 *                 vezu može ukinuti tajnik kluba.", **Odustani · Poveži se** ("Potvrdite" tied at once, for good) -> POST
 *                 /members/claim (the old call), my people and my memberships read again, and the done page as before
 * A wrong, used or expired code (117548), too many wrong ones (429, 117550) and a club that is not active yet (117009) come back
 * as the API's sentences. The typed code and the finished claim live in stores/useClaimDraftStore, not here: the screen is drawn
 * again when sign-in or the membership covers and uncovers it, and a claimed code is dead.
 */
export default function ClaimScreen({ code: addressCode, onClose, onOpenConsents, onOpenMembership, onOpenClubs, onOpenWhatIs, onOpenHelp }: ClaimScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const api = useMembersService();
    const { loadPersons } = usePersons();
    const { loadMemberships } = useMemberships();
    const code = useClaimDraftStore((s) => s.code);
    const done = useClaimDraftStore((s) => s.done);
    const isOffline = useOfflineModeStore((s) => s.isOffline);
    // Task 11, "first run after the claim" (PLAN §3.2 step 6): the consents nobody answered yet for the member just claimed.
    const missingForDone = useConsentsStore((s) => (done ? s.missing.find((m) => m.MemberID === Number(done.MemberID)) ?? null : null));

    const [check, setCheck] = useState<ClaimCheck | null>(null);
    /** The code `check` belongs to (bare): typing another one drops the answer. */
    const [checkedCode, setCheckedCode] = useState('');
    const [as, setAs] = useState<ClaimAs | null>(null);
    const [relation, setRelation] = useState<ClaimRelation | null>(null);
    /** "The same child?": a PersonID = that child of mine, 0 = no (a new person), null = not answered. */
    const [samePerson, setSamePerson] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [levels, setLevels] = useState<ClaimStep[]>([]);
    const [scanning, setScanning] = useState(false);
    // The scanner is a full-screen Modal with the camera on. A screen pushed over this one (a tapped push,
    // an app link) leaves this one mounted under it (task 40, weAndMe's 41): the scanner closes, so neither
    // the camera nor the Modal stays over what is now on top.
    const live = useSwipeBackLive();
    useEffect(() => { if (!live) setScanning(false); }, [live]);

    const runCheck = useCallback(async (text: string) => {
        const printed = claimCodeFrom(text);
        if (!printed) { setError(t('claim.errShape')); return; }
        useClaimDraftStore.getState().setCode(printed);
        setBusy(true);
        setError(null);
        setCheck(null);
        const res = await api.claimCheck(printed);
        setBusy(false);
        if (!res.success || !res.data?.claim) { setError(res.error ?? t('claim.checkFailed')); return; }
        setCheck(res.data);
        setCheckedCode(bareClaimCode(printed));
        // One way only: it is chosen already, and "Tko ste?" is skipped.
        setAs(presetAs(res.data.claim));
        setRelation(null);
        setSamePerson(null);
        // The member from the letter, to check: the first step over the code.
        setLevels(['member']);
        // api is a fresh object every render; the calls never change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [t]);

    // The code in the address (the letter's QR, a typed link): shown as printed and checked at
    // once -- unless this very code was claimed a moment ago (back from the membership).
    const startedFor = useRef<string | null>(null);
    useEffect(() => {
        // Once per address (a second link opened over this screen reuses it with a new code).
        if (startedFor.current === addressCode) return;
        startedFor.current = addressCode;
        const fromAddress = claimCodeFrom(addressCode);
        if (!fromAddress) return;
        const kept = useClaimDraftStore.getState();
        if (kept.done && kept.done.Code === bareClaimCode(fromAddress)) return;
        if (kept.done) kept.setDone(null);
        void runCheck(fromAddress);
    }, [addressCode, runCheck]);

    const onType = (text: string) => {
        const printed = formatClaimCode(text);
        useClaimDraftStore.getState().setCode(printed);
        setError(null);
        if (check && bareClaimCode(printed) !== checkedCode) setCheck(null);
    };

    const back = () => {
        if (busy && levels.length > 0) return;
        setError(null);
        if (levels.length === 0) { onClose(); return; }
        setLevels((x) => x.slice(0, -1));
    };
    /** The next step after `from`, with what I answered there. */
    const goOn = (from: ClaimStep, asNow: ClaimAs | null) => {
        if (!check) return;
        const next = nextClaimStep(claimSteps(check.claim, check.matches ?? [], asNow), from);
        setError(null);
        if (next) setLevels((x) => [...x, next]);
    };

    const confirm = async () => {
        if (!check) return;
        const matches = check.matches ?? [];
        const reason = claimReason(as, relation, samePerson, matches);
        if (reason || !as) { setError(t(reason ?? 'app:claim.errAs')); return; }
        setBusy(true);
        setError(null);
        const res = await api.claim(...claimCall(code, as, relation, samePerson));
        if (!res.success || !res.data) {
            setBusy(false);
            setError(res.error ?? t('claim.failed'));
            return;
        }
        await Promise.all([loadPersons(), loadMemberships()]);
        setBusy(false);
        useClaimDraftStore.getState().setDone({
            ...res.data, Code: bareClaimCode(code), MemberName: fullName(check.claim), Self: as === 'self',
        });
        setCheck(null);
        setLevels([]);
    };

    const another = () => {
        useClaimDraftStore.getState().clear();
        setCheck(null); setError(null); setAs(null); setRelation(null); setSamePerson(null); setLevels([]);
    };

    const c = check?.claim ?? null;
    const matches = check?.matches ?? [];
    const off = busy || isOffline;
    const offReason = isOffline ? t('profile.offlineHint') : null;
    const header = (onBack: () => void) => <ScreenHeader title={t('claim.title')} back={{ label: t('common.back'), onPress: onBack }} />;
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;
    const errorLine = (show: boolean) => (show && error ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="claim-error">{error}</Text>
    ) : null);
    /** "Dalje" under a step whose answer is a Choice (a tap goes on by itself; this is for coming back to it). */
    const nextButton = (from: ClaimStep, ready: boolean, reasonKey: string) => (
        <BottomButton label={t('blocks.next')} disabled={!ready} reason={ready ? null : t(reasonKey)} onPress={() => goOn(from, as)} testID={`claim-next-${from}`} />
    );

    // ── the code (or, after a claim, the done page) ───────────────────────────────────────────────────────────────────────
    const codeLevel = done ? (
        <View style={styles.container} testID="claim-done">
            <Page
                header={header(onClose)}
                bottom={missingForDone
                    ? <BottomButton label={t('claim.openConsents')} onPress={() => onOpenConsents(Number(done.MemberID))} testID="claim-open-consents" />
                    : <BottomButton label={t('claim.openMembership')} onPress={() => onOpenMembership(Number(done.MemberID))} testID="claim-open-membership" />}
            >
                {question(`✅ ${done.Self ? t('claim.doneSelf', { club: done.ClubName }) : t('claim.done', { member: done.MemberName })}`)}
                <Text style={styles.line}>{done.Self ? t('claim.doneSelfBody') : t('claim.doneBody', { club: done.ClubName })}</Text>
                {missingForDone ? (
                    <>
                        <View style={styles.noteBox} testID="claim-consents-missing">
                            <Text style={styles.noteText}>{t('claim.consentsMissing', { n: missingForDone.Count })}</Text>
                        </View>
                        <Row title={t('claim.openMembership')} onPress={() => onOpenMembership(Number(done.MemberID))} testID="claim-open-membership" />
                    </>
                ) : null}
                <Row title={t('claim.another')} onPress={another} testID="claim-another" />
            </Page>
        </View>
    ) : (
        <View style={styles.container}>
            <Page
                header={header(onClose)}
                bottom={(
                    <BottomButton label={t('claim.check')} busy={busy && !check} disabled={off || !isClaimCode(code)} reason={offReason}
                        onPress={() => { void runCheck(code); }} testID="claim-check" />
                )}
            >
                {question(t('claim.codeLabel'))}
                <TextInput
                    style={[styles.codeInput, { minHeight: sizes.heights.bottomButton }]}
                    value={code}
                    onChangeText={onType}
                    placeholder="XXXXX-XXXXX"
                    placeholderTextColor={colors.textSecondary}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={11}
                    accessibilityLabel={t('claim.codeLabel')}
                    onSubmitEditing={() => { if (!off && isClaimCode(code)) void runCheck(code); }}
                    testID="claim-code"
                />
                <Text style={styles.line}>{t('claim.codeHint')}</Text>
                {errorLine(!c)}
                {scannerAvailable ? (
                    <Row icon="📷" title={t('claim.scan')} disabled={off} onPress={() => setScanning(true)} testID="claim-scan" />
                ) : null}
                <WhatIsRow name="claim.codeLabel" texts={[...CLAIM_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="claim-what-is" />
            </Page>
        </View>
    );

    // ── the steps ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const renderStep = (s: ClaimStep): React.ReactNode => {
        if (!c) return <Page header={header(back)}>{null}</Page>;
        switch (s) {
            case 'member': {
                const mine = isMineOf(c);
                return (
                    <Page
                        header={header(back)}
                        bottom={mine
                            ? <BottomButton label={t('claim.openClubs')} onPress={onOpenClubs} testID="claim-open-clubs" />
                            : mayGoOn(c) ? <BottomButton label={t('blocks.next')} onPress={() => goOn('member', as)} testID="claim-next-member" /> : null}
                        testID="claim-member"
                    >
                        <Text style={styles.line}>{t('claim.memberTitle')}</Text>
                        <PageAnswer value={fullName(c)} line={c.ClubName} testID="claim-member-name" />
                        <Text style={styles.line} testID="claim-member-birth">{t('claim.born', { date: formatBirthDate(c.BirthDate) || t('member.notSet') })}</Text>
                        <View style={styles.noteBox} testID={mine ? 'claim-mine' : undefined}>
                            <Text style={styles.noteText}>{mine ? t('claim.mine') : t(memberNoteKey(c))}</Text>
                        </View>
                        {showClaimed(c) ? <Text style={styles.line} testID="claim-claimed">{t('claim.claimed')}</Text> : null}
                        {!mine && !mayGoOn(c) ? (
                            <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} testID="claim-nobody">{t('claim.nobody')}</Text>
                        ) : null}
                    </Page>
                );
            }
            case 'who':
                return (
                    <Page header={header(back)} bottom={nextButton('who', !!as, 'app:claim.errAs')} testID="claim-choice">
                        {question(t('claim.whoTitle'))}
                        <View style={[styles.group, { gap: sizes.gap }]}>
                            {canGuardianOf(c) ? <Choice label={t('claim.asGuardian')} chosen={as === 'guardian'} onPress={() => { setAs('guardian'); goOn('who', 'guardian'); }} testID="claim-as-guardian" /> : null}
                            {canSelfOf(c) ? <Choice label={t('claim.asSelf')} chosen={as === 'self'} onPress={() => { setAs('self'); goOn('who', 'self'); }} testID="claim-as-self" /> : null}
                        </View>
                    </Page>
                );
            case 'relation':
                return (
                    <Page header={header(back)} bottom={nextButton('relation', !!relation, 'app:claim.errRelation')} testID="claim-relation">
                        {question(t('claim.iAm'))}
                        <View style={[styles.group, { gap: sizes.gap }]}>
                            {CLAIM_RELATIONS.map((r) => (
                                <Choice key={r} label={t(RELATION_KEY[r] ?? 'app:relation.other')} chosen={relation === r}
                                    onPress={() => { setRelation(r); goOn('relation', as); }} testID={`claim-rel-${r}`} />
                            ))}
                        </View>
                    </Page>
                );
            case 'same':
                return (
                    <Page header={header(back)} bottom={nextButton('same', samePerson !== null, 'app:claim.errSame')} testID="claim-matches">
                        {question(matches.length === 1 ? t('claim.sameChild', { name: fullName(matches[0]) }) : t('claim.sameChildMany'))}
                        <View style={[styles.group, { gap: sizes.gap }]}>
                            {matches.map((m) => (
                                <Choice key={m.PersonID} label={matches.length === 1 ? t('claim.yes') : t('claim.yesNamed', { name: fullName(m) })}
                                    chosen={samePerson === m.PersonID} onPress={() => { setSamePerson(m.PersonID); goOn('same', as); }} testID={`claim-same-${m.PersonID}`} />
                            ))}
                            <Choice label={t('claim.no')} chosen={samePerson === 0} onPress={() => { setSamePerson(0); goOn('same', as); }} testID="claim-same-no" />
                        </View>
                        <Text style={styles.line}>{t('claim.sameChildHint')}</Text>
                    </Page>
                );
            case 'ask': {
                const w = claimAsk(c, as ?? 'guardian', t);
                return (
                    <Ask
                        header={{ title: t('claim.title'), back: { label: t('common.back'), onPress: back } }}
                        question={w.question} body={w.body}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'claim-ask-no' },
                            { label: t('claim.connect'), busy, disabled: isOffline, onPress: () => { void confirm(); }, testID: 'claim-confirm' },
                        ]}
                        error={error} testID="claim-ask"
                    />
                );
            }
        }
    };

    // The steps nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderStep(levels[i])}</View>} onBack={back}>
            {i < levels.length - 1 ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="claim-screen">
            <SwipeBackWrapper parent={codeLevel} onBack={back}>
                {!done && levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
            <CodeScanner
                visible={scanning && live}
                onClose={() => setScanning(false)}
                onCode={(scanned) => { setScanning(false); void runCheck(scanned); }}
            />
        </View>
    );
}
