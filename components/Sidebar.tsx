"use client";

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import ModalAjustesEstudio from '@/components/ModalAjustesEstudio';
import { determinarRolB2B, UsuarioSesion, useAuth } from '@/components/AuthGate';
import {
  LayoutDashboard,
  Users,
  FileSpreadsheet,
  Compass,
  CheckSquare,
  Calendar,
  Truck,
  ShoppingCart,
  FileText,
  CircleDollarSign,
  UserCheck,
  Trash2,
  Settings,
  X,
  Store,
} from 'lucide-react';

const MENU_ITEMS_COMPLETO = [
  { href: '/', label: 'Dashboard', shortLabel: 'Inicio', icon: LayoutDashboard },
  { href: '/clientes', label: 'Clientes', shortLabel: 'Clientes', icon: Users },
  { href: '/presupuestos', label: 'Presupuestos', shortLabel: 'Presup.', icon: FileSpreadsheet },
  { href: '/proyectos', label: 'Proyectos', shortLabel: 'Proyectos', icon: Compass },
  { href: '/tareas', label: 'Tareas', shortLabel: 'Tareas', icon: CheckSquare },
  { href: '/agenda', label: 'Visitas y Agenda', shortLabel: 'Visitas', icon: Calendar },
  { href: '/proveedores', label: 'Proveedores', shortLabel: 'Proveedores', icon: Truck },
  { href: '/compras', label: 'Compras y Pedidos', shortLabel: 'Compras', icon: ShoppingCart },
  { href: '/documentos', label: 'Documentos', shortLabel: 'Planos', icon: FileText },
  { href: '/finanzas', label: 'Finanzas', shortLabel: 'Finanzas', icon: CircleDollarSign },
  { href: '/equipo', label: 'Equipo', shortLabel: 'Equipo', icon: UserCheck },
];

const MENU_ITEMS_COMERCIO = [
  { href: '/compras', label: 'Portal de Comercios', shortLabel: 'Pedidos', icon: Store },
  { href: '/finanzas', label: 'Finanzas y Facturación', shortLabel: 'Finanzas', icon: CircleDollarSign },
  { href: '/equipo', label: 'Equipo Mostrador', shortLabel: 'Equipo', icon: UserCheck },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { cerrarSesion: cerrarSesionAuthGate } = useAuth();
  const [modalAjustesAbierto, setModalAjustesAbierto] = useState(false);
  const [drawerMovilAbierto, setDrawerMovilAbierto] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const [estudioNombre, setEstudioNombre] = useState('ObraClick');
  const [logoEstudio, setLogoEstudio] = useState('');
  const [usuario, setUsuario] = useState<UsuarioSesion>({
    nombre: 'Alejandro Fego',
    email: 'alejandrofego1986@gmail.com',
    rol: 'Creador · Plataforma Maestra',
    tipo_acceso: 'Super Admin',
    rol_b2b: 'super_admin',
    es_titular_empresa: true,
    empresa_nombre: 'MB Arquitectura SA',
  });
  const [cantidadPapelera, setCantidadPapelera] = useState(0);

  const sincronizarIdentidad = () => {
    try {
      const saved = localStorage.getItem('mb_sesion_usuario');
      const parsedUser: UsuarioSesion | null = saved ? JSON.parse(saved) : null;

      const claveAjustes = parsedUser?.empresa_id
        ? `mb_ajustes_estudio_${parsedUser.empresa_id}`
        : 'mb_ajustes_estudio';
      const ajustesRaw = localStorage.getItem(claveAjustes);
      const ajustes = ajustesRaw ? JSON.parse(ajustesRaw) : null;

      if (parsedUser?.empresa_nombre) {
        setEstudioNombre(parsedUser.empresa_nombre);
      } else if (ajustes?.nombreEstudio) {
        setEstudioNombre(ajustes.nombreEstudio);
      }

      if (parsedUser?.rol_b2b === 'super_admin') {
        setLogoEstudio(
          ajustes?.logoUrl && String(ajustes.logoUrl).trim() !== ''
            ? ajustes.logoUrl
            : '/logo-mb.png'
        );
      } else {
        const logoEmpresaPropia = localStorage.getItem(
          `obraclick_logo_${parsedUser?.empresa_id || 'custom'}`
        );
        setLogoEstudio(logoEmpresaPropia || '');
      }

      if (parsedUser?.nombre) {
        const rolDetectado =
          parsedUser.rol_b2b || determinarRolB2B(parsedUser.email, parsedUser.tipo_acceso);
        setUsuario({ ...parsedUser, rol_b2b: rolDetectado });
      }
    } catch {}
  };

  useEffect(() => {
    sincronizarIdentidad();
    window.addEventListener('mb_ajustes_actualizados', sincronizarIdentidad);
    window.addEventListener('mb_apariencia_updated', sincronizarIdentidad);

    const toggleDrawer = () => setDrawerMovilAbierto((prev) => !prev);
    window.addEventListener('mb_toggle_sidebar_mobile', toggleDrawer);

    const cargarPapelera = async () => {
      const { count } = await supabase
        .from('papelera')
        .select('*', { count: 'exact', head: true });
      if (typeof count === 'number') setCantidadPapelera(count);
    };
    cargarPapelera();

    return () => {
      window.removeEventListener('mb_ajustes_actualizados', sincronizarIdentidad);
      window.removeEventListener('mb_apariencia_updated', sincronizarIdentidad);
      window.removeEventListener('mb_toggle_sidebar_mobile', toggleDrawer);
    };
  }, [pathname]);

  useEffect(() => {
    setDrawerMovilAbierto(false);
  }, [pathname]);

  const rolActual = usuario.rol_b2b || determinarRolB2B(usuario.email, usuario.tipo_acceso);
  const esSuperAdmin = rolActual === 'super_admin';
  const esTitular = Boolean(usuario.es_titular_empresa) || esSuperAdmin;

  const itemsMenuVisibles = useMemo(() => {
    if (rolActual === 'comercio') {
      return esTitular
        ? MENU_ITEMS_COMERCIO
        : MENU_ITEMS_COMERCIO.filter((i) => i.href !== '/equipo' && i.href !== '/finanzas');
    }

    let base = esSuperAdmin
      ? MENU_ITEMS_COMPLETO
      : MENU_ITEMS_COMPLETO.filter((i) => i.href !== '/proveedores');

    if (!esTitular) {
      base = base.filter((i) => i.href !== '/equipo' && i.href !== '/finanzas');
    }

    return base;
  }, [rolActual, esSuperAdmin, esTitular]);

  const manejarSalir = async () => {
    if (saliendo) return;
    setSaliendo(true);
    try {
      localStorage.removeItem('mb_sesion_usuario');
      Object.keys(localStorage).forEach((k) => {
        if (k.startsWith('sb-') && k.endsWith('-auth-token')) {
          localStorage.removeItem(k);
        }
      });
      document.cookie = 'obraclick_sesion=; path=/; max-age=0; SameSite=Lax';
      await supabase.auth.signOut({ scope: 'global' });
    } catch {}
    cerrarSesionAuthGate();
    window.location.href = '/';
  };

  if (pathname === '/login') return null;

  const inicialesUsuario = usuario.nombre
    .replace(/^Arq\.\s*/i, '')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const inicialesEmpresa = estudioNombre
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const etiquetaBadgeRol =
    rolActual === 'super_admin' ? 'MASTER' : esTitular ? 'TITULAR' : 'EQUIPO';

  const renderContenidoSidebar = (esMovil = false) => (
    <>
      <div className="overflow-y-auto pr-0.5">
        <div className="flex items-center justify-between gap-2 px-2 py-2.5 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white border border-white/20 p-1 flex items-center justify-center shadow-md overflow-hidden flex-shrink-0">
              {logoEstudio ? (
                <img
                  src={logoEstudio}
                  alt={estudioNombre}
                  onError={() => setLogoEstudio('')}
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="text-black font-black text-sm">{inicialesEmpresa || 'OC'}</span>
              )}
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-wide text-white leading-tight">
                {rolActual === 'comercio' ? 'PORTAL COMERCIO' : 'OBRACLICK'}
              </div>
              <div className="text-[10px] tracking-[0.18em] text-gray-400 font-semibold truncate max-w-[140px]">
                | {estudioNombre.toUpperCase()}
              </div>
            </div>
          </div>

          {esMovil && (
            <button
              type="button"
              onClick={() => setDrawerMovilAbierto(false)}
              className="p-2 rounded-xl bg-white/5 text-gray-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav className="space-y-1">
          {itemsMenuVisibles.map((item) => {
            const Icon = item.icon;
            const activo =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  activo
                    ? 'bg-[#D4EE36] text-black shadow-md'
                    : 'text-gray-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="pt-3 border-t border-white/10 space-y-1.5">
        {esTitular && (
          <>
            {rolActual !== 'comercio' && (
              <Link
                href="/papelera"
                className={`flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  pathname.startsWith('/papelera')
                    ? 'bg-white/10 text-white'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Trash2 className="w-4 h-4" /> Papelera
                </span>
                {cantidadPapelera > 0 && (
                  <span className="bg-rose-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                    {cantidadPapelera}
                  </span>
                )}
              </Link>
            )}

            <button
              type="button"
              onClick={() => setModalAjustesAbierto(true)}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                modalAjustesAbierto
                  ? 'bg-white/10 text-white'
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Settings className="w-4 h-4" /> Configuración
            </button>
          </>
        )}

        <div className="bg-[#121212] border border-white/10 rounded-2xl p-2.5 flex items-center justify-between gap-2 mt-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {usuario.foto_url ? (
              <img
                src={usuario.foto_url}
                alt={usuario.nombre}
                className="w-8 h-8 rounded-full object-cover flex-shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-white text-black font-extrabold text-xs flex items-center justify-center flex-shrink-0">
                {inicialesUsuario}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-white truncate">{usuario.nombre}</span>
                <span className="bg-[#EAB308] text-black text-[9px] font-extrabold px-1.5 py-0.2 rounded">
                  {etiquetaBadgeRol}
                </span>
              </div>
              <div className="text-[10px] text-gray-400 truncate">{estudioNombre}</div>
            </div>
          </div>

          <button
            type="button"
            disabled={saliendo}
            onClick={manejarSalir}
            className="text-[11px] font-bold text-gray-300 hover:text-[#D4EE36] px-2 py-1 rounded-lg hover:bg-white/5 cursor-pointer flex-shrink-0"
          >
            {saliendo ? '...' : 'Salir'}
          </button>
        </div>
      </div>
    </>
  );

  return (
    <>
      <aside className="hidden xl:flex w-64 m-3 h-[calc(100vh-1.5rem)] sticky top-3 bg-[#181818] border border-white/10 rounded-[28px] shadow-2xl flex-col justify-between p-4 flex-shrink-0 select-none z-30">
        {renderContenidoSidebar(false)}
      </aside>

      {drawerMovilAbierto && (
        <div className="xl:hidden fixed inset-0 z-[10020] flex">
          <div
            onClick={() => setDrawerMovilAbierto(false)}
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
          />
          <aside className="relative w-72 max-w-[85vw] m-3 h-[calc(100vh-1.5rem)] bg-[#181818] border border-white/15 rounded-[28px] shadow-2xl flex flex-col justify-between p-4 z-10">
            {renderContenidoSidebar(true)}
          </aside>
        </div>
      )}

      <nav className="xl:hidden fixed bottom-2.5 left-2.5 right-2.5 z-40 bg-[#14171D]/95 backdrop-blur-md border border-white/10 rounded-[24px] px-2 py-1.5 shadow-2xl">
        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {itemsMenuVisibles.map((item) => {
            const Icon = item.icon;
            const activo =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center min-w-[64px] px-2.5 py-2 rounded-2xl text-[10px] font-bold transition-all flex-shrink-0 ${
                  activo
                    ? 'bg-[#D4EE36] text-black shadow-md'
                    : 'text-gray-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4 mb-1" />
                <span className="truncate">{item.shortLabel}</span>
              </Link>
            );
          })}

          {esTitular && (
            <>
              {rolActual !== 'comercio' && (
                <Link
                  href="/papelera"
                  className={`relative flex flex-col items-center justify-center min-w-[64px] px-2.5 py-2 rounded-2xl text-[10px] font-bold transition-all flex-shrink-0 ${
                    pathname.startsWith('/papelera')
                      ? 'bg-[#D4EE36] text-black shadow-md'
                      : 'text-gray-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Trash2 className="w-4 h-4 mb-1" />
                  <span>Papelera</span>
                  {cantidadPapelera > 0 && (
                    <span className="absolute top-1 right-2 bg-[#D4EE36] text-black border border-black text-[9px] font-extrabold px-1.5 rounded-full">
                      {cantidadPapelera}
                    </span>
                  )}
                </Link>
              )}

              <button
                type="button"
                onClick={() => setModalAjustesAbierto(true)}
                className="flex flex-col items-center justify-center min-w-[64px] px-2.5 py-2 rounded-2xl text-[10px] font-bold text-gray-300 hover:text-white hover:bg-white/5 flex-shrink-0 cursor-pointer"
              >
                <Settings className="w-4 h-4 mb-1" />
                <span>Ajustes</span>
              </button>
            </>
          )}
        </div>
      </nav>

      <ModalAjustesEstudio
        abierto={modalAjustesAbierto}
        onClose={() => setModalAjustesAbierto(false)}
      />
    </>
  );
}