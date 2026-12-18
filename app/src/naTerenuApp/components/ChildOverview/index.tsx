import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { timeRange } from '@library/services/eventsService';
import { useHomeService, type ChildClub, type ChildOverview as Overview } from '@library/services/homeService';

import { EventCard } from '../EventCard';
import type { RsvpReasonAsk } from '../RsvpButtons';
import { Facts } from '../Facts';
import { PageAnswer } from '../PageAnswer';
import { Row } from '../Row';
import { Tile } from '../Tile';
import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useHomeStore } from '../../stores/useHomeStore';
import { usePersonsStore } from '../../stores/usePersonsStore';
import { EVENT_KIND_PLURAL_KEY, percentText } from '../../utils/attendance';
import { cameOf, clubTile, clubTotals, consentsValue, feesValue, guardianRowsShown, personOrderOf } from '../../utils/childrenView';
import { EVENT_KIND_ICON, dayTitle, personColor } from '../../utils/events';
import { money } from '../../utils/fees';
import { MEDICAL_STATUS_KEY, medicalLine } from '../../utils/medical';
import { statusTone } from '../../utils/medicalView';
import { makeStyles } from './styles';

/**
 * THE CHILD'S PAGE (PLAN §2.3; task 25): on Moja djeca › the child, ONE CALL (GET /persons/:id/overview) -- per club the next
 * occurrences (with "Dolazim / Ne dolazim"), the attendance numbers and, FOR A GUARDIAN, the fees with the member card, the medical
 * dates and the consents. The child's other adults are the page's own list (PersonGet). A HELPER (pratnja) gets the schedule and
 * the attendance only: the API sends the other parts as null and the page says why. Read when the page opens and whenever
 * Početna's answer is read again (a socket event): the medical dates here are my own child's (full), not a logged look.
 *
 * **Task 59 for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova", Appendix A.23 item 228; the words
 * utils/childrenView.ts): the read is `useChildOverview` (the same call at the same times), the child's page draws a TILE PER CLUB
 * (`ChildClubTiles`: "NK Primjer · U11", the next occurrence as its line) and each opens THE CLUB'S PAGE (`ChildClubPage`, an inner
 * level of Moja djeca): **Sljedeći termini** -- as on Početna the first two occurrences a tile each with **Dolazim · Ne dolazim**
 * under it, IN THE CHILD'S OWN COLOUR (it was always the first colour) and the child's name, a third a row to Termin --, then rows: **Dolasci** "Ovaj mjesec: 7 od 8 ·
 * 88 %" → its page (`ChildClubAttendance`: the same numbers, per kind too), and for a guardian **Članarina** "Otvoreno: 45,00 €",
 * **Liječnička svjedodžba** with its word ("Vrijedi" / "Uskoro istječe" …; it was a 24 pt row with a dot) and **Privole** "Bez
 * odgovora: 1". A failed read is said with Pokušajte ponovno.
 */
export function useChildOverview(personID: number | null) {
    const { t } = useTranslation('app');
    const svc = useHomeService();
    const homeRead = useHomeStore((x) => x.loadedAt);
    const [data, setData] = useState<Overview | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(async () => {
        if (!personID) return;
        const r = await svc.child(personID);
        if (r.success && r.data) { setData(r.data); setError(null); } else setError(r.error ?? t('childOverview.loadFailed'));
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [personID]);
    useEffect(() => { setData(null); setError(null); }, [personID]);
    useEffect(() => { void load(); }, [load, homeRead]);
    const retry = () => { setError(null); void load(); };
    return { data, error, load, retry };
}

/** The child's colour as Početna and Raspored draw it ([me, ...my children]). */
function useChildColor(personID: number): string {
    const me = usePersonsStore((s) => s.me);
    const children = usePersonsStore((s) => s.children);
    return personColor(personID, personOrderOf(me, children));
}

/** The next occurrence in words, for a club's tile: "sri, 10. 12. · 17:00 – 18:30 · ⚽ Trening U11". */
const nextWords = (e: ChildClub['events'][number]): string => [dayTitle(e.OccurDate), timeRange(e.StartLocal, e.EndLocal), `${EVENT_KIND_ICON[e.Kind]} ${e.Title}`.trim()].join(' · ');

/** On the child's page: a tile per club (or why there is none), each opening its club's page. */
export function ChildClubTiles({ data, error, onRetry, onOpenClub, testID = 'child-overview' }: {
    data: Overview | null; error: string | null; onRetry: () => void; onOpenClub: (memberID: number) => void; testID?: string;
}) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    if (error) return <Row title={error} line={t('schedule.retry')} wrap onPress={onRetry} testID={`${testID}-error`} />;
    if (!data) return <ActivityIndicator style={styles.loading} />;
    return (
        <View style={[styles.flow, { gap: sizes.gap }]} testID={`${testID}-clubs`}>
            {data.clubs.length === 0 ? <Text style={styles.line} testID={`${testID}-none`}>{t('childOverview.noClub')}</Text> : null}
            {data.clubs.map((c) => {
                const tile = clubTile(c, t, nextWords);
                return <Tile key={c.MemberID} label={tile.label} value={tile.value} context={tile.context} onPress={() => onOpenClub(c.MemberID)} testID={`${testID}-${String(c.MemberID)}-open`} />;
            })}
        </View>
    );
}

/** The club's page (an inner level of Moja djeca): the next occurrences with their RSVP, then the rows. */
export function ChildClubPage({ data, memberID, onOpenEvent, onOpenFees, onOpenMembership, onOpenConsents, onAskReason, onAnswered, onOpenAttendance, testID = 'child-overview' }: {
    data: Overview; memberID: number;
    /** What the page opens, from its screen (Moja djeca: App.tsx's callbacks). */
    onOpenEvent: (eventID: number, date?: string) => void;
    onOpenFees: (memberID: number) => void;
    onOpenMembership: (memberID: number) => void;
    onOpenConsents: (memberID: number) => void;
    /** Task 49: Ne dolazim with a reason opens Zašto ne dolazi? as an inner level of its screen (Moja djeca). */
    onAskReason: (ask: RsvpReasonAsk) => void;
    /** An answer was given: the overview is read again (as before). */
    onAnswered: () => void;
    onOpenAttendance: (memberID: number) => void;
    testID?: string;
}) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const personID = data.person.PersonID;
    const color = useChildColor(personID);
    const c = data.clubs.find((x) => x.MemberID === memberID);
    if (!c) return null;
    const id = `${testID}-${String(c.MemberID)}`;
    const helper = !guardianRowsShown(data.level);
    const { month, season } = clubTotals(c);
    const monthWords = cameOf(month, t, percentText);
    const seasonWords = cameOf(season, t, percentText);
    const fees = feesValue(c.fees, t, money);
    const consents = consentsValue(c.consents, t);
    const medTone = statusTone(c.medical);
    return (
        <View style={[styles.flow, { gap: sizes.gap }]} testID={id}>
            <PageAnswer value={c.ClubName} line={[c.Groups, `${data.person.Name} ${data.person.Surname ?? ''}`.trim()].filter(Boolean).join(' · ')} />
            {helper ? <Text style={styles.line} testID={`${testID}-helper`}>{t('childOverview.helperNote')}</Text> : null}

            <Text style={styles.heading} accessibilityRole="header">{t('childOverview.schedule')}</Text>
            {c.events.length === 0 ? <Text style={styles.line}>{t('childOverview.noEvents')}</Text> : null}
            {/* As Početna: the first two a tile each with Dolazim · Ne dolazim, the third a row to Termin (it was a third card). */}
            {c.events.slice(0, 2).map((e) => (
                <EventCard key={`${String(e.EventID)}-${e.OccurDate}`} row={e} color={color} withDay
                    onOpen={() => onOpenEvent(e.EventID, e.OccurDate)} onAnswered={onAnswered} onAskReason={onAskReason} />
            ))}
            {c.events.slice(2, 3).map((e) => (
                <Row key={`${String(e.EventID)}-${e.OccurDate}`} title={nextWords(e)} line={`${data.person.Name}${Number(e.Cancelled) === 1 ? ` · ${t('home.tile.cancelled')}` : ''}`}
                    onPress={() => onOpenEvent(e.EventID, e.OccurDate)} testID={`event-${String(e.EventID)}-${e.OccurDate}-${String(e.MemberID)}-open`} />
            ))}

            {c.attendance ? (
                <Row icon="📋" title={t('childOverview.attendance')} value={monthWords ? `${t('attendance.thisMonth')}: ${monthWords}` : null} valueWrap
                    line={seasonWords ? `${t('attendance.season', { name: String(c.attendance.season?.['Name'] ?? '') })}: ${seasonWords}` : null} wrap
                    onPress={() => onOpenAttendance(c.MemberID)} testID={`${id}-attendance`} />
            ) : <Text style={styles.line} testID={`${id}-attendance`}>{`${t('childOverview.attendance')}: ${t('childOverview.noAttendance')}`}</Text>}

            {!helper ? (
                <>
                    <Row icon="💶" title={t('childOverview.fees')} value={fees.value} valueTone={fees.tone} valueWrap line={t('childOverview.card')}
                        onPress={() => onOpenFees(c.MemberID)} testID={`${id}-fees`} />
                    <Row icon="🩺" title={t('medical.title')}
                        value={c.medical ? t(MEDICAL_STATUS_KEY[c.medical.Status]) : null} valueTone={medTone}
                        line={c.medical ? medicalLine(t, c.medical) : t('childOverview.noMedical')} wrap
                        onPress={() => onOpenMembership(c.MemberID)} testID={`${id}-medical`} />
                    <Row icon="✍️" title={t('childOverview.consents')} value={consents.value} valueTone={consents.tone} valueWrap
                        onPress={() => onOpenConsents(c.MemberID)} testID={`${id}-consents`} />
                </>
            ) : null}
        </View>
    );
}

/** Dolasci of one club (an inner level): this month, the season and per kind -- the overview's own numbers, no other read. */
export function ChildClubAttendance({ data, memberID, testID = 'child-overview' }: { data: Overview; memberID: number; testID?: string }) {
    const { t } = useTranslation('app');
    const c = data.clubs.find((x) => x.MemberID === memberID);
    if (!c || !c.attendance) return null;
    const id = `${testID}-${String(c.MemberID)}`;
    const { month, season } = clubTotals(c);
    const items: Array<readonly [string, string, null, string | undefined]> = [
        [t('attendance.thisMonth'), cameOf(month, t, percentText) ?? '—', null, `${id}-att-month`],
        [t('attendance.season', { name: String(c.attendance.season?.['Name'] ?? '') }), cameOf(season, t, percentText) ?? '—', null, `${id}-att-season`],
        ...(c.attendance.kinds.length > 1 ? c.attendance.kinds.map((k) => [
            t(EVENT_KIND_PLURAL_KEY[String(k['Kind'])] ?? 'app:attendance.kind.other'), cameOf(k, t, percentText) ?? '—', null, undefined,
        ] as const) : []),
    ];
    return (
        <>
            <PageAnswer value={c.ClubName} line={`${data.person.Name} ${data.person.Surname ?? ''}`.trim()} />
            <Facts items={items} testID={`${id}-att`} />
        </>
    );
}
