import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { meetTime, timeRange, type MyEventRow } from '@library/services/eventsService';

import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';
import { EVENT_KIND_ICON, REPLY_LEVEL_KEY, dayTitle, instantText } from '../../utils/events';
import { answerLine, rsvpButtonsShow } from '../../utils/rsvpView';
import { personLabel, toneColors } from '../../utils/tone';
import { RsvpButtons, type RsvpReasonAsk } from '../RsvpButtons';
import { Tile } from '../Tile';

/**
 * ONE OCCURRENCE FOR ONE OF MY PEOPLE (task 16; task 49 rebuilt it for one hand, docs/LAYOUT-ONE-HAND.md §2 "Raspored and
 * Termin"), as Raspored, Termin's Sljedeći termini and the child's page draw it:
 *   - the head, ONE `Tile` (≥ 76 pt, one target → Termin): the person's colour as its stripe AND THE PERSON'S NAME IN WORDS,
 *     always (before task 49 the name was a 12 pt pill only with Svi; R10), the club (and the day where no heading says it),
 *     the time as its value, the kind's icon and the title, the place and the meeting time; "Otkazano: kiša" turns the tile
 *     into its alert with the word, "Promijenjeno vrijeme ili mjesto" in its tone with its word;
 *   - in the tile, the answer line (utils/rsvpView.ts `answerLine`): "Dolazi · Ana Horvat (roditelj)", "Odgovorite do pon
 *     16. 11. 15:00", or after the deadline "Rok za odgovor je prošao: javite se treneru.";
 *   - under it **Dolazim · Ne dolazim** (components/RsvpButtons, `inCard`, 50 pt) while the API lets me answer
 *     (`rsvpButtonsShow`); Ne dolazim with a reason opens Zašto ne dolazi? through the screen's `onAskReason`.
 * testIDs (e2eTask16ui, e2eTask25ui): `event-<E>-<D>-<M>`, its tile `…-open`, `…-cancelled`, `…-answer` (only once answered),
 * `…-rsvp-yes` / `-no`.
 */
export function EventCard({ row, color, withDay, onOpen, onAnswered, onAskReason }: {
    row: MyEventRow; color: string;
    /** Where no day heading says it (Sljedeći termini, the child's page): the day in the tile's label. */
    withDay?: boolean;
    onOpen: () => void; onAnswered: () => void; onAskReason: (ask: RsvpReasonAsk) => void;
}) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const id = `event-${String(row.EventID)}-${row.OccurDate}-${String(row.MemberID)}`;
    const cancelled = Number(row.Cancelled) === 1;
    const changed = !cancelled && Number(row.Changed) === 1;
    const meet = meetTime(row.StartLocal, row.MeetMinutes);
    const time = timeRange(row.StartLocal, row.EndLocal);
    const title = `${EVENT_KIND_ICON[row.Kind]} ${row.Title}`.trim();
    const where = [title, row.Place, meet ? t('events.meetAt', { time: meet }) : null].filter(Boolean).join(' · ');
    const label = withDay ? `${dayTitle(row.OccurDate)} · ${row.ClubName}` : row.ClubName;
    const name = `${row.MemberName}`.trim();

    const line = answerLine(row);
    const by = (b: { name: string; level: MyEventRow['ByLevel'] } | null) => (b ? ` · ${b.name}${b.level ? ` (${t(REPLY_LEVEL_KEY[b.level])})` : ''}` : '');
    const lineText = line.kind === 'yes' ? `${t('events.answeredYes')}${by(line.by)}`
        : line.kind === 'no' ? `${t('events.answeredNo', { reason: line.reason || '—' })}${by(line.by)}`
            : line.kind === 'open' ? t('events.answerBy', { when: instantText(line.deadlineUtc) })
                : line.kind === 'closed' ? t('events.closed') : null;
    const answered = line.kind === 'yes' || line.kind === 'no';
    const cancelWord = t('events.cancelledBecause', { reason: row.CancelReason || '—' });

    const said = [
        personLabel(name, label, [cancelled ? cancelWord : time, where]), cancelled ? cancelWord : time, cancelled ? `${time} · ${where}` : where,
        changed ? t('events.changed') : null, lineText,
    ].filter(Boolean).join(', ');

    return (
        <View style={{ gap: sizes.gap }} testID={id}>
            <View testID={cancelled ? `${id}-cancelled` : undefined}>
                <Tile
                    label={label}
                    value={cancelled ? null : time}
                    tone={cancelled ? { kind: 'alert', word: cancelWord } : null}
                    context={cancelled ? `${time} · ${where}` : where}
                    person={{ name, color }}
                    onPress={onOpen}
                    accessibilityLabel={said}
                    testID={`${id}-open`}
                >
                    {changed || lineText ? (
                        <View style={styles.slot}>
                            {changed ? <Text style={[styles.changed, { color: toneColors(colors, 'warn').text }]}>{t('events.changed')}</Text> : null}
                            {lineText ? <Text style={styles.answer} testID={answered ? `${id}-answer` : undefined}>{lineText}</Text> : null}
                        </View>
                    ) : null}
                </Tile>
            </View>
            {rsvpButtonsShow(row) ? (
                <RsvpButtons eventID={row.EventID} date={row.OccurDate} memberID={row.MemberID} answer={row.Answer}
                    reasonNeeded={Number(row.RsvpReasonNeeded) === 1} canAnswer onDone={onAnswered} onAskReason={onAskReason}
                    about={[name, title, `${dayTitle(row.OccurDate)} ${time}`].join(' · ')} testID={`${id}-rsvp`} />
            ) : null}
        </View>
    );
}

// The fonts at Srednja: useThemedStyles scales them (stylesheets/sizes.ts); the tile's heights are its own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    slot: { gap: spacing.xs },
    changed: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '700' },
    // The answer line: a second line's grey, textSecondary (never textMuted).
    answer: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
});
