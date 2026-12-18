import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useChatService, type ChatPeople, type ChatPerson } from '@library/services/chatService';

import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Page } from '../../components/Page';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Segment } from '../../components/Segment';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { togglePick } from '../../utils/chatInfoView';
import {
    customNameReason, customPeopleReason, directHintKey, mayStartCustom, peopleShown, peopleState, personWhy, type NewChatStep,
} from '../../utils/newChatView';
import { PersonAvatar } from './ChatAvatar';
import { makeStyles } from './styles';

/**
 * What a tap on a person came to (MessagesScreen asks the API): the conversation opened; the three-way offer for a minor player
 * (rule 1, as before); for a minor who tapped a staff member the conversation with their parents that is on their list, or the
 * API's sentence; any other refusal a line, as before.
 */
export type DirectOutcome =
    | { kind: 'opened' }
    | { kind: 'threeWay'; memberID: number; name: string }
    | { kind: 'ownConversation'; conversationID: number; name: string }
    | { kind: 'refused'; text: string }
    | { kind: 'line'; text: string };

interface Props {
    /** The clubs I may write in (the filter's or the active club first). */
    clubs: Array<{ ClubID: number; ShortName: string }>;
    initialClubID: number;
    onCancel: () => void;
    /** A person tapped: the private chat (rule 4); what came of it decides the page. */
    onDirect: (clubID: number, person: ChatPerson, meMinor: boolean) => Promise<DirectOutcome>;
    /** "Poruka igraču i roditeljima" (rule 2): null = it opened, else the API's sentence. */
    onForMember: (memberID: number) => Promise<string | null>;
    /** A conversation on my list opens (the minor's conversation with their parents). */
    onOpenConversation: (conversationID: number) => void;
    /** Staff: a conversation with a name and people (rule 2 brings a minor's guardians): null = it opened, else the API's sentence. */
    onCustom: (clubID: number, title: string, userIDs: number[]) => Promise<string | null>;
}

/**
 * "Nova poruka" (✏️; task 18, weAndMe's NewChatPanel on the club; task 55 for one hand, docs/LAYOUT-ONE-HAND.md §2 "Nova
 * poruka"): the club's people I may write to as rows with why -- NAMES AND WHY, never a contact (rule 5) -- the search, Klub: a row
 * → Koji klub? with several clubs (31.6 pt chips with no state), staff's **Nova poruka · Novi razgovor** a Segment. A tap opens a
 * private chat (rule 4); the API's 117806 for a minor player is the three-way offer asked on the page with today's words
 * (**Odustani · Poruka igraču i roditeljima**; it was an alert); a minor who taps a staff member gets the same page with the
 * conversation with their parents where one with that person is on their list, or the API's sentence (a dead end before). No club,
 * or a failed read, says so (it spun forever). **Novi razgovor**: Naziv razgovora → the people (chosen rows) → **Otvori** at the
 * bottom. The rules: utils/newChatView.ts. The API decides on every tap.
 */
export function NewChatPanel({ clubs, initialClubID, onCancel, onDirect, onForMember, onOpenConversation, onCustom }: Props) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const { t } = useTranslation();
    const chat = useChatService();
    // the club picked here; until then the screen's (the active club / the filter), read when the clubs arrive
    const [pickedClub, setClubID] = useState(0);
    const clubID = pickedClub || initialClubID || clubs[0]?.ClubID || 0;
    const [data, setData] = useState<ChatPeople | null>(null);
    const [loadFailed, setLoadFailed] = useState<string | null>(null);
    const [reload, setReload] = useState(0);
    const [mode, setMode] = useState<'direct' | 'custom'>('direct');
    const [step, setStep] = useState<NewChatStep>('start');
    const [title, setTitle] = useState('');
    const [picked, setPicked] = useState<number[]>([]);
    const [q, setQ] = useState('');
    const [busy, setBusy] = useState(false);
    /** A refusal said as a line (as before), on the page that was tapped. */
    const [lineError, setLineError] = useState<string | null>(null);
    /** The page a refused tap opened, and a failure of its answer. */
    const [outcome, setOutcome] = useState<Exclude<DirectOutcome, { kind: 'opened' } | { kind: 'line' }> | null>(null);
    const [askError, setAskError] = useState<string | null>(null);

    useEffect(() => {
        if (!clubID) return;
        let gone = false;
        setData(null); setLoadFailed(null); setPicked([]);
        void chat.people(clubID).then((res) => {
            if (gone) return;
            if (res.success && res.data) setData(res.data);
            else setLoadFailed(res.error ?? t('chat.loadFailed'));
        });
        return () => { gone = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, reload]);

    const staff = mayStartCustom(data);
    const shown = peopleShown(data?.people ?? [], q);
    const state = peopleState(clubID, data, !!loadFailed, shown.length);
    const meMinor = Number(data?.me.Minor ?? 0) === 1;

    const tapPerson = async (p: ChatPerson) => {
        if (busy) return;
        setBusy(true); setLineError(null);
        const res = await onDirect(clubID, p, meMinor);
        setBusy(false);
        if (res.kind === 'line') setLineError(res.text);
        else if (res.kind !== 'opened') { setAskError(null); setOutcome(res); setStep('ask'); }
    };
    const answerAsk = async () => {
        if (!outcome || busy) return;
        if (outcome.kind === 'ownConversation') { onOpenConversation(outcome.conversationID); return; }
        if (outcome.kind !== 'threeWay') return;
        setBusy(true); setAskError(null);
        const error = await onForMember(outcome.memberID);
        setBusy(false);
        if (error) setAskError(error);
    };
    const openCustom = async () => {
        if (busy || customPeopleReason(picked) || customNameReason(title)) return;
        setBusy(true); setLineError(null);
        const error = await onCustom(clubID, title.trim(), picked);
        setBusy(false);
        if (error) setLineError(error);
    };

    const back = (to: NewChatStep | null) => () => { setLineError(null); if (to) setStep(to); else onCancel(); };
    const header = (titleText: string, onBack: () => void) => <ScreenHeader title={titleText} back={{ label: t('chat.back'), onPress: onBack }} />;
    const clubName = clubs.find((c) => c.ClubID === clubID)?.ShortName ?? '';

    const search = (
        <TextInput
            style={[styles.field, { minHeight: sizes.heights.bottomButton }]}
            value={q}
            onChangeText={setQ}
            placeholder={t('chat.search')}
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel={t('chat.search')}
            testID="chat-new-search"
        />
    );
    /** The people under the search, or what stands in their place (§7.1 found 4: no spinner forever). */
    const people = (custom: boolean) => {
        if (state === 'noClub') return <Text style={styles.pageText} testID="chat-new-noclub">{t('chat.noClub')}</Text>;
        if (state === 'failed') {
            return <Row title={loadFailed ?? t('chat.loadFailed')} line={t('schedule.retry')} wrap onPress={() => setReload((n) => n + 1)} testID="chat-new-failed" />;
        }
        if (state === 'loading') return <ActivityIndicator style={styles.loading} />;
        if (state === 'empty') return <Text style={styles.pageText}>{t('chat.nobody')}</Text>;
        return shown.map((p) => (
            <Row
                key={p.UserID}
                title={p.Name}
                line={personWhy(p, t) || null}
                picture={custom ? undefined : <PersonAvatar name={p.Name} size={Math.round(sizes.heights.row * 0.72)} />}
                chosen={custom ? picked.includes(p.UserID) : undefined}
                onPress={() => (custom ? setPicked((s) => togglePick(s, p.UserID)) : void tapPerson(p))}
                testID={`chat-person-${p.UserID}`}
            />
        ));
    };

    const stepLevel = (s: NewChatStep): React.ReactNode => {
        switch (s) {
            case 'start': {
                const nameReason = customNameReason(title);
                return (
                    <View style={styles.container} testID="chat-new">
                        <Page
                            header={header(mode === 'custom' ? t('chat.newConversation') : t('chat.newMessage'), onCancel)}
                            bottom={mode === 'custom' ? (
                                <BottomButton label={t('blocks.next')} disabled={!!nameReason} reason={nameReason ? t(nameReason) : null}
                                    onPress={() => { if (!nameReason) { setLineError(null); setStep('people'); } }} testID="chat-new-next" />
                            ) : undefined}
                        >
                            {staff ? (
                                <Segment
                                    options={[['direct', t('chat.newMessage')], ['custom', t('chat.newConversation')]]}
                                    value={mode}
                                    onChange={(m) => { setMode(m); setLineError(null); }}
                                    label={t('chat.newMessage')}
                                    testID="chat-new"
                                />
                            ) : null}
                            {clubs.length > 1 ? <Row title={t('chat.clubRow', { club: clubName })} onPress={() => setStep('club')} testID="chat-new-club" /> : null}
                            {mode === 'custom' ? (
                                <>
                                    <Text style={styles.question} accessibilityRole="header">{t('chat.title')}</Text>
                                    <TextInput
                                        style={[styles.field, { minHeight: sizes.heights.bottomButton }]}
                                        value={title}
                                        onChangeText={setTitle}
                                        placeholder={t('chat.titlePlaceholder')}
                                        placeholderTextColor={colors.textSecondary}
                                        maxLength={80}
                                        accessibilityLabel={t('chat.title')}
                                        testID="chat-new-title"
                                    />
                                    {/* rule 2's words: a minor brings their guardians */}
                                    <View style={styles.ruleCard}><Text style={styles.ruleText}>{t('chat.customHint')}</Text></View>
                                </>
                            ) : (
                                <>
                                    {/* rules 1 and 4, their words */}
                                    {state !== 'noClub' ? <View style={styles.ruleCard}><Text style={styles.ruleText}>{t(directHintKey(data))}</Text></View> : null}
                                    {lineError ? <Text style={styles.pageError} accessibilityLiveRegion="polite" testID="chat-new-error">{lineError}</Text> : null}
                                    {state === 'list' || (state === 'empty' && q.trim() !== '') ? search : null}
                                    {people(false)}
                                </>
                            )}
                        </Page>
                    </View>
                );
            }
            case 'club':
                return (
                    <View style={styles.container}>
                        <Page header={header(t('chat.whichClub'), back('start'))}>
                            {clubs.map((c) => (
                                <Choice key={c.ClubID} label={c.ShortName} chosen={c.ClubID === clubID}
                                    onPress={() => { setClubID(c.ClubID); setStep('start'); }} testID={`chat-new-club-${c.ClubID}`} />
                            ))}
                        </Page>
                    </View>
                );
            case 'people': {
                const reason = customPeopleReason(picked);
                return (
                    <View style={styles.container}>
                        <Page
                            header={header(t('chat.newConversation'), back('start'))}
                            bottom={(
                                <BottomButton label={t('chat.create')} disabled={!!reason} reason={reason ? t(reason) : null} busy={busy}
                                    onPress={() => { void openCustom(); }} testID="chat-new-open" />
                            )}
                        >
                            <Text style={styles.question} accessibilityRole="header">{t('chat.whoInConversation')}</Text>
                            {state === 'list' || (state === 'empty' && q.trim() !== '') ? search : null}
                            {people(true)}
                            {lineError ? <Text style={styles.pageError} accessibilityLiveRegion="polite" testID="chat-new-error">{lineError}</Text> : null}
                        </Page>
                    </View>
                );
            }
            case 'ask': {
                if (!outcome) return null;
                const onNo = () => { setOutcome(null); setStep('start'); };
                if (outcome.kind === 'refused') {
                    // The API's sentence and the way back: nothing on offer (A.17, 166: it was a line on a list that refused every tap)
                    return (
                        <View style={styles.container} testID="chat-minor-ask">
                            <Page header={header(t('chat.newMessage'), onNo)}
                                bottom={<BottomButton label={t('chat.back')} look="secondary" onPress={onNo} testID="chat-minor-no" />}>
                                <Text style={styles.question} accessibilityRole="header">{t('chat.minorRefusedTitle')}</Text>
                                <Text style={styles.pageText}>{outcome.text}</Text>
                            </Page>
                        </View>
                    );
                }
                return (
                    <Ask
                        header={{ title: t('chat.newMessage'), back: { label: t('chat.back'), onPress: onNo } }}
                        question={t('chat.minorRefusedTitle')}
                        body={outcome.kind === 'threeWay' ? t('chat.minorRefusedBody', { name: outcome.name }) : t('chat.minorOwnBody', { name: outcome.name })}
                        error={askError}
                        actions={[
                            { label: t('chat.cancel'), look: 'secondary', onPress: onNo, testID: 'chat-minor-no' },
                            {
                                label: outcome.kind === 'threeWay' ? t('chat.playerAndParentsAction') : t('chat.openWithParents'),
                                onPress: () => { void answerAsk(); }, busy, testID: 'chat-minor-yes',
                            },
                        ]}
                        testID="chat-minor-ask"
                    />
                );
            }
        }
    };

    return (
        <SwipeBackWrapper parent={stepLevel('start')} onBack={back('start')}>
            {step !== 'start' ? stepLevel(step) : null}
        </SwipeBackWrapper>
    );
}
