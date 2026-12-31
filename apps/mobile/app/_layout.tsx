import 'react-native-gesture-handler';
import { FONT_FILES } from '@/constants/fonts';
import { colors, getBootColorScheme } from '@/constants/theme';
import { FeedbackProvider } from '@/context/FeedbackContext';
import { LocationProvider } from '@/context/LocationContext';
import { AccountDeletedGate } from '@/components/AccountDeletedGate';
import { NotificationBootstrap } from '@/components/NotificationBootstrap';
import { SessionExpiredGate } from '@/components/SessionExpiredGate';
import { AppVersionGate } from '@/components/AppVersionGate';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout(): React.JSX.Element | null {
  const statusBarStyle =
    getBootColorScheme() === 'light' ? 'dark' : 'light';

  const [fontsLoaded, fontsError] = useFonts(FONT_FILES);
  // Une police absente ne doit jamais bloquer l'ouverture.
  const ready = fontsLoaded || fontsError != null;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <LocationProvider requestOnMount={false}>
          <FeedbackProvider>
            <AppVersionGate>
              <NotificationBootstrap />
              <SessionExpiredGate />
              <AccountDeletedGate />
              <StatusBar style={statusBarStyle} />
              <Stack
                screenOptions={{
                  headerShown: false,
                  animation: 'fade',
                  contentStyle: { backgroundColor: colors.bg },
                }}
              >
              <Stack.Screen name="index" />
              <Stack.Screen name="welcome" />
              <Stack.Screen
                name="help"
                options={{ animation: 'slide_from_right' }}
              />
              <Stack.Screen name="onboarding/index" />
              <Stack.Screen name="(auth)/login" />
              <Stack.Screen
                name="(auth)/register"
                options={{ animation: 'slide_from_right' }}
              />
              <Stack.Screen
                name="(auth)/otp-verify"
                options={{ animation: 'slide_from_right' }}
              />
              <Stack.Screen
                name="(auth)/setup"
                options={{ animation: 'slide_from_right' }}
              />
              <Stack.Screen
                name="(auth)/personnal-infos"
                options={{ animation: 'slide_from_right' }}
              />
              <Stack.Screen
                name="(tabs)"
                options={{
                  headerShown: false,
                }}
              />
              <Stack.Screen
                name="property/[id]/index"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="property/[id]/neighborhood"
                options={{
                  headerShown: false,
                  animation: 'slide_from_bottom',
                  presentation: 'fullScreenModal',
                }}
              />
              <Stack.Screen
                name="property/[id]/gallery"
                options={{
                  headerShown: false,
                  animation: 'slide_from_bottom',
                  presentation: 'fullScreenModal',
                }}
              />
              <Stack.Screen
                name="property/[id]/visit"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="property/[id]/book"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="property/[id]/sale-inquiry"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="payment/[id]"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="activity"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="portfolio/[propertyId]"
                options={{
                  headerShown: false,
                }}
              />
              <Stack.Screen
                name="cahier-loyer/index"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="achats/index"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="achats/[id]"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="stays/[id]"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="applications/index"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="property/[id]/apply"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="purchases/[id]"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="leases/index"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="leases/[id]/index"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="leases/[id]/maintenance/new"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="maintenance/index"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="maintenance/[id]"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="profile/edit"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="profile/settings"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="profile/notifications"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="profile/documents"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />                <Stack.Screen
                  name="profile/delete-account"
                  options={{
                    headerShown: false,
                    animation: 'slide_from_right',
                  }}
                />
                <Stack.Screen
                  name="account/recovery"
                  options={{
                    headerShown: false,
                    animation: 'fade',
                  }}
                />
              <Stack.Screen
                name="agency/[id]"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="notifications"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="search"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="filters"
                options={{
                  headerShown: false,
                  animation: 'slide_from_bottom',
                  presentation: 'modal',
                }}
              />
              <Stack.Screen
                name="category/[key]"
                options={{
                  headerShown: false,
                  animation: 'slide_from_right',
                }}
              />
              </Stack>
            </AppVersionGate>
          </FeedbackProvider>
        </LocationProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
