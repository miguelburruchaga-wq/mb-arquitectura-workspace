"use client";

import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { moverAPapelera } from '@/lib/papelera';
import {
  ETAPAS_PROYECTO_REALES,
  TIPOLOGIAS_PROYECTO_DEFAULT,
} from '@/components/ModalAjustesEstudio';
import {
  Plus,
  Search,
  List,
  Columns,
  Calendar as CalendarIcon,
  LayoutGrid,
  MapPin,
  User,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  RefreshCw,
  SlidersHorizontal,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Users,
  Sparkles,
} from 'lucide-react';

export const ETAPAS_OBRA = ETAPAS_PROYECTO_REALES;

function normalizarEtapaObra(
  rawEtapa?: string | null,
  etapasDisponibles: string[] = ETAPAS_OBRA
): string {
  const val = String(rawEtapa || '').trim();
  if (!val) return etapasDisponibles[0] || ETAPAS_OBRA[0];
  if (val === 'Entrega y Post-Obra') return 'Entrega Final';
  if (val === 'Presupuesto y Compras') return 'Compras';
  return val;
}

function formatearMilesDecimalesInput(valorCrudo: string): string {
  const limpio = valorCrudo.replace(/[^\d,]/g, '');
  if (!limpio) return '';
  const partes = limpio.split(',');
  const enteros = partes[0].replace(/^0+(?=\d)/, '');
  const conPuntos = enteros.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (partes.length > 1) {
    return `${conPuntos || '0'},${partes[1].slice(0, 2)}`;
  }
  return conPuntos;
}

function parsearNumeroArg(valorFormateado: string | number): number {
  if (typeof valorFormateado === 'number') return valorFormateado;
  const s = String(valorFormateado || '').trim();
  if (!s) return 0;
  if (s.includes(',')) {
    return parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0;
  }
  const puntos = (s.match(/\./g) || []).length;
  if (puntos > 1) return parseFloat(s.replace(/\./g, '')) || 0;
  return parseFloat(s) || 0;
}

function numeroAInputArg(n: number | string | null | undefined): string {
  const num = Number(n || 0);
  if (!num) return '';
  return num.toLocaleString('es-AR', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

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

function comprimirDataUrlBase64(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    if (!dataUrl || !dataUrl.startsWith('data:image')) {
      resolve(dataUrl);
      return;
    }
    const img = new Image();
    img.onerror = () => resolve(dataUrl);
    img.onload = () => {
      const MAX_ANCHO = 800;
      const escala = img.width > MAX_ANCHO ? MAX_ANCHO / img.width : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.src = dataUrl;
  });
}

function obtenerRangoRealSiComenzo(p: any): { ini: string; fin: string; etiquetaFin: string } | null {
  const hoyStr = new Date().toISOString().split('T')[0];
  const iniCandidato = p.fecha_inicio_real || p.fecha_inicio;
  if (!iniCandidato) return null;

  // Si la fecha de inicio es posterior a hoy y no tiene fecha de inicio real pasada, todavía no empezó
  if (iniCandidato > hoyStr && !p.fecha_inicio_real) {
    return null;
  }
  if (p.fecha_inicio_real && p.fecha_inicio_real > hoyStr) {
    return null;
  }

  const finCandidato = p.fecha_fin_real || hoyStr;
  return {
    ini: iniCandidato,
    fin: finCandidato,
    etiquetaFin: p.fecha_fin_real ? formatearFechaMini(p.fecha_fin_real) : 'Hoy',
  };
}

function calcularPorcentajeAvanceReal(p: any, etapasEstudio: string[]): number {
  const etapaNorm = normalizarEtapaObra(p.etapa_actual || p.etapa, etapasEstudio);
  if (etapaNorm === 'Entrega Final' || p.estado === 'Finalizado' || p.fecha_fin_real) {
    return 100;
  }

  const iniPlanStr = p.fecha_inicio;
  const finPlanStr = p.fecha_fin_plan || p.entrega_estimada;
  const iniRealStr = p.fecha_inicio_real;

  if (iniPlanStr && finPlanStr) {
    const sPlan = new Date(iniPlanStr + 'T00:00:00').getTime();
    const ePlan = new Date(finPlanStr + 'T23:59:59').getTime();
    const duracionPlanMs = Math.max(86400000, ePlan - sPlan);

    const hoyMs = new Date().setHours(12, 0, 0, 0);
    const sReal = iniRealStr ? new Date(iniRealStr + 'T00:00:00').getTime() : sPlan;

    if (hoyMs <= sReal) return 0;
    const transcurridoMs = Math.max(0, hoyMs - sReal);
    const pct = Math.round((transcurridoMs / duracionPlanMs) * 100);
    return Math.max(0, Math.min(99, pct));
  }

  const idxEtapa = Math.max(0, etapasEstudio.indexOf(etapaNorm));
  return Math.round(((idxEtapa + 1) / Math.max(1, etapasEstudio.length)) * 100);
}

export default function ProyectosClient({
  proyectosIniciales = [],
  clientes = [],
  equipo = [],
}: {
  proyectosIniciales: any[];
  clientes?: any[];
  equipo?: any[];
}) {
  const router = useRouter();
  const [montado, setMontado] = useState(false);
  const [proyectos, setProyectos] = useState<any[]>(proyectosIniciales);
  const [optimizandoPortadas, setOptimizandoPortadas] = useState(false);

  const [etapasEstudio, setEtapasEstudio] = useState<string[]>(ETAPAS_PROYECTO_REALES);
  const [tipologiasEstudio, setTipologiasEstudio] = useState<string[]>(TIPOLOGIAS_PROYECTO_DEFAULT);

  const [personalPorProyecto, setPersonalPorProyecto] = useState<Record<string, number>>({});

  const [zoomCrono, setZoomCrono] = useState<'semana' | 'mes' | 'trimestre' | 'anio' | 'todo'>(
    'todo'
  );
  const [offsetCrono, setOffsetCrono] = useState(0);

  const [vista, setVista] = useState<'lista' | 'kanban' | 'cronograma' | 'tarjetas'>('kanban');
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [filtroEtapa, setFiltroEtapa] = useState('Todas');
  const [filtroResponsable, setFiltroResponsable] = useState('Todos');
  const [filtroPeriodoMovil, setFiltroPeriodoMovil] = useState('Todos');
  const [menuPestanasMovil, setMenuPestanasMovil] = useState(false);
  const [filtrosMovilAbiertos, setFiltrosMovilAbiertos] = useState(false);
  const [paginaMovil, setPaginaMovil] = useState(1);
  const [filasPorPaginaMovil, setFilasPorPaginaMovil] = useState(10);

  const [serieCAC, setSerieCAC] = useState<{ periodo: string; etiqueta: string; valor: number }[]>([
    { periodo: 'OCT2026', etiqueta: 'Octubre 2026', valor: 23884.2 },
  ]);
  const [cargandoCAC, setCargandoCAC] = useState(false);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [proyectoEditando, setProyectoEditando] = useState<any | null>(null);
  const [guardando, setGuardando] = useState(false);

  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [tipologia, setTipologia] = useState(TIPOLOGIAS_PROYECTO_DEFAULT[0]);
  const [clienteId, setClienteId] = useState('');
  const [responsable, setResponsable] = useState('');
  const [etapa, setEtapa] = useState(ETAPAS_PROYECTO_REALES[0]);
  const [estado, setEstado] = useState('En Curso');
  const [superficie, setSuperficie] = useState('');
  const [moneda, setMoneda] = useState<'USD' | 'ARS'>('USD');
  const [presupuestoTexto, setPresupuestoTexto] = useState('');
  const [certificaciones, setCertificaciones] = useState<'Quincenales' | 'Mensuales'>('Mensuales');
  const [redeterminacionTipo, setRedeterminacionTipo] = useState<'USD' | 'Índice CAC'>('USD');
  const [cacMesBase, setCacMesBase] = useState('OCT2026');
  const [cacValorBase, setCacValorBase] = useState('23.884,20');

  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFinPlan, setFechaFinPlan] = useState('');
  const [fechaInicioReal, setFechaInicioReal] = useState('');
  const [fechaFinReal, setFechaFinReal] = useState('');
  const [ubicacion, setUbicacion] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [notas, setNotas] = useState('');

  const [toast, setToast] = useState<string | null>(null);

  const leerPreferenciasEstudio = () => {
    try {
      const raw = localStorage.getItem('mb_ajustes_estudio');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.etapas) && parsed.etapas.length > 0) {
        const tieneViejas = parsed.etapas.some(
          (e: string) => e === 'Presupuesto y Compras' || e === 'Entrega y Post-Obra'
        );
        setEtapasEstudio(tieneViejas ? ETAPAS_PROYECTO_REALES : parsed.etapas);
      }
      if (Array.isArray(parsed.tipologias) && parsed.tipologias.length > 0) {
        setTipologiasEstudio(parsed.tipologias);
      }
    } catch {
      // Silencioso
    }
  };

  useEffect(() => {
    setMontado(true);
    leerPreferenciasEstudio();
    window.addEventListener('mb_ajustes_actualizados', leerPreferenciasEstudio);

    try {
      const savedPersonal = localStorage.getItem('mb_personal_proyectos');
      if (savedPersonal) {
        setPersonalPorProyecto(JSON.parse(savedPersonal));
      }
    } catch {
      // Silencioso
    }

    return () => window.removeEventListener('mb_ajustes_actualizados', leerPreferenciasEstudio);
  }, []);

  useEffect(() => {
    setProyectos(proyectosIniciales);
    setPersonalPorProyecto((prev) => {
      const merged = { ...prev };
      for (const p of proyectosIniciales) {
        if (typeof p.cantidad_personal === 'number' && p.cantidad_personal > 0) {
          merged[p.codigo] = p.cantidad_personal;
        }
      }
      return merged;
    });

    if (!proyectosIniciales || proyectosIniciales.length === 0) {
      const cols =
        'id, codigo, nombre, cliente_id, cliente_nombre, responsable, tipologia, etapa, etapa_actual, estado, moneda, presupuesto, certificaciones, redeterminacion_tipo, cac_mes_base, cac_valor_base, fecha_inicio, entrega_estimada, fecha_fin_plan, fecha_inicio_real, fecha_fin_real, ubicacion, drive_url, superficie, proxima_visita, notas';
      supabase
        .from('proyectos')
        .select(cols)
        .order('created_at', { ascending: false })
        .then(({ data }) => {
          if (Array.isArray(data) && data.length > 0) {
            setProyectos(data);
          }
        });
    }
  }, [proyectosIniciales]);

  const cargarSerieCAC = async () => {
    setCargandoCAC(true);
    try {
      const res = await fetch('/api/indice-cac');
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.serie) && json.serie.length > 0) {
          setSerieCAC(json.serie);
          if (!proyectoEditando) {
            setCacMesBase(json.serie[0].periodo);
            setCacValorBase(numeroAInputArg(json.serie[0].valor));
          }
        }
      }
    } catch {
      // Mantiene respaldo local
    } finally {
      setCargandoCAC(false);
    }
  };

  useEffect(() => {
    cargarSerieCAC();
  }, []);

  const mostrarToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const portadasPesadas = useMemo(() => {
    return proyectos.filter(
      (p) =>
        typeof p.portada_url === 'string' &&
        p.portada_url.startsWith('data:image') &&
        p.portada_url.length > 160000
    );
  }, [proyectos]);

  const optimizarTodasLasPortadasPesadas = async () => {
    if (optimizandoPortadas || portadasPesadas.length === 0) return;
    setOptimizandoPortadas(true);
    try {
      let optimizadas = 0;
      const mapaNuevas: Record<string, string> = {};

      for (const p of portadasPesadas) {
        const liviana = await comprimirDataUrlBase64(p.portada_url);
        if (liviana && liviana.length < p.portada_url.length) {
          await supabase
            .from('proyectos')
            .update({ portada_url: liviana })
            .eq('codigo', p.codigo);
          mapaNuevas[p.codigo] = liviana;
          optimizadas++;
        }
      }

      if (optimizadas > 0) {
        setProyectos((prev) =>
          prev.map((p) => (mapaNuevas[p.codigo] ? { ...p, portada_url: mapaNuevas[p.codigo] } : p))
        );
        mostrarToast(`✓ ${optimizadas} portadas comprimidas (ahorro >90% de datos)`);
        router.refresh();
      }
    } finally {
      setOptimizandoPortadas(false);
    }
  };

  const generarSiguienteCodigo = () => {
    const anio = new Date().getFullYear();
    const nums = proyectos
      .map((p) => {
        const m = String(p.codigo || '').match(/(\d+)$/);
        return m ? parseInt(m[1], 10) : 0;
      })
      .filter((n) => !Number.isNaN(n));
    const sig = (nums.length > 0 ? Math.max(...nums) : 0) + 1;
    return `OBR-${anio}-${String(sig).padStart(2, '0')}`;
  };

  const abrirModalNuevo = () => {
    leerPreferenciasEstudio();
    setProyectoEditando(null);
    setCodigo(generarSiguienteCodigo());
    setNombre('');
    setTipologia(tipologiasEstudio[0] || TIPOLOGIAS_PROYECTO_DEFAULT[0]);
    setClienteId('');
    setResponsable(equipo[0]?.nombre || 'Alejandro Fego');
    setEtapa(etapasEstudio[0] || ETAPAS_PROYECTO_REALES[0]);
    setEstado('En Curso');
    setSuperficie('');
    setMoneda('USD');
    setPresupuestoTexto('');
    setCertificaciones('Mensuales');
    setRedeterminacionTipo('USD');
    const ultimoCac = serieCAC[0] || { periodo: 'OCT2026', valor: 23884.2 };
    setCacMesBase(ultimoCac.periodo);
    setCacValorBase(numeroAInputArg(ultimoCac.valor));
    setFechaInicio(new Date().toISOString().split('T')[0]);
    setFechaFinPlan('');
    setFechaInicioReal('');
    setFechaFinReal('');
    setUbicacion('');
    setDriveUrl('');
    setNotas('');
    setModalAbierto(true);
  };

  const abrirModalEditar = (p: any) => {
    leerPreferenciasEstudio();
    setProyectoEditando(p);
    setCodigo(p.codigo || '');
    setNombre(p.nombre || '');
    setTipologia(p.tipologia || tipologiasEstudio[0] || TIPOLOGIAS_PROYECTO_DEFAULT[0]);
    setClienteId(p.cliente_id ? String(p.cliente_id) : '');
    setResponsable(p.responsable || '');
    const etapaNormalizada = normalizarEtapaObra(p.etapa_actual || p.etapa, etapasEstudio);
    setEtapa(etapaNormalizada);
    setEstado(
      etapaNormalizada === 'Entrega Final'
        ? 'Finalizado'
        : p.estado === 'Finalizado'
        ? 'En Curso'
        : p.estado || 'En Curso'
    );
    setSuperficie(p.superficie ? String(p.superficie) : '');
    const mon = (String(p.moneda || 'USD').toUpperCase() === 'ARS' ? 'ARS' : 'USD') as 'USD' | 'ARS';
    setMoneda(mon);
    setPresupuestoTexto(numeroAInputArg(p.presupuesto));
    setCertificaciones(p.certificaciones === 'Quincenales' ? 'Quincenales' : 'Mensuales');
    setRedeterminacionTipo(
      p.redeterminacion_tipo === 'Índice CAC' ? 'Índice CAC' : mon === 'ARS' ? 'Índice CAC' : 'USD'
    );
    const mes = p.cac_mes_base || serieCAC[0]?.periodo || 'OCT2026';
    setCacMesBase(mes);
    const valGuardado = Number(p.cac_valor_base || 0);
    const valSerie = serieCAC.find((s) => s.periodo === mes)?.valor || 23884.2;
    setCacValorBase(numeroAInputArg(valGuardado > 0 ? valGuardado : valSerie));
    setFechaInicio(p.fecha_inicio || '');
    setFechaFinPlan(p.fecha_fin_plan || p.entrega_estimada || '');
    setFechaInicioReal(p.fecha_inicio_real || '');
    setFechaFinReal(p.fecha_fin_real || '');
    setUbicacion(p.ubicacion || '');
    setDriveUrl(p.drive_url || '');
    setNotas(p.notas || '');
    setModalAbierto(true);
  };

  const cambiarMesCac = (nuevoPeriodo: string) => {
    setCacMesBase(nuevoPeriodo);
    const item = serieCAC.find((s) => s.periodo === nuevoPeriodo);
    if (item) {
      setCacValorBase(numeroAInputArg(item.valor));
    }
  };

  const guardarProyecto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    setGuardando(true);

    try {
      const clienteObj = clientes.find((c) => String(c.id) === String(clienteId));
      const presNum = parsearNumeroArg(presupuestoTexto);
      const supNum = parsearNumeroArg(superficie);
      const cacNum = parsearNumeroArg(cacValorBase);

      const estadoFinal =
        etapa === 'Entrega Final'
          ? 'Finalizado'
          : estado === 'Pausado'
          ? 'Pausado'
          : 'En Curso';

      const payload: Record<string, any> = {
        codigo: codigo.trim() || generarSiguienteCodigo(),
        nombre: nombre.trim(),
        tipologia: tipologia.trim() || null,
        cliente_id: clienteId || null,
        cliente_nombre: clienteObj ? clienteObj.nombre : null,
        responsable: responsable.trim() || null,
        etapa,
        etapa_actual: etapa,
        estado: estadoFinal,
        superficie: supNum,
        moneda,
        presupuesto: presNum,
        certificaciones,
        redeterminacion_tipo: redeterminacionTipo,
        cac_mes_base: redeterminacionTipo === 'Índice CAC' ? cacMesBase : null,
        cac_valor_base: redeterminacionTipo === 'Índice CAC' ? cacNum : 0,
        fecha_inicio: fechaInicio || null,
        entrega_estimada: fechaFinPlan || null,
        fecha_fin_plan: fechaFinPlan || null,
        fecha_inicio_real: fechaInicioReal || null,
        fecha_fin_real: fechaFinReal || null,
        ubicacion: ubicacion.trim() || null,
        drive_url: driveUrl.trim() || null,
        notas: notas.trim() || null,
      };

      if (proyectoEditando) {
        const { error } = await supabase
          .from('proyectos')
          .update(payload)
          .eq('codigo', proyectoEditando.codigo);

        if (error) {
          alert('Error al guardar proyecto: ' + error.message);
          return;
        }
        setProyectos((prev) =>
          prev.map((item) =>
            item.codigo === proyectoEditando.codigo ? { ...item, ...payload } : item
          )
        );
        mostrarToast('Proyecto actualizado');
      } else {
        const { data, error } = await supabase.from('proyectos').insert([payload]).select();
        if (error) {
          alert('Error al crear proyecto: ' + error.message);
          return;
        }
        if (data && data[0]) {
          setProyectos((prev) => [data[0], ...prev]);
        }
        mostrarToast('Proyecto creado correctamente');
      }

      setModalAbierto(false);
      router.refresh();
    } catch (err: any) {
      alert('Error inesperado: ' + (err?.message || 'Sin conexión'));
    } finally {
      setGuardando(false);
    }
  };

  const moverEtapaKanban = async (proy: any, direccion: -1 | 1) => {
    const etapaActualNorm = normalizarEtapaObra(proy.etapa_actual || proy.etapa, etapasEstudio);
    const idx = Math.max(0, etapasEstudio.indexOf(etapaActualNorm));
    const nuevoIdx = Math.min(etapasEstudio.length - 1, Math.max(0, idx + direccion));
    if (nuevoIdx === idx) return;

    const nuevaEtapa = etapasEstudio[nuevoIdx];
    const nuevoEstado =
      nuevaEtapa === 'Entrega Final'
        ? 'Finalizado'
        : proy.estado === 'Pausado'
        ? 'Pausado'
        : 'En Curso';

    setProyectos((prev) =>
      prev.map((item) =>
        item.codigo === proy.codigo
          ? { ...item, etapa: nuevaEtapa, etapa_actual: nuevaEtapa, estado: nuevoEstado }
          : item
      )
    );

    await supabase
      .from('proyectos')
      .update({ etapa: nuevaEtapa, etapa_actual: nuevaEtapa, estado: nuevoEstado })
      .eq('codigo', proy.codigo);

    mostrarToast(`Movido a ${nuevaEtapa} (${nuevoEstado})`);
    router.refresh();
  };

  const actualizarFechaCronograma = async (
    proy: any,
    campo: 'fecha_inicio' | 'fecha_fin_plan' | 'fecha_inicio_real' | 'fecha_fin_real',
    valor: string
  ) => {
    const extra: Record<string, any> = { [campo]: valor || null };
    if (campo === 'fecha_fin_plan') {
      extra.entrega_estimada = valor || null;
    }

    setProyectos((prev) =>
      prev.map((item) => (item.codigo === proy.codigo ? { ...item, ...extra } : item))
    );

    await supabase.from('proyectos').update(extra).eq('codigo', proy.codigo);
    mostrarToast('Fecha de cronograma actualizada');
    router.refresh();
  };

  const actualizarPersonalProyecto = async (codigoProy: string, cantidad: number) => {
    const val = Math.max(0, Math.floor(cantidad || 0));
    setPersonalPorProyecto((prev) => {
      const updated = { ...prev, [codigoProy]: val };
      try {
        localStorage.setItem('mb_personal_proyectos', JSON.stringify(updated));
      } catch {
        // Silencioso
      }
      return updated;
    });

    await supabase
      .from('proyectos')
      .update({ cantidad_personal: val })
      .eq('codigo', codigoProy);
  };

  const eliminarProyecto = async (proy: any) => {
    try {
      await moverAPapelera({
        tabla: 'proyectos',
        modulo: 'Proyectos',
        titulo: proy.nombre || 'Proyecto',
        subtitulo: proy.codigo || '',
        registro: proy,
      });
      setProyectos((prev) => prev.filter((item) => item.codigo !== proy.codigo));
      mostrarToast('Proyecto enviado a papelera');
      router.refresh();
    } catch (e: any) {
      alert('Error al mover a papelera: ' + e.message);
    }
  };

  const proyectosFiltrados = useMemo(() => {
    const ahora = new Date();
    const ymActual = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
    const anioActual = String(ahora.getFullYear());

    return proyectos.filter((p) => {
      const q = busqueda.trim().toLowerCase();
      const etapaNorm = normalizarEtapaObra(p.etapa_actual || p.etapa, etapasEstudio);
      const estadoNorm =
        etapaNorm === 'Entrega Final'
          ? 'Finalizado'
          : p.estado === 'Finalizado'
          ? 'En Curso'
          : p.estado || 'En Curso';

      if (q) {
        const texto = `${p.codigo || ''} ${p.nombre || ''} ${p.cliente_nombre || ''} ${
          p.ubicacion || ''
        }`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      if (filtroEstado !== 'Todos' && estadoNorm !== filtroEstado) return false;
      if (filtroEtapa !== 'Todas' && etapaNorm !== filtroEtapa) return false;
      if (filtroResponsable !== 'Todos' && p.responsable !== filtroResponsable) return false;

      if (filtroPeriodoMovil === 'Este mes') {
        const f = String(p.fecha_inicio || p.created_at || '');
        if (!f.startsWith(ymActual)) return false;
      } else if (filtroPeriodoMovil === 'Este año') {
        const f = String(p.fecha_inicio || p.created_at || '');
        if (!f.startsWith(anioActual)) return false;
      }

      return true;
    });
  }, [
    proyectos,
    busqueda,
    filtroEstado,
    filtroEtapa,
    filtroResponsable,
    filtroPeriodoMovil,
    etapasEstudio,
  ]);

  const proyectosOrdenadosCronograma = useMemo(() => {
    return [...proyectosFiltrados].sort((a, b) => {
      const fA = String(a.fecha_inicio || a.fecha_inicio_real || '9999-12-31');
      const fB = String(b.fecha_inicio || b.fecha_inicio_real || '9999-12-31');
      if (fA !== fB) return fA.localeCompare(fB);
      return String(a.codigo || '').localeCompare(String(b.codigo || ''));
    });
  }, [proyectosFiltrados]);

  const totalPaginasMovil = Math.max(1, Math.ceil(proyectosFiltrados.length / filasPorPaginaMovil));
  const paginaSeguraMovil = Math.min(paginaMovil, totalPaginasMovil);
  const inicioIdxMovil = (paginaSeguraMovil - 1) * filasPorPaginaMovil;
  const proyectosPaginadosMovil = proyectosFiltrados.slice(
    inicioIdxMovil,
    inicioIdxMovil + filasPorPaginaMovil
  );

  const filtrosActivosMovilCount =
    (filtroEstado !== 'Todos' ? 1 : 0) +
    (filtroEtapa !== 'Todas' ? 1 : 0) +
    (filtroResponsable !== 'Todos' ? 1 : 0) +
    (filtroPeriodoMovil !== 'Todos' ? 1 : 0);

  const rangoCronograma = useMemo(() => {
    const hoy = new Date();
    const columnas: { key: string; label: string; startMs: number; endMs: number }[] = [];

    if (zoomCrono === 'semana') {
      const lunes = new Date(hoy);
      lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7) + offsetCrono * 7);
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
      const baseMes = new Date(hoy.getFullYear(), hoy.getMonth() + offsetCrono, 1);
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
      const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth() + offsetCrono * cantMeses, 1);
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
      const fechas: number[] = [Date.now()];
      proyectosOrdenadosCronograma.forEach((p) => {
        [
          p.fecha_inicio,
          p.fecha_fin_plan || p.entrega_estimada,
          p.fecha_inicio_real,
          p.fecha_fin_real,
        ].forEach((f) => {
          if (f) {
            const t = new Date(f + 'T00:00:00').getTime();
            if (!Number.isNaN(t)) fechas.push(t);
          }
        });
      });
      const minT = Math.min(...fechas);
      const maxT = Math.max(...fechas);
      const inicio = new Date(minT);
      inicio.setDate(1);
      inicio.setMonth(inicio.getMonth() - 1 + offsetCrono);

      const fin = new Date(maxT);
      fin.setDate(1);
      fin.setMonth(fin.getMonth() + 2 + offsetCrono);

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
    const totalEnd = columnas[columnas.length - 1]?.endMs || Date.now() + 86400000 * 180;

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
  }, [proyectosOrdenadosCronograma, zoomCrono, offsetCrono]);

  const sumatoriaJornalesPorSemana = useMemo(() => {
    const hoyStr = new Date().toISOString().split('T')[0];

    return rangoCronograma.semanas.map((sem) => {
      let total = 0;
      for (const p of proyectosOrdenadosCronograma) {
        const cant = Number(personalPorProyecto[p.codigo] || 0);
        if (cant <= 0) continue;

        const iniStr = p.fecha_inicio_real || p.fecha_inicio;
        if (!iniStr) continue;

        // Si ya comenzó, usa fecha_fin_real o fecha_fin_plan (o hoy si no tiene fin planificado);
        // Si todavía no empezó, usa su rango planificado (fecha_inicio -> fecha_fin_plan)
        const yaComenzo = iniStr <= hoyStr;
        const finStr = yaComenzo
          ? p.fecha_fin_real || p.fecha_fin_plan || p.entrega_estimada || hoyStr
          : p.fecha_fin_plan || p.entrega_estimada || iniStr;

        const s = new Date(iniStr + 'T00:00:00').getTime();
        const e = new Date(finStr + 'T23:59:59').getTime();

        if (!Number.isNaN(s) && !Number.isNaN(e) && s <= sem.endMs && e >= sem.startMs) {
          total += cant;
        }
      }
      return { ...sem, total };
    });
  }, [rangoCronograma.semanas, proyectosOrdenadosCronograma, personalPorProyecto]);

  const totalPersonalGeneral = useMemo(() => {
    return proyectosOrdenadosCronograma.reduce(
      (acc, p) => acc + Number(personalPorProyecto[p.codigo] || 0),
      0
    );
  }, [proyectosOrdenadosCronograma, personalPorProyecto]);

  const calcularPosicionBarra = (ini?: string | null, fin?: string | null) => {
    if (!ini) return null;
    const s = new Date(ini + 'T00:00:00').getTime();
    if (Number.isNaN(s)) return null;
    const eRaw = fin ? new Date(fin + 'T23:59:59').getTime() : s + 86400000 * 15;
    const e = Math.max(s + 86400000 * 1, Number.isNaN(eRaw) ? s + 86400000 * 15 : eRaw);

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

  const exportarCronogramaPdf = () => {
    const ventana = window.open('', '_blank', 'width=1280,height=850');
    if (!ventana) return;

    const encabezadosMeses = rangoCronograma.columnas
      .map(
        (c) =>
          `<th style="border:1px solid #d1d5db;padding:5px 3px;font-size:10px;text-align:center;background:#f3f4f6;color:#000000;">${c.label}</th>`
      )
      .join('');

    const filasHtml = proyectosOrdenadosCronograma
      .map((p) => {
        const pct = calcularPorcentajeAvanceReal(p, etapasEstudio);
        const pers = Number(personalPorProyecto[p.codigo] || 0);
        const finPlan = p.fecha_fin_plan || p.entrega_estimada || '';
        const rangoReal = obtenerRangoRealSiComenzo(p);

        const posPlan = calcularPosicionBarra(p.fecha_inicio, finPlan);
        const posReal = rangoReal ? calcularPosicionBarra(rangoReal.ini, rangoReal.fin) : null;

        const textoPlan = p.fecha_inicio
          ? `${formatearFechaMini(p.fecha_inicio)} → ${formatearFechaMini(finPlan)}`
          : '';
        const textoReal = rangoReal
          ? `${formatearFechaMini(rangoReal.ini)} → ${rangoReal.etiquetaFin}`
          : '';

        const renderBarraPdf = (
          pos: ReturnType<typeof calcularPosicionBarra>,
          texto: string,
          topOrBottom: 'top:5px' | 'bottom:5px',
          bg: string,
          colorTexto: string
        ) => {
          if (!pos) return '';
          if (pos.cabeAdentro) {
            return `<div style="position:absolute;${topOrBottom};left:${pos.left};width:${pos.width};height:14px;background:${bg};border-radius:3px;font-size:8px;color:${colorTexto};font-weight:800;padding:0 4px;line-height:14px;white-space:nowrap;">${texto}</div>`;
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
              ${p.nombre}<br/>
              <span style="font-size:9px;color:#4b5563;font-weight:400;">${p.codigo}</span>
            </td>
            <td style="border:1px solid #d1d5db;padding:7px;font-size:11px;font-weight:800;text-align:center;color:#000000;">
              ${pct}%
            </td>
            <td style="border:1px solid #d1d5db;padding:7px;font-size:11px;font-weight:700;text-align:center;color:#000000;">
              ${pers}
            </td>
            <td colspan="${rangoCronograma.columnas.length}" style="border:1px solid #d1d5db;padding:6px;position:relative;height:44px;background:#fafafa;">
              ${renderBarraPdf(posPlan, textoPlan, 'top:5px', '#d1d5db', '#000000')}
              ${renderBarraPdf(posReal, textoReal, 'bottom:5px', '#84cc16', '#000000')}
            </td>
          </tr>
        `;
      })
      .join('');

    const celdasSemanalesPdf = sumatoriaJornalesPorSemana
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
          <title>Cronograma de Obras · MB Arquitectura SA</title>
          <style>
            @page { size: landscape; margin: 12mm; }
            body { font-family: Arial, sans-serif; color: #000000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          </style>
        </head>
        <body>
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #000;padding-bottom:8px;">
            <div>
              <h2 style="margin:0;font-size:18px;color:#000;">Cronograma de Obras · Planificado vs. Ejecución Real</h2>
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
                <th style="border:1px solid #d1d5db;padding:6px;font-size:10px;text-align:left;background:#f3f4f6;color:#000;width:190px;">PROYECTO</th>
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
                <td style="border:1px solid #d1d5db;padding:6px;font-size:11px;font-weight:800;text-align:center;background:#fef9c3;color:#000000;">${totalPersonalGeneral}</td>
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
    <div className="min-h-screen text-white p-4 sm:p-8 font-sans">
      {/* ENCABEZADO */}
      <div className="flex flex-wrap justify-between items-start gap-4 mb-5">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">Proyectos y Obras</h1>
          <p className="text-xs text-gray-400 mt-1">
            Gestión integral para estudios de arquitectura, diseño de interiores, exteriores y
            dirección de obra
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {portadasPesadas.length > 0 && (
            <button
              type="button"
              disabled={optimizandoPortadas}
              onClick={optimizarTodasLasPortadasPesadas}
              className="bg-[#181818] hover:bg-white/10 border border-[#D4EE36]/50 text-[#D4EE36] px-4 py-2.5 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {optimizandoPortadas
                ? 'Comprimiendo...'
                : `Optimizar ${portadasPesadas.length} portadas pesadas`}
            </button>
          )}

          <button
            type="button"
            onClick={abrirModalNuevo}
            className="hidden md:inline-flex bg-[#EAB308] hover:bg-[#CA9A04] text-black px-5 py-2.5 rounded-xl font-bold text-xs items-center gap-2 cursor-pointer shadow-lg transition-all"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Nuevo proyecto
          </button>
        </div>
      </div>

      {/* 4 TARJETAS KPI */}
      {(() => {
        let enObra = 0;
        let disenoLicitacion = 0;
        let finalizados = 0;
        let enPausa = 0;

        for (const p of proyectos) {
          const etapaNorm = normalizarEtapaObra(p.etapa_actual || p.etapa, etapasEstudio);
          const est = String(p.estado || '').toLowerCase();
          if (etapaNorm === 'Entrega Final' || est === 'finalizado') finalizados++;
          else if (est === 'pausado' || est.includes('pausa')) enPausa++;
          else if (etapaNorm === 'Dirección y Ejecución de Obra' || est.includes('obra')) enObra++;
          else disenoLicitacion++;
        }

        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <div className="bg-[#181818] border border-white/10 rounded-2xl p-4">
              <div className="text-xs text-gray-400">En obra</div>
              <div className="text-2xl font-extrabold text-emerald-400 mt-1">{enObra}</div>
            </div>
            <div className="bg-[#181818] border border-white/10 rounded-2xl p-4">
              <div className="text-xs text-gray-400">Diseño y licitación</div>
              <div className="text-2xl font-extrabold text-[#D4EE36] mt-1">{disenoLicitacion}</div>
            </div>
            <div className="bg-[#181818] border border-white/10 rounded-2xl p-4">
              <div className="text-xs text-gray-400">Finalizados</div>
              <div className="text-2xl font-extrabold text-[#EAB308] mt-1">{finalizados}</div>
            </div>
            <div className="bg-[#181818] border border-white/10 rounded-2xl p-4">
              <div className="text-xs text-gray-400">En pausa</div>
              <div className="text-2xl font-extrabold text-white mt-1">{enPausa}</div>
            </div>
          </div>
        );
      })()}

      {/* VISTA MÓVIL NATIVA (< 768px) */}
      <div className="md:hidden bg-[#181818] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex items-center justify-between gap-2 relative">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[#D4EE36]/15 border border-[#D4EE36]/40 text-[#D4EE36] flex items-center justify-center">
              <List className="w-4 h-4" />
            </span>
            <div>
              <div className="text-xs font-extrabold text-white">
                {vista === 'kanban'
                  ? 'Tablero Kanban'
                  : vista === 'cronograma'
                  ? 'Cronograma'
                  : vista === 'tarjetas'
                  ? 'Tarjetas'
                  : 'Lista'}
              </div>
              <div className="text-[11px] text-gray-400">
                Pestaña{' '}
                {vista === 'lista' ? 1 : vista === 'kanban' ? 2 : vista === 'cronograma' ? 3 : 4}{' '}
                de 4
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMenuPestanasMovil((prev) => !prev)}
            className="bg-[#D4EE36] text-black px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            Pestañas <ChevronDown className="w-3.5 h-3.5" />
          </button>

          {menuPestanasMovil && (
            <div className="absolute right-0 top-11 w-48 bg-[#121212] border border-white/15 rounded-2xl shadow-2xl py-1.5 z-30">
              {[
                { id: 'lista', label: '1. Lista' },
                { id: 'kanban', label: '2. Tablero Kanban' },
                { id: 'cronograma', label: '3. Cronograma' },
                { id: 'tarjetas', label: '4. Tarjetas' },
              ].map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => {
                    setVista(op.id as any);
                    setMenuPestanasMovil(false);
                  }}
                  className={`w-full px-4 py-2 text-left text-xs font-bold cursor-pointer ${
                    vista === op.id ? 'text-[#D4EE36] bg-white/5' : 'text-gray-200'
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => {
                  setBusqueda(e.target.value);
                  setPaginaMovil(1);
                }}
                placeholder="Buscar proyecto por código (OBR-2026)..."
                className="w-full bg-[#121212] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-gray-400"
              />
            </div>
            <button
              type="button"
              onClick={() => setFiltrosMovilAbiertos((prev) => !prev)}
              className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer flex-shrink-0 transition-colors ${
                filtrosMovilAbiertos || filtrosActivosMovilCount > 0
                  ? 'bg-[#D4EE36]/15 border-[#D4EE36] text-[#D4EE36]'
                  : 'bg-[#121212] border-white/10 text-gray-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filtros{filtrosActivosMovilCount > 0 ? ` (${filtrosActivosMovilCount})` : ''}
            </button>
          </div>

          <div className="text-right text-xs text-gray-400">
            {proyectosFiltrados.length}{' '}
            {proyectosFiltrados.length === 1 ? 'proyecto' : 'proyectos'}
          </div>
        </div>

        {filtrosMovilAbiertos && (
          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <select
              value={filtroEstado}
              onChange={(e) => {
                setFiltroEstado(e.target.value);
                setPaginaMovil(1);
              }}
              className="w-full bg-[#121212] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white"
            >
              <option value="Todos">Estado: Todos</option>
              <option value="En Curso">En Curso</option>
              <option value="Pausado">Pausado</option>
              <option value="Finalizado">Finalizado</option>
            </select>
            <select
              value={filtroEtapa}
              onChange={(e) => {
                setFiltroEtapa(e.target.value);
                setPaginaMovil(1);
              }}
              className="w-full bg-[#121212] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white"
            >
              <option value="Todas">Etapa: Todas</option>
              {etapasEstudio.map((et) => (
                <option key={et} value={et}>
                  {et}
                </option>
              ))}
            </select>
            <select
              value={filtroResponsable}
              onChange={(e) => {
                setFiltroResponsable(e.target.value);
                setPaginaMovil(1);
              }}
              className="w-full bg-[#121212] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white"
            >
              <option value="Todos">Responsable: Todos</option>
              {equipo.map((m) => (
                <option key={m.id} value={m.nombre}>
                  {m.nombre}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-[#D4EE36] flex-shrink-0" />
              <select
                value={filtroPeriodoMovil}
                onChange={(e) => {
                  setFiltroPeriodoMovil(e.target.value);
                  setPaginaMovil(1);
                }}
                className="flex-1 bg-[#121212] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white"
              >
                <option value="Todos">Período: Todos</option>
                <option value="Este mes">Período: Este mes</option>
                <option value="Este año">Período: Este año</option>
              </select>
            </div>
          </div>
        )}

        <div className="flex justify-between items-center text-xs pt-1">
          <span className="font-extrabold text-white">
            Proyectos ({proyectosFiltrados.length})
          </span>
        </div>

        <div className="divide-y divide-white/10">
          {proyectosPaginadosMovil.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-400">
              No hay proyectos con los filtros actuales.
            </div>
          ) : (
            proyectosPaginadosMovil.map((p) => {
              const etapaNorm = normalizarEtapaObra(p.etapa_actual || p.etapa, etapasEstudio);
              const estadoNorm =
                etapaNorm === 'Entrega Final'
                  ? 'Finalizado'
                  : p.estado === 'Finalizado'
                  ? 'En Curso'
                  : p.estado || 'En Curso';

              return (
                <div key={p.codigo} className="py-3.5 flex items-center justify-between gap-3">
                  <Link href={`/proyectos/${p.codigo}`} className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-white truncate">{p.nombre}</span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-700/50 text-cyan-300 text-[10px] font-bold">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                        {estadoNorm}
                      </span>
                    </div>
                    <div className="text-[11px] text-gray-400 mt-1 leading-snug">
                      {p.codigo} · {p.cliente_nombre || 'Sin cliente'} · {etapaNorm}
                    </div>
                  </Link>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <Link
                      href={`/proyectos/${p.codigo}`}
                      className="px-3 py-1.5 rounded-xl bg-[#242424] border border-white/10 text-xs font-bold text-white"
                    >
                      Abrir ficha
                    </Link>
                    <button
                      type="button"
                      onClick={() => eliminarProyecto(p)}
                      className="p-2 rounded-xl bg-[#242424] border border-white/10 text-gray-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* PAGINACIÓN MÓVIL */}
        <div className="pt-3 border-t border-white/10 space-y-2.5 text-xs text-gray-400">
          <div className="flex items-center gap-2">
            <span>
              Mostrando{' '}
              <strong className="text-white">
                {proyectosFiltrados.length === 0 ? 0 : inicioIdxMovil + 1}–
                {Math.min(inicioIdxMovil + filasPorPaginaMovil, proyectosFiltrados.length)}
              </strong>{' '}
              de <strong className="text-white">{proyectosFiltrados.length}</strong>
            </span>
            <span>·</span>
            <span>Filas por página:</span>
            <select
              value={filasPorPaginaMovil}
              onChange={(e) => {
                setFilasPorPaginaMovil(Number(e.target.value));
                setPaginaMovil(1);
              }}
              className="bg-[#121212] border border-white/10 rounded-lg px-2 py-1 text-xs font-bold text-white"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={paginaSeguraMovil <= 1}
              onClick={() => setPaginaMovil((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-xl bg-[#121212] border border-white/10 text-xs font-semibold text-gray-300 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Anterior
            </button>
            <span className="px-3.5 py-1.5 rounded-xl bg-[#D4EE36] text-black text-xs font-extrabold">
              Página {paginaSeguraMovil}
            </span>
            <button
              type="button"
              disabled={paginaSeguraMovil >= totalPaginasMovil}
              onClick={() => setPaginaMovil((p) => Math.min(totalPaginasMovil, p + 1))}
              className="px-3 py-1.5 rounded-xl bg-[#121212] border border-white/10 text-xs font-semibold text-gray-300 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              Siguiente <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={abrirModalNuevo}
          className="fixed bottom-24 right-4 z-40 bg-[#D4EE36] text-black px-4 py-3 rounded-2xl font-extrabold text-xs inline-flex items-center gap-1.5 shadow-2xl cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" /> Nuevo proyecto
        </button>
      </div>

      {/* BARRA DE VISTAS DESKTOP */}
      <div className="hidden md:flex flex-wrap justify-between items-center gap-4 mb-5">
        <div className="bg-[#242424] border border-white/10 rounded-xl p-1 inline-flex flex-wrap gap-1">
          {[
            { id: 'lista', label: 'Lista', icon: List },
            { id: 'kanban', label: 'Tablero Kanban', icon: Columns },
            { id: 'cronograma', label: 'Cronograma', icon: CalendarIcon },
            { id: 'tarjetas', label: 'Tarjetas', icon: LayoutGrid },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setVista(t.id as any)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  vista === t.id
                    ? 'bg-[#EAB308] text-black'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        <span className="text-xs text-gray-400 font-semibold">
          {proyectosFiltrados.length}{' '}
          {proyectosFiltrados.length === 1 ? 'proyecto' : 'proyectos'}
        </span>
      </div>

      {/* FILTROS DESKTOP */}
      <div className="hidden md:flex bg-[#242424] border border-white/10 rounded-2xl p-4 mb-6 flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar proyecto por código (OBR-2026), nombre, cliente o ubicación..."
            className="w-full bg-[#181818] border border-white/10 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-gray-400"
          />
        </div>

        <select
          value={filtroEstado}
          onChange={(e) => setFiltroEstado(e.target.value)}
          className="bg-[#181818] border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <option value="Todos">Estado: Todos</option>
          <option value="En Curso">En Curso</option>
          <option value="Pausado">Pausado</option>
          <option value="Finalizado">Finalizado</option>
        </select>

        <select
          value={filtroEtapa}
          onChange={(e) => setFiltroEtapa(e.target.value)}
          className="bg-[#181818] border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <option value="Todas">Etapa: Todas</option>
          {etapasEstudio.map((et) => (
            <option key={et} value={et}>
              {et}
            </option>
          ))}
        </select>

        <select
          value={filtroResponsable}
          onChange={(e) => setFiltroResponsable(e.target.value)}
          className="bg-[#181818] border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <option value="Todos">Responsable: Todos</option>
          {equipo.map((m) => (
            <option key={m.id} value={m.nombre}>
              {m.nombre}
            </option>
          ))}
        </select>
      </div>

      {/* CONTENEDOR VISTAS DESKTOP */}
      <div className="hidden md:block">
        {/* VISTA 1: TABLERO KANBAN */}
        {vista === 'kanban' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3.5">
            {etapasEstudio.map((etapaCol, idx) => {
              const itemsCol = proyectosFiltrados.filter(
                (p) => normalizarEtapaObra(p.etapa_actual || p.etapa, etapasEstudio) === etapaCol
              );
              const m2Totales = itemsCol.reduce((acc, p) => acc + Number(p.superficie || 0), 0);

              return (
                <div
                  key={etapaCol}
                  className="bg-[#242424] border border-white/10 rounded-2xl p-3 flex flex-col min-h-[420px]"
                >
                  <div className="mb-3 pb-2.5 border-b border-white/10">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-white">
                        {etapaCol}
                      </span>
                      <span className="bg-gray-800 text-gray-200 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                        {itemsCol.length}
                      </span>
                    </div>
                    <div className="flex justify-between text-[10px] text-gray-400 mt-1">
                      <span>
                        Etapa {idx + 1} de {etapasEstudio.length}
                      </span>
                      <span>{m2Totales} m² totales</span>
                    </div>
                  </div>

                  {itemsCol.length === 0 ? (
                    <div className="flex-1 border border-dashed border-white/10 rounded-xl flex items-center justify-center text-[11px] text-gray-400 p-4 text-center">
                      Sin obras en esta etapa
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {itemsCol.map((p) => {
                        const estadoMostrar =
                          etapaCol === 'Entrega Final'
                            ? 'Finalizado'
                            : p.estado === 'Finalizado'
                            ? 'En Curso'
                            : p.estado || 'En Curso';
                        const mon = String(p.moneda || 'USD').toUpperCase();

                        return (
                          <div
                            key={p.codigo}
                            className="bg-[#181818] border border-white/10 hover:border-[#EAB308]/60 rounded-xl overflow-hidden shadow-md transition-all"
                          >
                            <Link href={`/proyectos/${p.codigo}`} className="block">
                              {p.portada_url && (
                                <div
                                  className="h-24 bg-cover bg-center"
                                  style={{ backgroundImage: `url(${p.portada_url})` }}
                                />
                              )}
                              <div className="p-3 space-y-2">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-[#EAB308]/15 text-[#EAB308]">
                                    {p.codigo}
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                      estadoMostrar === 'Finalizado'
                                        ? 'bg-emerald-950/70 border-emerald-700/50 text-emerald-400'
                                        : estadoMostrar === 'Pausado'
                                        ? 'bg-amber-950/70 border-amber-700/50 text-[#EAB308]'
                                        : 'bg-cyan-950/70 border-cyan-700/50 text-cyan-300'
                                    }`}
                                  >
                                    {estadoMostrar}
                                  </span>
                                </div>

                                <div>
                                  <div className="text-xs font-extrabold text-white">{p.nombre}</div>
                                  <div className="text-[11px] text-gray-400">{p.tipologia}</div>
                                </div>

                                <div className="text-[11px] text-gray-300 space-y-0.5">
                                  <div className="flex items-center gap-1 truncate">
                                    <User className="w-3 h-3 text-[#EAB308] flex-shrink-0" />
                                    <span>
                                      Comitente:{' '}
                                      <strong>{p.cliente_nombre || 'Sin cliente'}</strong>
                                    </span>
                                  </div>
                                  {p.ubicacion && (
                                    <div className="flex items-center gap-1 truncate text-gray-400">
                                      <MapPin className="w-3 h-3 text-[#EAB308] flex-shrink-0" />
                                      <span className="truncate">{p.ubicacion}</span>
                                    </div>
                                  )}
                                </div>

                                <div className="flex items-center justify-between pt-1.5 border-t border-white/10 text-[11px]">
                                  <span className="text-gray-400">{p.superficie || 0} m²</span>
                                  <span className="font-extrabold text-white">
                                    {mon} $
                                    {Number(p.presupuesto || 0).toLocaleString('es-AR', {
                                      maximumFractionDigits: 2,
                                    })}
                                  </span>
                                </div>
                              </div>
                            </Link>

                            <div className="px-2.5 py-2 bg-black/20 border-t border-white/10 flex items-center justify-between gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moverEtapaKanban(p, -1)}
                                className="px-1.5 py-1 rounded bg-[#242424] border border-white/10 text-[10px] font-bold text-gray-300 hover:text-white disabled:opacity-35 cursor-pointer"
                              >
                                ‹ Ant.
                              </button>
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => abrirModalEditar(p)}
                                  className="p-1 rounded hover:bg-white/10 text-gray-400 hover:text-white cursor-pointer"
                                  title="Editar proyecto"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => eliminarProyecto(p)}
                                  className="p-1 rounded hover:bg-rose-950/60 text-gray-400 hover:text-rose-400 cursor-pointer"
                                  title="Enviar a papelera"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                              <button
                                type="button"
                                disabled={idx === etapasEstudio.length - 1}
                                onClick={() => moverEtapaKanban(p, 1)}
                                className="px-1.5 py-1 rounded bg-[#242424] border border-white/10 text-[10px] font-bold text-gray-300 hover:text-white disabled:opacity-35 cursor-pointer"
                              >
                                Sig. ›
                              </button>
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

        {/* VISTA 2: CRONOGRAMA COMPARATIVO */}
        {vista === 'cronograma' && (
          <div className="bg-[#242424] border border-white/10 rounded-2xl p-5 shadow-xl overflow-hidden">
            <div className="flex flex-wrap justify-between items-center gap-4 mb-4">
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  Cronograma de Obras · Planificado vs. Real
                </h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  Ordenado cronológicamente por fecha de inicio · Jornales contabilizados por semana
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="bg-[#181818] border border-white/10 rounded-xl p-1 inline-flex items-center gap-0.5">
                  {[
                    { id: 'semana', label: '1 Semana' },
                    { id: 'mes', label: '1 Mes' },
                    { id: 'trimestre', label: 'Trimestre' },
                    { id: 'anio', label: '1 Año' },
                    { id: 'todo', label: 'Proyecto Completo' },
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
                    Hoy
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
                  onClick={exportarCronogramaPdf}
                  className="bg-[#D4EE36] hover:bg-[#c3de28] text-black px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
                >
                  <Download className="w-3.5 h-3.5" /> Exportar PDF
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-white/10 rounded-xl">
              <table className="w-full text-left border-collapse min-w-[1380px]">
                <thead>
                  <tr className="bg-[#181818] border-b border-white/10 text-[10px] font-extrabold uppercase tracking-wider text-gray-300">
                    <th className="py-3 px-3 w-48">OBRA / PROYECTO</th>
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
                  {proyectosOrdenadosCronograma.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-gray-400">
                        No hay obras para mostrar en el cronograma.
                      </td>
                    </tr>
                  ) : (
                    proyectosOrdenadosCronograma.map((p) => {
                      const pctAvance = calcularPorcentajeAvanceReal(p, etapasEstudio);
                      const cantPersonal = Number(personalPorProyecto[p.codigo] || 0);

                      const finPlan = p.fecha_fin_plan || p.entrega_estimada || '';
                      const rangoReal = obtenerRangoRealSiComenzo(p);

                      const barraPlan = calcularPosicionBarra(p.fecha_inicio, finPlan);
                      const barraReal = rangoReal
                        ? calcularPosicionBarra(rangoReal.ini, rangoReal.fin)
                        : null;

                      const etiquetaPlan = p.fecha_inicio
                        ? `${formatearFechaMini(p.fecha_inicio)} → ${formatearFechaMini(finPlan)}`
                        : '';
                      const etiquetaReal = rangoReal
                        ? `${formatearFechaMini(rangoReal.ini)} → ${rangoReal.etiquetaFin}`
                        : '';

                      return (
                        <tr key={p.codigo} className="hover:bg-white/5">
                          <td className="py-2.5 px-3">
                            <Link
                              href={`/proyectos/${p.codigo}`}
                              className="font-extrabold text-white hover:underline block truncate max-w-[180px]"
                            >
                              {p.nombre}
                            </Link>
                            <span className="text-[10px] text-gray-400">{p.codigo}</span>
                          </td>

                          <td className="py-2 px-1">
                            <input
                              type="date"
                              value={p.fecha_inicio || ''}
                              onChange={(e) =>
                                actualizarFechaCronograma(p, 'fecha_inicio', e.target.value)
                              }
                              className="w-full bg-[#181818] border border-white/10 rounded-lg px-1.5 py-1 text-[11px] text-white"
                            />
                          </td>

                          <td className="py-2 px-1">
                            <input
                              type="date"
                              value={finPlan}
                              onChange={(e) =>
                                actualizarFechaCronograma(p, 'fecha_fin_plan', e.target.value)
                              }
                              className="w-full bg-[#181818] border border-white/10 rounded-lg px-1.5 py-1 text-[11px] text-white"
                            />
                          </td>

                          <td className="py-2 px-1">
                            <input
                              type="date"
                              value={p.fecha_inicio_real || ''}
                              onChange={(e) =>
                                actualizarFechaCronograma(p, 'fecha_inicio_real', e.target.value)
                              }
                              className="w-full bg-[#181818] border border-white/10 rounded-lg px-1.5 py-1 text-[11px] text-white"
                            />
                          </td>

                          <td className="py-2 px-1">
                            <input
                              type="date"
                              value={p.fecha_fin_real || ''}
                              onChange={(e) =>
                                actualizarFechaCronograma(p, 'fecha_fin_real', e.target.value)
                              }
                              className="w-full bg-[#181818] border border-white/10 rounded-lg px-1.5 py-1 text-[11px] text-white"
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
                                actualizarPersonalProyecto(p.codigo, Number(e.target.value))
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

                              {/* BARRA PLANIFICADO + FECHA SIEMPRE LEGIBLE */}
                              {barraPlan && (
                                <>
                                  <div
                                    title={`Planificado: ${formatearFechaCorta(
                                      p.fecha_inicio
                                    )} → ${formatearFechaCorta(finPlan)}`}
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

                              {/* BARRA REAL (SOLO SI EL PROYECTO YA COMENZÓ AL DÍA DE HOY) */}
                              {barraReal && rangoReal && (
                                <>
                                  <div
                                    title={`Real: ${formatearFechaCorta(
                                      rangoReal.ini
                                    )} → ${formatearFechaCorta(p.fecha_fin_real || 'En curso')}`}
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
                {proyectosOrdenadosCronograma.length > 0 && (
                  <tfoot>
                    <tr className="bg-[#181818] border-t-2 border-[#D4EE36]/40 text-xs font-extrabold">
                      <td colSpan={6} className="py-3 px-3 text-right text-gray-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#D4EE36]" />
                          JORNALES / PERSONAL POR SEMANA:
                        </span>
                      </td>
                      <td className="py-3 px-2 text-center text-[#D4EE36] text-sm">
                        {totalPersonalGeneral}
                      </td>
                      <td className="py-2 px-2">
                        <div className="grid grid-flow-col auto-cols-fr text-center border-l border-white/10">
                          {sumatoriaJornalesPorSemana.map((sem) => (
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

        {/* VISTA 3: LISTA */}
        {vista === 'lista' && (
          <div className="bg-[#242424] border border-white/10 rounded-2xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    <th className="py-3.5 px-4">CÓDIGO / OBRA</th>
                    <th className="py-3.5 px-4">COMITENTE</th>
                    <th className="py-3.5 px-4">ETAPA</th>
                    <th className="py-3.5 px-4">CERTIF. / REDET.</th>
                    <th className="py-3.5 px-4">PRESUPUESTO</th>
                    <th className="py-3.5 px-4">ESTADO</th>
                    <th className="py-3.5 px-4 text-right">ACCIONES</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-xs">
                  {proyectosFiltrados.map((p) => {
                    const etapaNorm = normalizarEtapaObra(
                      p.etapa_actual || p.etapa,
                      etapasEstudio
                    );
                    const estadoNorm =
                      etapaNorm === 'Entrega Final'
                        ? 'Finalizado'
                        : p.estado === 'Finalizado'
                        ? 'En Curso'
                        : p.estado || 'En Curso';
                    const mon = String(p.moneda || 'USD').toUpperCase();

                    return (
                      <tr key={p.codigo} className="hover:bg-white/5">
                        <td className="py-3.5 px-4">
                          <Link
                            href={`/proyectos/${p.codigo}`}
                            className="font-extrabold text-white hover:underline"
                          >
                            {p.codigo} · {p.nombre}
                          </Link>
                          <div className="text-[11px] text-gray-400">{p.tipologia}</div>
                        </td>
                        <td className="py-3.5 px-4 text-gray-300">
                          {p.cliente_nombre || 'Sin cliente'}
                        </td>
                        <td className="py-3.5 px-4 text-gray-300">{etapaNorm}</td>
                        <td className="py-3.5 px-4 text-gray-300">
                          <div>{p.certificaciones || 'Mensuales'}</div>
                          <div className="text-[10px] text-gray-400">
                            {p.redeterminacion_tipo === 'Índice CAC'
                              ? `CAC (${p.cac_mes_base || 'OCT2026'})`
                              : 'USD'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-extrabold text-white">
                          {mon} $
                          {Number(p.presupuesto || 0).toLocaleString('es-AR', {
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
                              estadoNorm === 'Finalizado'
                                ? 'bg-emerald-950/70 border-emerald-700/50 text-emerald-400'
                                : 'bg-cyan-950/70 border-cyan-700/50 text-cyan-300'
                            }`}
                          >
                            {estadoNorm}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1">
                          <button
                            type="button"
                            onClick={() => abrirModalEditar(p)}
                            className="p-1.5 rounded-lg hover:bg-white/10 text-gray-300 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => eliminarProyecto(p)}
                            className="p-1.5 rounded-lg hover:bg-rose-950/60 text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VISTA 4: TARJETAS */}
        {vista === 'tarjetas' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {proyectosFiltrados.map((p) => {
              const etapaNorm = normalizarEtapaObra(p.etapa_actual || p.etapa, etapasEstudio);
              const estadoNorm =
                etapaNorm === 'Entrega Final'
                  ? 'Finalizado'
                  : p.estado === 'Finalizado'
                  ? 'En Curso'
                  : p.estado || 'En Curso';
              const mon = String(p.moneda || 'USD').toUpperCase();

              return (
                <div
                  key={p.codigo}
                  className="bg-[#242424] border border-white/10 hover:border-[#EAB308]/50 rounded-2xl overflow-hidden shadow-xl flex flex-col justify-between transition-all"
                >
                  <Link href={`/proyectos/${p.codigo}`}>
                    <div className="h-40 bg-gradient-to-br from-zinc-800 to-zinc-900 relative overflow-hidden">
                      {p.portada_url && (
                        <img
                          src={p.portada_url}
                          alt={p.nombre}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="p-5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-[#EAB308]">{p.codigo}</span>
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-cyan-950/70 text-cyan-300">
                          {estadoNorm}
                        </span>
                      </div>
                      <h3 className="text-base font-extrabold text-white">{p.nombre}</h3>
                      <p className="text-xs text-gray-400">
                        {p.tipologia} · {p.cliente_nombre || 'Sin cliente'}
                      </p>
                      <div className="pt-2 flex justify-between text-xs font-bold border-t border-white/10">
                        <span>{etapaNorm}</span>
                        <span>
                          {mon} ${Number(p.presupuesto || 0).toLocaleString('es-AR')}
                        </span>
                      </div>
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL NUEVO / EDITAR PROYECTO */}
      {modalAbierto &&
        montado &&
        createPortal(
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4 backdrop-blur-sm">
            <div className="bg-[#1A1A1A] border border-gray-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
              <div className="px-6 pt-5 pb-4 border-b border-gray-800 flex justify-between items-center">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    {proyectoEditando ? 'Editar Proyecto / Obra' : 'Nuevo Proyecto / Obra'}
                  </h2>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Configuración de comitente, presupuesto, certificaciones y redeterminación
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalAbierto(false)}
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={guardarProyecto} className="px-6 py-5 overflow-y-auto space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Código *
                    </label>
                    <input
                      type="text"
                      required
                      value={codigo}
                      onChange={(e) => setCodigo(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white font-bold"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Nombre del Proyecto / Obra *
                    </label>
                    <input
                      type="text"
                      required
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      placeholder="Ej. YPF Ezeiza · Remodelación"
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Comitente / Cliente
                    </label>
                    <select
                      value={clienteId}
                      onChange={(e) => setClienteId(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white"
                    >
                      <option value="">Sin cliente</option>
                      {clientes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Tipología
                    </label>
                    <select
                      value={tipologia}
                      onChange={(e) => setTipologia(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white cursor-pointer"
                    >
                      {tipologia && !tipologiasEstudio.includes(tipologia) && (
                        <option value={tipologia}>{tipologia}</option>
                      )}
                      {tipologiasEstudio.map((tip) => (
                        <option key={tip} value={tip}>
                          {tip}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Superficie (m²)
                    </label>
                    <input
                      type="text"
                      value={superficie}
                      onChange={(e) => setSuperficie(formatearMilesDecimalesInput(e.target.value))}
                      placeholder="Ej. 191"
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="bg-[#141414] border border-gray-800 rounded-xl p-4 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-300 mb-1">
                        Moneda e Importe *
                      </label>
                      <div className="flex gap-1.5">
                        <select
                          value={moneda}
                          onChange={(e) => {
                            const m = e.target.value as 'USD' | 'ARS';
                            setMoneda(m);
                            if (m === 'ARS') setRedeterminacionTipo('Índice CAC');
                            else setRedeterminacionTipo('USD');
                          }}
                          className="bg-[#121212] border border-gray-700 rounded-lg px-2.5 py-2 text-xs font-extrabold text-white"
                        >
                          <option value="USD">USD</option>
                          <option value="ARS">ARS</option>
                        </select>
                        <input
                          type="text"
                          value={presupuestoTexto}
                          onChange={(e) =>
                            setPresupuestoTexto(formatearMilesDecimalesInput(e.target.value))
                          }
                          placeholder="Ej. 75.000,00"
                          className="w-full bg-[#121212] border border-gray-700 rounded-lg px-3 py-2 text-xs font-bold text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-300 mb-1">
                        Certificaciones
                      </label>
                      <select
                        value={certificaciones}
                        onChange={(e) =>
                          setCertificaciones(e.target.value as 'Quincenales' | 'Mensuales')
                        }
                        className="w-full bg-[#121212] border border-gray-700 rounded-lg px-3 py-2 text-xs font-semibold text-white"
                      >
                        <option value="Quincenales">Quincenales</option>
                        <option value="Mensuales">Mensuales</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-300 mb-1">
                        Redeterminaciones
                      </label>
                      <select
                        value={redeterminacionTipo}
                        onChange={(e) =>
                          setRedeterminacionTipo(e.target.value as 'USD' | 'Índice CAC')
                        }
                        className="w-full bg-[#121212] border border-gray-700 rounded-lg px-3 py-2 text-xs font-semibold text-white"
                      >
                        <option value="USD">USD</option>
                        <option value="Índice CAC">Índice CAC</option>
                      </select>
                    </div>
                  </div>

                  {redeterminacionTipo === 'Índice CAC' && (
                    <div className="pt-2 border-t border-gray-800 grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
                      <div>
                        <label className="block text-xs font-semibold text-gray-300 mb-1">
                          Mes y Año Base (Índice General CAMARCO)
                        </label>
                        <select
                          value={cacMesBase}
                          onChange={(e) => cambiarMesCac(e.target.value)}
                          className="w-full bg-[#121212] border border-gray-700 rounded-lg px-3 py-2 text-xs font-bold text-white"
                        >
                          {serieCAC.map((item) => (
                            <option key={item.periodo} value={item.periodo}>
                              {item.periodo} · {item.etiqueta} ({numeroAInputArg(item.valor)})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <label className="text-xs font-semibold text-gray-300">
                            Costo Construcción CAC ({cacMesBase})
                          </label>
                          <button
                            type="button"
                            onClick={cargarSerieCAC}
                            className="text-[11px] font-bold text-[#EAB308] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw
                              className={`w-3 h-3 ${cargandoCAC ? 'animate-spin' : ''}`}
                            />
                            Actualizar CAMARCO
                          </button>
                        </div>
                        <input
                          type="text"
                          value={cacValorBase}
                          onChange={(e) =>
                            setCacValorBase(formatearMilesDecimalesInput(e.target.value))
                          }
                          className="w-full bg-[#121212] border border-gray-700 rounded-lg px-3 py-2 text-xs font-extrabold text-[#EAB308]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Responsable
                    </label>
                    <select
                      value={responsable}
                      onChange={(e) => setResponsable(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white"
                    >
                      {equipo.map((m) => (
                        <option key={m.id} value={m.nombre}>
                          {m.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">Etapa</label>
                    <select
                      value={etapa}
                      onChange={(e) => {
                        const nueva = e.target.value;
                        setEtapa(nueva);
                        setEstado(nueva === 'Entrega Final' ? 'Finalizado' : 'En Curso');
                      }}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white cursor-pointer"
                    >
                      {etapa && !etapasEstudio.includes(etapa) && (
                        <option value={etapa}>{etapa}</option>
                      )}
                      {etapasEstudio.map((et) => (
                        <option key={et} value={et}>
                          {et}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">Estado</label>
                    <select
                      value={etapa === 'Entrega Final' ? 'Finalizado' : estado}
                      onChange={(e) => setEstado(e.target.value)}
                      disabled={etapa === 'Entrega Final'}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white disabled:opacity-70"
                    >
                      <option value="En Curso">En Curso</option>
                      <option value="Pausado">Pausado</option>
                      <option value="Finalizado">Finalizado</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Inicio Planificado
                    </label>
                    <input
                      type="date"
                      value={fechaInicio}
                      onChange={(e) => setFechaInicio(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-2.5 py-2 text-xs text-white [color-scheme:dark]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Fin Planificado
                    </label>
                    <input
                      type="date"
                      value={fechaFinPlan}
                      onChange={(e) => setFechaFinPlan(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-2.5 py-2 text-xs text-white [color-scheme:dark]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Inicio Real
                    </label>
                    <input
                      type="date"
                      value={fechaInicioReal}
                      onChange={(e) => setFechaInicioReal(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-2.5 py-2 text-xs text-white [color-scheme:dark]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Fin Real
                    </label>
                    <input
                      type="date"
                      value={fechaFinReal}
                      onChange={(e) => setFechaFinReal(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-2.5 py-2 text-xs text-white [color-scheme:dark]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Ubicación / Google Maps
                    </label>
                    <input
                      type="text"
                      value={ubicacion}
                      onChange={(e) => setUbicacion(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Carpeta Google Drive
                    </label>
                    <input
                      type="text"
                      value={driveUrl}
                      onChange={(e) => setDriveUrl(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">
                    Notas del Proyecto
                  </label>
                  <textarea
                    rows={2}
                    value={notas}
                    onChange={(e) => setNotas(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white resize-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-gray-800">
                  <button
                    type="button"
                    onClick={() => setModalAbierto(false)}
                    className="px-4 py-2 rounded-lg text-xs text-gray-300 hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardando}
                    className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-5 py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {guardando ? 'Guardando...' : 'Guardar Proyecto'}
                  </button>
                </div>
              </form>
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