import React from 'react';
import { KeyboardAvoidingView, KeyboardAvoidingViewProps, Platform } from 'react-native';

type KeyboardSafeViewProps = Omit<KeyboardAvoidingViewProps, 'behavior' | 'keyboardVerticalOffset'> & {
    offset?: number;
};

export const KeyboardSafeView: React.FC<KeyboardSafeViewProps> = ({
    children,
    style,
    offset = 0,
    enabled = true,
    ...rest
}) => (
    <KeyboardAvoidingView
        {...rest}
        style={[{ flex: 1 }, style]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={offset}
        enabled={enabled}
    >
        {children}
    </KeyboardAvoidingView>
);

export default KeyboardSafeView;
