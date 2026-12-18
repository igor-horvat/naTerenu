import React from 'react';
import { useTranslation } from 'react-i18next';

import type { HelpArticleID } from '../../assets/helpContent';
import { whatIsParams, whatIsRowView, type WhatIsArticles, type WhatIsParams, type WhatIsText } from '../../utils/whatIsView';
import { Row } from '../Row';

interface WhatIsRowProps {
    /** The page's name, as the Što je ovo? page heads its words ("settings.sectionDisplay", or a key with its variables). */
    name: WhatIsText | string;
    /** The page's lead texts, hints and footnotes, in the order they stood (each once): i18n keys, some with their variables. */
    texts: readonly (WhatIsText | string | null | undefined | false)[];
    /** The page's HelpLink(s): the page ends in a "Kako: <naslov>" row each. */
    article?: WhatIsArticles;
    /** Opens the page: AppContent's `onOpenWhatIs`, handed down by the screen (never the navigation store). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    /** Opens a help article: AppContent's `onOpenHelp`. With no text and one article, the row opens it itself (§2). */
    onOpenHelp: (articleId?: HelpArticleID) => void;
    /** Default "Što je ovo?"; a page may ask its own. */
    title?: string;
    testID?: string;
}

/**
 * A page's last row (task 46 = weAndMe's task 51, TempoLab's task 109; ~/_mycode/_docs/ONE-HAND-DESIGN.md R7, "explanations at
 * the bottom"; docs/LAYOUT-ONE-HAND.md §2 "What is this?"): **Što je ovo?**, its second line naming what it explains
 * (utils/whatIsView.ts `whatIsRowView`). It opens screens/WhatIsScreen with the page's texts and its help articles, which
 * shows the texts in words, a paragraph each, then "Kako: <naslov>" rows. With no text and one article the row opens that
 * article itself. Nothing when the page has neither. Each step moves its page's lead texts, hints and HelpLinks under it.
 */
export function WhatIsRow({ name, texts, article, onOpenWhatIs, onOpenHelp, title, testID }: WhatIsRowProps) {
    const { t } = useTranslation();
    const params = whatIsParams(name, texts, article);
    if (!params) return null;
    const view = whatIsRowView(t, params);
    return (
        <Row
            title={title ?? t('whatIs.title')}
            line={view.line}
            onPress={() => (view.target.kind === 'article' ? onOpenHelp(view.target.article) : onOpenWhatIs(view.target.params))}
            testID={testID}
        />
    );
}
