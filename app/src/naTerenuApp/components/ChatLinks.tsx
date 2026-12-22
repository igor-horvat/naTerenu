import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useChatService, type ChatConversation } from '@library/services/chatService';

import { useSizes } from '../hooks/useSizes';
import { useTheme, useThemedStyles } from '../providers/ThemeProvider';
import { useChatStore } from '../stores/useChatStore';
import { spacing } from '../stylesheets/shared';
import { FONTS } from '../stylesheets/sizes';
import { toneColors } from '../utils/tone';
import { Row } from './Row';

/** Poruke with that conversation open ("Klub" mode's tab in "Klub" mode): App.tsx's `openConversation`, from the screen (task 45). */
type OpenConversation = (conversationID: number) => void;

/**
 * "PORUKA IGRAČU I RODITELJIMA" on a member's page in "Klub" mode (PLAN §4.9 rule 2; task 18): what the app offers a coach
 * who wants to write to ONE minor player -- never a private chat (rule 1): a conversation of the coach, the player (16+,
 * an own account) and the player's guardians (the guardians alone under 16). A player of full age is written to directly
 * (the API says so: 117843). Who may is the API's (a coach of the player's group, the secretary, the president: 117829).
 * **Task 52**: a 56 pt `Row` (it was a 38 pt button); the API's refusal its line, in its words; the hint moved to the member
 * page's Što je ovo? (utils/rosterView.ts `memberWhatIs`).
 */
export function ChatMemberButton({ memberID, onOpenConversation, title, testID = 'member-chat' }: {
    memberID: number; onOpenConversation: OpenConversation;
    /** task 72: a lesson's page names the player ("Poruka igraču i roditeljima: Mia"); a member's page the default words */
    title?: string; testID?: string;
}) {
    const { t } = useTranslation('app');
    const chat = useChatService();
    const sizes = useSizes();
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const go = async () => {
        if (busy) return;
        setBusy(true); setError(null);
        const res = await chat.forMember(memberID);
        setBusy(false);
        if (res.success && res.data) onOpenConversation(res.data.ConversationID);
        else setError(res.error ?? t('chat.saveFailed'));
    };
    return (
        <View style={{ alignSelf: 'stretch', gap: sizes.gap }}>
            <Row icon="💬" title={title ?? t('chat.playerAndParentsAction')} disabled={busy} onPress={() => { void go(); }} testID={testID} />
            {/* The API's refusal (117829, 117843) in its words, in its tone, under the row. */}
            {error ? <Text style={[styles.error, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={`${testID}-error`}>{error}</Text> : null}
        </View>
    );
}

// The error's words at Srednja (useThemedStyles scales them); its colour the bad tone's (utils/tone.ts, 4.5 : 1 and more).
const makeStyles = () => StyleSheet.create({
    error: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
});

/**
 * A group's conversations ("Klub" mode; task 18): "Razgovor grupe" (the roster keeps it: the coaches, the players from 16, the
 * guardians of its minors) and the optional "Razgovor roditelja" (while it is open), read for the group on opening and when the
 * chat's list changes (`revision`); and its switch -- the board or the group's coaches switch it (the API answers 117841 to
 * anybody else; the switch shows to all, as before). Nothing on a failed read. **Task 52**: the roster draws the two as rows
 * (`GroupChatRows`) and the switch as a switch row under Više, asking before it closes (screens/RosterScreen).
 */
export function useGroupChats(clubID: number | null, groupID: number) {
    const { t } = useTranslation('app');
    const chat = useChatService();
    const revision = useChatStore((st) => st.revision);
    const [rows, setRows] = useState<ChatConversation[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(() => {
        if (!clubID) return;
        void chat.conversations(clubID).then((r) => { if (r.success && r.data) setRows(r.data.conversations.filter((c) => c.GroupID === groupID)); });
        // chat is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, groupID]);
    useEffect(load, [load, revision]);
    /** The parents' conversation on or off; true when the API took it (its refusal in `error`). */
    const setParents = async (on: boolean): Promise<boolean> => {
        if (busy) return false;
        setBusy(true); setError(null);
        const r = await chat.parentsChat(groupID, on);
        setBusy(false);
        if (!r.success) setError(r.error ?? t('chat.saveFailed'));
        load();
        return r.success;
    };
    return {
        group: rows.find((c) => c.Kind === 'group') ?? null,
        parents: rows.find((c) => c.Kind === 'parents' && Number(c.Closed) === 0) ?? null,
        busy, error, setParents,
    };
}

/** The roster's two conversation rows (56 pt, `useSizes().gap` apart; they were 38 pt buttons 8 apart): Poruke with it open. */
export function GroupChatRows({ group, parents, onOpenConversation }: {
    group: ChatConversation | null; parents: ChatConversation | null; onOpenConversation: OpenConversation;
}) {
    const { t } = useTranslation('app');
    const sizes = useSizes();
    if (!group && !parents) return null;
    return (
        <View style={{ alignSelf: 'stretch', gap: sizes.gap }} testID="roster-chats">
            {group ? (
                <Row icon="💬" title={`${t('chat.groupChat')}${Number(group.UnreadCount) > 0 ? ` (${String(group.UnreadCount)})` : ''}`}
                    onPress={() => onOpenConversation(group.ConversationID)} testID="roster-chat-group" />
            ) : null}
            {parents ? <Row icon="👪" title={t('chat.parentsChat')} onPress={() => onOpenConversation(parents.ConversationID)} testID="roster-chat-parents" /> : null}
        </View>
    );
}
