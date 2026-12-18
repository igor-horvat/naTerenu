import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useChatService, type ChatConversationView, type ChatPerson } from '@library/services/chatService';

import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import {
    ROSTER_HINT_KEYS, TITLE_MAX, addCandidates, addPersonLine, infoBack, infoLevels, infoRows, isAutoGuardian, mayRemove, memberRow,
    renameState, rowStep, togglePick, type InfoStep,
} from '../../utils/chatInfoView';
import { PersonAvatar } from './ChatAvatar';
import { conversationTitle, memberLabel } from './messagesModel';
import { makeStyles } from './styles';

/** An answer that writes: null = done, else the API's sentence (shown on the question or above the button). */
type Write = () => Promise<string | null>;

interface Props {
    /** The screen's last error (a mute that failed): this level covers the thread that would show it. */
    error?: string | null;
    view: ChatConversationView;
    onClose: () => void;
    onRename: (title: string) => Promise<string | null>;
    onSetMembers: (add: number[], remove: number[]) => Promise<string | null>;
    onMute: (muted: boolean) => Promise<void>;
    /** Izađi iz razgovora / Obriši razgovor kod mene, after the question: the thread closes when it went. */
    onLeave: Write;
    onHide: Write;
}

/**
 * A conversation's info (ⓘ in the thread; task 18, weAndMe's ChatInfoPanel on the club; task 55 for one hand,
 * docs/LAYOUT-ONE-HAND.md §2 "O razgovoru"): the answer (the title, the club), the roster's rule and the minors' card as text,
 * then rows -- **U razgovoru: n** → the members (WHO IS IN IT AND WHY, "Ana Horvat · mama · Luka", "🔒 dodan sam" in words: never
 * a phone or an e-mail, rule 5), each member's page with **Ukloni** asking on the page (it was a 23 pt ✕); **Dodajte osobe** →
 * its page (chosen rows; **Dodaj odabrane** asks: it added at once); **Utišaj razgovor** a switch row; **Naziv razgovora** → typed,
 * **Spremi** at the bottom (it was in the top bar); **Izađi iz razgovora** and **Obriši razgovor kod mene** asking on the page with
 * today's words. A guardian rule 2 put in is 🔒: not removable, cannot leave, can mute. Who sees each row: utils/chatInfoView.ts
 * (the old panel's rules); the API decides again. A conversation of the roster follows the club's lists: nothing to change.
 */
export function ChatInfoPanel({ error, view, onClose, onRename, onSetMembers, onMute, onLeave, onHide }: Props) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const { t } = useTranslation();
    const chat = useChatService();
    const c = view.conversation;
    const [step, setStep] = useState<InfoStep>('info');
    const [memberID, setMemberID] = useState(0);
    const [name, setName] = useState(c?.Title ?? '');
    const [adding, setAdding] = useState<number[]>([]);
    const [people, setPeople] = useState<ChatPerson[] | null>(null);
    const [peopleFailed, setPeopleFailed] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [muting, setMuting] = useState(false);
    const [pageError, setPageError] = useState<string | null>(null);
    useEffect(() => { setName(c?.Title ?? ''); }, [c?.Title]);

    // Dodajte osobe's people: read when its page opens (`chat.people`, as the old panel read them for a manager), again on a retry.
    const loadPeople = () => {
        if (!c) return;
        setPeople(null); setPeopleFailed(null);
        void chat.people(c.ClubID).then((res) => {
            if (res.success && res.data) setPeople(res.data.people);
            else setPeopleFailed(res.error ?? t('chat.loadFailed'));
        });
    };
    if (!c) return null;

    const go = (s: InfoStep | null) => {
        setPageError(null);
        if (!s) { onClose(); return; }
        if (s === 'add' && step !== 'addAsk') { setAdding([]); loadPeople(); }
        if (s === 'rename' && step !== 'rename') setName(c.Title ?? '');
        setStep(s);
    };
    const back = (s: InfoStep) => () => go(infoBack(s));
    /** A question's answer: busy, a refusal stays on the page, a success goes where it says. */
    const run = async (write: Write, after: () => void) => {
        if (busy) return;
        setBusy(true); setPageError(null);
        const failed = await write();
        setBusy(false);
        if (failed) { setPageError(failed); return; }
        after();
    };
    const header = (title: string, s: InfoStep) => <ScreenHeader title={title} back={{ label: t('chat.back'), onPress: back(s) }} />;

    const member = view.members.find((m) => m.UserID === memberID) ?? null;
    const candidates = people ? addCandidates(view, people) : [];
    const rename = renameState(name, c.Title ?? '');

    const level = (s: InfoStep): React.ReactNode => {
        switch (s) {
            case 'info': {
                const rows = infoRows(view);
                return (
                    <View style={styles.container} testID="chat-info-page">
                        <Page header={header(t('chat.info'), 'info')}>
                            {error ? <Text style={styles.pageError}>{error}</Text> : null}
                            <PageAnswer value={conversationTitle(c, t)} line={c.ClubName} />
                            {ROSTER_HINT_KEYS[c.Kind] ? (
                                <View style={styles.ruleCard}><Text style={styles.ruleText}>{t(ROSTER_HINT_KEYS[c.Kind])}</Text></View>
                            ) : null}
                            {Number(c.HasMinors) === 1 ? (
                                <View style={styles.ruleCard} testID="chat-info-minors"><Text style={styles.ruleText}>{t('chat.minorsHint')}</Text></View>
                            ) : null}
                            {Number(c.Closed) === 1 ? <View style={styles.ruleCard}><Text style={styles.ruleText}>{t('chat.closedHint')}</Text></View> : null}
                            {rows.map((r) => {
                                switch (r) {
                                    case 'members':
                                        return <Row key={r} icon="👥" title={t('chat.membersCount', { n: view.members.length })} onPress={() => go(rowStep(r))} testID="chat-members" />;
                                    case 'add':
                                        return <Row key={r} icon="＋" title={t('chat.addPeople')} onPress={() => go(rowStep(r))} testID="chat-add" />;
                                    case 'mute':
                                        return (
                                            <Row key={r} icon="🔕" title={t('chat.mute')} line={t('chat.muteHint')} wrap
                                                toggle={{
                                                    on: Number(view.my.IsMuted) === 1, busy: muting,
                                                    onChange: (on) => { setMuting(true); void onMute(on).finally(() => setMuting(false)); },
                                                }}
                                                testID="chat-mute" />
                                        );
                                    case 'rename':
                                        return <Row key={r} title={t('chat.title')} value={c.Title || null} onPress={() => go(rowStep(r))} testID="chat-rename" />;
                                    case 'leave':
                                        return <Row key={r} title={t('chat.leave')} danger onPress={() => go(rowStep(r))} testID="chat-leave" />;
                                    case 'hide':
                                        return <Row key={r} title={t('chat.hide')} line={t('chat.hideHint')} danger onPress={() => go(rowStep(r))} testID="chat-hide" />;
                                }
                            })}
                        </Page>
                    </View>
                );
            }
            case 'members':
                return (
                    <View style={styles.container}>
                        <Page header={header(t('chat.membersCount', { n: view.members.length }), 'members')}>
                            {view.members.map((m) => {
                                const row = memberRow(m, t);
                                return (
                                    <Row key={m.UserID} title={row.title} line={row.line}
                                        picture={<PersonAvatar name={m.Name} size={Math.round(sizes.heights.row * 0.72)} />}
                                        onPress={() => { setMemberID(m.UserID); go('member'); }} testID={`chat-member-${m.UserID}`} />
                                );
                            })}
                            {/* rule 2's words, as before under the list */}
                            {view.members.some(isAutoGuardian) ? <View style={styles.ruleCard}><Text style={styles.ruleText}>🔒 {t('chat.autoGuardianHint')}</Text></View> : null}
                        </Page>
                    </View>
                );
            case 'member': {
                if (!member) return null;
                const removable = mayRemove(view, member);
                return (
                    <View style={styles.container} testID="chat-member-page">
                        <Page header={header(t('chat.member'), 'member')}
                            bottom={removable ? <BottomButton label={t('chat.removeMember')} look="danger" onPress={() => go('removeAsk')} testID="chat-member-remove" /> : undefined}>
                            <PageAnswer value={memberRow(member, t).title} line={memberLabel(member, t) || null} />
                            {isAutoGuardian(member) ? <View style={styles.ruleCard}><Text style={styles.ruleText}>🔒 {t('chat.autoGuardianHint')}</Text></View> : null}
                        </Page>
                    </View>
                );
            }
            case 'removeAsk':
                if (!member) return null;
                return (
                    <Ask
                        header={{ title: t('chat.removeMember'), back: { label: t('chat.back'), onPress: back('removeAsk') } }}
                        question={t('chat.removeMemberConfirm', { name: member.Name })}
                        error={pageError}
                        actions={[
                            { label: t('chat.cancel'), look: 'secondary', onPress: back('removeAsk'), testID: 'chat-member-remove-no' },
                            { label: t('chat.remove'), look: 'danger', busy, onPress: () => { void run(() => onSetMembers([], [member.UserID]), () => go('members')); }, testID: 'chat-member-remove-yes' },
                        ]}
                        testID="chat-member-remove-ask"
                    />
                );
            case 'add':
                return (
                    <View style={styles.container}>
                        <Page header={header(t('chat.addPeople'), 'add')}
                            bottom={people && candidates.length > 0 ? (
                                <BottomButton label={t('chat.addChosen')} disabled={adding.length === 0} reason={t('chat.pickPeople')}
                                    onPress={() => go('addAsk')} testID="chat-add-chosen" />
                            ) : undefined}>
                            {peopleFailed ? <Row title={peopleFailed} line={t('schedule.retry')} wrap onPress={loadPeople} testID="chat-add-failed" /> : null}
                            {!people && !peopleFailed ? <ActivityIndicator style={styles.loading} /> : null}
                            {people && candidates.length === 0 ? <Text style={styles.pageText}>{t('chat.addNobody')}</Text> : null}
                            {candidates.map((p) => (
                                <Row key={p.UserID} title={p.Name} line={addPersonLine(p, t)} chosen={adding.includes(p.UserID)}
                                    onPress={() => setAdding((s) => togglePick(s, p.UserID))} testID={`chat-add-${p.UserID}`} />
                            ))}
                        </Page>
                    </View>
                );
            case 'addAsk':
                return (
                    <Ask
                        header={{ title: t('chat.addPeople'), back: { label: t('chat.back'), onPress: back('addAsk') } }}
                        question={t('chat.addAsk', { n: adding.length })}
                        body={t('chat.addHint')}
                        error={pageError}
                        actions={[
                            { label: t('chat.cancel'), look: 'secondary', onPress: back('addAsk'), testID: 'chat-add-no' },
                            { label: t('chat.addChosen'), busy, onPress: () => { void run(() => onSetMembers(adding, []), () => { setAdding([]); go('members'); }); }, testID: 'chat-add-yes' },
                        ]}
                        testID="chat-add-ask"
                    />
                );
            case 'rename':
                return (
                    <View style={styles.container}>
                        <Page header={header(t('chat.title'), 'rename')}
                            bottom={(
                                <BottomButton label={t('chat.save')} disabled={!rename.canSave} reason={rename.reasonKey ? t(rename.reasonKey) : null} busy={busy}
                                    onPress={() => { void run(() => onRename(name.trim()), () => go('info')); }} testID="chat-rename-save" />
                            )}>
                            <Text style={styles.question} accessibilityRole="header">{t('chat.title')}</Text>
                            <TextInput style={[styles.field, { minHeight: sizes.heights.bottomButton }]} value={name} onChangeText={(v) => { setName(v); setPageError(null); }}
                                placeholder={t('chat.titlePlaceholder')} placeholderTextColor={colors.textSecondary} maxLength={TITLE_MAX} autoFocus
                                accessibilityLabel={t('chat.title')} testID="chat-rename-input" />
                            {pageError ? <Text style={styles.pageError} accessibilityLiveRegion="polite">{pageError}</Text> : null}
                        </Page>
                    </View>
                );
            case 'leaveAsk':
                return (
                    <Ask
                        header={{ title: t('chat.info'), back: { label: t('chat.back'), onPress: back('leaveAsk') } }}
                        question={t('chat.leave')}
                        body={t('chat.leaveConfirm')}
                        error={pageError}
                        actions={[
                            { label: t('chat.cancel'), look: 'secondary', onPress: back('leaveAsk'), testID: 'chat-leave-no' },
                            { label: t('chat.leave'), look: 'danger', busy, onPress: () => { void run(onLeave, () => undefined); }, testID: 'chat-leave-yes' },
                        ]}
                        testID="chat-leave-ask"
                    />
                );
            case 'hideAsk':
                return (
                    <Ask
                        header={{ title: t('chat.info'), back: { label: t('chat.back'), onPress: back('hideAsk') } }}
                        question={t('chat.hide')}
                        body={t('chat.hideConfirm')}
                        error={pageError}
                        actions={[
                            { label: t('chat.cancel'), look: 'secondary', onPress: back('hideAsk'), testID: 'chat-hide-no' },
                            { label: t('chat.delete'), look: 'danger', busy, onPress: () => { void run(onHide, () => undefined); }, testID: 'chat-hide-yes' },
                        ]}
                        testID="chat-hide-ask"
                    />
                );
        }
    };

    /** Nested so Back, the swipe, Android's back, Esc and VoiceOver's Z go back one level at a time. */
    const levels = infoLevels(step);
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={level(levels[i])} onBack={() => go(levels[i])}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return <>{nest(0)}</>;
}
