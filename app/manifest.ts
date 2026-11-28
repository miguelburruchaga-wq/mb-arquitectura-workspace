import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ARQUITECTOS | WORKSPACE',
    short_name: 'Arquitectos',
    description:
      'Plataforma de gestión integral de proyectos, obras, clientes, compras y finanzas para estudios de arquitectura.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#121212',
    theme_color: '#181818',
    icons: [
      {
        src: '/logo-mb.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/logo-mb.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}