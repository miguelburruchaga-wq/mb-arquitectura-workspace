"use client";

import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { moverAPapelera } from '@/lib/papelera';
import ModalVisita, {
  reproducirSonidoAlarmaVisita,
  lanzarNotificacionSistema,
} from '@/components/ModalVisita';
import ModalTarea from '@/components/ModalTarea';
import {
  Calendar as CalendarIcon,
  Clock,
  CheckCircle2,
  Plus,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Bell,
  X,
  Trash2,
  Lock,
} from 'lucide-react';

const MESES_LARGO = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const DIAS_SEMANA = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];
const DIAS_SEMANA_CORTOS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

function formatearFechaCorta(iso?: string | null) {
  if (!iso) return '—';
  const [y, m, d] = String(iso).split('T')[0].split('-');
  if (!y || !m || !d) return String(iso);
  return `${d}/${m}/${y}`;
}

export default function AgendaClient({
  visitasIniciales = [],
  tareasIniciales = [],
  proyectos = [],
  equipo = [],
}: {
  visitasIniciales: any[];
  tareasIniciales?: any[];
  proyectos?: any[];
  equipo?: any[];
}) {
  const router = useRouter();
  const [montado, setMontado] = useState(false);
  const [visitas, setVisitas] = useState<any[]>(visitasIniciales);
  const [tareas, setTareas] = useState<any[]>(tareasIniciales);

  const [pestana, setPestana] = useState<'calendario' | 'pendientes' | 'realizadas'>('calendario');
  const [modoVista, setModoVista] = useState<'Mes' | 'Semana'>('Mes');
  const [fechaCursor, setFechaCursor] = useState(() => new Date());

  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const [filtroProyecto, setFiltroProyecto] = useState('Todos');
  const [filtroTipo, setFiltroTipo] = useState('Todos');
  const [vistaRestringida, setVistaRestringida] = useState(false);

  const [paginaLista, setPaginaLista] = useState(1);
  const [filasPorPaginaLista, setFilasPorPaginaLista] = useState(10);

  const [modalVisita, setModalVisita] = useState(false);
  const [visitaEditando, setVisitaEditando] = useState<any | null>(null);
  const [fechaNuevaVisita, setFechaNuevaVisita] = useState('');

  const [modalTarea, setModalTarea] = useState(false);
  const [tareaEditando, setTareaEditando] = useState<any | null>(null);

  const [alarmaSonando, setAlarmaSonando] = useState<any | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setMontado(true);
  }, []);

  useEffect(() => {
    setVisitas(visitasIniciales);
  }, [visitasIniciales]);

  useEffect(() => {
    setTareas(tareasIniciales);
  }, [tareasIniciales]);

  const mostrarToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const eliminarVisitaRapido = async (v: any) => {
    try {
      await moverAPapelera({
        tabla: 'visitas',
        modulo: 'Visitas y Agenda',
        titulo: v.titulo || v.motivo || 'Visita de obra',
        subtitulo: v.proyecto_codigo ? `${v.proyecto_codigo} · ${v.proyecto_nombre || ''}` : '',
        registro: v,
      });
      setVisitas((prev) => prev.filter((item) => item.id !== v.id));
      mostrarToast('Visita enviada a papelera');
      router.refresh();
    } catch (err: any) {
      alert('Error al eliminar visita: ' + err.message);
    }
  };

  const eliminarTareaRapido = async (t: any) => {
    try {
      await moverAPapelera({
        tabla: 'tareas',
        modulo: 'Tareas',
        titulo: t.titulo || 'Tarea sin título',
        subtitulo: t.proyecto_codigo ? `${t.proyecto_codigo} · ${t.proyecto_nombre || ''}` : '',
        registro: t,
      });
      setTareas((prev) => prev.filter((item) => item.id !== t.id));
      mostrarToast('Tarea enviada a papelera');
      router.refresh();
    } catch (err: any) {
      alert('Error al eliminar tarea: ' + err.message);
    }
  };

  // Monitor en tiempo real de alarmas de Visitas y Agenda
  useEffect(() => {
    const revisarAlarmas = () => {
      const ahora = new Date();
      const yyyy = ahora.getFullYear();
      const mm = String(ahora.getMonth() + 1).padStart(2, '0');
      const dd = String(ahora.getDate()).padStart(2, '0');
      const hh = String(ahora.getHours()).padStart(2, '0');
      const min = String(ahora.getMinutes()).padStart(2, '0');
      const fechaActual = `${yyyy}-${mm}-${dd}`;
      const horaActual = `${hh}:${min}`;

      for (const v of visitas) {
        if (!v.alarma_activa || !v.alarma_fecha || !v.alarma_hora) continue;
        const clave = `mb_alarma_vis_${v.id}_${v.alarma_fecha}_${v.alarma_hora}`;
        if (localStorage.getItem(clave)) continue;

        if (
          v.alarma_fecha < fechaActual ||
          (v.alarma_fecha === fechaActual && v.alarma_hora <= horaActual)
        ) {
          localStorage.setItem(clave, '1');
          setAlarmaSonando(v);
          break;
        }
      }
    };

    revisarAlarmas();
    const timer = setInterval(revisarAlarmas, 5000);
    return () => clearInterval(timer);
  }, [visitas]);

  useEffect(() => {
    if (!alarmaSonando) return;

    const tono = alarmaSonando.alarma_tono || 'Campana Suave';
    const vol =
      typeof alarmaSonando.alarma_volumen === 'number' ? alarmaSonando.alarma_volumen : 80;

    reproducirSonidoAlarmaVisita(tono, vol);
    lanzarNotificacionSistema(
      '🔔 Recordatorio de Agenda / Visita',
      `${alarmaSonando.titulo || alarmaSonando.motivo} (${alarmaSonando.alarma_hora} hs)`
    );

    const loopSonido = setInterval(() => {
      reproducirSonidoAlarmaVisita(tono, vol);
    }, 2200);

    return () => clearInterval(loopSonido);
  }, [alarmaSonando]);

  // Unificar Visitas, Tareas y Entregas de Obra
  const eventosUnificados = useMemo(() => {
    const lista: any[] = [];

    for (const v of visitas) {
      if (filtroProyecto !== 'Todos' && v.proyecto_codigo !== filtroProyecto) continue;
      if (filtroTipo !== 'Todos' && filtroTipo !== 'Visita') continue;

      const fechaIso = String(v.fecha || '').split('T')[0];

      lista.push({
        uid: `vis-${v.id}`,
        clase: 'Visita',
        fecha: fechaIso,
        hora: v.horario || v.hora || '',
        titulo: v.titulo || v.motivo || 'Visita de obra',
        subtitulo: v.tipo || 'Visita de obra',
        responsable: v.responsable || '',
        proyecto_codigo: v.proyecto_codigo || '',
        proyecto_nombre: v.proyecto_nombre || '',
        estadoTexto: v.estado || 'Programada',
        realizada: v.estado === 'Realizada',
        alarma_activa: Boolean(v.alarma_activa),
        raw: v,
      });
    }

    for (const t of tareas) {
      if (filtroProyecto !== 'Todos' && t.proyecto_codigo !== filtroProyecto) continue;
      if (filtroTipo !== 'Todos' && filtroTipo !== 'Tarea') continue;

      const fechaIso = String(t.fecha_vencimiento || '').split('T')[0];

      lista.push({
        uid: `tar-${t.id}`,
        clase: 'Tarea',
        fecha: fechaIso,
        hora: '',
        titulo: t.titulo || 'Tarea',
        subtitulo: 'Tarea',
        responsable: t.responsable || '',
        proyecto_codigo: t.proyecto_codigo || '',
        proyecto_nombre: t.proyecto_nombre || '',
        estadoTexto: t.estado || 'Por realizar',
        realizada: t.estado === 'Finalizado' || t.estado === 'Completada',
        alarma_activa: false,
        raw: t,
      });
    }

    for (const p of proyectos) {
      if (filtroProyecto !== 'Todos' && p.codigo !== filtroProyecto) continue;
      if (filtroTipo !== 'Todos' && filtroTipo !== 'Entrega') continue;

      const fechaIso = String(p.entrega_estimada || '').split('T')[0];
      if (!fechaIso) continue;

      lista.push({
        uid: `ent-${p.codigo}`,
        clase: 'Entrega',
        fecha: fechaIso,
        hora: '',
        titulo: `Entrega · ${p.nombre}`,
        subtitulo: 'Entrega de obra',
        responsable: p.responsable || '',
        proyecto_codigo: p.codigo,
        proyecto_nombre: p.nombre,
        estadoTexto: p.estado || 'En Curso',
        realizada: p.estado === 'Finalizado',
        alarma_activa: false,
        raw: p,
      });
    }

    return lista;
  }, [visitas, tareas, proyectos, filtroProyecto, filtroTipo]);

  const anioActual = fechaCursor.getFullYear();
  const mesActual = fechaCursor.getMonth();
  const prefijoMes = `${anioActual}-${String(mesActual + 1).padStart(2, '0')}`;

  const kpis = useMemo(() => {
    const eventosMes = eventosUnificados.filter((e) => e.fecha.startsWith(prefijoMes)).length;
    const visitasRealizadas = visitas.filter((v) => v.estado === 'Realizada').length;
    const visitasPendientes = visitas.filter((v) => v.estado !== 'Realizada').length;
    const tareasCompletadas = tareas.filter(
      (t) => t.estado === 'Finalizado' || t.estado === 'Completada'
    ).length;

    return {
      eventosMes,
      visitasRealizadas,
      visitasPendientes,
      tareasTotal: tareas.length,
      tareasCompletadas,
    };
  }, [eventosUnificados, prefijoMes, visitas, tareas]);

  const celdasCalendario = useMemo(() => {
    if (modoVista === 'Semana') {
      const base = new Date(fechaCursor);
      const day = base.getDay();
      const diffLun = day === 0 ? -6 : 1 - day;
      base.setDate(base.getDate() + diffLun);

      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(base);
        d.setDate(base.getDate() + i);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        return {
          iso,
          dia: d.getDate(),
          esMesActual: d.getMonth() === mesActual,
        };
      });
    }

    const primerDiaMes = new Date(anioActual, mesActual, 1);
    const diaSemanaInicio = primerDiaMes.getDay();
    const offsetLunes = diaSemanaInicio === 0 ? 6 : diaSemanaInicio - 1;

    const inicioGrilla = new Date(anioActual, mesActual, 1 - offsetLunes);
    return Array.from({ length: 35 }, (_, i) => {
      const d = new Date(inicioGrilla);
      d.setDate(inicioGrilla.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      return {
        iso,
        dia: d.getDate(),
        esMesActual: d.getMonth() === mesActual,
      };
    });
  }, [fechaCursor, anioActual, mesActual, modoVista]);

  const moverPeriodo = (delta: number) => {
    const next = new Date(fechaCursor);
    if (modoVista === 'Semana') {
      next.setDate(next.getDate() + delta * 7);
    } else {
      next.setMonth(next.getMonth() + delta);
    }
    setFechaCursor(next);
  };

  const eventosPendientes = useMemo(
    () => eventosUnificados.filter((e) => !e.realizada),
    [eventosUnificados]
  );

  const eventosRealizados = useMemo(
    () => eventosUnificados.filter((e) => e.realizada),
    [eventosUnificados]
  );

  const listaActiva = pestana === 'pendientes' ? eventosPendientes : eventosRealizados;
  const totalPaginasLista = Math.max(1, Math.ceil(listaActiva.length / filasPorPaginaLista));
  const paginaSeguraLista = Math.min(paginaLista, totalPaginasLista);
  const inicioIdxLista = (paginaSeguraLista - 1) * filasPorPaginaLista;
  const eventosPaginadosLista = listaActiva.slice(
    inicioIdxLista,
    inicioIdxLista + filasPorPaginaLista
  );

  const hoyIso = new Date().toISOString().split('T')[0];

  return (
    <div className="min-h-screen text-white p-4 sm:p-8 font-sans">
      {/* CABECERA */}
      <div className="mb-4 sm:mb-6">
        <h1 className="text-3xl font-extrabold tracking-tight text-white">Visitas y Agenda</h1>
        <p className="text-xs text-gray-400 mt-1">
          Visitas de obra, reuniones con clientes, coordinación de proveedores y calendario unificado
        </p>

        {/* CONTROLES SUPERIORES EN MÓVIL (IMAGEN 2, 3 Y 4) */}
        <div className="md:hidden mt-3 space-y-2.5">
          <button
            type="button"
            onClick={() => setVistaRestringida(!vistaRestringida)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              vistaRestringida
                ? 'bg-[#D4EE36]/15 border-[#D4EE36]/40 text-[#D4EE36]'
                : 'bg-[#181818] border-white/10 text-gray-200'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            {vistaRestringida ? 'Mostrar datos' : 'Restringir vista'}
          </button>

          <button
            type="button"
            onClick={() => {
              setTareaEditando(null);
              setModalTarea(true);
            }}
            className="w-full py-2.5 rounded-xl bg-[#181818] hover:bg-white/10 border border-white/15 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#D4EE36]" /> Nueva tarea
          </button>
        </div>
      </div>

      {/* 4 TARJETAS KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-5">
        <div className="bg-[#181818] border border-white/10 rounded-2xl p-4">
          <div className="text-xs text-gray-400">Eventos de {MESES_LARGO[mesActual]}</div>
          <div className="text-2xl font-extrabold text-white mt-1.5">{kpis.eventosMes}</div>
        </div>
        <div className="bg-[#181818] border border-white/10 rounded-2xl p-4">
          <div className="text-xs text-gray-400">Visitas realizadas</div>
          <div className="text-2xl font-extrabold text-emerald-400 mt-1.5">
            {kpis.visitasRealizadas}
          </div>
        </div>
        <div className="bg-[#181818] border border-white/10 rounded-2xl p-4">
          <div className="text-xs text-gray-400">Visitas pendientes</div>
          <div className="text-2xl font-extrabold text-[#D4EE36] mt-1.5">
            {kpis.visitasPendientes}
          </div>
        </div>
        <div className="bg-[#181818] border border-white/10 rounded-2xl p-4">
          <div className="text-xs text-gray-400">Tareas / Entregas</div>
          <div className="text-2xl font-extrabold text-white mt-1.5">
            {kpis.tareasTotal}{' '}
            <span className="text-gray-500 text-lg">/ {kpis.tareasCompletadas}</span>
          </div>
        </div>
      </div>

      {/* BARRA DE PESTAÑAS + BOTONES ACCIÓN */}
      <div className="flex flex-wrap justify-between items-center gap-3 mb-0 md:mb-5">
        <div className="grid grid-cols-3 md:inline-flex w-full md:w-auto items-center gap-1 border-b border-white/10">
          {[
            {
              id: 'calendario',
              label: 'Calendario',
              mobileLabel: 'Calendario',
              icon: CalendarIcon,
            },
            {
              id: 'pendientes',
              label: `Pendientes (${eventosPendientes.length})`,
              mobileLabel: 'Pendientes',
              icon: Clock,
            },
            {
              id: 'realizadas',
              label: `Realizadas (${eventosRealizados.length})`,
              mobileLabel: 'Realizadas',
              icon: CheckCircle2,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const activo = pestana === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setPestana(tab.id as any);
                  setPaginaLista(1);
                }}
                className={`px-2.5 sm:px-4 py-2.5 rounded-t-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 border border-b-0 transition-colors cursor-pointer ${
                  activo
                    ? 'bg-[#181818] border-white/15 text-[#D4EE36]'
                    : 'border-transparent text-gray-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="md:hidden">{tab.mobileLabel}</span>
                <span className="hidden md:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden md:flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setVisitaEditando(null);
              setFechaNuevaVisita('');
              setModalVisita(true);
            }}
            className="bg-[#D4EE36] hover:bg-[#c3de28] text-black px-4 py-2 rounded-xl font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Agendar visita
          </button>
          <button
            type="button"
            onClick={() => {
              setTareaEditando(null);
              setModalTarea(true);
            }}
            className="bg-[#181818] hover:bg-white/10 border border-white/15 text-white px-4 py-2 rounded-xl font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Nueva tarea
          </button>
        </div>
      </div>

      {/* PESTAÑA 1: CALENDARIO */}
      {pestana === 'calendario' && (
        <div className="bg-[#181818] border border-white/10 rounded-b-2xl md:rounded-2xl p-4 sm:p-5 shadow-2xl">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
            <div className="flex items-center gap-3.5 sm:gap-4 text-xs font-bold text-gray-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D4EE36]" /> Visita
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> Tarea
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Entrega de obra
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
              <button
                type="button"
                onClick={() => setMostrarFiltros((v) => !v)}
                className="bg-[#222] hover:bg-white/10 border border-white/10 text-white px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" /> Filtros
              </button>

              <div className="hidden sm:inline-flex bg-[#222] border border-white/10 rounded-xl p-0.5">
                {(['Mes', 'Semana'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModoVista(m)}
                    className={`px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                      modoVista === m ? 'bg-[#D4EE36] text-black' : 'text-gray-300 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="bg-[#222] border border-white/10 rounded-xl px-2.5 py-1.5 inline-flex items-center gap-2.5 text-xs font-extrabold text-white">
                <button
                  type="button"
                  onClick={() => moverPeriodo(-1)}
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span>
                  {MESES_LARGO[mesActual]} {anioActual}
                </span>
                <button
                  type="button"
                  onClick={() => moverPeriodo(1)}
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setFechaCursor(new Date())}
                  className="text-[#D4EE36] hover:underline ml-1 cursor-pointer"
                >
                  Hoy
                </button>
              </div>
            </div>
          </div>

          {mostrarFiltros && (
            <div className="flex flex-wrap items-center gap-3 mb-4 p-3 rounded-xl bg-[#121212] border border-white/10 text-xs">
              <select
                value={filtroProyecto}
                onChange={(e) => setFiltroProyecto(e.target.value)}
                className="w-full sm:w-auto bg-[#1C1C1C] border border-gray-700 rounded-lg px-3 py-2 text-white font-semibold"
              >
                <option value="Todos">Proyecto: Todos</option>
                {proyectos.map((p) => (
                  <option key={p.codigo} value={p.codigo}>
                    {p.codigo} · {p.nombre}
                  </option>
                ))}
              </select>

              <select
                value={filtroTipo}
                onChange={(e) => setFiltroTipo(e.target.value)}
                className="w-full sm:w-auto bg-[#1C1C1C] border border-gray-700 rounded-lg px-3 py-2 text-white font-semibold"
              >
                <option value="Todos">Tipo: Todos</option>
                <option value="Visita">Solo Visitas</option>
                <option value="Tarea">Solo Tareas</option>
                <option value="Entrega">Solo Entregas de obra</option>
              </select>
            </div>
          )}

          <div className="border border-white/10 rounded-xl overflow-hidden">
            <div className="grid grid-cols-7 bg-[#141414] border-b border-white/10">
              {DIAS_SEMANA.map((d, idx) => (
                <div
                  key={`${d}-${idx}`}
                  className="px-1 sm:px-3 py-2.5 text-center sm:text-left text-[11px] font-extrabold text-gray-400 border-r border-white/10 last:border-r-0"
                >
                  <span className="sm:hidden">{DIAS_SEMANA_CORTOS[idx]}</span>
                  <span className="hidden sm:inline">{d}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7">
              {celdasCalendario.map((celda) => {
                const eventosDia = eventosUnificados.filter((e) => e.fecha === celda.iso);
                const esHoy = celda.iso === hoyIso;

                return (
                  <div
                    key={celda.iso}
                    onClick={() => {
                      setVisitaEditando(null);
                      setFechaNuevaVisita(celda.iso);
                      setModalVisita(true);
                    }}
                    className={`min-h-[62px] sm:min-h-[118px] p-1.5 sm:p-2 border-r border-b border-white/10 last:border-r-0 transition-colors cursor-pointer hover:bg-white/[0.03] ${
                      celda.esMesActual ? 'bg-[#161616]' : 'bg-[#121212]/70'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row justify-between items-center mb-1">
                      <span
                        className={`text-xs font-extrabold ${
                          esHoy
                            ? 'bg-[#D4EE36] text-black px-1.5 py-0.5 rounded'
                            : celda.esMesActual
                            ? 'text-white'
                            : 'text-gray-600'
                        }`}
                      >
                        {celda.dia}
                      </span>

                      {eventosDia.length > 0 && (
                        <>
                          {/* Puntos de color en móvil */}
                          <div className="flex sm:hidden items-center gap-1 mt-1">
                            {eventosDia.slice(0, 3).map((ev) => (
                              <span
                                key={ev.uid}
                                className={`w-1.5 h-1.5 rounded-full ${
                                  ev.clase === 'Visita'
                                    ? 'bg-[#D4EE36]'
                                    : ev.clase === 'Tarea'
                                    ? 'bg-sky-400'
                                    : 'bg-emerald-400'
                                }`}
                              />
                            ))}
                          </div>
                          {/* Contador en desktop */}
                          <span className="hidden sm:inline bg-white/10 text-gray-300 text-[10px] font-bold px-1.5 py-0.2 rounded">
                            {eventosDia.length}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Tarjetas detalladas en desktop */}
                    <div className="hidden sm:block space-y-1">
                      {eventosDia.map((ev) => {
                        const estiloCard =
                          ev.clase === 'Visita'
                            ? 'bg-amber-950/75 border-amber-500/50 text-amber-200'
                            : ev.clase === 'Tarea'
                            ? 'bg-sky-950/75 border-sky-500/50 text-sky-200'
                            : 'bg-emerald-950/75 border-emerald-500/50 text-emerald-200';

                        return (
                          <div
                            key={ev.uid}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (ev.clase === 'Visita') {
                                setVisitaEditando(ev.raw);
                                setModalVisita(true);
                              } else if (ev.clase === 'Tarea') {
                                setTareaEditando(ev.raw);
                                setModalTarea(true);
                              }
                            }}
                            className={`group rounded-lg border px-2 py-1 text-[10px] leading-tight ${estiloCard}`}
                          >
                            <div className="font-bold opacity-85 flex items-center justify-between gap-1">
                              <span className="truncate">
                                {ev.hora ? `${ev.hora} · ` : ''}
                                {ev.subtitulo}
                              </span>
                              <div className="flex items-center gap-1 flex-shrink-0">
                                {ev.alarma_activa && (
                                  <Bell className="w-2.5 h-2.5 text-[#EAB308]" />
                                )}
                                {(ev.clase === 'Visita' || ev.clase === 'Tarea') && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (ev.clase === 'Visita') eliminarVisitaRapido(ev.raw);
                                      else eliminarTareaRapido(ev.raw);
                                    }}
                                    title="Enviar a papelera"
                                    className="opacity-0 group-hover:opacity-100 hover:text-rose-400 transition-opacity p-0.5 rounded cursor-pointer"
                                  >
                                    <Trash2 className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="font-extrabold text-white truncate mt-0.5">
                              {ev.titulo}
                            </div>
                            {ev.proyecto_codigo && (
                              <div className="text-[9px] opacity-75 truncate mt-0.5">
                                {ev.proyecto_codigo} · {ev.proyecto_nombre}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* PESTAÑAS 2 Y 3: PENDIENTES / REALIZADAS (IMAGEN 3 Y 4) */}
      {(pestana === 'pendientes' || pestana === 'realizadas') && (
        <div className="bg-[#181818] border border-white/10 rounded-b-2xl md:rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs font-bold text-gray-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D4EE36]" /> Visita
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> Tarea
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Entrega de obra
              </span>
            </div>

            <button
              type="button"
              onClick={() => setMostrarFiltros((v) => !v)}
              className="bg-[#222] hover:bg-white/10 border border-white/10 text-white px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Filtros
            </button>
          </div>

          {mostrarFiltros && (
            <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-[#121212] border border-white/10 text-xs">
              <select
                value={filtroProyecto}
                onChange={(e) => {
                  setFiltroProyecto(e.target.value);
                  setPaginaLista(1);
                }}
                className="w-full sm:w-auto bg-[#1C1C1C] border border-gray-700 rounded-lg px-3 py-2 text-white font-semibold"
              >
                <option value="Todos">Proyecto: Todos</option>
                {proyectos.map((p) => (
                  <option key={p.codigo} value={p.codigo}>
                    {p.codigo} · {p.nombre}
                  </option>
                ))}
              </select>

              <select
                value={filtroTipo}
                onChange={(e) => {
                  setFiltroTipo(e.target.value);
                  setPaginaLista(1);
                }}
                className="w-full sm:w-auto bg-[#1C1C1C] border border-gray-700 rounded-lg px-3 py-2 text-white font-semibold"
              >
                <option value="Todos">Tipo: Todos</option>
                <option value="Visita">Solo Visitas</option>
                <option value="Tarea">Solo Tareas</option>
                <option value="Entrega">Solo Entregas de obra</option>
              </select>
            </div>
          )}

          {eventosPaginadosLista.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-8">
              {pestana === 'pendientes'
                ? 'No hay visitas o tareas pendientes.'
                : 'Aún no hay visitas o tareas realizadas.'}
            </p>
          ) : (
            <div className="space-y-3">
              {eventosPaginadosLista.map((ev) => {
                const vencida = !ev.realizada && ev.fecha && ev.fecha < hoyIso;
                const badgeTipo =
                  ev.clase === 'Visita'
                    ? 'bg-amber-950/70 border-amber-600/50 text-[#EAB308]'
                    : ev.clase === 'Tarea'
                    ? 'bg-sky-950/70 border-sky-600/50 text-sky-300'
                    : 'bg-emerald-950/70 border-emerald-600/50 text-emerald-300';

                return (
                  <div
                    key={ev.uid}
                    onClick={() => {
                      if (ev.clase === 'Visita') {
                        setVisitaEditando(ev.raw);
                        setModalVisita(true);
                      } else if (ev.clase === 'Tarea') {
                        setTareaEditando(ev.raw);
                        setModalTarea(true);
                      }
                    }}
                    className="bg-[#121212] border border-white/10 hover:border-white/25 rounded-2xl p-4 space-y-3 cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`px-2.5 py-0.5 rounded-full border font-extrabold text-[11px] ${badgeTipo}`}>
                        {ev.clase}
                      </span>
                      <span className="text-gray-300 font-semibold">
                        {ev.fecha ? formatearFechaCorta(ev.fecha) : 'Sin fecha'}
                        {ev.hora ? ` · ${ev.hora} hs` : ''}
                      </span>
                      {vencida && (
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-950/80 border border-rose-700/60 text-rose-400 text-[11px] font-bold">
                          Vencida
                        </span>
                      )}
                    </div>

                    <div>
                      <div className="text-sm font-extrabold text-white leading-snug">
                        {vistaRestringida ? '••••••••••••' : ev.titulo}
                      </div>
                      <div className="text-xs text-gray-400 mt-1">
                        {ev.subtitulo}
                        {ev.proyecto_codigo ? ` · ${ev.proyecto_codigo}` : ''}
                        {ev.proyecto_nombre ? ` · ${ev.proyecto_nombre}` : ''}
                        {ev.responsable ? ` · ${ev.responsable}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${
                          ev.realizada
                            ? 'bg-emerald-950/70 border-emerald-700/50 text-emerald-400'
                            : 'bg-[#1C1C1C] border-white/10 text-gray-200'
                        }`}
                      >
                        {ev.realizada ? 'Finalizado' : ev.estadoTexto}
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (ev.clase === 'Visita') {
                              setVisitaEditando(ev.raw);
                              setModalVisita(true);
                            } else if (ev.clase === 'Tarea') {
                              setTareaEditando(ev.raw);
                              setModalTarea(true);
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-[#242424] border border-white/10 text-xs font-bold text-white cursor-pointer"
                        >
                          Abrir ficha
                        </button>

                        {(ev.clase === 'Visita' || ev.clase === 'Tarea') && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (ev.clase === 'Visita') eliminarVisitaRapido(ev.raw);
                              else eliminarTareaRapido(ev.raw);
                            }}
                            className="p-2 rounded-xl bg-[#242424] border border-white/10 text-gray-400 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* PAGINACIÓN */}
          <div className="pt-3 border-t border-white/10 flex flex-wrap justify-between items-center gap-3 text-xs text-gray-400">
            <div className="flex items-center gap-2">
              <span>
                Mostrando{' '}
                <strong className="text-white">
                  {listaActiva.length === 0 ? 0 : inicioIdxLista + 1}–
                  {Math.min(inicioIdxLista + filasPorPaginaLista, listaActiva.length)}
                </strong>{' '}
                de <strong className="text-white">{listaActiva.length}</strong>
              </span>
              <span>·</span>
              <span>Filas por página:</span>
              <select
                value={filasPorPaginaLista}
                onChange={(e) => {
                  setFilasPorPaginaLista(Number(e.target.value));
                  setPaginaLista(1);
                }}
                className="bg-[#121212] border border-white/10 rounded-lg px-2 py-1 text-xs font-bold text-white"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={paginaSeguraLista <= 1}
                onClick={() => setPaginaLista((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-xl bg-[#121212] border border-white/10 text-xs font-semibold text-gray-300 disabled:opacity-40 cursor-pointer"
              >
                ‹ Anterior
              </button>
              <span className="px-3.5 py-1.5 rounded-xl bg-[#D4EE36] text-black text-xs font-extrabold">
                Página {paginaSeguraLista}
              </span>
              <button
                type="button"
                disabled={paginaSeguraLista >= totalPaginasLista}
                onClick={() => setPaginaLista((p) => Math.min(totalPaginasLista, p + 1))}
                className="px-3 py-1.5 rounded-xl bg-[#121212] border border-white/10 text-xs font-semibold text-gray-300 disabled:opacity-40 cursor-pointer"
              >
                Siguiente ›
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BOTÓN FLOTANTE + AGENDAR VISITA EN MÓVIL (ENCIMA DEL DOCK INFERIOR) */}
      <button
        type="button"
        onClick={() => {
          setVisitaEditando(null);
          setFechaNuevaVisita('');
          setModalVisita(true);
        }}
        className="md:hidden fixed bottom-24 right-4 z-40 bg-[#D4EE36] text-black px-4 py-3 rounded-2xl font-extrabold text-xs inline-flex items-center gap-1.5 shadow-2xl cursor-pointer"
      >
        <Plus className="w-4 h-4 stroke-[2.5]" /> Agendar visita
      </button>

      <ModalVisita
        abierto={modalVisita}
        onClose={() => {
          setModalVisita(false);
          setVisitaEditando(null);
          setFechaNuevaVisita('');
        }}
        onGuardado={(msg) => {
          mostrarToast(msg);
          router.refresh();
        }}
        visitaEditando={visitaEditando}
        proyectos={proyectos}
        equipo={equipo}
        fechaInicial={fechaNuevaVisita}
      />

      <ModalTarea
        abierto={modalTarea}
        onClose={() => {
          setModalTarea(false);
          setTareaEditando(null);
        }}
        onGuardado={(msg) => {
          mostrarToast(msg);
          router.refresh();
        }}
        tareaEditando={tareaEditando}
        proyectos={proyectos}
        equipo={equipo}
      />

      {/* ALARMA SONORA CONTINUA EMERGENTE */}
      {alarmaSonando &&
        montado &&
        createPortal(
          <div className="fixed top-6 right-6 bg-[#1C1C1C] border-2 border-[#EAB308] shadow-2xl rounded-2xl p-4 w-80 z-[10000] space-y-2.5 animate-pulse">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#EAB308]">
                🔔 ALARMA ACTIVA · AGENDA
              </span>
              <button
                type="button"
                onClick={() => setAlarmaSonando(null)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm font-extrabold text-white">
              {alarmaSonando.titulo || alarmaSonando.motivo}
            </div>
            <div className="text-xs text-gray-300">
              {alarmaSonando.proyecto_codigo ? `${alarmaSonando.proyecto_codigo} · ` : ''}
              Alarma: {formatearFechaCorta(alarmaSonando.alarma_fecha)} a las{' '}
              {alarmaSonando.alarma_hora} hs
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={async () => {
                  const item = alarmaSonando;
                  setAlarmaSonando(null);
                  await supabase
                    .from('visitas')
                    .update({ alarma_activa: false })
                    .eq('id', item.id);
                  setVisitas((prev) =>
                    prev.map((v) => (v.id === item.id ? { ...v, alarma_activa: false } : v))
                  );
                }}
                className="w-full py-2 rounded-xl bg-[#EAB308] hover:bg-[#CA9A04] text-black text-xs font-extrabold cursor-pointer"
              >
                Detener alarma
              </button>
            </div>
          </div>,
          document.body
        )}

      {toast &&
        montado &&
        createPortal(
          <div className="fixed bottom-24 xl:bottom-8 left-1/2 -translate-x-1/2 bg-[#161616] border border-gray-700/80 shadow-2xl rounded-xl px-5 py-3.5 flex items-center gap-3 z-[9999]">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span className="text-sm font-semibold text-white">{toast}</span>
          </div>,
          document.body
        )}
    </div>
  );
}