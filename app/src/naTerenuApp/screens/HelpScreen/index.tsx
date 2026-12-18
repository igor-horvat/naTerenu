import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Choice } from '../../components/Choice';
import { Page } from '../../components/Page';
import { RoundButton } from '../../components/RoundButton';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useUserSettingsStore } from '../../stores/useUserSettingsStore';
import { useHelpStore } from '../../stores/useHelpStore';
import {
    HELP_ARTICLES, HELP_GROUPS, findHelpArticle, articlesInGroup,
    type HelpArticle, type HelpArticleID,
} from '../../assets/helpContent';
import {
    HELP_WHAT_IS, feedbackMailUrl, feedbackState, helpMatches, helpRow, helpSearchLine, seeAlsoOf, stepLines,
} from '../../utils/helpView';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/**
 * ☰ › POMOĆ, Postavke › Kako koristiti aplikaciju, the ❓ in the headers, and every "Kako: …" row (`help`, `/pomoc`; everyone,
 * offline too). Ported from busLine. Two views off one component: with no `articleId` the index, with one that article; they
 * are separate stack entries (App.tsx `case 'help'`), so Back and the swipe behave as everywhere else. The copy is the `help`
 * texts, the structure assets/helpContent.ts; nothing calls the API (the articles are bundled), so it works offline.
 *
 * **Task 64 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć", Appendix A.34 items 314–316; its
 * rules utils/helpView.ts): the index (`help-screen`): ‹ Natrag, "Pomoć"; THE SEARCH a 50 pt field (`help-search`) with a 44 pt ✕
 * (`help-search-clear`), its line (`help-search-line`: "2 od 4" / "Ništa ne odgovara …"); each group a heading (`help-group-<g>`)
 * and its articles as ROWS (`help-article-<id>`: the summary as the second line, **"Pročitano" in words**, "Počnite na: Izbornik"
 * under them); the lead and the offline note in Što je ovo? (`help-what-is`). An article (`help-page-<id>`, "Pomoć" in the bar, its title on
 * the page `help-article-title`: a long one was cut in the bar): the summary, KORACI as
 * numbered text (`help-steps`), DOBRO JE ZNATI (`help-tips`), **Pogledajte i** as rows (`help-see-also-<id>`), **Je li ovo
 * pomoglo?** with **Ne · Da** as Choice buttons (`help-feedback-no`, `help-feedback-yes`; once per article), then the thanks
 * (`help-feedback-thanks`) or the sorry with **Pišite nam o ovom članku** a row ↗ (`help-feedback-email`: a mail, as before).
 */
export interface HelpScreenProps {
    onClose: () => void;
    /** Undefined draws the index. */
    articleId?: HelpArticleID;
    onOpenArticle: (id: HelpArticleID) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

export default function HelpScreen({ onClose, articleId, onOpenArticle, onOpenWhatIs, onOpenHelp }: HelpScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const { t } = useTranslation('help');

    const [query, setQuery] = useState('');
    const article = findHelpArticle(articleId);

    // Every hook above the `if (!article)` return below: a stack entry never changes its articleId, but React guarantees nothing.
    const answered = useHelpStore((s) => s.answers[article?.id ?? '']);
    const setAnswer = useHelpStore((s) => s.setAnswer);
    const read = useHelpStore((s) => s.read);
    const markRead = useHelpStore((s) => s.markRead);
    const appVersion = useUserSettingsStore((s) => s.appVersion);

    // Opening an article is what marks it read; every way in lands here.
    useEffect(() => {
        if (article) markRead(article.id);
    }, [article?.id, markRead]);

    /**
     * `steps` and `tips` are JSON arrays, so a language may carry a different number of lines (CheckI18nKeys.sh counts an array as
     * one leaf). Anything that is not an array is treated as absent.
     */
    const lines = useCallback((key: string): string[] => {
        const value = t(key, { returnObjects: true, defaultValue: [] });
        return Array.isArray(value) ? (value as string[]).filter((v) => typeof v === 'string') : [];
    }, [t]);

    /** What the search reads: the title, the summary and every step and tip. */
    const textOf = useCallback((a: HelpArticle): string => [
        t(`articles.${a.id}.title`),
        t(`articles.${a.id}.summary`),
        ...lines(`articles.${a.id}.steps`),
        ...lines(`articles.${a.id}.tips`),
    ].join(' '), [t, lines]);
    const matches = useMemo(() => helpMatches(query, HELP_ARTICLES, textOf), [query, textOf]);
    const tr = (key: string, vars?: Record<string, unknown>) => t(key, vars);

    const header = (title: string) => <ScreenHeader title={title} back={{ label: t('back'), onPress: onClose }} />;
    const articleRow = (a: HelpArticle) => {
        const r = helpRow(a, !!read[a.id], tr);
        return (
            <Row key={a.id} icon={a.icon} title={r.title} line={r.line} value={r.value} valueTone={r.value ? 'good' : null}
                accessibilityLabel={r.said} onPress={() => onOpenArticle(a.id)} testID={`help-article-${a.id}`}>
                <Text style={styles.from}>{r.from}</Text>
            </Row>
        );
    };

    // ── the index ────────────────────────────────────────────────────────────────────────────────────────────────────────
    if (!article) {
        const searchLine = helpSearchLine(matches, HELP_ARTICLES.length, query, tr);
        return (
            <View style={styles.container}>
                <Page header={header(t('title'))} testID="help-screen">
                    <View style={[styles.search, { minHeight: sizes.heights.bottomButton }]}>
                        <Text style={styles.searchIcon} accessible={false}>🔎</Text>
                        <TextInput
                            style={styles.searchInput}
                            value={query}
                            onChangeText={setQuery}
                            placeholder={t('searchPlaceholder')}
                            placeholderTextColor={colors.textSecondary}
                            autoCorrect={false}
                            returnKeyType="search"
                            accessibilityLabel={t('searchPlaceholder')}
                            testID="help-search"
                        />
                        {query.length > 0 ? <RoundButton glyph="✕" label={t('searchClear')} onPress={() => setQuery('')} testID="help-search-clear" /> : null}
                    </View>
                    {searchLine ? <Text style={styles.line} accessibilityLiveRegion="polite" testID="help-search-line">{searchLine}</Text> : null}
                    {matches === null
                        ? HELP_GROUPS.map((g) => {
                            const inGroup = articlesInGroup(g);
                            if (inGroup.length === 0) return null;
                            return (
                                <View key={g} style={{ gap: sizes.gap }} testID={`help-group-${g}`}>
                                    <Text style={styles.heading} accessibilityRole="header">{t(`groups.${g}`)}</Text>
                                    {inGroup.map(articleRow)}
                                </View>
                            );
                        })
                        : matches.map(articleRow)}
                    <WhatIsRow name="help:title" texts={HELP_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="help-what-is" />
                </Page>
            </View>
        );
    }

    // ── one article ──────────────────────────────────────────────────────────────────────────────────────────────────────
    const base = `articles.${article.id}`;
    const steps = stepLines(lines(`${base}.steps`));
    const tips = lines(`${base}.tips`);
    const title = t(`${base}.title`);
    const seeAlso = seeAlsoOf(article, findHelpArticle);
    const feedback = feedbackState(answered);
    const emailAboutArticle = () => {
        void Linking.openURL(feedbackMailUrl(title, article.id, appVersion, tr)).catch(() => { /* no mail client: nothing useful to say */ });
    };

    return (
        <View style={styles.container}>
            <Page header={header(t('title'))} testID={`help-page-${article.id}`}>
                {/* The title on the page, whole: in the bar a long one was cut ("Dodajte dijete i p…"). */}
                <Text style={styles.question} accessibilityRole="header" testID="help-article-title">{title}</Text>
                <Text style={styles.summary}>{t(`${base}.summary`)}</Text>

                {steps.length > 0 ? (
                    <>
                        <Text style={styles.heading} accessibilityRole="header">{t('sectionSteps')}</Text>
                        <View style={styles.textCard} testID="help-steps">
                            {steps.map((line, i) => <Text key={i} style={styles.text}>{line}</Text>)}
                        </View>
                    </>
                ) : null}

                {tips.length > 0 ? (
                    <>
                        <Text style={styles.heading} accessibilityRole="header">{t('sectionTips')}</Text>
                        <View style={styles.textCard} testID="help-tips">
                            {tips.map((line, i) => <Text key={i} style={styles.text}>{`• ${line}`}</Text>)}
                        </View>
                    </>
                ) : null}

                {seeAlso.length > 0 ? (
                    <>
                        <Text style={styles.heading} accessibilityRole="header">{t('sectionSeeAlso')}</Text>
                        {seeAlso.map((a) => (
                            <Row key={a.id} icon={a.icon} title={t(`articles.${a.id}.title`)} onPress={() => onOpenArticle(a.id)} testID={`help-see-also-${a.id}`} />
                        ))}
                    </>
                ) : null}

                {/* Asked once per article: an answer replaces the question. */}
                {feedback === 'ask' ? (
                    <>
                        <Text style={styles.question} accessibilityRole="header">{t('feedbackQuestion')}</Text>
                        <View style={[styles.pair, { gap: sizes.gap }]}>
                            <Choice half label={t('feedbackNo')} onPress={() => setAnswer(article.id, false)} testID="help-feedback-no" />
                            <Choice half label={t('feedbackYes')} onPress={() => setAnswer(article.id, true)} testID="help-feedback-yes" />
                        </View>
                    </>
                ) : feedback === 'thanks' ? (
                    <Text style={styles.line} testID="help-feedback-thanks">{t('feedbackThanks')}</Text>
                ) : (
                    <>
                        <Text style={styles.line} testID="help-feedback-sorry">{t('feedbackSorry')}</Text>
                        <Row title={t('feedbackEmail')} external onPress={emailAboutArticle} testID="help-feedback-email" />
                    </>
                )}
            </Page>
        </View>
    );
}
