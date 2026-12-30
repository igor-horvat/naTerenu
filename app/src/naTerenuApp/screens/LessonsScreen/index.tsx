import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { formatEur } from '@library/services/feesService';
import { useLessonsService, type LessonBookAnswer, type LessonFreeSlot, type LessonOptionsAnswer, type MyLessonRow } from '@library/services/lessonsService';

import type { HelpArticleID } from '../../assets/helpContent';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { ReadOnlyNote } from '../../components/ReadOnlyNote';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import { addDays as addIsoDays, dateInWords, todayIso, weekdayName } from '../../utils/dateStep';
import {
    LESSONS_WHAT_IS, emptyLessonDraft, freeSlotRow, lessonBookBody, lessonBookReason, lessonClubs, lessonCoaches, lessonRow, lessonSteps, lessonTypes,
    lessonWhom, nextLessonStep, packRow, payChoices, payWords, priceLine, samePay, timeRange, typeOf, type LessonDraft, type LessonPay, type LessonStep,
} from '../../utils/lessonView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

interface LessonsScreenProps {
    onClose: () => void;
    onOpenLesson: (lessonID: number) => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

type Level = LessonStep | 'done';
/** The free times a member is offered: the next four weeks. */
const FREE_DAYS = 27;
/** My lessons on the list: the next eight weeks (the API's window is 62 days at most). */
const MINE_DAYS = 56;

/**
 * "MOJE" ☰ › PRIVATNI SATI (/privatni-sati; PLAN §4.19 step 4; task 72): my lessons and my children's coming up, my packs (what is
 * left, until when), and **Rezerviraj sat**, ONE QUESTION PER SCREEN -- Koji klub? (several), **Kod koga?** (the coaches the board
 * marked Daje privatne sate), **Koji sat?** (the coach's types and the club's), **Za koga?** (my own record, my child as a guardian;
 * never a helper: the API sends none), **Kada?** (the coach's free times in the next four weeks; a coach who may not take this minor
 * is refused with the API's neutral sentence), **Kako plaćate?** (from a pack I have -- "ostalo 4" --, a single lesson, or buying a
 * pack with it), the summary with the price, **Rezerviraj**. A question with one answer is skipped. The coach gets an alert and a
 * push; the lesson is in both Rasporeds. The API decides again on every call; nothing here is a rule of its own (utils/lessonView.ts).
 */
export default function LessonsScreen({ onClose, onOpenLesson, onOpenWhatIs, onOpenHelp }: LessonsScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const svc = useLessonsService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const locale = dateLocale();
    const lang: 'hr' | 'en' = locale.startsWith('en') ? 'en' : 'hr';
    const today = todayIso();

    const [options, setOptions] = useState<LessonOptionsAnswer | null>(null);
    const [mine, setMine] = useState<MyLessonRow[]>([]);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [draft, setDraft] = useState<LessonDraft>(() => emptyLessonDraft());
    const [levels, setLevels] = useState<Level[]>([]);
    const [fromSummary, setFromSummary] = useState(false);
    const [slots, setSlots] = useState<LessonFreeSlot[] | null>(null);
    const [slotsError, setSlotsError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<LessonBookAnswer | null>(null);

    // ── reading ──────────────────────────────────────────────────────────────────────────────────────────────────────────
    const load = useCallback(async () => {
        const [o, m] = await Promise.all([svc.options(), svc.mine(today, addIsoDays(today, MINE_DAYS))]);
        if (o.success && o.data) { setOptions(o.data); setLoadError(null); } else setLoadError(o.error ?? t('lessons.loadFailed'));
        if (m.success && m.data) setMine(m.data.lessons ?? []);
        // svc is a fresh object every render; the day is the input
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [today]);
    useEffect(() => { void load(); }, [load, bump]);

    const loadSlots = useCallback(async (d: LessonDraft) => {
        if (!d.clubID || !d.coachUserID || !d.typeID) return;
        setSlots(null); setSlotsError(null);
        const r = await svc.free(d.clubID, d.coachUserID, d.typeID, d.forMemberID, today, addIsoDays(today, FREE_DAYS));
        if (r.success && r.data) setSlots(r.data.slots ?? []); else { setSlots([]); setSlotsError(r.error ?? t('lessons.loadFailed')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [today]);

    // ── the walk ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const clubs = lessonClubs(options);
    /** Every question with exactly one answer is answered (the club, the coach, the type, for whom). */
    const autofill = (d: LessonDraft): LessonDraft => {
        let x = d;
        if (!x.clubID && clubs.length === 1) x = { ...x, clubID: Number(clubs[0].ClubID) };
        const coaches = lessonCoaches(options, x.clubID);
        if (x.clubID && !x.coachUserID && coaches.length === 1) x = { ...x, coachUserID: Number(coaches[0].CoachUserID) };
        const types = lessonTypes(options, x.clubID, x.coachUserID);
        if (x.coachUserID && !x.typeID && types.length === 1) x = { ...x, typeID: Number(types[0].TypeID) };
        const whom = lessonWhom(options, x.clubID);
        if (x.clubID && !x.forMemberID && whom.length === 1) x = { ...x, forMemberID: Number(whom[0].MemberID) };
        return x;
    };
    const stepsOf = (d: LessonDraft): LessonStep[] => lessonSteps({
        clubs: clubs.length, coaches: lessonCoaches(options, d.clubID).length, types: lessonTypes(options, d.clubID, d.coachUserID).length,
        whom: lessonWhom(options, d.clubID).length, pays: d.slotID ? payChoices(options, d).length : 2,
    });
    const steps = stepsOf(draft);
    const top = levels[levels.length - 1];

    const start = () => {
        const d = autofill(emptyLessonDraft());
        setDraft(d); setError(null); setDone(null); setFromSummary(false);
        const first = stepsOf(d)[0];
        if (first === 'when') void loadSlots(d);
        setLevels([first]);
    };
    const answered = (at: LessonStep, p: Partial<LessonDraft>) => {
        let d: LessonDraft = { ...draft, ...p };
        // A changed answer clears what hangs on it.
        if (p.clubID !== undefined && p.clubID !== draft.clubID) d = { ...emptyLessonDraft(p.clubID) };
        if (p.coachUserID !== undefined && p.coachUserID !== draft.coachUserID) d = { ...d, typeID: 0, slotID: 0, slotStart: '', slotEnd: '', pay: null };
        if ((p.typeID !== undefined && p.typeID !== draft.typeID) || (p.forMemberID !== undefined && p.forMemberID !== draft.forMemberID)) d = { ...d, slotID: 0, slotStart: '', slotEnd: '', pay: null };
        d = autofill(d);
        if (d.slotID && !d.pay) d = { ...d, pay: payChoices(options, d)[0] ?? { kind: 'single' } };
        setDraft(d); setError(null);
        const walk = stepsOf(d);
        // Back to the summary when it came from there and nothing after this answer needs asking again.
        const next = fromSummary && (at === 'pay' || at === 'when' || (d.slotID && at !== 'club')) ? 'summary' : nextLessonStep(walk, at);
        if (next === 'when') void loadSlots(d);
        if (fromSummary && next === 'summary') { setLevels((l) => l.slice(0, l.lastIndexOf('summary') + 1)); setFromSummary(false); return; }
        setFromSummary(false);
        setLevels((l) => [...l, next]);
    };
    const back = () => { setError(null); setLevels((l) => l.slice(0, -1)); };
    const openFromSummary = (s: LessonStep) => { setFromSummary(true); if (s === 'when') void loadSlots(draft); setLevels((x) => [...x, s]); };

    const book = async () => {
        if (busy || lessonBookReason(draft)) return;
        setBusy(true); setError(null);
        const r = await svc.book(lessonBookBody(draft));
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('lessons.failed')); return; }
        setDone(r.data);
        setLevels((l) => [...l, 'done']);
        void load();
    };

    // ── the words ──────────────────────────────────────────────────────────────────────────────────────────────────────
    const header = (onBack: () => void) => <ScreenHeader title={t('lessons.title')} back={{ label: t('common.back'), onPress: onBack }} />;
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;
    const errorLine = (e: string | null, testID: string) => (e ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={testID}>{e}</Text>
    ) : null);
    const weekday = (iso: string) => {
        const w = weekdayName(iso, locale) ?? '';
        return w.charAt(0).toLocaleUpperCase() + w.slice(1);
    };
    const clubName = clubs.find((c) => Number(c.ClubID) === draft.clubID)?.ClubName ?? '';
    const coachName = lessonCoaches(options, draft.clubID).find((c) => Number(c.CoachUserID) === draft.coachUserID)?.Name ?? '';
    const type = typeOf(options, draft.typeID);
    const whomOf = (memberID: number) => {
        const m = lessonWhom(options, draft.clubID).find((x) => Number(x.MemberID) === memberID) ?? (options?.members ?? []).find((x) => Number(x.MemberID) === memberID);
        if (!m) return '';
        const name = `${m.Name} ${m.Surname}`.trim();
        return m.Level === 'own' ? t('lessons.me', { name }) : name;
    };
    const typeLine = (ty: NonNullable<typeof type>) => [t('lessons.minutes', { n: Number(ty.Minutes) }),
        Number(ty.MaxPlayers) > 1 ? t('lessons.playersUpTo', { n: Number(ty.MaxPlayers) }) : null,
        Number(ty.PriceCents) > 0 ? formatEur(Number(ty.PriceCents), lang) : t('lessons.free')].filter(Boolean).join(' · ');
    const upcoming = mine.filter((r) => r.StartLocal.slice(0, 10) >= today);
    const canBook = clubs.some((c) => lessonCoaches(options, Number(c.ClubID)).length > 0);

    const renderLevel = (l: Level): React.ReactNode => {
        switch (l) {
            case 'club':
                return (
                    <Page header={header(back)} testID="lessons-club-page">
                        {question(t('lessons.whichClub'))}
                        {clubs.map((c) => (
                            <Choice key={c.ClubID} label={c.ClubName} chosen={draft.clubID === Number(c.ClubID)} onPress={() => answered('club', { clubID: Number(c.ClubID) })}
                                testID={`lessons-club-${String(c.ClubID)}`} />
                        ))}
                    </Page>
                );
            case 'coach': {
                const coaches = lessonCoaches(options, draft.clubID);
                return (
                    <Page header={header(back)} testID="lessons-coach-page">
                        {question(t('lessons.coachQuestion'))}
                        {coaches.length === 0 ? <Text style={styles.line} testID="lessons-no-coach">{t('lessons.noCoaches')}</Text> : null}
                        {coaches.map((c) => (
                            <Choice key={c.CoachUserID} label={c.Name} chosen={draft.coachUserID === Number(c.CoachUserID)}
                                onPress={() => answered('coach', { coachUserID: Number(c.CoachUserID) })} testID={`lessons-coach-${String(c.CoachUserID)}`} />
                        ))}
                    </Page>
                );
            }
            case 'type': {
                const types = lessonTypes(options, draft.clubID, draft.coachUserID);
                return (
                    <Page header={header(back)} testID="lessons-type-page">
                        {question(t('lessons.typeQuestion'))}
                        {types.length === 0 ? <Text style={styles.line}>{t('lessons.noTypes')}</Text> : null}
                        {types.map((ty) => (
                            <Choice key={ty.TypeID} label={ty.Name} line={typeLine(ty)} chosen={draft.typeID === Number(ty.TypeID)}
                                onPress={() => answered('type', { typeID: Number(ty.TypeID) })} testID={`lessons-type-${String(ty.TypeID)}`} />
                        ))}
                    </Page>
                );
            }
            case 'whom': {
                const whom = lessonWhom(options, draft.clubID);
                return (
                    <Page header={header(back)} testID="lessons-whom-page">
                        {question(t('lessons.whomQuestion'))}
                        {whom.length === 0 ? <Text style={styles.line}>{t('lessons.noWhom')}</Text> : null}
                        {whom.map((m) => (
                            <Choice key={m.MemberID} label={whomOf(Number(m.MemberID))} chosen={draft.forMemberID === Number(m.MemberID)}
                                onPress={() => answered('whom', { forMemberID: Number(m.MemberID) })} testID={`lessons-whom-${String(m.MemberID)}`} />
                        ))}
                    </Page>
                );
            }
            case 'when':
                return (
                    <Page header={header(back)} refreshing={false} onRefresh={() => void loadSlots(draft)} testID="lessons-when-page">
                        {question(t('lessons.whenQuestion'))}
                        <Text style={styles.line}>{[coachName, type?.Name].filter(Boolean).join(' · ')}</Text>
                        {slots === null ? <ActivityIndicator style={styles.loading} /> : null}
                        {errorLine(slotsError, 'lessons-when-error')}
                        {slots && slots.length === 0 && !slotsError ? <Text style={styles.line} testID="lessons-no-free">{t('lessons.noFree')}</Text> : null}
                        {(slots ?? []).map((s) => {
                            const v = freeSlotRow(s, weekday(s.StartLocal.slice(0, 10)), t);
                            return (
                                <Row key={s.SlotID} title={v.title} line={v.line} chosen={draft.slotID === Number(s.SlotID)}
                                    onPress={() => answered('when', { slotID: Number(s.SlotID), slotStart: s.StartLocal, slotEnd: s.EndLocal, placeName: s.PlaceName })}
                                    testID={`lessons-slot-${String(s.SlotID)}`} />
                            );
                        })}
                    </Page>
                );
            case 'pay':
                return (
                    <Page header={header(back)} testID="lessons-pay-page">
                        {question(t('lessons.payQuestion'))}
                        {payChoices(options, draft).map((p: LessonPay) => {
                            const w = payWords(p, options, draft, t, lang);
                            const id = p.kind === 'pack' ? `pack-${String(p.PackID)}` : p.kind === 'offer' ? `offer-${String(p.OfferID)}` : 'single';
                            return <Choice key={id} label={w.title} line={w.line} chosen={samePay(draft.pay, p)} onPress={() => answered('pay', { pay: p })} testID={`lessons-pay-${id}`} />;
                        })}
                    </Page>
                );
            case 'summary': {
                const why = lessonBookReason(draft);
                const pay = draft.pay ?? { kind: 'single' as const };
                const rows: Array<{ step: LessonStep; title: string; value: string }> = [
                    { step: 'club', title: t('lessons.sumClub'), value: clubName },
                    { step: 'coach', title: t('lessons.sumCoach'), value: coachName || '—' },
                    { step: 'type', title: t('lessons.sumType'), value: type?.Name ?? '—' },
                    { step: 'whom', title: t('lessons.sumWhom'), value: draft.forMemberID ? whomOf(draft.forMemberID) : '—' },
                    { step: 'when', title: t('lessons.sumWhen'), value: draft.slotStart ? `${weekday(draft.slotStart.slice(0, 10))} ${timeRange(draft.slotStart, draft.slotEnd)}` : '—' },
                    { step: 'pay', title: t('lessons.sumPay'), value: payWords(pay, options, draft, t, lang).title },
                ];
                return (
                    <Page header={header(back)} testID="lessons-summary-page"
                        bottom={<BottomButton label={busy ? t('lessons.booking') : t('lessons.book')} busy={busy} disabled={!!why} reason={why ? t(why) : null}
                            onPress={() => { void book(); }} testID="lessons-send" />}>
                        <PageAnswer value={draft.slotStart ? timeRange(draft.slotStart, draft.slotEnd) : '—'}
                            line={[draft.slotStart ? dateInWords(draft.slotStart.slice(0, 10), locale) : null, draft.placeName || t('lessons.noCourt')].filter(Boolean).join(' · ')}
                            testID="lessons-summary-answer" />
                        {rows.filter((r) => steps.includes(r.step) || r.step === 'when').map((r) => (
                            <Row key={r.step} title={r.title} value={r.value} valueWrap onPress={() => openFromSummary(r.step)} testID={`lessons-sum-${r.step}`} />
                        ))}
                        <Facts items={[[t('lessons.price'), priceLine(draft, options, t, lang), null, 'lessons-price']]} testID="lessons-price-facts" />
                        {errorLine(error, 'lessons-error')}
                        <Text style={styles.line}>{t('lessons.cancelRule', { n: Number(clubs.find((c) => Number(c.ClubID) === draft.clubID)?.CancelHours ?? 24) })}</Text>
                    </Page>
                );
            }
            case 'done':
                return (
                    <Page header={header(onClose)} testID="lessons-done-page"
                        bottom={<BottomButton label={t('lessons.see')} onPress={() => { if (done) { setLevels([]); onOpenLesson(Number(done.LessonID)); } }} testID="lessons-done-open"
                            beside={{ label: t('lessons.done'), look: 'secondary', onPress: () => setLevels([]), testID: 'lessons-done-close' }} />}>
                        <PageAnswer tone={{ kind: 'good', word: t('lessons.bookedWord') }}
                            line={[draft.slotStart ? `${weekday(draft.slotStart.slice(0, 10))} ${timeRange(draft.slotStart, draft.slotEnd)}` : null, coachName].filter(Boolean).join(' · ')}
                            testID="lessons-done" />
                        {done && done.PackID ? <Text style={styles.line} testID="lessons-done-pack">{t('lessons.doneFromPack', { n: Number(done.PackLeft ?? 0) })}</Text> : null}
                        <Text style={styles.line}>{t('lessons.doneLine')}</Text>
                    </Page>
                );
            default:
                return null;
        }
    };

    const listLevel = (
        <View style={styles.container}>
            <Page header={header(onClose)} refreshing={false} onRefresh={() => void load()} testID="lessons-page"
                bottom={canBook ? <BottomButton label={t('lessons.book')} onPress={start} testID="lessons-book" /> : null}>
                <ReadOnlyNote feature="lessons" />
                {!options && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="lessons-load-error" /> : null}
                {options ? (
                    <>
                        {clubs.length === 0 ? <Text style={styles.line} testID="lessons-no-club">{t('lessons.noClub')}</Text> : null}
                        <Text style={styles.heading} accessibilityRole="header">{t('lessons.mineHeading')}</Text>
                        {upcoming.length === 0 ? <Text style={styles.line} testID="lessons-none">{t('lessons.noneYet')}</Text> : null}
                        {upcoming.map((r) => {
                            const v = lessonRow(r, t);
                            return (
                                <Row key={`${String(r.LessonID)}-${r.Role}-${String(r.MemberID ?? 0)}`} icon="🎾"
                                    title={`${weekday(r.StartLocal.slice(0, 10))} · ${v.title}`} line={v.line} value={v.value} valueTone={v.tone}
                                    onPress={() => onOpenLesson(r.LessonID)} testID={`lessons-row-${String(r.LessonID)}`} />
                            );
                        })}
                        {(options.packs ?? []).length > 0 ? <Text style={styles.heading} accessibilityRole="header">{t('lessons.packsHeading')}</Text> : null}
                        {(options.packs ?? []).map((p) => {
                            const m = (options.members ?? []).find((x) => Number(x.MemberID) === Number(p.MemberID));
                            const v = packRow(p, m ? `${m.Name} ${m.Surname}`.trim() : '', t);
                            return <Facts key={p.PackID} items={[[v.title, v.line]]} testID={`lessons-pack-${String(p.PackID)}`} />;
                        })}
                        <WhatIsRow name="lessons.title" texts={[...LESSONS_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="lessons-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    // Each page over the one before it, nested: the swipe, Android's back, Esc and VoiceOver's Z go back one at a time.
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={levels[i] === 'done' ? () => setLevels([]) : back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="lessons-screen">
            <SwipeBackWrapper parent={listLevel} onBack={back}>
                {levels.length > 0 && top ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 72: on the one-hand blocks; the fonts at Srednja (useThemedStyles scales them), every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
});
