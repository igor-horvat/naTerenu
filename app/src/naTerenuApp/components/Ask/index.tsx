import React from 'react';
import { Text, View } from 'react-native';

import { useThemedStyles } from '../../providers/ThemeProvider';
import { BottomButton, type BottomAction } from '../BottomButton';
import { Page } from '../Page';
import { ScreenHeader, type HeaderBack } from '../ScreenHeader';
import { makeStyles } from './styles';

/** Two answers side by side (the way out first, then the action), or three one above the other. */
export type AskActions = readonly [BottomAction, BottomAction] | readonly [BottomAction, BottomAction, BottomAction];

interface AskProps {
    /** The level's top bar, its title and Back; leave it out when the Ask is the body of a pushed page under its own header. */
    header?: { title: string; back: HeaderBack };
    /** The question, in the action's words ("Otkazati termin?"), today's alert's title. */
    question: string;
    /** What happens: what goes, what stays, who is told (today's alert's message). */
    body?: string | null;
    /**
     * The answers in the action's own words (Odustani · Obriši), the destructive one `look: 'danger'` (it deletes, cancels,
     * removes, refuses, withdraws, closes, leaves), the way out `look: 'secondary'`. A question with only U redu stays an alert.
     */
    actions: AskActions;
    /** A line in the danger colour when the action failed. */
    error?: string | null;
    testID?: string;
}

/** The way out: the first `secondary` answer, else the first (R12: Odustani is always there). */
const askWayOut = (actions: AskActions): BottomAction => actions.find((a) => a.look === 'secondary') ?? actions[0];

/**
 * An asking page (task 46 = weAndMe's task 51; ~/_mycode/_docs/ONE-HAND-DESIGN.md R12, docs/LAYOUT-ONE-HAND.md §2 "A question
 * before an action is asked on the page itself"): the page turns into the question, what happens, and two (or three) big
 * buttons at the bottom, where the thumb is, in place of an `appAlert` that asks. The words are today's alert's. Each later
 * step replaces its questions with it; the sign-out question stays App.tsx's DialogScreen.
 *
 * It is a component, not a `NavScreen` member: the answer's callback cannot travel in the navigation's JSON params. So it is
 * drawn as a level: a screen's `SwipeBackWrapper` level (the screen keeps which question is open in its state; the level's
 * Back, the edge swipe and Android back leave it as Odustani does), or the body of a pushed page. VoiceOver's two-finger Z
 * on it is its way out (`onAccessibilityEscape`); the web's Esc goes back in Back's order (task 47).
 */
export function Ask({ header, question, body, actions, error, testID }: AskProps) {
    const styles = useThemedStyles(makeStyles);
    const wayOut = askWayOut(actions);
    const bottom = actions.length === 2
        ? <BottomButton {...actions[1]} beside={actions[0]} />
        : actions.map((a, i) => <BottomButton key={i} {...a} />);
    return (
        <View style={styles.ask} onAccessibilityEscape={wayOut.onPress} testID={testID}>
            <Page header={header ? <ScreenHeader title={header.title} back={header.back} /> : undefined} bottom={bottom}>
                <Text style={styles.question} accessibilityRole="header">{question}</Text>
                {body ? <Text style={styles.body}>{body}</Text> : null}
                {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
            </Page>
        </View>
    );
}
