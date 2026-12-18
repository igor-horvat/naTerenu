import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useBackgroundService, type BackgroundMine } from '@library/services/backgroundService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Facts } from '../../components/Facts';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { levelBack } from '../../utils/announcementView';
import { BACKGROUND_MINE_WHAT_IS, bgAnswer, bgBanLines, bgCheckLines, bgLook, bgRows } from '../../utils/backgroundMineView';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/**
 * ☰ › POSEBNO UVJERENJE (/posebno-uvjerenje; PLAN §4.13 step 4 "the person sees their own record and who looked at it"; task
 * 21): what each club recorded about MY criminal-record certificate -- only the dates and "uredno" --, a ban if there is one (its
 * kind, "od", the dated steps; never an offence: there is none), the clubs whose list I am on (a volunteer, a driver), and WHO
 * LOOKED: every look at my record by the club's president or secretary, by name, role, day and app. My own look is not logged.
 *
 * **Task 63 rebuilt it for one hand** ("Moje" ☰ › Više; docs/LAYOUT-ONE-HAND.md §2 "The board's records", Appendix A.28 items
 * 263–265; its rules utils/backgroundMineView.ts): THE ANSWER (`background-mine-answer`: the clubs' lists, or
 * `background-mine-empty`'s sentence); **Što je klub upisao** (`background-mine-checks`), **Zabrana rada s djecom**
 * (`background-mine-bans`, only when there is one) and **Tko je gledao** (`background-mine-looks`) as rows → their pages
 * (`background-mine-<checks|bans|looks>-page`, each item `background-mine-check-<id>`, `-ban-<id>`, `-look-<id>`); the footnote in
 * Što je ovo? (`background-mine-what-is`); a failed read a retry row (`background-mine-error`); the pull kept. Read only; the
 * look's time on the phone's clock, day and hour (the day was UTC's).
 */
interface BackgroundMineScreenProps {
    onClose: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The page's inner levels: what the clubs recorded, the bans, who looked. */
type BgLevel = 'checks' | 'bans' | 'looks';

export default function BackgroundMineScreen({ onClose, onOpenWhatIs, onOpenHelp }: BackgroundMineScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const svc = useBackgroundService();
    const [data, setData] = useState<BackgroundMine | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [levels, setLevels] = useState<BgLevel[]>([]);
    const load = useCallback(async () => {
        const r = await svc.mine();
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('background.loadFailed')); }
        setLoading(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);

    const back = () => {
        const b = levelBack(levels);
        if (b === 'close') onClose(); else setLevels(b);
    };
    const header = (onBack: () => void) => <ScreenHeader title={t('background.title')} back={{ label: t('common.back'), onPress: onBack }} />;
    const answer = data ? bgAnswer(data, t) : null;

    // ── The page ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const mainLevel = (
        <View style={styles.container}>
            <Page header={header(onClose)} refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }}>
                {loading && !data ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="background-mine-error" /> : null}
                {answer ? <PageAnswer value={answer.value} line={answer.line} testID={answer.value ? 'background-mine-answer' : 'background-mine-empty'} /> : null}
                {data ? (
                    <View style={[styles.group, { gap: sizes.gap }]}>
                        {bgRows(data, t).map((r) => (
                            <Row key={r.key} title={r.title} line={r.line} wrap value={r.value} valueTone={r.tone} onPress={() => setLevels([r.key])} testID={`background-mine-${r.key}`} />
                        ))}
                    </View>
                ) : null}
                <WhatIsRow name="background.title" texts={BACKGROUND_MINE_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="background-mine-what-is" />
            </Page>
        </View>
    );

    // ── Its pages, each with today's lines ───────────────────────────────────────────────────────────────────────────────
    const levelOf = (l: BgLevel): React.ReactNode => {
        const d = data;
        let body: React.ReactNode = null;
        let title = '';
        if (l === 'checks') {
            title = t('background.checksTitle');
            body = (d?.checks ?? []).map((c) => (
                <Facts key={c.BackgroundCheckID} items={[[c.ClubName, bgCheckLines(c, t).join('\n')]]} testID={`background-mine-check-${String(c.BackgroundCheckID)}`} />
            ));
        } else if (l === 'bans') {
            title = t('background.bansTitle');
            body = (d?.bans ?? []).map((b) => (
                <Facts key={b.BanID} items={[[b.ClubName, bgBanLines(b, t).join('\n'), b.LiftedAt ? null : 'bad']]} testID={`background-mine-ban-${String(b.BanID)}`} />
            ));
        } else {
            title = t('background.looksTitle');
            body = (
                <Facts items={(d?.looks ?? []).map((x) => { const v = bgLook(x, t); return [v.title, v.line, null, `background-mine-look-${String(x.LogID)}`] as const; })} />
            );
        }
        return (
            <View style={styles.container}>
                <Page header={header(back)} testID={`background-mine-${l}-page`}>
                    <PageAnswer value={title} />
                    <View style={[styles.group, { gap: sizes.gap }]}>{body}</View>
                </Page>
            </View>
        );
    };

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={levelOf(levels[i])} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="background-mine-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
