/**
 * Task 40 (weAndMe's 41): a stack screen now STAYS MOUNTED under the screens pushed over it (App.tsx draws
 * every entry through utils/navLayers.ts, held by navLayers.test.ts). This file holds Na Terenu's own rules for
 * what a covered screen does, read from the sources (React Native does not load under Node):
 *   - no screen runs a timer, a sound, a video or a location watch; the camera is the claim's scanner and the check-in's
 *     (task 78), and each closes while its screen is covered; Poruke' "… piše" is one one-shot timer, only while it is on top (task 54);
 *   - the screens whose data a pushed screen changes, with no socket event for it, read again quietly when
 *     they are on top again (hooks/useOnTopAgain), as the old remount did;
 *   - a push lets go of the keyboard, so nothing is typed into a covered screen.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

const appDir = join(__dirname, '..', '..');
const read = (...p: string[]) => readFileSync(join(appDir, ...p), 'utf8');

/** Every .ts / .tsx under `dir`, without tests. */
function sources(dir: string): string[] {
    const out: string[] = [];
    for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) { if (name !== '__tests__' && name !== 'node_modules') out.push(...sources(full)); }
        else if (/\.tsx?$/.test(name)) out.push(full);
    }
    return out;
}

describe('covered screens: nothing runs that must not', () => {
    const screenFiles = [...sources(join(appDir, 'screens')), ...sources(join(appDir, 'components'))];
    const rel = (f: string) => relative(appDir, f);

    it('no screen or component runs a repeating timer, but the outbox runner App.tsx mounts and a held Stepper button', () => {
        const withInterval = screenFiles.filter((f) => /setInterval\(/.test(readFileSync(f, 'utf8'))).map(rel).sort();
        assert.deepEqual(withInterval, ['components/AttendanceOutboxRunner.tsx', 'components/Stepper/index.tsx']);
        assert.match(read('App.tsx'), /<AttendanceOutboxRunner \/>/);
        // Task 46 (weAndMe's task 51): a Stepper's − or + held down keeps stepping; the timer starts on the long press and
        // stops when the finger lets go, at the range's end and when the Stepper goes, so it never runs on a covered screen.
        const stepper = read('components', 'Stepper', 'index.tsx');
        assert.match(stepper, /onLongPress=\{\(\) => \{ stop\(\); timer\.current = setInterval\(\(\) => move\(dir\), 90\); \}\}/);
        assert.match(stepper, /onPressOut=\{stop\}/);
        assert.match(stepper, /useEffect\(\(\) => stop, \[\]\);/);
        assert.match(stepper, /if \(!canStep\(cur\.current, dir, range\)\) return stop\(\);/);
    });

    it('task 54: "… piše" goes after 4 s by ONE one-shot timer in Poruke, set only while the thread is on top (live)', () => {
        // §7.1 found 4: the store keeps user -> until, and nothing drew the thread again, so the line stayed. The thread now
        // sets one setTimeout for when the next typer's 4 s run out (utils/chatView.ts typingEndsIn), never while covered
        // (`live` false: Poruke under a pushed screen, the tab not shown), cleared on every change; no repeating timer.
        const src = read('screens', 'MessagesScreen', 'index.tsx');
        assert.match(src, /useEffect\(\(\) => \{\s+if \(!live \|\| !openConversationID\) return;\s+const wait = typingEndsIn\(typing, Date\.now\(\)\);\s+if \(wait === null\) return;\s+const id = setTimeout\(\(\) => setTypingTick\(\(n\) => n \+ 1\), wait \+ 50\);\s+return \(\) => clearTimeout\(id\);\s+\}, \[live, openConversationID, typing, typingTick\]\);/);
        assert.doesNotMatch(src, /setInterval\(/);
    });

    it('no sound, video or location module anywhere; the camera only in the claim\'s scanner and the check-in\'s (task 78)', () => {
        for (const f of screenFiles) {
            const src = readFileSync(f, 'utf8');
            assert.doesNotMatch(src, /from 'expo-(av|audio|video|location)'|watchPosition/, rel(f));
            if (/from 'expo-camera'/.test(src)) assert.ok(['components/CodeScanner.tsx', 'components/CardScanner.tsx'].includes(rel(f)), rel(f));
        }
    });

    it('task 78: the check-in camera runs only while its page is open AND the sheet is on top; the card\'s code by ONE one-shot timer, live', () => {
        const sheet = read('screens', 'AttendanceSheetScreen', 'index.tsx');
        assert.match(sheet, /const live = useSwipeBackLive\(\);/);
        assert.match(sheet, /<CardScanner active=\{page === 'scan' && live\} onCode=\{onScan\} testID="checkin-camera" \/>/);
        const scanner = read('components', 'CardScanner.tsx');
        assert.match(scanner, /\{active && granted \? \(\s*<CameraView/);
        assert.doesNotMatch(scanner, /<Modal\b|setTimeout|setInterval/);
        // the card's code changes every 30 s: one setTimeout for the next window, set only while the card's page is on top
        const cards = read('screens', 'CardsScreen', 'index.tsx');
        assert.match(cards, /useEffect\(\(\) => \{\s+if \(!live \|\| !openCardID\) return;\s+const id = setTimeout\(\(\) => setTick\(\(n\) => n \+ 1\), msToNextWindow\(Date\.now\(\) \+ offsetMs\) \+ 50\);\s+return \(\) => clearTimeout\(id\);\s+\}, \[live, openCardID, offsetMs, tick\]\);/);
        assert.doesNotMatch(cards, /setInterval\(/);
    });

    it('the scanner (a full-screen Modal, the camera on) closes while the claim screen is covered', () => {
        const claim = read('screens', 'ClaimScreen', 'index.tsx');
        assert.match(claim, /const live = useSwipeBackLive\(\);/);
        assert.match(claim, /useEffect\(\(\) => \{ if \(!live\) setScanning\(false\); \}, \[live\]\);/);
        assert.match(claim, /visible=\{scanning && live\}/);
    });
});

describe('covered screens: on top again', () => {
    it('useOnTopAgain runs only on the way back: not at the first mount, not while covered', () => {
        const hook = read('hooks', 'useOnTopAgain.ts');
        assert.match(hook, /const live = useSwipeBackLive\(\);/);
        assert.match(hook, /const wasLiveRef = useRef\(live\);/);
        assert.match(hook, /const back = live && !wasLiveRef\.current;/);
        assert.match(hook, /if \(back\) runRef\.current\(\);/);
    });

    for (const [screen, what] of [
        ['AlertsScreen', 'the alerts (weAndMe\'s 41)'],
        ['ConsentsScreen', 'what is missing, after a member\'s consents'],
        ['KlubMedicalScreen', 'the certificates, after a member\'s page'],
        ['ClubsScreen', 'my sign-up requests, after the club\'s form'],
    ] as const) {
        it(`${screen} reads ${what} again, quietly`, () => {
            const src = read('screens', screen, 'index.tsx');
            assert.match(src, /useOnTopAgain\(/);
            assert.match(src, /import \{ useOnTopAgain \} from '\.\.\/\.\.\/hooks\/useOnTopAgain';/);
        });
    }

    it('the obligations are read on open, a pull and "Osvježite" only (each read is a logged look)', () => {
        assert.doesNotMatch(read('screens', 'KlubObligationsScreen', 'index.tsx'), /useOnTopAgain|useSwipeBackLive/);
    });
});

describe('covered screens: the keyboard', () => {
    it('a push dismisses the keyboard before the pushed screen focuses a field', () => {
        const app = read('App.tsx');
        assert.match(app, /useLayoutEffect\(\(\) => \{\s*if \(visibleStack\.length > keyboardStackLenRef\.current\) Keyboard\.dismiss\(\);/);
    });
});
