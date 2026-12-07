"use client";

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { moverAPapelera } from '@/lib/papelera';
import ModalTarea from '@/components/ModalTarea';
import {
  Plus,
  Search,
  Upload,
  Download,
  Lock,
  List,
  Columns,
  Calendar,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Check,
  CheckCircle2,
  Tag,
  Trash2,
  Users,
  GripVertical,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';

const COLUMNAS_KANBAN = [
  { id: 'Por Realizar', label: 'POR REALIZAR', dot: 'bg-cyan-400', badge: 'text-cyan-400 border-cyan-500/40 bg-cyan-950/50' },
  { id: 'En Curso', label: 'EN CURSO', dot: 'bg-[#EAB308]', badge: 'text-[#EAB308] border-[#EAB308]/40 bg-amber-950/50' },
  { id: 'En Revisión', label: 'EN REVISIÓN', dot: 'bg-purple-400', badge: 'text-purple-400 border-purple-500/40 bg-purple-950/50' },
  { id: 'Finalizado', label: 'COMPLETADAS', dot: 'bg-emerald-400', badge: 'text-emerald-400 border-emerald-500/40 bg-emerald-950/50' },
];

function formatearFechaCorta(iso?: string | null): string {
  if (!iso) return '—';
  const [y, m, d] = String(iso).split('T')[0].split('-');
  if (!y || !m || !d) return String(iso);
  return `${d}/${m}/${y}`;
}

function formatearFechaMini(iso?: string | null): string {
  if (!iso) return '';
  const [y, m, d] = String(iso).split('T')[0].split('-');
  if (!y || !m || !d) return '';
  return `${d}/${m}/${y.slice(-2)}`;
}

export default function TareasClient({
  tareasIniciales = [],
  proyectos = [],
  equipo = [],
  proyectoFijoCodigo = '',
  compacto = false,
}: {
  tareasIniciales: any[];
  proyectos?: any[];
  equipo?: any[];
  proyectoFijoCodigo?: string;
  compacto?: boolean;
}) {
  const router = useRouter();
  const [tareas, setTareas] = useState<any[]>(tareasIniciales);
  const [personalPorTarea, setPersonalPorTarea] = useState<Record<string, number>>({});
  const [ordenManualCrono, setOrdenManualCrono] = useState<Record<string, number>>({});
  const [tareaArrastradaId, setTareaArrastradaId] = useState<string | null>(null);
  const [tareaDestinoId, setTareaDestinoId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('mb_personal_tareas');
      if (saved) {
        setPersonalPorTarea(JSON.parse(saved));
      }
      const savedOrden = localStorage.getItem('mb_orden_crono_tareas');
      if (savedOrden) {
        setOrdenManualCrono(JSON.parse(savedOrden));
      }
    } catch {
      // Silencioso
    }
  }, []);

  useEffect(() => {
    setTareas(tareasIniciales);
    setPersonalPorTarea((prev) => {
      const merged = { ...prev };
      for (const t of tareasIniciales) {
        if (typeof t.cantidad_personal === 'number' && t.cantidad_personal > 0) {
          merged[String(t.id)] = t.cantidad_personal;
        }
      }
      return merged;
    });
  }, [tareasIniciales]);

  const [vista, setVista] = useState<'lista' | 'kanban' | 'cronograma'>('lista');

  const [filtroPill, setFiltroPill] = useState<
    'pendientes' | 'por_realizar' | 'en_curso' | 'atrasadas' | 'completadas'
  >('pendientes');
  const [busqueda, setBusqueda] = useState('');
  const [filtroProyecto, setFiltroProyecto] = useState(proyectoFijoCodigo || 'Todos');
  const [filtroResponsable, setFiltroResponsable] = useState('Todos');
  const [filtroPeriodo, setFiltroPeriodo] = useState('Todos');
  const [vistaRestringida, setVistaRestringida] = useState(false);

  const [pagina, setPagina] = useState(1);
  const [filasPorPagina, setFilasPorPagina] = useState(10);

  const [zoomCrono, setZoomCrono] = useState<'semana' | 'mes' | 'trimestre' | 'anio' | 'todo'>('todo');
  const [offsetCrono, setOffsetCrono] = useState(0);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [tareaEditando, setTareaEditando] = useState<any | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const mostrarToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const normalizarEstado = (est: string) => {
    const e = String(est || '').toLowerCase().trim();
    if (e === 'finalizado' || e === 'completada' || e === 'completadas') return 'Finalizado';
    if (e === 'en curso') return 'En Curso';
    if (e === 'en revisión' || e === 'en revision') return 'En Revisión';
    return 'Por Realizar';
  };

  const esAtrasada = (t: any) => {
    const est = normalizarEstado(t.estado);
    if (est === 'Finalizado') return false;
    const hoyIso = new Date().toISOString().split('T')[0];
    return Boolean(t.fecha_vencimiento && String(t.fecha_vencimiento).split('T')[0] < hoyIso);
  };

  const calcularAvanceTarea = (t: any): number => {
    const est = normalizarEstado(t.estado);
    if (est === 'Finalizado' || t.fecha_fin_real) return 100;
    if (typeof t.porcentaje_avance === 'number' && t.porcentaje_avance > 0) {
      return Math.min(100, Math.max(0, Math.round(t.porcentaje_avance)));
    }
    if (est === 'En Revisión') return 85;
    if (est === 'En Curso') {
      const iniStr = String(t.fecha_inicio_real || t.fecha_inicio || '').split('T')[0];
      const finStr = String(t.fecha_vencimiento || '').split('T')[0];
      if (iniStr && finStr) {
        const s = new Date(iniStr + 'T00:00:00').getTime();
        const e = new Date(finStr + 'T23:59:59').getTime();
        const hoyMs = new Date().setHours(12, 0, 0, 0);
        if (!Number.isNaN(s) && !Number.isNaN(e) && e > s && hoyMs > s) {
          const pct = Math.round(((hoyMs - s) / (e - s)) * 100);
          return Math.max(15, Math.min(90, pct));
        }
      }
      return 50;
    }
    return 0;
  };

  const obtenerRangoRealTarea = (t: any): { ini: string; fin: string; etiquetaFin: string } | null => {
    const est = normalizarEstado(t.estado);
    const hoyStr = new Date().toISOString().split('T')[0];
    const iniReal = t.fecha_inicio_real ? String(t.fecha_inicio_real).split('T')[0] : '';
    const finReal = t.fecha_fin_real ? String(t.fecha_fin_real).split('T')[0] : '';
    const iniPlan = t.fecha_inicio ? String(t.fecha_inicio).split('T')[0] : '';

    if (iniReal) {
      if (iniReal > hoyStr && !finReal) return null;
      const fin = finReal || (est === 'Finalizado' ? String(t.fecha_vencimiento || hoyStr).split('T')[0] : hoyStr);
      return {
        ini: iniReal,
        fin,
        etiquetaFin: finReal || est === 'Finalizado' ? formatearFechaMini(fin) : 'Hoy',
      };
    }

    if (est === 'En Curso' || est === 'En Revisión' || est === 'Finalizado') {
      const ini = iniPlan || hoyStr;
      if (ini > hoyStr && est !== 'Finalizado') return null;
      const fin = finReal || (est === 'Finalizado' ? String(t.fecha_vencimiento || hoyStr).split('T')[0] : hoyStr);
      return {
        ini,
        fin,
        etiquetaFin: finReal || est === 'Finalizado' ? formatearFechaMini(fin) : 'Hoy',
      };
    }

    if (iniPlan && iniPlan <= hoyStr) {
      return {
        ini: iniPlan,
        fin: hoyStr,
        etiquetaFin: 'Hoy',
      };
    }

    return null;
  };

  const cambiarEstadoTarea = async (tareaId: number, nuevoEstado: string) => {
    setTareas((prev) =>
      prev.map((item) => (item.id === tareaId ? { ...item, estado: nuevoEstado } : item))
    );
    await supabase.from('tareas').update({ estado: nuevoEstado }).eq('id', tareaId);
    mostrarToast(`Tarea movida a ${nuevoEstado}`);
    router.refresh();
  };

  const actualizarFechaCronogramaTarea = async (
    tarea: any,
    campo: 'fecha_inicio' | 'fecha_vencimiento' | 'fecha_inicio_real' | 'fecha_fin_real',
    valor: string
  ) => {
    const valLimpio = valor || null;
    setTareas((prev) =>
      prev.map((item) => (item.id === tarea.id ? { ...item, [campo]: valLimpio } : item))
    );

    const { error } = await supabase
      .from('tareas')
      .update({ [campo]: valLimpio })
      .eq('id', tarea.id);

    if (error) {
      mostrarToast('Fecha actualizada en vista');
    } else {
      mostrarToast('Fecha de cronograma actualizada');
    }
    router.refresh();
  };

  const actualizarPersonalTarea = async (tareaId: string | number, cantidad: number) => {
    const val = Math.max(0, Math.floor(cantidad || 0));
    const key = String(tareaId);

    setPersonalPorTarea((prev) => {
      const updated = { ...prev, [key]: val };
      try {
        localStorage.setItem('mb_personal_tareas', JSON.stringify(updated));
      } catch {
        // Silencioso
      }
      return updated;
    });

    await supabase
      .from('tareas')
      .update({ cantidad_personal: val })
      .eq('id', tareaId);
  };

  const moverTareaKanban = async (t: any, direccion: -1 | 1) => {
    const actual = normalizarEstado(t.estado);
    const idx = COLUMNAS_KANBAN.findIndex((c) => c.id === actual);
    const nuevoIdx = idx + direccion;
    if (nuevoIdx < 0 || nuevoIdx >= COLUMNAS_KANBAN.length) return;
    await cambiarEstadoTarea(t.id, COLUMNAS_KANBAN[nuevoIdx].id);
  };

  const toggleCompletar = async (t: any) => {
    const actual = normalizarEstado(t.estado);
    const nuevo = actual === 'Finalizado' ? 'Por Realizar' : 'Finalizado';
    await cambiarEstadoTarea(t.id, nuevo);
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

  const tareasBase = useMemo(() => {
    if (!proyectoFijoCodigo) return tareas;
    return tareas.filter((t) => t.proyecto_codigo === proyectoFijoCodigo);
  }, [tareas, proyectoFijoCodigo]);

  const stats = useMemo(() => {
    let pendientes = 0;
    let porRealizar = 0;
    let enCurso = 0;
    let atrasadas = 0;
    let completadas = 0;

    for (const t of tareasBase) {
      const est = normalizarEstado(t.estado);
      if (est === 'Finalizado') {
        completadas++;
      } else {
        pendientes++;
        if (est === 'En Curso') enCurso++;
        else if (est === 'Por Realizar') porRealizar++;
        if (esAtrasada(t)) atrasadas++;
      }
    }
    return { pendientes, porRealizar, enCurso, atrasadas, completadas };
  }, [tareasBase]);

  const tareasFiltradas = useMemo(() => {
    const hoy = new Date();
    const mesActual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
    const anioActual = String(hoy.getFullYear());

    return tareasBase.filter((t) => {
      const est = normalizarEstado(t.estado);

      if (vista !== 'kanban') {
        if (filtroPill === 'pendientes' && est === 'Finalizado') return false;
        if (filtroPill === 'por_realizar' && est !== 'Por Realizar') return false;
        if (filtroPill === 'en_curso' && est !== 'En Curso') return false;
        if (filtroPill === 'atrasadas' && !esAtrasada(t)) return false;
        if (filtroPill === 'completadas' && est !== 'Finalizado') return false;
      } else {
        if (filtroPill === 'por_realizar' && est !== 'Por Realizar') return false;
        if (filtroPill === 'en_curso' && est !== 'En Curso') return false;
        if (filtroPill === 'atrasadas' && !esAtrasada(t)) return false;
        if (filtroPill === 'completadas' && est !== 'Finalizado') return false;
      }

      const q = busqueda.toLowerCase().trim();
      const coincideBusq =
        !q ||
        (t.titulo || '').toLowerCase().includes(q) ||
        (t.proyecto_codigo || '').toLowerCase().includes(q) ||
        (t.proyecto_nombre || '').toLowerCase().includes(q) ||
        (t.responsable || '').toLowerCase().includes(q) ||
        (t.rubro || '').toLowerCase().includes(q) ||
        (t.descripcion || '').toLowerCase().includes(q);

      const proyectoActivo = proyectoFijoCodigo || filtroProyecto;
      const coincideProy =
        proyectoActivo === 'Todos' || t.proyecto_codigo === proyectoActivo;

      const coincideResp =
        filtroResponsable === 'Todos' || t.responsable === filtroResponsable;

      let coincidePeriodo = true;
      const fechaRef = t.fecha_vencimiento || t.fecha_inicio || '';
      if (filtroPeriodo === 'Este mes' && fechaRef) {
        coincidePeriodo = String(fechaRef).startsWith(mesActual);
      } else if (filtroPeriodo === 'Este año' && fechaRef) {
        coincidePeriodo = String(fechaRef).startsWith(anioActual);
      }

      return coincideBusq && coincideProy && coincideResp && coincidePeriodo;
    });
  }, [
    tareasBase,
    proyectoFijoCodigo,
    vista,
    filtroPill,
    busqueda,
    filtroProyecto,
    filtroResponsable,
    filtroPeriodo,
  ]);

  const tareasOrdenadasCronograma = useMemo(() => {
    return [...tareasFiltradas].sort((a, b) => {
      const fA = String(a.fecha_inicio || a.fecha_inicio_real || a.fecha_vencimiento || '9999-12-31');
      const fB = String(b.fecha_inicio || b.fecha_inicio_real || b.fecha_vencimiento || '9999-12-31');
      if (fA !== fB) return fA.localeCompare(fB);

      const ordA = ordenManualCrono[String(a.id)];
      const ordB = ordenManualCrono[String(b.id)];
      if (ordA !== undefined && ordB !== undefined && ordA !== ordB) {
        return ordA - ordB;
      }
      if (ordA !== undefined && ordB === undefined) return -1;
      if (ordA === undefined && ordB !== undefined) return 1;

      return Number(a.id || 0) - Number(b.id || 0);
    });
  }, [tareasFiltradas, ordenManualCrono]);

  const persistirNuevoOrdenCronograma = (listaNueva: any[]) => {
    const mapaActualizado: Record<string, number> = { ...ordenManualCrono };
    listaNueva.forEach((item, index) => {
      mapaActualizado[String(item.id)] = index;
    });
    setOrdenManualCrono(mapaActualizado);
    try {
      localStorage.setItem('mb_orden_crono_tareas', JSON.stringify(mapaActualizado));
    } catch {
      // Silencioso
    }
  };

  const moverPosicionCronograma = (indiceActual: number, direccion: -1 | 1) => {
    const nuevoIndice = indiceActual + direccion;
    if (nuevoIndice < 0 || nuevoIndice >= tareasOrdenadasCronograma.length) return;
    const copia = [...tareasOrdenadasCronograma];
    const [movida] = copia.splice(indiceActual, 1);
    copia.splice(nuevoIndice, 0, movida);
    persistirNuevoOrdenCronograma(copia);
  };

  const soltarTareaEnCronograma = (idOrigen: string, idDestino: string) => {
    if (!idOrigen || !idDestino || idOrigen === idDestino) return;
    const idxOrigen = tareasOrdenadasCronograma.findIndex((t) => String(t.id) === idOrigen);
    const idxDestino = tareasOrdenadasCronograma.findIndex((t) => String(t.id) === idDestino);
    if (idxOrigen === -1 || idxDestino === -1) return;
    const copia = [...tareasOrdenadasCronograma];
    const [movida] = copia.splice(idxOrigen, 1);
    copia.splice(idxDestino, 0, movida);
    persistirNuevoOrdenCronograma(copia);
  };

  const totalPaginas = Math.max(1, Math.ceil(tareasFiltradas.length / filasPorPagina));
  const inicio = (pagina - 1) * filasPorPagina;
  const tareasPaginadas = tareasFiltradas.slice(inicio, inicio + filasPorPagina);

  const exportarCsv = () => {
    const encabezados = ['Titulo', 'Rubro', 'Proyecto', 'Personal', 'Inicio', 'Vence', 'Prioridad', 'Estado'];
    const filas = tareasFiltradas.map((t) => [
      `"${String(t.titulo || '').replace(/"/g, '""')}"`,
      `"${String(t.rubro || '').replace(/"/g, '""')}"`,
      `"${t.proyecto_codigo ? `${t.proyecto_codigo} · ${t.proyecto_nombre}` : 'General'}"`,
      Number(personalPorTarea[String(t.id)] || 0),
      t.fecha_inicio || '',
      t.fecha_vencimiento || '',
      t.prioridad || 'Media',
      normalizarEstado(t.estado),
    ]);
    const csv = [encabezados.join(','), ...filas.map((f) => f.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tareas_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const rangoCronograma = useMemo(() => {
    const hoy = new Date();
    const columnas: { key: string; label: string; startMs: number; endMs: number }[] = [];

    const fechasTareas: number[] = [];
    tareasOrdenadasCronograma.forEach((t) => {
      [t.fecha_inicio, t.fecha_vencimiento, t.fecha_inicio_real, t.fecha_fin_real].forEach(
        (f) => {
          if (f) {
            const iso = String(f).split('T')[0];
            const ms = new Date(iso + 'T00:00:00').getTime();
            if (!Number.isNaN(ms)) fechasTareas.push(ms);
          }
        }
      );
    });

    const fechaAnclaMs = fechasTareas.length > 0 ? Math.min(...fechasTareas) : Date.now();
    const fechaAncla = new Date(fechaAnclaMs);

    if (zoomCrono === 'semana') {
      const lunes = new Date(fechaAncla);
      lunes.setDate(fechaAncla.getDate() - ((fechaAncla.getDay() + 6) % 7) + offsetCrono * 7);
      for (let i = 0; i < 7; i++) {
        const d = new Date(lunes);
        d.setDate(lunes.getDate() + i);
        const s = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0).getTime();
        const e = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59).getTime();
        const diaStr = d.toLocaleDateString('es-AR', {
          weekday: 'short',
          day: '2-digit',
          month: '2-digit',
        });
        columnas.push({
          key: d.toISOString(),
          label: diaStr.charAt(0).toUpperCase() + diaStr.slice(1),
          startMs: s,
          endMs: e,
        });
      }
    } else if (zoomCrono === 'mes') {
      const baseMes = new Date(fechaAncla.getFullYear(), fechaAncla.getMonth() + offsetCrono, 1);
      const diasEnMes = new Date(baseMes.getFullYear(), baseMes.getMonth() + 1, 0).getDate();
      for (let dia = 1; dia <= diasEnMes; dia += 3) {
        const finDia = Math.min(diasEnMes, dia + 2);
        const s = new Date(baseMes.getFullYear(), baseMes.getMonth(), dia, 0, 0, 0).getTime();
        const e = new Date(baseMes.getFullYear(), baseMes.getMonth(), finDia, 23, 59, 59).getTime();
        columnas.push({
          key: `${baseMes.getFullYear()}-${baseMes.getMonth()}-${dia}`,
          label: `${String(dia).padStart(2, '0')}/${String(baseMes.getMonth() + 1).padStart(
            2,
            '0'
          )}`,
          startMs: s,
          endMs: e,
        });
      }
    } else if (zoomCrono === 'trimestre' || zoomCrono === 'anio') {
      const cantMeses = zoomCrono === 'trimestre' ? 3 : 12;
      const inicioMes = new Date(
        fechaAncla.getFullYear(),
        fechaAncla.getMonth() + offsetCrono * cantMeses,
        1
      );
      for (let i = 0; i < cantMeses; i++) {
        const d = new Date(inicioMes.getFullYear(), inicioMes.getMonth() + i, 1);
        const s = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0).getTime();
        const e = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59).getTime();
        const nombreMes = d.toLocaleDateString('es-AR', { month: 'short', year: '2-digit' });
        columnas.push({
          key: `${d.getFullYear()}-${d.getMonth()}`,
          label: nombreMes.charAt(0).toUpperCase() + nombreMes.slice(1),
          startMs: s,
          endMs: e,
        });
      }
    } else {
      const minT = fechasTareas.length > 0 ? Math.min(...fechasTareas) : hoy.getTime();
      const maxT = fechasTareas.length > 0 ? Math.max(...fechasTareas) : hoy.getTime();

      const inicio = new Date(minT);
      inicio.setDate(1);
      inicio.setMonth(inicio.getMonth() + offsetCrono);

      const fin = new Date(maxT);
      fin.setDate(1);
      fin.setMonth(fin.getMonth() + offsetCrono);

      const cursor = new Date(inicio);
      while (cursor <= fin && columnas.length < 36) {
        const y = cursor.getFullYear();
        const m = cursor.getMonth();
        const s = new Date(y, m, 1, 0, 0, 0).getTime();
        const e = new Date(y, m + 1, 0, 23, 59, 59).getTime();
        const nombreMes = cursor.toLocaleDateString('es-AR', { month: 'short', year: '2-digit' });
        columnas.push({
          key: `${y}-${m}`,
          label: nombreMes.charAt(0).toUpperCase() + nombreMes.slice(1),
          startMs: s,
          endMs: e,
        });
        cursor.setMonth(cursor.getMonth() + 1);
      }
    }

    const totalStart = columnas[0]?.startMs || Date.now();
    const totalEnd = columnas[columnas.length - 1]?.endMs || Date.now() + 86400000 * 30;

    const semanas: { key: string; label: string; startMs: number; endMs: number }[] = [];
    const cursorSem = new Date(totalStart);
    cursorSem.setHours(0, 0, 0, 0);
    const diaSem = (cursorSem.getDay() + 6) % 7;
    cursorSem.setDate(cursorSem.getDate() - diaSem);

    let idxSem = 1;
    while (cursorSem.getTime() <= totalEnd && idxSem <= 160) {
      const sMs = cursorSem.getTime();
      const finSem = new Date(cursorSem);
      finSem.setDate(finSem.getDate() + 6);
      finSem.setHours(23, 59, 59, 999);
      const eMs = finSem.getTime();

      if (eMs >= totalStart && sMs <= totalEnd) {
        const d1 = String(cursorSem.getDate()).padStart(2, '0');
        const m1 = String(cursorSem.getMonth() + 1).padStart(2, '0');
        semanas.push({
          key: `sem-${idxSem}-${sMs}`,
          label: `S${idxSem} (${d1}/${m1})`,
          startMs: sMs,
          endMs: eMs,
        });
      }
      cursorSem.setDate(cursorSem.getDate() + 7);
      idxSem++;
    }

    return { columnas, semanas, totalStart, totalEnd };
  }, [tareasOrdenadasCronograma, zoomCrono, offsetCrono]);

  const sumatoriaPersonalPorSemana = useMemo(() => {
    return rangoCronograma.semanas.map((sem) => {
      let total = 0;
      for (const t of tareasOrdenadasCronograma) {
        const cant = Number(personalPorTarea[String(t.id)] || 0);
        if (cant <= 0) continue;

        const iniStr = String(t.fecha_inicio_real || t.fecha_inicio || '').split('T')[0];
        const finStr = String(
          t.fecha_fin_real || t.fecha_vencimiento || iniStr
        ).split('T')[0];

        if (!iniStr) continue;

        const s = new Date(iniStr + 'T00:00:00').getTime();
        const e = new Date(finStr + 'T23:59:59').getTime();

        if (!Number.isNaN(s) && !Number.isNaN(e) && s <= sem.endMs && e >= sem.startMs) {
          total += cant;
        }
      }
      return { ...sem, total };
    });
  }, [rangoCronograma.semanas, tareasOrdenadasCronograma, personalPorTarea]);

  const totalPersonalGeneralTareas = useMemo(() => {
    return tareasOrdenadasCronograma.reduce(
      (acc, t) => acc + Number(personalPorTarea[String(t.id)] || 0),
      0
    );
  }, [tareasOrdenadasCronograma, personalPorTarea]);

  const calcularPosicionBarra = (ini?: string | null, fin?: string | null) => {
    if (!ini) return null;
    const iniIso = String(ini).split('T')[0];
    const s = new Date(iniIso + 'T00:00:00').getTime();
    if (Number.isNaN(s)) return null;
    const finIso = fin ? String(fin).split('T')[0] : '';
    const eRaw = finIso ? new Date(finIso + 'T23:59:59').getTime() : s + 86400000 * 7;
    const e = Math.max(s + 86400000 * 1, Number.isNaN(eRaw) ? s + 86400000 * 7 : eRaw);

    if (e < rangoCronograma.totalStart || s > rangoCronograma.totalEnd) return null;

    const sClamp = Math.max(s, rangoCronograma.totalStart);
    const eClamp = Math.min(e, rangoCronograma.totalEnd);

    const span = Math.max(1, rangoCronograma.totalEnd - rangoCronograma.totalStart);
    const leftPct = Math.max(0, Math.min(98, ((sClamp - rangoCronograma.totalStart) / span) * 100));
    const widthPct = Math.max(2, ((eClamp - sClamp) / span) * 100);
    const finalWidthPct = Math.min(100 - leftPct, widthPct);

    const cabeAdentro = finalWidthPct >= 15;
    const ponerALaIzquierda = !cabeAdentro && leftPct > 72;

    return {
      left: `${leftPct}%`,
      width: `${finalWidthPct}%`,
      leftPct,
      finalWidthPct,
      cabeAdentro,
      ponerALaIzquierda,
    };
  };

  const exportarCronogramaTareasPdf = () => {
    const ventana = window.open('', '_blank', 'width=1280,height=850');
    if (!ventana) return;

    const encabezadosMeses = rangoCronograma.columnas
      .map(
        (c) =>
          `<th style="border:1px solid #d1d5db;padding:5px 3px;font-size:10px;text-align:center;background:#f3f4f6;color:#000000;">${c.label}</th>`
      )
      .join('');

    const filasHtml = tareasOrdenadasCronograma
      .map((t) => {
        const pct = calcularAvanceTarea(t);
        const pers = Number(personalPorTarea[String(t.id)] || 0);
        const iniPlan = t.fecha_inicio ? String(t.fecha_inicio).split('T')[0] : '';
        const finPlan = t.fecha_vencimiento ? String(t.fecha_vencimiento).split('T')[0] : '';
        const rangoReal = obtenerRangoRealTarea(t);

        const posPlan = calcularPosicionBarra(iniPlan || finPlan, finPlan || iniPlan);
        const posReal = rangoReal ? calcularPosicionBarra(rangoReal.ini, rangoReal.fin) : null;

        const textoPlan =
          iniPlan || finPlan
            ? `${formatearFechaMini(iniPlan || finPlan)} → ${formatearFechaMini(finPlan || iniPlan)}`
            : '';
        const textoReal = rangoReal
          ? `${formatearFechaMini(rangoReal.ini)} → ${rangoReal.etiquetaFin}`
          : '';

        const renderBarraPdf = (
          pos: ReturnType<typeof calcularPosicionBarra>,
          texto: string,
          topOrBottom: 'top:5px' | 'bottom:5px',
          bg: string
        ) => {
          if (!pos) return '';
          if (pos.cabeAdentro) {
            return `<div style="position:absolute;${topOrBottom};left:${pos.left};width:${pos.width};height:14px;background:${bg};border-radius:3px;font-size:8px;color:#000000;font-weight:800;padding:0 4px;line-height:14px;white-space:nowrap;">${texto}</div>`;
          }
          const estiloTexto = pos.ponerALaIzquierda
            ? `right:${100 - pos.leftPct + 0.8}%;`
            : `left:${pos.leftPct + pos.finalWidthPct + 0.8}%;`;
          return `
            <div style="position:absolute;${topOrBottom};left:${pos.left};width:${pos.width};height:14px;background:${bg};border-radius:3px;"></div>
            <div style="position:absolute;${topOrBottom};${estiloTexto}height:14px;line-height:14px;font-size:8px;color:#000000;font-weight:800;white-space:nowrap;">${texto}</div>
          `;
        };

        return `
          <tr>
            <td style="border:1px solid #d1d5db;padding:7px 8px;font-size:11px;font-weight:700;color:#000000;">
              ${t.titulo}<br/>
              <span style="font-size:9px;color:#4b5563;font-weight:400;">${
                t.proyecto_codigo ? `${t.proyecto_codigo} · ${t.proyecto_nombre || ''}` : 'General'
              }</span>
            </td>
            <td style="border:1px solid #d1d5db;padding:7px;font-size:11px;font-weight:800;text-align:center;color:#000000;">
              ${pct}%
            </td>
            <td style="border:1px solid #d1d5db;padding:7px;font-size:11px;font-weight:700;text-align:center;color:#000000;">
              ${pers}
            </td>
            <td colspan="${rangoCronograma.columnas.length}" style="border:1px solid #d1d5db;padding:6px;position:relative;height:44px;background:#fafafa;">
              ${renderBarraPdf(posPlan, textoPlan, 'top:5px', '#d1d5db')}
              ${renderBarraPdf(posReal, textoReal, 'bottom:5px', '#84cc16')}
            </td>
          </tr>
        `;
      })
      .join('');

    const celdasSemanalesPdf = sumatoriaPersonalPorSemana
      .map(
        (s) =>
          `<div style="flex:1;border-right:1px solid #d1d5db;padding:3px 1px;text-align:center;font-size:8px;">
            <div style="color:#000000;font-weight:700;">${s.label}</div>
            <div style="font-weight:800;font-size:10px;color:#000000;">${s.total}</div>
          </div>`
      )
      .join('');

    ventana.document.write(`
      <html>
        <head>
          <title>Cronograma de Tareas · MB Arquitectura SA</title>
          <style>
            @page { size: landscape; margin: 12mm; }
            body { font-family: Arial, sans-serif; color: #000000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          </style>
        </head>
        <body>
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #000;padding-bottom:8px;">
            <div>
              <h2 style="margin:0;font-size:18px;color:#000;">Cronograma de Tareas · Planificado vs. Ejecución Real</h2>
              <p style="margin:2px 0 0;font-size:11px;color:#111827;">MB Arquitectura SA · Ordenado por fecha de inicio · Emitido el ${new Date().toLocaleDateString('es-AR')}</p>
            </div>
            <div style="font-size:11px;color:#000;font-weight:700;">
              <span style="display:inline-block;width:12px;height:10px;background:#d1d5db;border:1px solid #9ca3af;margin-right:4px;"></span> Planificado &nbsp;&nbsp;
              <span style="display:inline-block;width:12px;height:10px;background:#84cc16;margin-right:4px;"></span> Ejecución Real
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="border:1px solid #d1d5db;padding:6px;font-size:10px;text-align:left;background:#f3f4f6;color:#000;width:210px;">TAREA / OBRA</th>
                <th style="border:1px solid #d1d5db;padding:6px;font-size:10px;text-align:center;background:#f3f4f6;color:#000;width:65px;">% AVANCE</th>
                <th style="border:1px solid #d1d5db;padding:6px;font-size:10px;text-align:center;background:#f3f4f6;color:#000;width:65px;">PERSONAL</th>
                ${encabezadosMeses}
              </tr>
            </thead>
            <tbody>
              ${filasHtml}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="2" style="border:1px solid #d1d5db;padding:6px 8px;font-size:10px;font-weight:800;background:#fef9c3;color:#000000;">JORNALES / PERSONAL POR SEMANA</td>
                <td style="border:1px solid #d1d5db;padding:6px;font-size:11px;font-weight:800;text-align:center;background:#fef9c3;color:#000000;">${totalPersonalGeneralTareas}</td>
                <td colspan="${rangoCronograma.columnas.length}" style="border:1px solid #d1d5db;padding:0;background:#fef9c3;">
                  <div style="display:flex;width:100%;">${celdasSemanalesPdf}</div>
                </td>
              </tr>
            </tfoot>
          </table>
          <script>
            window.onload = function() { window.print(); };
          </script>
        </body>
      </html>
    `);
    ventana.document.close();
  };

  return (
    <div className={compacto ? 'text-white font-sans' : 'min-h-screen bg-[#121212] text-white p-8 font-sans'}>
      {/* CABECERA */}
      {!compacto ? (
        <div className="flex flex-wrap justify-between items-start gap-4 mb-5">
          <div>
            <h1 className="text-3xl font-extrabold text-white tracking-tight">
              Tareas y Entregables
            </h1>
            <p className="text-sm text-gray-400 mt-1">
              Planos, cómputos, pedidos de cotización y controles técnicos organizados por estado y fecha
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setTareaEditando(null);
              setModalAbierto(true);
            }}
            className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition-colors shadow-[0_0_20px_rgba(234,179,8,0.2)] cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Nueva tarea
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-white">
              Planificación de Tareas y Cronograma ({tareasBase.length})
            </h2>
            <p className="text-xs text-gray-400">
              Alterná entre Lista, Tablero Kanban o línea de tiempo del proyecto
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setTareaEditando(null);
              setModalAbierto(true);
            }}
            className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-4 py-2 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" /> Nueva tarea
          </button>
        </div>
      )}

      {/* BARRA DE CAMBIO DE VISTA (Lista / Tablero Kanban / Cronograma) + ACCIONES */}
      <div className="flex flex-wrap justify-between items-center gap-4 mb-5">
        <div className="bg-[#1A1A1A] border border-gray-800 rounded-xl p-1 inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setVista('lista')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
              vista === 'lista'
                ? 'bg-[#EAB308] text-black shadow'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <List className="w-3.5 h-3.5" /> Lista
          </button>

          <button
            type="button"
            onClick={() => setVista('kanban')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
              vista === 'kanban'
                ? 'bg-[#EAB308] text-black shadow'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <Columns className="w-3.5 h-3.5" /> Tablero Kanban
          </button>

          <button
            type="button"
            onClick={() => setVista('cronograma')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
              vista === 'cronograma'
                ? 'bg-[#EAB308] text-black shadow'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" /> Cronograma
          </button>
        </div>

        <div className="flex items-center gap-2">
          {!compacto && (
            <button
              type="button"
              onClick={() => {
                setTareaEditando(null);
                setModalAbierto(true);
              }}
              className="bg-[#1A1A1A] hover:bg-gray-800 border border-gray-800 text-gray-300 hover:text-white px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" /> Importar
            </button>
          )}
          <button
            type="button"
            onClick={exportarCsv}
            className="bg-[#1A1A1A] hover:bg-gray-800 border border-gray-800 text-gray-300 hover:text-white px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Exportar
          </button>
          {!compacto && (
            <>
              <div className="w-px h-5 bg-gray-800" />
              <button
                type="button"
                onClick={() => setVistaRestringida(!vistaRestringida)}
                className={`border px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 cursor-pointer ${
                  vistaRestringida
                    ? 'bg-[#EAB308]/15 border-[#EAB308]/40 text-[#EAB308]'
                    : 'bg-[#1A1A1A] hover:bg-gray-800 border-gray-800 text-gray-300 hover:text-white'
                }`}
              >
                <Lock className="w-3.5 h-3.5" /> Restringir vista
              </button>
            </>
          )}
        </div>
      </div>

      {/* PILLS DE ESTADO */}
      <div className="flex flex-wrap items-center gap-2.5 mb-5">
        {[
          { id: 'pendientes', label: 'Pendientes', count: stats.pendientes, dot: null },
          { id: 'por_realizar', label: 'Por realizar', count: stats.porRealizar, dot: 'bg-gray-400' },
          { id: 'en_curso', label: 'En curso', count: stats.enCurso, dot: 'bg-gray-400' },
          { id: 'atrasadas', label: 'Atrasadas', count: stats.atrasadas, dot: 'bg-rose-500' },
          { id: 'completadas', label: 'Completadas', count: stats.completadas, dot: 'bg-gray-400' },
        ].map((pill) => {
          const activa = filtroPill === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => {
                setFiltroPill(pill.id as any);
                setPagina(1);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer border ${
                activa
                  ? 'bg-[#EAB308] text-black border-[#EAB308] shadow'
                  : 'bg-[#1A1A1A] text-gray-200 border-gray-800 hover:border-gray-700'
              }`}
            >
              {pill.dot && !activa && <span className={`w-1.5 h-1.5 rounded-full ${pill.dot}`} />}
              <span>{pill.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                  activa
                    ? 'bg-black/20 text-black'
                    : pill.id === 'atrasadas'
                    ? 'bg-rose-950 text-rose-400'
                    : 'bg-gray-800 text-gray-300'
                }`}
              >
                {pill.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* BARRA DE BÚSQUEDA Y FILTROS */}
      <div className="bg-[#1A1A1A] border border-gray-800 rounded-2xl p-4 mb-6 shadow-xl space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[260px]">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setPagina(1);
              }}
              placeholder="Buscar tarea por título, rubro, responsable o nota..."
              className="w-full bg-[#121212] border border-gray-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-gray-500"
            />
          </div>

          {!proyectoFijoCodigo && (
            <select
              value={filtroProyecto}
              onChange={(e) => {
                setFiltroProyecto(e.target.value);
                setOffsetCrono(0);
                setPagina(1);
              }}
              className="bg-[#121212] border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-medium text-gray-200"
            >
              <option value="Todos">Proyecto / Obra: Todos</option>
              {proyectos.map((p) => (
                <option key={p.codigo} value={p.codigo}>
                  {p.codigo} · {p.nombre}
                </option>
              ))}
            </select>
          )}

          <select
            value={filtroResponsable}
            onChange={(e) => {
              setFiltroResponsable(e.target.value);
              setPagina(1);
            }}
            className="bg-[#121212] border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-medium text-gray-200"
          >
            <option value="Todos">Responsable: Todos</option>
            {equipo.map((m) => (
              <option key={m.id} value={m.nombre}>
                {m.nombre}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#EAB308]" />
            <select
              value={filtroPeriodo}
              onChange={(e) => {
                setFiltroPeriodo(e.target.value);
                setPagina(1);
              }}
              className="bg-[#121212] border border-gray-800 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-200"
            >
              <option value="Todos">Período: Todos</option>
              <option value="Este mes">Período: Este mes</option>
              <option value="Este año">Período: Este año</option>
            </select>
          </div>

          <span className="text-xs text-gray-400">
            Mostrando {tareasFiltradas.length} {tareasFiltradas.length === 1 ? 'tarea' : 'tareas'}
          </span>
        </div>
      </div>

      {/* VISTA 1: LISTA */}
      {vista === 'lista' && (
        <div className="bg-[#1A1A1A] border border-gray-800 rounded-2xl p-5 shadow-xl">
          <h2 className="text-sm font-bold text-white mb-4">
            Tareas ({tareasFiltradas.length})
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-800 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  <th className="py-3 px-3">TAREA</th>
                  {!proyectoFijoCodigo && <th className="py-3 px-3">PROYECTO</th>}
                  <th className="py-3 px-3">RESPONSABLE</th>
                  <th className="py-3 px-3">VENCE</th>
                  <th className="py-3 px-3">PRIORIDAD</th>
                  <th className="py-3 px-3">ESTADO</th>
                  <th className="py-3 px-3 text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/70 text-sm">
                {tareasPaginadas.length === 0 ? (
                  <tr>
                    <td colSpan={proyectoFijoCodigo ? 6 : 7} className="py-10 text-center text-gray-400 text-xs">
                      No se encontraron tareas para el filtro seleccionado.
                    </td>
                  </tr>
                ) : (
                  tareasPaginadas.map((t) => {
                    const est = normalizarEstado(t.estado);
                    const completada = est === 'Finalizado';
                    const atrasada = esAtrasada(t);

                    return (
                      <tr
                        key={t.id}
                        onClick={() => {
                          setTareaEditando(t);
                          setModalAbierto(true);
                        }}
                        className="hover:bg-[#202020] transition-colors cursor-pointer"
                      >
                        <td className="py-4 px-3">
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleCompletar(t);
                              }}
                              className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 cursor-pointer ${
                                completada
                                  ? 'bg-emerald-500 border-emerald-500 text-black'
                                  : 'border-gray-600 hover:border-[#EAB308]'
                              }`}
                            >
                              {completada && <Check className="w-3 h-3 stroke-[3]" />}
                            </button>
                            <div>
                              <div
                                className={`text-xs font-bold ${
                                  completada ? 'line-through text-gray-400' : 'text-white'
                                }`}
                              >
                                {t.titulo}
                              </div>
                              {t.rubro && (
                                <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded bg-purple-950/70 border border-purple-700/50 text-purple-300 text-[10px] font-bold">
                                  <Tag className="w-2.5 h-2.5" /> {t.rubro}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {!proyectoFijoCodigo && (
                          <td className="py-4 px-3 text-xs font-semibold text-gray-200">
                            {t.proyecto_codigo
                              ? `${t.proyecto_codigo} · ${t.proyecto_nombre || ''}`
                              : 'General'}
                          </td>
                        )}

                        <td className="py-4 px-3 text-xs text-gray-300">
                          {t.responsable || 'Sin asignar'}
                        </td>

                        <td
                          className={`py-4 px-3 text-xs font-bold ${
                            atrasada ? 'text-rose-400' : 'text-gray-300'
                          }`}
                        >
                          {formatearFechaCorta(t.fecha_vencimiento)}
                        </td>

                        <td
                          className={`py-4 px-3 text-xs font-bold ${
                            t.prioridad === 'Alta' ? 'text-white' : 'text-gray-400'
                          }`}
                        >
                          {t.prioridad || 'Media'}
                        </td>

                        <td className="py-4 px-3 text-xs">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${
                              atrasada
                                ? 'bg-rose-950/70 border-rose-800/60 text-rose-400'
                                : completada
                                ? 'bg-emerald-950/70 border-emerald-700/50 text-emerald-400'
                                : 'bg-blue-950/70 border-blue-800/60 text-blue-300'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                atrasada
                                  ? 'bg-rose-400'
                                  : completada
                                  ? 'bg-emerald-400'
                                  : 'bg-blue-400'
                              }`}
                            />
                            {atrasada ? 'Atrasada' : est}
                          </span>
                        </td>

                        <td className="py-4 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTareaEditando(t);
                                setModalAbierto(true);
                              }}
                              className="px-3.5 py-1.5 rounded-xl border border-gray-700 hover:bg-gray-800 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              Más info <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                eliminarTareaRapido(t);
                              }}
                              title="Enviar a papelera"
                              className="p-1.5 rounded-xl border border-gray-800 hover:border-rose-500/40 hover:bg-rose-500/15 text-gray-400 hover:text-rose-400 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 pt-4 border-t border-gray-800/80 flex flex-wrap justify-between items-center gap-4 text-xs text-gray-400">
            <div className="flex items-center gap-3">
              <span>
                Mostrando{' '}
                <strong className="text-white">
                  {tareasFiltradas.length === 0 ? 0 : inicio + 1}–
                  {Math.min(inicio + filasPorPagina, tareasFiltradas.length)}
                </strong>{' '}
                de <strong className="text-white">{tareasFiltradas.length}</strong>
              </span>
              <span>·</span>
              <div className="flex items-center gap-2">
                <span>Filas por página:</span>
                <select
                  value={filasPorPagina}
                  onChange={(e) => {
                    setFilasPorPagina(Number(e.target.value));
                    setPagina(1);
                  }}
                  className="bg-[#121212] border border-gray-800 rounded-lg px-2 py-1 text-white"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPagina((p) => Math.max(1, p - 1))}
                disabled={pagina === 1}
                className="px-3 py-1.5 rounded-lg bg-[#121212] border border-gray-800 hover:bg-gray-800 disabled:opacity-40 cursor-pointer"
              >
                ‹ Anterior
              </button>
              <span className="px-3.5 py-1.5 rounded-lg bg-[#EAB308] text-black font-bold">
                Página {pagina}
              </span>
              <button
                onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                disabled={pagina === totalPaginas}
                className="px-3 py-1.5 rounded-lg bg-[#121212] border border-gray-800 hover:bg-gray-800 disabled:opacity-40 cursor-pointer"
              >
                Siguiente ›
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VISTA 2: TABLERO KANBAN */}
      {vista === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {COLUMNAS_KANBAN.map((col, colIdx) => {
            const itemsCol = tareasFiltradas.filter((t) => normalizarEstado(t.estado) === col.id);

            return (
              <div
                key={col.id}
                className="bg-[#1A1A1A] border border-gray-800 rounded-2xl p-4 shadow-xl flex flex-col min-h-[300px]"
              >
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[11px] font-extrabold tracking-wider text-gray-200 inline-flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                    {col.label}
                  </span>
                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${col.badge}`}>
                    {itemsCol.length}
                  </span>
                </div>

                {itemsCol.length === 0 ? (
                  <div className="flex-1 border border-dashed border-gray-800 rounded-xl flex items-center justify-center text-xs text-gray-500 p-6">
                    Sin tareas
                  </div>
                ) : (
                  <div className="space-y-3">
                    {itemsCol.map((t) => {
                      const atrasada = esAtrasada(t);
                      return (
                        <div
                          key={t.id}
                          onClick={() => {
                            setTareaEditando(t);
                            setModalAbierto(true);
                          }}
                          className="group bg-[#121212] border border-gray-800 hover:border-gray-700 rounded-xl p-3.5 space-y-2.5 cursor-pointer transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-xs font-bold text-white leading-snug">
                              {t.titulo}
                            </div>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                  t.prioridad === 'Alta'
                                    ? 'bg-amber-950/80 border-amber-700/60 text-[#EAB308]'
                                    : 'bg-cyan-950/70 border-cyan-800/60 text-cyan-300'
                                }`}
                              >
                                {t.prioridad || 'Media'}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  eliminarTareaRapido(t);
                                }}
                                title="Enviar a papelera"
                                className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/15 text-gray-400 hover:text-rose-400 transition-all cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {t.rubro && (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-950/70 border border-purple-700/50 text-purple-300 text-[10px] font-bold">
                                <Tag className="w-2.5 h-2.5" /> {t.rubro}
                              </span>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {t.proyecto_codigo && (
                                <span className="font-extrabold text-[#EAB308]">
                                  {t.proyecto_codigo}
                                </span>
                              )}
                              {atrasada && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-800/60 text-rose-400 text-[10px] font-bold">
                                  Atrasada
                                </span>
                              )}
                              {t.fecha_vencimiento && (
                                <span className={atrasada ? 'text-rose-400 font-semibold' : 'text-gray-400'}>
                                  {formatearFechaCorta(t.fecha_vencimiento)}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 flex-shrink-0">
                              <button
                                type="button"
                                disabled={colIdx === 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moverTareaKanban(t, -1);
                                }}
                                className="p-1 rounded hover:bg-gray-800 text-gray-400 hover:text-white disabled:opacity-25 cursor-pointer"
                                title="Mover a columna anterior"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={colIdx === COLUMNAS_KANBAN.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moverTareaKanban(t, 1);
                                }}
                                className="p-1 rounded hover:bg-gray-800 text-gray-400 hover:text-white disabled:opacity-25 cursor-pointer"
                                title="Mover a columna siguiente"
                              >
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ===================================================================== */}
      {/* VISTA 3: CRONOGRAMA COMPARATIVO (REORDENABLE EN HOVER / DRAG & DROP)  */}
      {/* ===================================================================== */}
      {vista === 'cronograma' && (
        <div className="bg-[#242424] border border-white/10 rounded-2xl p-5 shadow-xl overflow-hidden">
          <div className="flex flex-wrap justify-between items-center gap-4 mb-4">
            <div>
              <h2 className="text-sm font-extrabold text-white">
                Cronograma de Tareas · Planificado vs. Real
              </h2>
              <p className="text-xs text-gray-400 mt-0.5">
                Pasá el mouse sobre una tarea para subirla/bajarla o arrastrarla si comparten fechas · Jornales por semana
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="bg-[#181818] border border-white/10 rounded-xl p-1 inline-flex items-center gap-0.5">
                {[
                  { id: 'semana', label: '1 Semana' },
                  { id: 'mes', label: '1 Mes' },
                  { id: 'trimestre', label: 'Trimestre' },
                  { id: 'anio', label: '1 Año' },
                  { id: 'todo', label: 'Todas las Tareas' },
                ].map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => {
                      setZoomCrono(z.id as any);
                      setOffsetCrono(0);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                      zoomCrono === z.id
                        ? 'bg-[#D4EE36] text-black'
                        : 'text-gray-300 hover:text-white'
                    }`}
                  >
                    {z.label}
                  </button>
                ))}
              </div>

              <div className="bg-[#181818] border border-white/10 rounded-xl px-2 py-1 inline-flex items-center gap-1.5 text-[11px] font-extrabold">
                <button
                  type="button"
                  onClick={() => setOffsetCrono((v) => v - 1)}
                  className="p-0.5 text-gray-400 hover:text-white cursor-pointer"
                  title="Anterior"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setOffsetCrono(0)}
                  className="px-1.5 text-gray-200 hover:text-[#D4EE36] cursor-pointer"
                >
                  Inicio
                </button>
                <button
                  type="button"
                  onClick={() => setOffsetCrono((v) => v + 1)}
                  className="p-0.5 text-gray-400 hover:text-white cursor-pointer"
                  title="Siguiente"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-3 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 text-gray-300">
                  <span
                    className="w-3.5 h-2.5 rounded-sm inline-block opacity-45 border border-dashed"
                    style={{
                      backgroundColor: 'var(--accent)',
                      borderColor: 'var(--accent)',
                    }}
                  />
                  Planificado
                </span>
                <span className="inline-flex items-center gap-1.5 text-gray-300">
                  <span
                    className="w-3.5 h-2.5 rounded-sm inline-block"
                    style={{ backgroundColor: 'var(--accent)' }}
                  />
                  Real
                </span>
              </div>

              <button
                type="button"
                onClick={exportarCronogramaTareasPdf}
                className="bg-[#D4EE36] hover:bg-[#c3de28] text-black px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
              >
                <Download className="w-3.5 h-3.5" /> Exportar PDF
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-white/10 rounded-xl">
            <table className="w-full text-left border-collapse min-w-[1400px]">
              <thead>
                <tr className="bg-[#181818] border-b border-white/10 text-[10px] font-extrabold uppercase tracking-wider text-gray-300">
                  <th className="py-3 px-3 w-64">TAREA / OBRA</th>
                  <th className="py-3 px-2 w-28">INICIO PLAN</th>
                  <th className="py-3 px-2 w-28">FIN PLAN</th>
                  <th className="py-3 px-2 w-28">INICIO REAL</th>
                  <th className="py-3 px-2 w-28">FIN REAL</th>
                  <th className="py-3 px-2 w-20 text-center">% AVANCE</th>
                  <th className="py-3 px-2 w-20 text-center">PERSONAL</th>
                  <th className="py-2 px-2">
                    <div className="grid grid-flow-col auto-cols-fr text-center border-l border-white/10">
                      {rangoCronograma.columnas.map((m) => (
                        <div
                          key={m.key}
                          className="px-1 py-1 border-r border-white/10 text-[10px] font-bold text-gray-400 truncate"
                        >
                          {m.label}
                        </div>
                      ))}
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-xs">
                {tareasOrdenadasCronograma.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-gray-400">
                      No hay tareas para mostrar en el cronograma.
                    </td>
                  </tr>
                ) : (
                  tareasOrdenadasCronograma.map((t, idx) => {
                    const idStr = String(t.id);
                    const pctAvance = calcularAvanceTarea(t);
                    const cantPersonal = Number(personalPorTarea[idStr] || 0);
                    const iniPlan = t.fecha_inicio ? String(t.fecha_inicio).split('T')[0] : '';
                    const finPlan = t.fecha_vencimiento
                      ? String(t.fecha_vencimiento).split('T')[0]
                      : '';
                    const iniReal = t.fecha_inicio_real
                      ? String(t.fecha_inicio_real).split('T')[0]
                      : '';
                    const finReal = t.fecha_fin_real ? String(t.fecha_fin_real).split('T')[0] : '';

                    const rangoReal = obtenerRangoRealTarea(t);

                    const barraPlan = calcularPosicionBarra(iniPlan || finPlan, finPlan || iniPlan);
                    const barraReal = rangoReal
                      ? calcularPosicionBarra(rangoReal.ini, rangoReal.fin)
                      : null;

                    const etiquetaPlan =
                      iniPlan || finPlan
                        ? `${formatearFechaMini(iniPlan || finPlan)} → ${formatearFechaMini(
                            finPlan || iniPlan
                          )}`
                        : '';
                    const etiquetaReal = rangoReal
                      ? `${formatearFechaMini(rangoReal.ini)} → ${rangoReal.etiquetaFin}`
                      : '';

                    const esDestinoDrag = tareaDestinoId === idStr && tareaArrastradaId !== idStr;

                    return (
                      <tr
                        key={t.id}
                        draggable
                        onDragStart={() => setTareaArrastradaId(idStr)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (tareaDestinoId !== idStr) setTareaDestinoId(idStr);
                        }}
                        onDragLeave={() => {
                          if (tareaDestinoId === idStr) setTareaDestinoId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (tareaArrastradaId) {
                            soltarTareaEnCronograma(tareaArrastradaId, idStr);
                          }
                          setTareaArrastradaId(null);
                          setTareaDestinoId(null);
                        }}
                        onDragEnd={() => {
                          setTareaArrastradaId(null);
                          setTareaDestinoId(null);
                        }}
                        className={`group transition-colors ${
                          esDestinoDrag
                            ? 'bg-[#D4EE36]/15 border-t-2 border-[#D4EE36]'
                            : tareaArrastradaId === idStr
                            ? 'opacity-50 bg-white/5'
                            : 'hover:bg-white/5'
                        }`}
                      >
                        <td className="py-2.5 px-2.5">
                          <div className="flex items-center gap-1.5">
                            {/* CONTROLES DE REORDENAMIENTO EN HOVER (ARRASTRE + FLECHAS SUBIR/BAJAR) */}
                            <div className="flex items-center gap-0.5 opacity-30 group-hover:opacity-100 transition-opacity flex-shrink-0">
                              <span
                                title="Arrastrar para cambiar de lugar"
                                className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-[#D4EE36] p-0.5"
                              >
                                <GripVertical className="w-3.5 h-3.5" />
                              </span>
                              <div className="flex flex-col">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moverPosicionCronograma(idx, -1)}
                                  title="Subir tarea"
                                  className="text-gray-400 hover:text-[#D4EE36] disabled:opacity-20 cursor-pointer leading-none p-0.2"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === tareasOrdenadasCronograma.length - 1}
                                  onClick={() => moverPosicionCronograma(idx, 1)}
                                  title="Bajar tarea"
                                  className="text-gray-400 hover:text-[#D4EE36] disabled:opacity-20 cursor-pointer leading-none p-0.2"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setTareaEditando(t);
                                  setModalAbierto(true);
                                }}
                                className="text-left font-extrabold text-white hover:underline block truncate max-w-[185px] cursor-pointer"
                                title={t.titulo}
                              >
                                {t.titulo}
                              </button>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                {t.proyecto_codigo ? (
                                  <Link
                                    href={`/proyectos/${t.proyecto_codigo}`}
                                    className="text-[10px] font-bold text-[#EAB308] hover:underline truncate max-w-[175px]"
                                  >
                                    {t.proyecto_codigo}
                                    {t.proyecto_nombre ? ` · ${t.proyecto_nombre}` : ''}
                                  </Link>
                                ) : (
                                  <span className="text-[10px] text-gray-400">General</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-2 px-1">
                          <input
                            type="date"
                            value={iniPlan}
                            onChange={(e) =>
                              actualizarFechaCronogramaTarea(t, 'fecha_inicio', e.target.value)
                            }
                            className="w-full bg-[#181818] border border-white/10 rounded-lg px-1.5 py-1 text-[11px] text-white [color-scheme:dark]"
                          />
                        </td>

                        <td className="py-2 px-1">
                          <input
                            type="date"
                            value={finPlan}
                            onChange={(e) =>
                              actualizarFechaCronogramaTarea(t, 'fecha_vencimiento', e.target.value)
                            }
                            className="w-full bg-[#181818] border border-white/10 rounded-lg px-1.5 py-1 text-[11px] text-white [color-scheme:dark]"
                          />
                        </td>

                        <td className="py-2 px-1">
                          <input
                            type="date"
                            value={iniReal}
                            onChange={(e) =>
                              actualizarFechaCronogramaTarea(t, 'fecha_inicio_real', e.target.value)
                            }
                            className="w-full bg-[#181818] border border-white/10 rounded-lg px-1.5 py-1 text-[11px] text-white [color-scheme:dark]"
                          />
                        </td>

                        <td className="py-2 px-1">
                          <input
                            type="date"
                            value={finReal}
                            onChange={(e) =>
                              actualizarFechaCronogramaTarea(t, 'fecha_fin_real', e.target.value)
                            }
                            className="w-full bg-[#181818] border border-white/10 rounded-lg px-1.5 py-1 text-[11px] text-white [color-scheme:dark]"
                          />
                        </td>

                        <td className="py-2 px-2 text-center font-extrabold text-xs">
                          <span
                            className={
                              pctAvance === 100
                                ? 'text-emerald-400'
                                : pctAvance > 0
                                ? 'text-[#D4EE36]'
                                : 'text-gray-400'
                            }
                          >
                            {pctAvance}%
                          </span>
                        </td>

                        <td className="py-2 px-1.5 text-center">
                          <input
                            type="number"
                            min={0}
                            max={999}
                            value={cantPersonal || ''}
                            onChange={(e) =>
                              actualizarPersonalTarea(t.id, Number(e.target.value))
                            }
                            placeholder="0"
                            className="w-16 text-center bg-[#181818] border border-white/15 focus:border-[#D4EE36] rounded-lg px-1.5 py-1 text-xs font-extrabold text-white outline-none"
                          />
                        </td>

                        <td className="py-2 px-2">
                          <div className="relative h-12 bg-[#181818] rounded-lg border border-white/10 overflow-hidden">
                            <div className="absolute inset-0 grid grid-flow-col auto-cols-fr pointer-events-none">
                              {rangoCronograma.columnas.map((m) => (
                                <div key={m.key} className="border-r border-white/10 h-full" />
                              ))}
                            </div>

                            {barraPlan && (
                              <>
                                <div
                                  title={`Planificado: ${formatearFechaCorta(
                                    iniPlan || finPlan
                                  )} → ${formatearFechaCorta(finPlan || iniPlan)}`}
                                  style={{
                                    left: barraPlan.left,
                                    width: barraPlan.width,
                                    backgroundColor: 'var(--accent)',
                                  }}
                                  className="absolute top-1.5 h-4 rounded-sm opacity-45 flex items-center px-1.5 overflow-hidden"
                                >
                                  {barraPlan.cabeAdentro && (
                                    <span className="text-[9px] font-extrabold text-black whitespace-nowrap">
                                      {etiquetaPlan}
                                    </span>
                                  )}
                                </div>
                                {!barraPlan.cabeAdentro && (
                                  <span
                                    style={
                                      barraPlan.ponerALaIzquierda
                                        ? { right: `${100 - barraPlan.leftPct + 0.8}%` }
                                        : {
                                            left: `${
                                              barraPlan.leftPct + barraPlan.finalWidthPct + 0.8
                                            }%`,
                                          }
                                    }
                                    className="absolute top-1.5 h-4 flex items-center text-[9px] font-bold text-gray-200 whitespace-nowrap pointer-events-none"
                                  >
                                    {etiquetaPlan}
                                  </span>
                                )}
                              </>
                            )}

                            {barraReal && rangoReal && (
                              <>
                                <div
                                  title={`Real: ${formatearFechaCorta(
                                    rangoReal.ini
                                  )} → ${formatearFechaCorta(finReal || 'En curso')}`}
                                  style={{
                                    left: barraReal.left,
                                    width: barraReal.width,
                                    backgroundColor: 'var(--accent)',
                                  }}
                                  className="absolute bottom-1.5 h-4 rounded-sm shadow flex items-center px-1.5 overflow-hidden"
                                >
                                  {barraReal.cabeAdentro && (
                                    <span className="text-[9px] font-black text-black whitespace-nowrap">
                                      {etiquetaReal}
                                    </span>
                                  )}
                                </div>
                                {!barraReal.cabeAdentro && (
                                  <span
                                    style={
                                      barraReal.ponerALaIzquierda
                                        ? { right: `${100 - barraReal.leftPct + 0.8}%` }
                                        : {
                                            left: `${
                                              barraReal.leftPct + barraReal.finalWidthPct + 0.8
                                            }%`,
                                          }
                                    }
                                    className="absolute bottom-1.5 h-4 flex items-center text-[9px] font-extrabold text-[#D4EE36] whitespace-nowrap pointer-events-none"
                                  >
                                    {etiquetaReal}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>

              {/* FILA FINAL: SUMATORIA DE JORNALES / PERSONAL POR SEMANA */}
              {tareasOrdenadasCronograma.length > 0 && (
                <tfoot>
                  <tr className="bg-[#181818] border-t-2 border-[#D4EE36]/40 text-xs font-extrabold">
                    <td colSpan={6} className="py-3 px-3 text-right text-gray-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#D4EE36]" />
                        JORNALES / PERSONAL POR SEMANA:
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center text-[#D4EE36] text-sm">
                      {totalPersonalGeneralTareas}
                    </td>
                    <td className="py-2 px-2">
                      <div className="grid grid-flow-col auto-cols-fr text-center border-l border-white/10">
                        {sumatoriaPersonalPorSemana.map((sem) => (
                          <div
                            key={sem.key}
                            title={`Semana ${sem.label}: ${sem.total} personas asignadas`}
                            className={`py-1 px-0.5 border-r border-white/10 flex flex-col items-center justify-center ${
                              sem.total > 0 ? 'bg-[#D4EE36]/10' : ''
                            }`}
                          >
                            <span className="text-[8px] font-semibold text-gray-400 leading-tight">
                              {sem.label}
                            </span>
                            <span
                              className={`text-[11px] font-black leading-tight mt-0.5 ${
                                sem.total > 0 ? 'text-[#D4EE36]' : 'text-gray-500'
                              }`}
                            >
                              {sem.total}
                            </span>
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* MODAL COMPARTIDO */}
      <ModalTarea
        abierto={modalAbierto}
        onClose={() => {
          setModalAbierto(false);
          setTareaEditando(null);
        }}
        onGuardado={(msg) => {
          mostrarToast(msg);
          router.refresh();
        }}
        tareaEditando={tareaEditando}
        proyectos={proyectos}
        equipo={equipo}
        proyectoFijoCodigo={proyectoFijoCodigo}
      />

      {toast && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-[#161616] border border-gray-700/80 shadow-2xl rounded-xl px-5 py-3.5 flex items-center gap-3 z-50">
          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          <span className="text-sm font-semibold text-white">{toast}</span>
        </div>
      )}
    </div>
  );
}