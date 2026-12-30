import type { FeedbackKind } from '../utils/checkinView';

/**
 * The check-in scanner on the web: NOTHING (task 78, as CodeScanner.web.tsx): the camera module never enters the web bundle
 * (Metro picks this file) and the sheet hides Skeniraj iskaznice there; the coach ticks by hand. Keep the exports equal to
 * CardScanner.tsx: tsc checks that one.
 */
export interface CardScannerProps {
    active: boolean;
    onCode: (text: string) => void;
    testID?: string;
}

export const scannerAvailable = false;

export function signal(_kind: FeedbackKind): void {
    // no camera on the web, so nothing to answer
}

export function CardScanner(_props: CardScannerProps) {
    return null;
}
