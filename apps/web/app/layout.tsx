import { AuthSessionProvider } from '@/components/auth-session-provider';
import { PrelineBoot } from '@/components/preline-boot';
import { ThemeProvider } from '@/components/theme-provider';
import { ThemeScript } from '@/components/theme-script';
import { AppDialogProvider } from '@/components/dialogs/app-dialog-provider';
import type { Metadata } from 'next';
import { Bricolage_Grotesque, Instrument_Sans } from 'next/font/google';
import './globals.css';

const brandFont = Bricolage_Grotesque({
  variable: '--font-brand',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
});

const uiFont = Instrument_Sans({
  variable: '--font-ui',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Paradis Immo',
  description: 'Plateforme immobilière hybride — Congo (CG)',
  icons: {
    icon: '/landing/logo.png',
    apple: '/brand/apple-icon.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      data-bs-theme="dark"
      data-topbar-color="dark"
      data-sidebar-color="dark"
      suppressHydrationWarning
      className={`${brandFont.variable} ${uiFont.variable} h-full antialiased`}
    >
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <AuthSessionProvider>
          <ThemeProvider>
            <AppDialogProvider>
              {children}
              <PrelineBoot />
            </AppDialogProvider>
          </ThemeProvider>
        </AuthSessionProvider>
      </body>
    </html>
  );
}
