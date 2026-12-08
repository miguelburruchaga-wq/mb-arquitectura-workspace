import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const TABLAS_AISLADAS_POR_EMPRESA = new Set([
  'proyectos',
  'clientes',
  'tareas',
  'visitas',
  'proveedores',
  'compras',
  'presupuestos',
  'documentos',
  'movimientos',
  'acopios_obras',
  'consultas_stock',
  'papelera',
]);

async function obtenerSesionActivaUniversal(): Promise<{
  empresa_id?: string | null;
  rol_b2b?: string;
} | null> {
  // 1. Entorno Navegador (Client Components)
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem('mb_sesion_usuario');
      if (raw) return JSON.parse(raw);
    } catch {
      // Silencioso
    }
    return null;
  }

  // 2. Entorno Servidor Next.js (Server Components: app/*/page.tsx)
  try {
    const { cookies } = await import('next/headers');
    const cookieStore = await cookies();
    const rawCookie = cookieStore.get('obraclick_sesion')?.value;
    if (rawCookie) {
      return JSON.parse(decodeURIComponent(rawCookie));
    }
  } catch {
    // Silencioso fuera de contexto de request
  }

  return null;
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
  global: {
    fetch: async (input, options = {}) => {
      try {
        const urlStr =
          typeof input === 'string'
            ? input
            : input instanceof URL
            ? input.toString()
            : input.url;
        const urlObj = new URL(urlStr);
        const matchTabla = urlObj.pathname.match(/\/rest\/v1\/([a-zA-Z0-9_]+)$/);
        const tabla = matchTabla?.[1] || '';

        if (TABLAS_AISLADAS_POR_EMPRESA.has(tabla)) {
          const sesion = await obtenerSesionActivaUniversal();
          const empresaId = sesion?.empresa_id;
          const metodo = String(options?.method || 'GET').toUpperCase();

          if (empresaId) {
            // Filtrar lecturas, actualizaciones y borrados exclusivamente por la empresa activa
            if (metodo === 'GET' || metodo === 'HEAD' || metodo === 'PATCH' || metodo === 'DELETE') {
              if (!urlObj.searchParams.has('empresa_id')) {
                urlObj.searchParams.set('empresa_id', `eq.${empresaId}`);
              }
            }

            // Inyectar empresa_id automáticamente en cada INSERT
            if (metodo === 'POST' && typeof options?.body === 'string') {
              const parsed = JSON.parse(options.body);
              const conEmpresa = Array.isArray(parsed)
                ? parsed.map((row) => ({ ...row, empresa_id: row.empresa_id || empresaId }))
                : { ...parsed, empresa_id: parsed.empresa_id || empresaId };
              options = {
                ...options,
                body: JSON.stringify(conEmpresa),
              };
            }
          } else if (sesion && sesion.rol_b2b !== 'super_admin') {
            // Cuenta nueva sin empresa_id asignado aún: devolver vacío (0 registros)
            if (metodo === 'GET' || metodo === 'HEAD') {
              urlObj.searchParams.set('empresa_id', 'eq.00000000-0000-0000-0000-000000000000');
            }
          }

          return fetch(urlObj.toString(), {
            ...options,
            cache: 'no-store',
          });
        }
      } catch {
        // Continúa con fetch estándar
      }

      return fetch(input, {
        ...options,
        cache: 'no-store',
      });
    },
  },
});