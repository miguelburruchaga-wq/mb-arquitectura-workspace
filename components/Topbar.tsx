"use client";

import { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { usePreferencias } from '@/components/PreferenciasProvider';
import NotificacionesTopbar from '@/components/NotificacionesTopbar';
import InstructivoGuiado from '@/components/InstructivoGuiado';
import { Search, Sun, Moon, AlarmClock, Menu } from 'lucide-react';

interface UsuarioConectado {
  key: string;
  nombre: string;
  foto_url?: string;
}

export default function Topbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { modoPantalla, setModoPantalla, tr } = usePreferencias();

  const [busquedaGlobal, setBusquedaGlobal] = useState('');
  const [recordatoriosActivos, setRecordatoriosActivos] = useState(true);
  const [conectadosEnVivo, setConectadosEnVivo] = useState<UsuarioConectado[]>([]);
  const [usuario, setUsuario] = useState<{
    id?: string | number;
    nombre: string;
    rol_sistema?: string;
    rol_b2b?: string;
    empresa_id?: string | null;
    foto_url?: string;
  }>({
    nombre: 'Usuario',
    rol_sistema: 'Titular',
  });

  useEffect(() => {
    let usuarioActual: {
      id?: string | number;
      nombre: string;
      rol_sistema?: string;
      rol_b2b?: string;
      empresa_id?: string | null;
      foto_url?: string;
    } = {
      nombre: 'Usuario',
      rol_sistema: 'Titular',
    };

    try {
      const saved = localStorage.getItem('mb_sesion_usuario');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.nombre) {
          usuarioActual = parsed;
          setUsuario(parsed);
        }
      }
      const savedRec = localStorage.getItem('mb_recordatorios_activos');
      if (savedRec === '0') setRecordatoriosActivos(false);
    } catch {
      // Silencioso
    }

    const clavePropia = String(usuarioActual.id || usuarioActual.nombre || 'usuario_activo');
    setConectadosEnVivo([
      {
        key: clavePropia,
        nombre: usuarioActual.nombre,
        foto_url: usuarioActual.foto_url,
      },
    ]);

    // Canal de presencia privado por empresa (ninguna empresa ve conectados de otra)
    const salaEmpresa = usuarioActual.empresa_id || usuarioActual.rol_b2b || 'principal';
    const canalPresencia = supabase.channel(`obraclick_presencia_${salaEmpresa}`, {
      config: {
        presence: {
          key: clavePropia,
        },
      },
    });

    const actualizarListaPresencia = () => {
      const state = canalPresencia.presenceState();
      const mapaUsuarios = new Map<string, UsuarioConectado>();

      Object.entries(state).forEach(([key, presencias]) => {
        const lista = Array.isArray(presencias) ? presencias : [];
        const ultimo: any = lista[lista.length - 1] || {};
        const nombre = String(ultimo.nombre || key).trim();
        if (nombre) {
          mapaUsuarios.set(nombre.toLowerCase(), {
            key,
            nombre,
            foto_url: ultimo.foto_url || undefined,
          });
        }
      });

      if (mapaUsuarios.size === 0) {
        mapaUsuarios.set(usuarioActual.nombre.toLowerCase(), {
          key: clavePropia,
          nombre: usuarioActual.nombre,
          foto_url: usuarioActual.foto_url,
        });
      }

      setConectadosEnVivo(Array.from(mapaUsuarios.values()));
    };

    canalPresencia
      .on('presence', { event: 'sync' }, actualizarListaPresencia)
      .on('presence', { event: 'join' }, actualizarListaPresencia)
      .on('presence', { event: 'leave' }, actualizarListaPresencia)
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await canalPresencia.track({
            nombre: usuarioActual.nombre,
            foto_url: usuarioActual.foto_url || null,
            conectado_en: new Date().toISOString(),
          });
        }
      });

    return () => {
      supabase.removeChannel(canalPresencia);
    };
  }, []);

  if (pathname === '/login') return null;

  const alternarRecordatorios = () => {
    const next = !recordatoriosActivos;
    setRecordatoriosActivos(next);
    localStorage.setItem('mb_recordatorios_activos', next ? '1' : '0');
  };

  const manejarBusqueda = (e: React.FormEvent) => {
    e.preventDefault();
    const q = busquedaGlobal.trim();
    if (!q) return;
    router.push(`/proyectos?q=${encodeURIComponent(q)}`);
  };

  const abrirMenuMovil = () => {
    window.dispatchEvent(new Event('mb_toggle_sidebar_mobile'));
  };

  return (
    <header className="sticky top-2 sm:top-3 z-40 mx-2 sm:mx-3 mt-2 sm:mt-3 mb-1 bg-[#181818]/95 backdrop-blur-md border border-white/10 rounded-full px-2.5 sm:px-4 py-1.5 sm:py-2 flex items-center justify-between gap-1.5 sm:gap-2 shadow-xl max-w-[calc(100vw-1rem)]">
      {/* BOTÓN HAMBURGUESA EN MÓVIL/VENTANA CHICA + BUSCADOR */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0">
        <button
          type="button"
          onClick={abrirMenuMovil}
          title="Abrir menú"
          className="xl:hidden w-8 h-8 rounded-full bg-[#25272E] hover:bg-white/10 border border-white/10 flex items-center justify-center text-gray-200 flex-shrink-0 cursor-pointer"
        >
          <Menu className="w-4 h-4" />
        </button>

        <form onSubmit={manejarBusqueda} className="relative flex-1 min-w-[72px] max-w-md">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 sm:left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busquedaGlobal}
            onChange={(e) => setBusquedaGlobal(e.target.value)}
            placeholder={tr('buscarPlaceholder')}
            className="w-full bg-[#22242A] border border-white/10 focus:border-[#D4EE36]/60 rounded-full pl-8 sm:pl-9 pr-2.5 py-1.5 text-xs text-white placeholder-gray-400 outline-none"
          />
        </form>
      </div>

      {/* CONTROLES DERECHA ULTRA-COMPACTOS EN MÓVIL */}
      <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
        <button
          type="button"
          onClick={() => setModoPantalla(modoPantalla === 'claro' ? 'oscuro' : 'claro')}
          title={modoPantalla === 'claro' ? tr('oscuro') : tr('claro')}
          className="bg-[#25272E] hover:bg-white/10 border border-white/10 rounded-full p-2 xl:px-3 xl:py-1.5 text-xs font-bold text-gray-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          {modoPantalla === 'claro' ? (
            <>
              <Moon className="w-3.5 h-3.5 text-[#D4EE36]" />
              <span className="hidden xl:inline">{tr('oscuro')}</span>
            </>
          ) : (
            <>
              <Sun className="w-3.5 h-3.5 text-[#D4EE36]" />
              <span className="hidden xl:inline">{tr('claro')}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={alternarRecordatorios}
          title={recordatoriosActivos ? tr('recordatoriosSi') : tr('recordatoriosNo')}
          className="hidden sm:inline-flex bg-[#25272E] hover:bg-white/10 border border-white/10 rounded-full p-2 xl:px-3 xl:py-1.5 text-xs font-bold text-gray-200 items-center gap-1.5 cursor-pointer"
        >
          <AlarmClock className="w-3.5 h-3.5 text-[#D4EE36]" />
          <span className="hidden xl:inline">
            {recordatoriosActivos ? tr('recordatoriosSi') : tr('recordatoriosNo')}
          </span>
        </button>

        <span className="hidden md:inline-block bg-[#2B2410] border border-[#EAB308]/50 text-[#EAB308] rounded-full px-3 py-1.5 text-xs font-extrabold">
          {usuario.rol_b2b === 'super_admin' ? 'Master' : usuario.rol_sistema || tr('titular')}
        </span>

        {/* NOTIFICACIONES */}
        <NotificacionesTopbar />

        {/* INSTRUCTIVO INTERACTIVO CONTEXTUAL */}
        <InstructivoGuiado tr={tr} />

        {/* AVATARES EN VIVO (SOLO DE LA EMPRESA ACTUAL) */}
        <div className="flex items-center -space-x-1.5 pl-0.5">
          {conectadosEnVivo.map((m) => {
            const ini = String(m.nombre || '?')
              .replace(/^Arq\.\s*/i, '')
              .split(' ')
              .map((p: string) => p[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();
            return (
              <div
                key={m.key}
                title={`${m.nombre} · En línea`}
                className="relative w-7 h-7 rounded-full border-2 border-[#181818] bg-[#25272E] flex items-center justify-center text-[10px] font-extrabold text-lime-300 overflow-hidden"
              >
                {m.foto_url ? (
                  <img src={m.foto_url} alt={m.nombre} className="w-full h-full object-cover" />
                ) : (
                  ini
                )}
                <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-400 border border-[#181818]" />
              </div>
            );
          })}
        </div>
      </div>
    </header>
  );
}