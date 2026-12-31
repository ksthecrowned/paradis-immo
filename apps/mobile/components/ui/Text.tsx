import { fontFamilyFor } from '@/constants/fonts';
import { createContext, forwardRef, useContext } from 'react';
import {
  Text as NativeText,
  TextInput as NativeTextInput,
  StyleSheet,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native';

const InsideText = createContext(false);

/** Remplace `fontWeight` par la famille correspondante de la police de marque. */
function brandStyle(style: TextProps['style'], nested: boolean): TextStyle {
  const { fontWeight, ...rest } = StyleSheet.flatten(style) ?? {};
  // Une police explicite est respectée ; un texte imbriqué hérite du parent.
  if (rest.fontFamily) return { ...rest, ...(fontWeight ? { fontWeight } : {}) };
  if (nested && fontWeight == null) return rest;
  return { ...rest, fontFamily: fontFamilyFor(fontWeight) };
}

/** `Text` aux couleurs de la charte. À utiliser à la place de celui de React Native. */
export const Text = forwardRef<NativeText, TextProps>(function Text(
  { style, children, ...props },
  ref,
) {
  const nested = useContext(InsideText);
  return (
    <NativeText ref={ref} {...props} style={brandStyle(style, nested)}>
      {nested ? (
        children
      ) : (
        <InsideText.Provider value>{children}</InsideText.Provider>
      )}
    </NativeText>
  );
});

export type TextInputRef = NativeTextInput;

export const TextInput = forwardRef<NativeTextInput, TextInputProps>(
  function TextInput({ style, ...props }, ref) {
    return (
      <NativeTextInput ref={ref} {...props} style={brandStyle(style, false)} />
    );
  },
);
