import React from 'react';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useTheme } from '../../providers/ThemeProvider';

// The show/hide glyph for a password field. `off` draws the struck-through eye,
// shown while the password is visible (tap it to hide again).
export const EyeIcon: React.FC<{ off: boolean }> = ({ off }) => {
  const { colors } = useTheme();
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.textPrimary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {off ? (
            <>
                <Path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                <Path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                <Path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                <Line x1={1} y1={1} x2={23} y2={23} />
            </>
        ) : (
            <>
                <Path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <Circle cx={12} cy={12} r={3} />
            </>
        )}
    </Svg>
  );
};
