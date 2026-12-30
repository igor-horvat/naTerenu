import React, { useEffect, useRef } from 'react';
import { Linking, StyleSheet, Text, Vibration, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useTranslation } from 'react-i18next';

import { BottomButton } from './BottomButton';
import { useThemedStyles } from '../providers/ThemeProvider';
import { CORNERS, FONTS } from '../stylesheets/sizes';
import { FEEDBACK, type FeedbackKind } from '../utils/checkinView';

/**
 * THE CHECK-IN SCANNER (PLAN §4.23 step 4; task 78; native only -- CardScanner.web.tsx renders nothing): the camera in the sheet's
 * Skeniraj iskaznice page, reading QR codes ONE AFTER ANOTHER WITH NO TAP. Every code it sees goes to `onCode` as text (the
 * camera reports the same one many times a second: utils/checkinView.ts `scanStep` keeps one per card); the page answers yes or
 * no. The camera runs only while `active` (the page open AND the sheet on top: a covered screen closes it). The second camera
 * user after the claim's CodeScanner; no new module (expo-camera was in the build).
 * `signal(kind)`: the phone's answer in the hand -- a short buzz for yes, two for "already", a long one for no (React Native's
 * own Vibration: a SOUND needs expo-audio, a native module and a new build, which task 78 leaves to the owner).
 * Keep the exports equal to CardScanner.web.tsx.
 */
export interface CardScannerProps {
    active: boolean;
    onCode: (text: string) => void;
    testID?: string;
}

export const scannerAvailable = true;

export function signal(kind: FeedbackKind): void {
    Vibration.vibrate(FEEDBACK[kind]);
}

export function CardScanner({ active, onCode, testID = 'card-scanner' }: CardScannerProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const [permission, requestPermission] = useCameraPermissions();
    const onCodeRef = useRef(onCode);
    onCodeRef.current = onCode;

    useEffect(() => {
        if (!active) return;
        if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
        // requestPermission is the hook's own; asked when the scanner opens and the status is known.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [active, permission?.granted, permission?.canAskAgain]);

    const granted = permission?.granted === true;
    const refused = !!permission && !permission.granted && !permission.canAskAgain;

    return (
        <View style={styles.box} testID={testID}>
            {active && granted ? (
                <CameraView
                    style={StyleSheet.absoluteFill}
                    facing="back"
                    barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                    onBarcodeScanned={({ data }) => onCodeRef.current(data)}
                />
            ) : null}
            {granted ? null : (
                <View style={styles.ask}>
                    <Text style={styles.hint}>{refused ? t('checkin.cameraDenied') : t('checkin.cameraNeed')}</Text>
                    {refused
                        ? <BottomButton placement="inCard" look="secondary" label={t('scanner.openSettings')} onPress={() => { void Linking.openSettings(); }} testID={`${testID}-settings`} />
                        : <BottomButton placement="inCard" look="secondary" label={t('scanner.allow')} onPress={() => { void requestPermission(); }} testID={`${testID}-allow`} />}
                </View>
            )}
        </View>
    );
}

// Always dark: a camera view, in either theme. The box is the page's width at 4:3 (no literal size); the fonts at Srednja.
const makeStyles = () => StyleSheet.create({
    box: { width: '100%', aspectRatio: 4 / 3, borderRadius: CORNERS.small, overflow: 'hidden', backgroundColor: '#000', justifyContent: 'flex-end' },
    ask: { padding: 16, gap: 12 },
    hint: { color: '#fff', fontSize: FONTS.second, lineHeight: 21, textAlign: 'center' },
});
