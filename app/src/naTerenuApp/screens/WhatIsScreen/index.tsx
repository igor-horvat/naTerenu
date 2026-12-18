import React from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { findHelpArticle, type HelpArticleID } from '../../assets/helpContent';
import { BottomButton } from '../../components/BottomButton';
import { Page } from '../../components/Page';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { whatIsArticleTitle, whatIsName, whatIsParagraphs, type WhatIsText } from '../../utils/whatIsView';
import { makeStyles } from './styles';

interface WhatIsScreenProps {
    /** The page it explains (its name, an i18n key). */
    name: WhatIsText;
    /** That page's lead texts, hints and footnotes, in the order they stood: i18n keys with their variables (utils/whatIsView.ts). */
    texts: WhatIsText[];
    /** That page's (first) HelpLink: a row here, Kako: <its title>. */
    article?: HelpArticleID;
    /** That page's other HelpLinks, a row each after the first. */
    also?: HelpArticleID[];
    /** Gotovo: back to the page it explains (the header's Natrag, the edge swipe, Android back and VoiceOver's Z do the same). */
    onClose: () => void;
    /** An article's row: AppContent's `onOpenHelp`, as every HelpLink's. */
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/**
 * Što je ovo? (task 46 = weAndMe's task 51, ~/_mycode/_docs/ONE-HAND-DESIGN.md R7; docs/LAYOUT-ONE-HAND.md §2 "What is this?"):
 * what a page's last row (components/WhatIsRow) opens, a `NavScreen` member `whatIs` (no web address of its own: it keeps the
 * page's). The page's name as its heading, the texts the page moved here in words, a paragraph each, in the order they stood;
 * then one row per help article ("Kako: …"); Gotovo at the bottom, where the thumb is. Na Terenu has no ⓘ and no formulas, so
 * there is no "How it is calculated" row. On `PUBLIC_SCREENS`: the sign-up form has one (task 61).
 */
export default function WhatIsScreen({ name, texts, article, also, onClose, onOpenHelp }: WhatIsScreenProps) {
    const { t } = useTranslation();
    const styles = useThemedStyles(makeStyles);
    const articles = [article, ...(also ?? [])].filter((id, i, all): id is HelpArticleID => !!id && all.indexOf(id) === i && !!findHelpArticle(id));
    return (
        <Page
            header={<ScreenHeader title={t('whatIs.title')} back={{ label: t('common.back'), onPress: onClose }} />}
            bottom={<BottomButton look="secondary" label={t('whatIs.done')} onPress={() => onClose()} testID="whatis-done" />}
        >
            <Text style={styles.name} accessibilityRole="header">{whatIsName(t, name)}</Text>
            {whatIsParagraphs(t, texts).map((p, i) => <Text key={i} style={styles.paragraph}>{p}</Text>)}
            {articles.map((id) => <Row key={id} title={whatIsArticleTitle(t, id)} onPress={() => onOpenHelp(id)} testID={`whatis-article-${id}`} />)}
        </Page>
    );
}
