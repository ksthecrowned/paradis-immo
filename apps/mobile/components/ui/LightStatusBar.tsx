import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

/** Barre d'état claire, seulement tant que l'écran à fond palmeraie est affiché. */
export function LightStatusBar(): React.JSX.Element | null {
  return useIsFocused() ? <StatusBar style="light" /> : null;
}
