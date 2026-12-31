/**
 * Read the theme preference first, then load the Expo Router root.
 *
 * Every StyleSheet copies the palette when its file is evaluated, so no screen
 * may be imported before the preference is known: loading the routes earlier
 * would freeze the wrong palette until the next in-app reload.
 *
 * Do not call Appearance.setColorScheme(null) — crashes on RN 0.86 Android
 * (NullPointerException). Use 'unspecified' to follow the system theme.
 */
import '@expo/metro-runtime';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderRootComponent } from 'expo-router/build/renderRootComponent';
import { useEffect, useState } from 'react';
import { Appearance } from 'react-native';

const PREFS_KEY = 'paradisImmo.userPreferences';
/** Keep in sync with DEFAULT_PREFS.theme in lib/user-preferences.ts. */
const DEFAULT_THEME = 'dark';

function applyTheme(raw) {
  let theme = DEFAULT_THEME;
  try {
    const saved = raw ? JSON.parse(raw).theme : null;
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      theme = saved;
    }
  } catch {
    /* unreadable preference: keep the default */
  }

  const follow = theme === 'system';
  // Absent on web. The app must open even if the native theme cannot be set.
  Appearance.setColorScheme?.(follow ? 'unspecified' : theme);
  global.__PARADIS_THEME__ = follow
    ? Appearance.getColorScheme() === 'light'
      ? 'light'
      : 'dark'
    : theme;
}

function Root() {
  const [App, setApp] = useState(null);

  useEffect(() => {
    AsyncStorage.getItem(PREFS_KEY)
      .catch(() => null)
      .then((raw) => {
        applyTheme(raw);
        // The splash screen stays up until the first route renders.
        setApp(() => require('expo-router/build/qualified-entry').App);
      });
  }, []);

  return App ? <App /> : null;
}

renderRootComponent(Root);
