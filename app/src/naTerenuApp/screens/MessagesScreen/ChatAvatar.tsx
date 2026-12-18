import React from 'react';
import { Text, View } from 'react-native';
import type { ChatKind } from '@library/services/chatService';

import { useThemedStyles } from '../../providers/ThemeProvider';
import { makeStyles } from './styles';

const KIND_GLYPH: Record<string, string> = { group: '⚽', parents: '👪', staff: '📋', board: '🏛️', custom: '👥', player: '🧒', direct: '💬' };

/** A conversation's picture: a glyph per kind, a person's initial for a direct chat (no photos of people: rule 5). */
export function ChatAvatar({ kind, name, size = 40 }: { kind: ChatKind | string; name?: string; size?: number }) {
    const styles = useThemedStyles(makeStyles);
    const round = { width: size, height: size, borderRadius: size / 2 };
    if (kind === 'direct' && name) return <PersonAvatar name={name} size={size} />;
    return (
        <View style={[styles.avatar, round]}>
            <Text style={{ fontSize: Math.round(size * 0.5) }}>{KIND_GLYPH[kind] ?? '💬'}</Text>
        </View>
    );
}

/** A person: their initial. */
export function PersonAvatar({ name, size = 32 }: { name: string; size?: number }) {
    const styles = useThemedStyles(makeStyles);
    const initial = name.trim().charAt(0).toUpperCase() || '?';
    return (
        <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
            <Text style={[styles.avatarText, { fontSize: Math.round(size * 0.45) }]}>{initial}</Text>
        </View>
    );
}
