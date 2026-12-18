import React, { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { BottomButton } from '../../components/BottomButton';
import { PrivateImage } from '../../components/PrivateImage';
import { RoundButton } from '../../components/RoundButton';
import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { chatPhotoPath } from '@library/services/chatService';
import { pageAt, photoButtons, photoCounter, photoStep } from '../../utils/photoViewer';
import { makeStyles } from './styles';

export interface ViewerState { photoIDs: number[]; index: number; caption: string; }

interface Props {
    state: ViewerState | null;
    onClose: () => void;
}

/**
 * A message's pictures full screen (task 18; task 55 for one hand, docs/LAYOUT-ONE-HAND.md §2 "The photo viewer"): ✕ Zatvori a
 * 44 pt round button (`chat-photo-close`; it was ≈ 30 pt), "2 / 5", and with several pictures ‹ Prethodna · Sljedeća › at the
 * bottom (`chat-photo-prev`, `chat-photo-next`; the pages turned only by a swipe, which the web hardly has: the swipe stays), the
 * caption above them, and a picture that cannot be loaded says so (it stayed black). A tap on a picture still closes it, as
 * before. Each is streamed by the API to members of that chat only (PrivateImage sends the session's headers). The order of the
 * pages and the counter: utils/photoViewer.ts.
 */
export function PhotoViewer({ state, onClose }: Props) {
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const { width, height } = useWindowDimensions();
    const [page, setPage] = useState(0);
    const [failed, setFailed] = useState<number[]>([]);
    const scrollRef = useRef<ScrollView | null>(null);

    useEffect(() => {
        if (!state) { return; }
        setPage(state.index);
        setFailed([]);
        // After the layout, or the scroll lands on page 0.
        const id = setTimeout(() => scrollRef.current?.scrollTo({ x: state.index * width, animated: false }), 0);
        return () => clearTimeout(id);
    }, [state, width]);

    const count = state?.photoIDs.length ?? 0;
    const buttons = photoButtons(page, count);
    const counter = photoCounter(page, count);
    const go = (dir: -1 | 1) => {
        const next = photoStep(page, count, dir);
        setPage(next);
        scrollRef.current?.scrollTo({ x: next * width, animated: true });
    };
    return (
        <Modal visible={state !== null} transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.viewer} testID="chat-photo-viewer">
                <ScrollView
                    ref={scrollRef}
                    horizontal
                    pagingEnabled
                    showsHorizontalScrollIndicator={false}
                    onMomentumScrollEnd={(e) => setPage(pageAt(e.nativeEvent.contentOffset.x, width, count))}
                >
                    {(state?.photoIDs ?? []).map((id, i) => (
                        <TouchableOpacity key={id} activeOpacity={1} onPress={onClose} style={[styles.viewerPage, { width, height }]}
                            accessibilityRole="image" accessibilityLabel={t('chat.photoOf', { n: i + 1, total: count })}>
                            <PrivateImage path={chatPhotoPath(id)} style={styles.viewerImage} resizeMode="contain"
                                onError={() => setFailed((f) => (f.includes(id) ? f : [...f, id]))}
                                onLoad={() => setFailed((f) => f.filter((x) => x !== id))} />
                            {failed.includes(id) ? (
                                <Text style={styles.viewerFailed} accessibilityLiveRegion="polite" testID={`chat-photo-failed-${id}`}>{t('chat.photoLoadFailed')}</Text>
                            ) : null}
                        </TouchableOpacity>
                    ))}
                </ScrollView>
                <View style={[styles.viewerTop, { top: insets.top + sizes.gap }]}>
                    <Text style={styles.viewerCount} accessibilityLabel={counter ? t('chat.photoOf', { n: page + 1, total: count }) : undefined}
                        testID="chat-photo-count">{counter}</Text>
                    <RoundButton glyph="✕" label={t('chat.close')} onPress={onClose} testID="chat-photo-close" />
                </View>
                <View style={[styles.viewerBottom, { bottom: insets.bottom + sizes.gap }]}>
                    {state?.caption ? <Text style={styles.viewerCaption} numberOfLines={4}>{state.caption}</Text> : null}
                    {buttons.shown ? (
                        <BottomButton
                            label={t('chat.photoNext')} look="secondary" disabled={!buttons.next} onPress={() => go(1)} testID="chat-photo-next"
                            beside={{ label: t('chat.photoPrev'), look: 'secondary', disabled: !buttons.prev, onPress: () => go(-1), testID: 'chat-photo-prev' }}
                        />
                    ) : null}
                </View>
            </View>
        </Modal>
    );
}
