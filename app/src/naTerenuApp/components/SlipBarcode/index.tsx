import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { slipAspect, slipViewBox, type SlipBarcode as Barcode } from '@library/services/slipsService';

/**
 * THE SLIP'S PDF417 BARCODE ON THE SCREEN (task 13; PLAN §1.6 "the API renders the symbol, the app shows the image"):
 * the API sends the symbol as one SVG path in module units; this draws it BLACK ON WHITE whatever the theme, with a
 * quiet zone of 4 modules, as wide as it is given -- large, to be scanned by another phone, at a bank or at a post
 * office. Vector, so it is crisp at any size (native and web alike, react-native-svg).
 */
export function SlipBarcode({ barcode, width, testID }: { barcode: Barcode; width: number; testID?: string }) {
    const height = width / slipAspect(barcode);
    return (
        <View style={[styles.box, { width, height }]} testID={testID} accessibilityRole="image">
            <Svg width={width} height={height} viewBox={slipViewBox(barcode)} preserveAspectRatio="xMidYMid meet">
                <Rect x={-50} y={-50} width={barcode.Cols + 100} height={barcode.Rows * barcode.RowModules + 100} fill="#ffffff" />
                <Path d={barcode.Path} fill="#000000" />
            </Svg>
        </View>
    );
}

const styles = StyleSheet.create({
    box: { backgroundColor: '#ffffff', alignSelf: 'center' },
});
