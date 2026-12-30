import React from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useThemedStyles } from '../../providers/ThemeProvider';
import { useAppModeStore } from '../../stores/useAppModeStore';
import { activeClubOf, rolesOf, useClubsStore } from '../../stores/useClubsStore';
import { useMembershipsStore } from '../../stores/useMembershipsStore';
import { readOnlyNote } from '../../utils/readOnlyNote';
import { makeStyles } from './styles';

interface ReadOnlyNoteProps {
    /** The feature as the API names it (GET /clubs `readOnly`): 'medical', 'treasury', 'booking', 'ladder' … */
    feature: string;
    /** The page's one club, when it has one; without it the active club in "Klub", every club of mine in "Moje". */
    clubID?: number | null;
}

/** Task 84: one neutral sentence on top of a page that takes no new entry now (utils/readOnlyNote.ts); nothing otherwise. Never a price or a link. */
export function ReadOnlyNote({ feature, clubID }: ReadOnlyNoteProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const mode = useAppModeStore((s) => s.mode);
    const clubs = useClubsStore((s) => s.clubs);
    const active = useClubsStore((s) => activeClubOf(s));
    const rows = useClubsStore((s) => s.readOnly);
    const memberships = useMembershipsStore((s) => s.memberships);
    if (!rows?.length) return null;
    const names = new Map<number, string>([
        ...memberships.map((m): [number, string] => [Number(m.ClubID), m.ClubName]),
        ...clubs.map((c): [number, string] => [Number(c.ClubID), c.ShortName]),
    ]);
    const note = readOnlyNote({ mode, activeClubID: active?.ClubID ?? null, activeRoles: rolesOf(active), names, rows }, feature, clubID);
    return note ? <Text style={styles.note} testID={`read-only-${feature}`}>{t(note.key, { clubs: note.clubs })}</Text> : null;
}
