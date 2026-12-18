import React, { useEffect, useRef, useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useSizes } from '../hooks/useSizes';
import { useThemedStyles } from '../providers/ThemeProvider';
import { spacing } from '../stylesheets/shared';
import { CORNERS, FONTS } from '../stylesheets/sizes';
import { claimCodeFrom } from '../utils/claimCode';

/**
 * The QR scanner of the claim screen (task 10, PLAN §3.2; native only -- CodeScanner.web.tsx
 * renders nothing): the club's letter carries a QR for <app host>/p/<code>. It asks for the
 * camera when it opens (the one place the app uses it besides a profile photo), reads QR codes
 * only, and hands back the CODE (utils/claimCode: the link's last part, or a bare code) -- the
 * screen then checks it with the API. Anything else it sees is not a code: it says so and keeps
 * looking. Keep the exports equal to CodeScanner.web.tsx.
 *
 * Task 60 (one hand; docs/LAYOUT-ONE-HAND.md §2 "Kod za povezivanje", Appendix A.25 item 242): its words follow Veličina (they were
 * a static sheet) and its buttons are the blocks' heights (✕ the round button's, Dopustite kameru / Otvorite postavke the bottom
 * button's: 44 pt or more at every step; they were 42). Still always dark, in either theme: it is a camera view. The frame stays a
 * drawing of its own size.
 */
export interface CodeScannerProps {
    visible: boolean;
    /** A claim code was read, as printed ('K7M2P-XQ4RT'). */
    onCode: (code: string) => void;
    onClose: () => void;
}

export const scannerAvailable = true;

export function CodeScanner({ visible, onCode, onClose }: CodeScannerProps) {
    const { t } = useTranslation('app');
    const insets = useSafeAreaInsets();
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const [permission, requestPermission] = useCameraPermissions();
    const [notACode, setNotACode] = useState(false);
    /** One code per opening: the camera reports the same QR many times a second. */
    const taken = useRef(false);

    useEffect(() => {
        if (!visible) return;
        taken.current = false;
        setNotACode(false);
        if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
        // requestPermission is the hook's own; asked when the scanner opens and the status is known.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible, permission?.granted, permission?.canAskAgain]);

    const onScanned = ({ data }: { data: string }) => {
        if (taken.current) return;
        const code = claimCodeFrom(data);
        if (!code) { setNotACode(true); return; }
        taken.current = true;
        onCode(code);
    };

    const granted = permission?.granted === true;
    const refused = !!permission && !permission.granted && !permission.canAskAgain;

    return (
        <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
            <View style={styles.root} testID="code-scanner">
                {visible && granted ? (
                    <CameraView
                        style={StyleSheet.absoluteFill}
                        facing="back"
                        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                        onBarcodeScanned={onScanned}
                    />
                ) : null}
                <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
                    <Text style={styles.title}>{t('scanner.title')}</Text>
                    <Pressable
                        style={[styles.close, { width: sizes.heights.roundButton, height: sizes.heights.roundButton, borderRadius: sizes.heights.roundButton / 2 }]}
                        onPress={onClose} accessibilityRole="button" accessibilityLabel={t('scanner.close')} testID="code-scanner-close"
                    >
                        <Text style={styles.closeText} accessible={false}>✕</Text>
                    </Pressable>
                </View>
                {granted ? <View style={styles.frame} pointerEvents="none" /> : null}
                <View style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]}>
                    {granted ? (
                        <Text style={styles.hint}>{notACode ? t('scanner.notACode') : t('scanner.hint')}</Text>
                    ) : refused ? (
                        <>
                            <Text style={styles.hint}>{t('scanner.denied')}</Text>
                            <Pressable style={[styles.button, { minHeight: sizes.heights.bottomButton }]} onPress={() => { void Linking.openSettings(); }}
                                accessibilityRole="button" accessibilityLabel={t('scanner.openSettings')} testID="code-scanner-settings">
                                <Text style={styles.buttonText}>{t('scanner.openSettings')}</Text>
                            </Pressable>
                        </>
                    ) : (
                        <>
                            <Text style={styles.hint}>{t('scanner.needCamera')}</Text>
                            <Pressable style={[styles.button, { minHeight: sizes.heights.bottomButton }]} onPress={() => { void requestPermission(); }}
                                accessibilityRole="button" accessibilityLabel={t('scanner.allow')} testID="code-scanner-allow">
                                <Text style={styles.buttonText}>{t('scanner.allow')}</Text>
                            </Pressable>
                        </>
                    )}
                </View>
            </View>
        </Modal>
    );
}

// Always dark: it is a camera view, in either theme. The fonts at Srednja (useThemedStyles scales them by Veličina); the heights are
// the blocks' (useSizes, inline above); the frame is a drawing.
const makeStyles = () => StyleSheet.create({
    root: { flex: 1, backgroundColor: '#000', justifyContent: 'space-between' },
    top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: 'rgba(0,0,0,0.55)' },
    title: { flex: 1, color: '#fff', fontSize: FONTS.choice, fontWeight: '700' },
    close: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
    closeText: { color: '#fff', fontSize: FONTS.body + 4, fontWeight: '700' },
    frame: { alignSelf: 'center', width: 240, height: 240, borderRadius: 18, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' },
    bottom: { paddingHorizontal: 24, paddingTop: 16, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'stretch', gap: spacing.md },
    hint: { color: '#fff', fontSize: FONTS.second, lineHeight: 21, textAlign: 'center' },
    button: { backgroundColor: '#fff', borderRadius: CORNERS.small, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
    buttonText: { color: '#111', fontSize: FONTS.second, fontWeight: '700' },
});
