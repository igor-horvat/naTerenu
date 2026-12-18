import React from 'react';
import { Pressable, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { chatPhotoPath, type ChatMessage, type ChatPoll, type ChatReadMark } from '@library/services/chatService';

import { PrivateImage } from '../../components/PrivateImage';
import { Row } from '../../components/Row';
import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { previewText, reactionsLine, systemText } from '../../utils/chatView';
import { pollOffered, type WriteCode } from '../../utils/messageActions';
import { hhmm, myChoice, nextChoice, pollIsOpen, pollTally, tickFor, toDate } from './messagesModel';
import { whenLabel } from './format';
import { makeStyles, type MessagesStyles } from './styles';

/** Up to four thumbnails; the fourth says how many more there are. */
const MAX_THUMBS = 4;

interface Props {
    m: ChatMessage;
    myID: number;
    /** The conversation's kind: ✓✓ only in a direct chat. */
    chatKind: string;
    reads: ChatReadMark[];
    /** Not a direct chat: the sender's name over the first of their messages in a row. */
    showSender: boolean;
    /** A member's name by id (the poll's voters). */
    nameFor: (userID: number) => string;
    /** The conversation's `my.WriteCode` (null before the view came): a chat poll takes votes only while it may be written. */
    writeCode: WriteCode;
    /** A tap on the bubble, or the long press (R13: a shortcut, never the only way): the message's page (task 54). */
    onOpen: (m: ChatMessage) => void;
    onOpenPhotos: (m: ChatMessage, index: number) => void;
    onVote: (poll: ChatPoll, optionIDs: number[]) => void;
}

export function MessageBubble({ m, myID, chatKind, reads, showSender, nameFor, writeCode, onOpen, onOpenPhotos, onVote }: Props) {
    const styles = useThemedStyles(makeStyles);
    const { t } = useTranslation();

    if (m.Kind === 'system') {
        const text = systemText(m, myID, t);
        if (!text) return null;
        return (
            <View style={styles.systemLine}>
                <Text style={styles.systemText}>{text}</Text>
            </View>
        );
    }

    const mine = m.FromUserID === myID;
    const deleted = Number(m.IsDeleted ?? 0) === 1;
    const sent = toDate(m.SentAt);
    const tick = tickFor(m, myID, chatKind, reads);
    const wide = !deleted && m.Kind === 'poll';
    const reactions = reactionsLine(m, myID, t);

    return (
        <View style={[styles.bubbleRow, mine ? styles.bubbleRowMine : null]} testID={`chat-msg-${m.MessageID}`}>
            <Pressable
                style={[styles.bubble, mine ? styles.bubbleMine : null, wide ? styles.bubbleWide : null, wide && !mine ? styles.bubblePoll : null, deleted ? styles.bubbleDeleted : null]}
                onPress={() => onOpen(m)}
                onLongPress={() => onOpen(m)}
                delayLongPress={350}
                accessibilityRole="button"
                accessibilityHint={t('chat.tapHint')}
                testID={`chat-bubble-${m.MessageID}`}
            >
                {showSender && !mine ? <Text style={styles.senderName}>{m.FromName || t('chat.someone')}</Text> : null}

                {deleted ? (
                    <Text style={styles.deletedText}>🚫 {t('chat.deleted')}</Text>
                ) : m.Body === null ? (
                    <Text style={styles.deletedText}>{t('chat.unreadable')}</Text>
                ) : (
                    <>
                        {Number(m.ReplyToMessageID ?? 0) > 0 ? <Quote m={m} mine={mine} styles={styles} /> : null}
                        {m.Kind === 'photos' ? <Photos m={m} onOpen={onOpenPhotos} onLongPress={onOpen} styles={styles} /> : null}
                        {m.Kind === 'poll' && m.Poll ? (
                            <PollBody m={m} poll={m.Poll} mine={mine} myID={myID} nameFor={nameFor} offered={pollOffered(m.Poll, writeCode)} onVote={onVote} onLongPress={onOpen} styles={styles} />
                        ) : null}
                        {(m.Kind === 'text' || (m.Kind === 'photos' && m.Body)) ? (
                            <Text style={[styles.bubbleText, mine ? styles.bubbleTextMine : null]} testID={`chat-text-${m.MessageID}`}>{m.Body}</Text>
                        ) : null}
                    </>
                )}

                <View style={styles.metaRow}>
                    <Text style={[styles.bubbleTime, mine && !deleted ? styles.bubbleTimeMine : null]}>{sent ? hhmm(sent) : ''}</Text>
                    {tick ? (
                        <Text style={[styles.tick, tick === 'read' ? styles.tickRead : null]} accessibilityLabel={tick === 'read' ? t('chat.seen') : t('chat.sent')}>
                            {tick === 'read' ? '✓✓' : '✓'}
                        </Text>
                    ) : null}
                </View>
            </Pressable>
            {/* §2: the reactions as text under the bubble ("👍 3 · ❤️ 1 · i vi"); they change on the message's page */}
            {reactions ? (
                <Text style={[styles.reactionsText, mine ? styles.reactionsTextMine : null]} accessibilityLabel={reactions.said} testID={`chat-reactions-${m.MessageID}`}>
                    {reactions.text}
                </Text>
            ) : null}
        </View>
    );
}

function Quote({ m, mine, styles }: { m: ChatMessage; mine: boolean; styles: MessagesStyles }) {
    const { t } = useTranslation();
    const gone = Number(m.ReplyGone ?? 0) === 1;
    return (
        <View style={[styles.quote, mine ? styles.quoteMine : null]}>
            {gone ? null : <Text style={[styles.quoteName, mine ? styles.quoteNameMine : null]}>{m.ReplyFromName || t('chat.someone')}</Text>}
            <Text style={[styles.quoteText, mine ? styles.quoteTextMine : null]} numberOfLines={2}>
                {gone ? t('chat.quoteUnavailable') : previewText(m.ReplyKind, m.ReplyBody, Number(m.ReplyIsDeleted ?? 0) === 1, t)}
            </Text>
        </View>
    );
}

function Photos({ m, onOpen, onLongPress, styles }: {
    m: ChatMessage; onOpen: (m: ChatMessage, i: number) => void; onLongPress: (m: ChatMessage) => void; styles: MessagesStyles;
}) {
    const { t } = useTranslation();
    const photos = m.Photos ?? [];
    const one = photos.length === 1;
    const shown = photos.slice(0, MAX_THUMBS);
    const more = photos.length - shown.length;
    return (
        <View style={styles.photoGrid}>
            {shown.map((p, i) => (
                <TouchableOpacity
                    key={p.PhotoID}
                    onPress={() => onOpen(m, i)}
                    onLongPress={() => onLongPress(m)}
                    activeOpacity={0.8}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={t('chat.photoOf', { n: i + 1, total: photos.length })}
                >
                    <PrivateImage path={chatPhotoPath(p.PhotoID)} style={one ? styles.photoOne : styles.photoMany} />
                    {more > 0 && i === shown.length - 1 ? (
                        <View style={styles.photoMore}><Text style={styles.photoMoreText}>+{more}</Text></View>
                    ) : null}
                </TouchableOpacity>
            ))}
        </View>
    );
}

function PollBody({ m, poll, mine, myID, nameFor, offered, onVote, onLongPress, styles }: {
    m: ChatMessage; poll: ChatPoll; mine: boolean; myID: number; nameFor: (id: number) => string; offered: boolean;
    onVote: (poll: ChatPoll, ids: number[]) => void; onLongPress: (m: ChatMessage) => void; styles: MessagesStyles;
}) {
    const { t } = useTranslation();
    const sizes = useSizes();
    const open = pollIsOpen(poll);
    const multi = Number(poll.IsMultiple) === 1;
    const { rows, voters } = pollTally(poll, myID);
    const closeAt = toDate(poll.CloseAt);
    const status = !open ? t('chat.pollClosed') : closeAt ? t('chat.pollClosesAt', { when: whenLabel(closeAt, t) }) : '';
    return (
        <View>
            <Text style={[styles.cardTitle, mine ? styles.cardTitleMine : null]}>📊 {m.Body}</Text>
            <Text style={[styles.pollMeta, mine ? styles.cardMetaMine : null]}>
                {[multi ? t('chat.pollMultiple') : t('chat.pollSingle'), status].filter(Boolean).join(' · ')}
            </Text>
            {/* task 24, PLAN §4.15: every poll says so -- a chat poll too */}
            <Text style={[styles.pollMeta, mine ? styles.cardMetaMine : null, { fontWeight: '700' }]} testID="chat-poll-notice">{t('polls.notice')}</Text>
            {/*
              * Task 54 (§2, §6 16): each option a chosen Row, its count and voters its second line; a tap votes at once, a second
              * tap on my single choice takes it back (a chat poll's vote can be changed, so it does not ask). Offered only while the
              * poll is open AND the conversation may be written (it was tappable in a read-only one and the API refused).
              */}
            <View style={{ gap: sizes.gap, marginTop: sizes.gap / 2 }}>
                {rows.map((r) => (
                    <Row
                        key={r.OptionID}
                        title={r.Text}
                        line={[t('chat.pollVotes', { n: r.Count }), r.VoterIDs.map(nameFor).join(', ')].filter(Boolean).join(' · ')}
                        wrap
                        chosen={r.Mine}
                        disabled={!offered}
                        onPress={() => onVote(poll, nextChoice(poll, myChoice(poll, myID), r.OptionID))}
                        onLongPress={() => onLongPress(m)}
                        testID={`chat-poll-option-${r.OptionID}`}
                    />
                ))}
            </View>
            <Text style={[styles.pollMeta, mine ? styles.cardMetaMine : null, { marginTop: 6, marginBottom: 0 }]}>{t('chat.pollVoted', { n: voters })}</Text>
        </View>
    );
}
