import React from 'react';
import { ActivityIndicator, Image, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { CHAT_LIMITS, type ChatMessage } from '@library/services/chatService';

import { RoundButton } from '../../components/RoundButton';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useHoldRestart } from '../../stores/useSavingStore';
import { previewText } from '../../utils/chatView';
import type { PickedFile } from '../../utils/pickAttachment';
import { makeStyles } from './styles';

interface Props {
    /** The text being written. It lives in the thread (task 54), so leaving with it can ask "Odbaciti poruku?". */
    draft: string;
    onDraft: (text: string) => void;
    /** Picked pictures waiting to go with the text as their caption -- one message. */
    staged: PickedFile[];
    onUnstage: (index: number) => void;
    /** RULE 6: the children of this conversation without the "internal photos" consent (names), shown while pictures wait. */
    missing: string[];
    /** The picker is open. */
    picking: boolean;
    /** A send is on its way. */
    busy: boolean;
    replyTo: ChatMessage | null;
    onClearReply: () => void;
    onSend: () => void;
    /** ＋ Dodaj: the attach page (Kamera · Galerija · Anketa), an inner level of the thread. */
    onOpenAttach: () => void;
}

/**
 * The bottom of a thread (weAndMe's Composer; task 54 on the one-hand blocks, docs/LAYOUT-ONE-HAND.md §2 "The composer"):
 * ＋ Dodaj and ↑ Pošalji as 44 pt round buttons 10 apart from the field, the field at least the bottom button's height (50
 * at Srednja), the reply bar's ✕ and each picked picture's ✕ 44 pt. In a conversation with minors the club decides about
 * pictures (rule 6): the check comes first (the thread runs it before the picker), and the children without the consent are
 * named above the thumbnails, word for word as before.
 */
export function Composer({ draft, onDraft, staged, onUnstage, missing, picking, busy, replyTo, onClearReply, onSend, onOpenAttach }: Props) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    // Task 37: a restart into an over-the-air update waits while a message or pictures wait here to be sent.
    useHoldRestart(draft.trim() !== '' || staged.length > 0);

    const canSend = !busy && (draft.trim() !== '' || staged.length > 0);
    // The round buttons sit level with a one-line field and stay at its bottom as it grows.
    const level = { paddingBottom: Math.max(0, (sizes.heights.bottomButton - sizes.heights.roundButton) / 2) };

    return (
        <View style={[styles.composerWrap, { paddingBottom: Math.max(insets.bottom, sizes.gap), gap: sizes.gap / 2 }]}>
            {replyTo ? (
                <View style={[styles.replyBar, { gap: sizes.gap }]}>
                    <View style={styles.replyBarBody}>
                        <Text style={styles.quoteName}>{t('chat.replyingTo', { name: replyTo.FromName || t('chat.someone') })}</Text>
                        <Text style={styles.quoteText} numberOfLines={1}>{previewText(replyTo.Kind, replyTo.Body, Number(replyTo.IsDeleted ?? 0) === 1, t)}</Text>
                    </View>
                    <RoundButton glyph="✕" label={t('chat.replyCancel')} onPress={onClearReply} testID="chat-reply-cancel" />
                </View>
            ) : null}

            {staged.length > 0 && missing.length > 0 ? (
                <View style={styles.notice} testID="chat-photo-consent">
                    <Text style={styles.noticeText}>{t('chat.photoConsentMissing', { names: missing.join(', ') })}</Text>
                </View>
            ) : null}

            {staged.length > 0 || picking ? (
                <ScrollView horizontal contentContainerStyle={[styles.stagedRow, { gap: sizes.gap }]} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                    {staged.map((f, i) => (
                        <View key={`${f.uri}-${i}`} style={[styles.stagedItem, { gap: sizes.gap / 2 }]}>
                            <Image source={{ uri: f.uri }} style={styles.stagedThumb} accessibilityLabel={t('chat.photoOf', { n: i + 1, total: staged.length })} />
                            <RoundButton glyph="✕" label={t('chat.photoRemove')} onPress={() => onUnstage(i)} testID={`chat-photo-remove-${i}`} />
                        </View>
                    ))}
                    {picking ? <ActivityIndicator style={styles.stagedThumb} /> : null}
                </ScrollView>
            ) : null}

            <View style={[styles.composer, { gap: sizes.gap }]}>
                <View style={level}>
                    <RoundButton glyph="+" label={t('chat.attach')} onPress={onOpenAttach} disabled={busy} testID="chat-attach" />
                </View>
                <TextInput
                    style={[styles.composerInput, { minHeight: sizes.heights.bottomButton }]}
                    value={draft}
                    onChangeText={onDraft}
                    placeholder={staged.length > 0 ? t('chat.captionPlaceholder') : t('chat.placeholder')}
                    placeholderTextColor={colors.textMuted}
                    multiline
                    maxLength={CHAT_LIMITS.body}
                    accessibilityLabel={staged.length > 0 ? t('chat.captionPlaceholder') : t('chat.placeholder')}
                    testID="chat-input"
                />
                <View style={level}>
                    <RoundButton glyph="↑" label={t('chat.send')} onPress={onSend} filled busy={busy} disabled={!canSend} testID="chat-send" />
                </View>
            </View>
        </View>
    );
}
