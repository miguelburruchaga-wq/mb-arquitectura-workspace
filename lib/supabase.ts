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

// Caché en memoria ultrarrápida para lecturas GET (TTL 15 segundos)
const cacheGetMemoria = new Map<string, { expira: number; status: number; statusText: string; body: string }>();
const TTL_CACHE_MS = 15000;

function invalidarCacheTabla(tabla: string) {
  if (!tabla) return;
  for (const key of cacheGetMemoria.keys()) {
    if (key.includes(`/rest/v1/${tabla}`)) {
      cacheGetMemoria.delete(key);
    }
  }
}

async function obtenerSesionActivaUniversal(): Promise<{
  empresa_id?: string | null;
  rol_b2b?: string;
} | null> {
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem('mb_sesion_usuario');
      if (raw) return JSON.parse(raw);
    } catch {}
    return null;
  }

  try {
    const { cookies } = await import('next/headers');
    const cookieStore = await cookies();
    const rawCookie = cookieStore.get('obraclick_sesion')?.value;
    if (rawCookie) {
      return JSON.parse(decodeURIComponent(rawCookie));
    }
  } catch {}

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
        const metodo = String(options?.method || 'GET').toUpperCase();

        // 1. Aislamiento Multi-Tenant por empresa_id
        if (TABLAS_AISLADAS_POR_EMPRESA.has(tabla)) {
          const sesion = await obtenerSesionActivaUniversal();
          const empresaId = sesion?.empresa_id;

          if (empresaId) {
            if (metodo === 'GET' || metodo === 'HEAD' || metodo === 'PATCH' || metodo === 'DELETE') {
              if (!urlObj.searchParams.has('empresa_id')) {
                urlObj.searchParams.set('empresa_id', `eq.${empresaId}`);
              }
            }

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
            if (metodo === 'GET' || metodo === 'HEAD') {
              urlObj.searchParams.set('empresa_id', 'eq.00000000-0000-0000-0000-000000000000');
            }
          }
        }

        const urlFinal = urlObj.toString();

        // 2. Si es escritura (POST/PATCH/DELETE), invalidar caché de esa tabla al instante
        if (metodo !== 'GET' && metodo !== 'HEAD') {
          invalidarCacheTabla(tabla);
          return fetch(urlFinal, { ...options, cache: 'no-store' });
        }

        // 3. En navegador, servir lecturas GET desde memoria si tienen menos de 15s
        if (typeof window !== 'undefined' && metodo === 'GET' && tabla) {
          const ahora = Date.now();
          const hit = cacheGetMemoria.get(urlFinal);
          if (hit && hit.expira > ahora) {
            return new Response(hit.body, {
              status: hit.status,
              statusText: hit.statusText,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          const resp = await fetch(urlFinal, { ...options, cache: 'no-store' });
          if (resp.ok) {
            const texto = await resp.clone().text();
            cacheGetMemoria.set(urlFinal, {
              expira: ahora + TTL_CACHE_MS,
              status: resp.status,
              statusText: resp.statusText,
              body: texto,
            });
          }
          return resp;
        }

        return fetch(urlFinal, { ...options, cache: 'no-store' });
      } catch {
        return fetch(input, { ...options, cache: 'no-store' });
      }
    },
  },
});