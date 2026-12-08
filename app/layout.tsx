import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import Sidebar from '@/components/Sidebar';
import Topbar from '@/components/Topbar';
import FondoGlobalApp from '@/components/FondoGlobalApp';
import AuthGate from '@/components/AuthGate';
import AgenteNexaWidget from '@/components/AgenteNexaWidget';
import RegistroPWA from '@/components/RegistroPWA';
import MonitorAlarmas from '@/components/MonitorAlarmas';
import { PreferenciasProvider } from '@/components/PreferenciasProvider';

const inter = Inter({ subsets: ['latin'] });

export const viewport: Viewport = {
  themeColor: '#181818',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'ObraClick — Gestión Integral de Obras, Acopios y Comercios',
  description:
    'Plataforma de gestión de proyectos, obras, clientes, tareas, finanzas y cotizaciones entre constructoras y comercios.',
  applicationName: 'ObraClick',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ObraClick',
  },
  icons: {
    icon: '/logo-mb.png',
    apple: '/logo-mb.png',
  },
  other: {
    google: 'notranslate',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      translate="no"
      className="notranslate"
      data-theme="oscuro"
      data-font="estandar"
      data-paleta="clasica"
    >
      <body className={`${inter.className} bg-[#121212] text-white antialiased`}>
        <PreferenciasProvider>
          <RegistroPWA />
          <AuthGate>
            <MonitorAlarmas />
            <FondoGlobalApp />
            <div className="relative z-10 flex min-h-screen text-white">
              <Sidebar />
              <div className="flex-1 flex flex-col min-w-0">
                <Topbar />
                <main className="flex-1 pb-24 xl:pb-4">{children}</main>
              </div>
            </div>
            <AgenteNexaWidget />
          </AuthGate>
        </PreferenciasProvider>
      </body>
    </html>
  );
}