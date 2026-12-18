import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

import { useTheme } from '../providers/ThemeProvider';
import { headerSizesAt, sizesAt, type HeaderSizes, type Sizes } from '../stylesheets/sizes';

/**
 * The building blocks' heights, gap and floored text sizes at the Size setting's step (task 46 = weAndMe's task 51,
 * stylesheets/sizes.ts): the library's `useThemedStyles` scales a sheet's fonts by `fontScale` but not its heights, so a
 * block reads them here. A font from here (`fonts`) is already scaled: it goes in an inline style, never into a
 * `makeStyles`.
 */
export function useSizes(): Sizes {
    const { fontScale } = useTheme();
    return useMemo(() => sizesAt(fontScale), [fontScale]);
}

/**
 * The headers' sizes (task 47, components/AppHeaderNav and components/ScreenHeader): `useSizes()`'s round button at the
 * step, but never above 44 pt on a window narrower than 375 pt (`headerRoundAt`), and the bar's padding at the step.
 */
export function useHeaderSizes(): HeaderSizes {
    const { fontScale } = useTheme();
    const { width } = useWindowDimensions();
    return useMemo(() => headerSizesAt(fontScale, width), [fontScale, width]);
}
