/**
 * The QR scanner of the claim screen on the web: NOTHING (task 10, PLAN §2.4). A phone's own
 * camera opens the letter's link, which is this app's /p/<code>; the screen hides its "scan"
 * button on the web, and the camera module never enters the web bundle (Metro picks this file).
 * Keep the exports equal to CodeScanner.tsx: tsc checks that one.
 */
export interface CodeScannerProps {
    visible: boolean;
    /** A claim code was read, as printed ('K7M2P-XQ4RT'). */
    onCode: (code: string) => void;
    onClose: () => void;
}

export const scannerAvailable = false;

export function CodeScanner(_props: CodeScannerProps) {
    return null;
}
