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

function obtenerSesionActivaCliente(): {
  empresa_id?: string | null;
  rol_b2b?: string;
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('mb_sesion_usuario');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
  global: {
    fetch: (input, options = {}) => {
      try {
        const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const urlObj = new URL(urlStr);
        const matchTabla = urlObj.pathname.match(/\/rest\/v1\/([a-zA-Z0-9_]+)$/);
        const tabla = matchTabla?.[1] || '';

        if (TABLAS_AISLADAS_POR_EMPRESA.has(tabla)) {
          const sesion = obtenerSesionActivaCliente();
          const empresaId = sesion?.empresa_id;
          const metodo = String(options?.method || 'GET').toUpperCase();

          // 1. Si hay empresa_id activo, filtrar lecturas/updates/deletes exclusivamente por esa empresa
          if (empresaId) {
            if (metodo === 'GET' || metodo === 'HEAD' || metodo === 'PATCH' || metodo === 'DELETE') {
              if (!urlObj.searchParams.has('empresa_id')) {
                urlObj.searchParams.set('empresa_id', `eq.${empresaId}`);
              }
            }

            // 2. En cada INSERT (POST), inyectar automáticamente el empresa_id de la empresa logueada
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
            // Si es un usuario sin empresa vinculada (ej. demo aislada o cuenta sin ID), no exponer registros de otras empresas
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