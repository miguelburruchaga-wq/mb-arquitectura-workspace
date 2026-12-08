"use client";

import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { extraerDatosFacturaPdf, extraerItemsPresupuestoPdf } from '@/lib/leerFacturaPdf';
import {
  PackageCheck,
  Plus,
  Trash2,
  Truck,
  FileCheck2,
  X,
  MessageSquarePlus,
  Store,
  Clock,
  CheckCircle2,
  ExternalLink,
  AlertCircle,
  ClipboardCopy,
  Send,
  ShieldCheck,
  Search,
  MessageCircle,
  Camera,
  Loader2,
  Sparkles,
  Eye,
} from 'lucide-react';

export interface ItemAcopio {
  id: string;
  descripcion: string;
  unidad: string;
  cantidad_comprada: number;
  cantidad_retirada: number;
  precio_unitario: number;
}

export interface RemitoAcopio {
  id: string;
  fecha: string;
  nro_remito: string;
  recibe_en_obra: string;
  estado_entrega?: EstadoAcopio;
  link_remito: string;
  foto_remito_url?: string;
  detalle_retiro: { item_id: string; descripcion: string; unidad: string; cantidad: number }[];
  observaciones?: string;
}

export interface RespuestaComercioStock {
  id: string;
  comercio: string;
  disponibilidad: 'En stock inmediato' | 'Por pedido (24-48 hs)' | 'Equivalente disponible' | 'Sin stock';
  precio_unitario: number;
  moneda: 'ARS' | 'USD';
  plazo_entrega: string;
  comentario?: string;
  fecha: string;
  adjudicada?: boolean;
}

export type EstadoAcopio =
  | 'Depósito Proveedor'
  | 'Depósito propio'
  | 'Entrega Parcial'
  | 'Entrega Total';

const ESTADOS_ACOPIO: EstadoAcopio[] = [
  'Depósito Proveedor',
  'Depósito propio',
  'Entrega Parcial',
  'Entrega Total',
];

const RUBROS_CONSULTA = [
  'Corralón / Obra Gruesa',
  'Electricidad e Iluminación',
  'Sanitarios y Gas',
  'Construcción en Seco (Durlock)',
  'Pinturería y Revestimientos',
  'Aberturas y Herrería',
  'Otros Materiales',
];

function numArg(n: number): string {
  return Number(n || 0).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function limpiarTelefonoWhatsApp(telRaw?: string | null): string {
  const digitos = String(telRaw || '').replace(/\D/g, '');
  if (!digitos) return '';
  if (digitos.startsWith('54')) return digitos;
  if (digitos.startsWith('0')) return `549${digitos.slice(1)}`;
  if (digitos.length === 10) return `549${digitos}`;
  return `54${digitos}`;
}

function normalizarEstadoAcopio(est?: string | null): EstadoAcopio {
  const s = String(est || '').trim();
  if (s === 'Depósito propio') return 'Depósito propio';
  if (s === 'Entrega Parcial') return 'Entrega Parcial';
  if (s === 'Entrega Total' || s === 'Completado') return 'Entrega Total';
  return 'Depósito Proveedor';
}

function estiloBadgeEstadoAcopio(est: EstadoAcopio): string {
  switch (est) {
    case 'Entrega Total':
      return 'bg-emerald-950/80 border-emerald-600/60 text-emerald-300';
    case 'Entrega Parcial':
      return 'bg-amber-950/80 border-amber-500/60 text-[#EAB308]';
    case 'Depósito propio':
      return 'bg-sky-950/80 border-sky-600/60 text-sky-300';
    default:
      return 'bg-[#D4EE36]/15 border-[#D4EE36]/50 text-[#D4EE36]';
  }
}

// Comprime la foto del remito al mínimo peso posible (~25-45 KB) manteniendo legibilidad
function comprimirFotoRemitoUltraliviana(file: File): Promise<string> {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) {
      resolve('');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => resolve('');
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result || ''));
      img.onload = () => {
        const MAX_ANCHO = 640;
        const escala = img.width > MAX_ANCHO ? MAX_ANCHO / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * escala));
        canvas.height = Math.max(1, Math.round(img.height * escala));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.38));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// SUBMÓDULO 1: CONTROL DE ACOPIOS Y REMITOS EN OBRA
// ============================================================================
export function SeccionControlAcopios({
  acopiosIniciales = [],
  comprasAcopio = [],
  ordenesCompra = [],
  proyectos = [],
  proveedores = [],
  onNotificar,
}: {
  acopiosIniciales: any[];
  comprasAcopio?: any[];
  ordenesCompra: any[];
  proyectos: any[];
  proveedores: any[];
  onNotificar: (msg: string) => void;
}) {
  const [acopios, setAcopios] = useState<any[]>(acopiosIniciales);
  const [montado, setMontado] = useState(false);

  // Filtros en Control de Acopios
  const [busquedaAcopio, setBusquedaAcopio] = useState('');
  const [filtroProveedorAcopio, setFiltroProveedorAcopio] = useState('Todos');
  const [filtroProyectoAcopio, setFiltroProyectoAcopio] = useState('Todos');
  const [filtroEstadoAcopio, setFiltroEstadoAcopio] = useState('Todos');

  // Modal Nuevo Acopio
  const [modalNuevo, setModalNuevo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [ocOrigenId, setOcOrigenId] = useState('');
  const [proyectoCodigo, setProyectoCodigo] = useState('');
  const [proveedor, setProveedor] = useState('');
  const [nroOcRef, setNroOcRef] = useState('');
  const [fechaCompra, setFechaCompra] = useState(new Date().toISOString().split('T')[0]);
  const [estadoNuevoAcopio, setEstadoNuevoAcopio] = useState<EstadoAcopio>('Depósito Proveedor');
  const [moneda, setMoneda] = useState<'ARS' | 'USD'>('ARS');
  const [notasAcopio, setNotasAcopio] = useState('');
  const [itemsNuevo, setItemsNuevo] = useState<ItemAcopio[]>([
    {
      id: 'it-1',
      descripcion: '',
      unidad: 'BOLSAS',
      cantidad_comprada: 100,
      cantidad_retirada: 0,
      precio_unitario: 0,
    },
  ]);

  // Modal Confirmar Eliminación de Acopio (diseño nativo de la app)
  const [acopioAEliminar, setAcopioAEliminar] = useState<any | null>(null);
  const [eliminandoAcopio, setEliminandoAcopio] = useState(false);

  // Modal Registrar Retiro / Remito
  const [acopioRetiro, setAcopioRetiro] = useState<any | null>(null);
  const [fechaRemito, setFechaRemito] = useState(new Date().toISOString().split('T')[0]);
  const [nroRemito, setNroRemito] = useState('');
  const [recibeEnObra, setRecibeEnObra] = useState('');
  const [estadoEntregaModal, setEstadoEntregaModal] = useState<EstadoAcopio>('Entrega Parcial');
  const [linkRemito, setLinkRemito] = useState('');
  const [fotoRemitoDataUrl, setFotoRemitoDataUrl] = useState('');
  const [procesandoFotoRemito, setProcesandoFotoRemito] = useState(false);
  const [infoOcrRemito, setInfoOcrRemito] = useState<string | null>(null);
  const [obsRemito, setObsRemito] = useState('');
  const [cantidadesARetirar, setCantidadesARetirar] = useState<Record<string, number>>({});

  // Visor rápido de foto de remito
  const [fotoAmpliadaUrl, setFotoAmpliadaUrl] = useState<string | null>(null);

  useEffect(() => {
    setMontado(true);
    setAcopios(acopiosIniciales);
  }, [acopiosIniciales]);

  const todosLosAcopios = useMemo(() => {
    const lista = [...acopios];

    for (const comp of comprasAcopio) {
      const nroComp = String(comp.nro_orden || '').trim();
      const provComp = String(comp.proveedor || '').trim().toLowerCase();
      const yaExiste = lista.some((a) => {
        const provA = String(a.proveedor || '').trim().toLowerCase();
        const nroA = String(a.nro_orden_compra || '').trim();
        if (nroComp && nroA && nroComp === nroA && provA === provComp) return true;
        if (String(a.compra_origen_id || '') === String(comp.id)) return true;
        return false;
      });

      if (!yaExiste) {
        const detItems = comp.detalle_oc?.items;
        const itemsGenerados: ItemAcopio[] =
          Array.isArray(detItems) && detItems.length > 0
            ? detItems.map((it: any, idx: number) => ({
                id: `comp-${comp.id}-it-${idx}`,
                descripcion: it.descripcion || comp.concepto || 'Material acopiado',
                unidad: it.unidad || 'C/U',
                cantidad_comprada: Number(it.cantidad || 1),
                cantidad_retirada: 0,
                precio_unitario: Number(it.precioUnitario || 0),
              }))
            : [
                {
                  id: `comp-${comp.id}-it-0`,
                  descripcion: comp.concepto || 'Materiales acopiados',
                  unidad: 'GLOBAL',
                  cantidad_comprada: 1,
                  cantidad_retirada: 0,
                  precio_unitario: Number(comp.importe || 0),
                },
              ];

        lista.push({
          id: `virtual-compra-${comp.id}`,
          esVirtualDeCompra: true,
          compra_origen: comp,
          proyecto_codigo: comp.proyecto_codigo || null,
          proyecto_nombre: comp.proyecto_nombre || null,
          proveedor: comp.proveedor || 'Proveedor general',
          nro_orden_compra: comp.nro_orden || null,
          fecha_compra: comp.fecha || '',
          moneda: comp.moneda || 'ARS',
          monto_total: Number(comp.importe || 0),
          estado: 'Depósito Proveedor',
          items: itemsGenerados,
          remitos: [],
          notas: comp.notas || null,
        });
      }
    }

    return lista;
  }, [acopios, comprasAcopio]);

  const proveedoresUnicosAcopio = useMemo(() => {
    const setProv = new Set<string>();
    todosLosAcopios.forEach((a) => {
      if (a.proveedor) setProv.add(String(a.proveedor).trim());
    });
    return Array.from(setProv).sort((a, b) => a.localeCompare(b));
  }, [todosLosAcopios]);

  const acopiosFiltrados = useMemo(() => {
    return todosLosAcopios.filter((a) => {
      const estNorm = normalizarEstadoAcopio(a.estado);
      if (
        filtroProveedorAcopio !== 'Todos' &&
        String(a.proveedor || '').trim() !== filtroProveedorAcopio
      ) {
        return false;
      }
      if (
        filtroProyectoAcopio !== 'Todos' &&
        String(a.proyecto_codigo || '') !== filtroProyectoAcopio
      ) {
        return false;
      }
      if (filtroEstadoAcopio !== 'Todos' && estNorm !== filtroEstadoAcopio) {
        return false;
      }
      const q = busquedaAcopio.trim().toLowerCase();
      if (q) {
        const itemsTxt = (a.items || []).map((i: any) => i.descripcion || '').join(' ');
        const fullTxt = `${a.proveedor || ''} ${a.nro_orden_compra || ''} ${
          a.proyecto_codigo || ''
        } ${a.proyecto_nombre || ''} ${itemsTxt} ${a.notas || ''}`.toLowerCase();
        if (!fullTxt.includes(q)) return false;
      }
      return true;
    });
  }, [
    todosLosAcopios,
    filtroProveedorAcopio,
    filtroProyectoAcopio,
    filtroEstadoAcopio,
    busquedaAcopio,
  ]);

  // Mensaje limpio de WhatsApp sin el detalle de materiales pendientes
  const solicitarAcopioPorWhatsapp = (ac: any) => {
    const provObj = proveedores.find(
      (p) =>
        String(p.nombre || '')
          .trim()
          .toLowerCase() ===
        String(ac.proveedor || '')
          .trim()
          .toLowerCase()
    );

    const telefonoLimpio = limpiarTelefonoWhatsApp(
      provObj?.telefono || provObj?.contacto || ''
    );

    const nroFacturaTexto = ac.nro_orden_compra
      ? `Factura/Comp. N° *${ac.nro_orden_compra}*`
      : `acopio del ${ac.fecha_compra || 'estudio'}`;

    const obraTexto = ac.proyecto_codigo
      ? ` para la obra *${ac.proyecto_codigo}${ac.proyecto_nombre ? ` (${ac.proyecto_nombre})` : ''}*`
      : '';

    const mensaje = `Hola *${ac.proveedor}*, te escribimos de *ObraClick*. Necesitamos coordinar la entrega del acopio correspondiente a la ${nroFacturaTexto}${obraTexto}. Por favor confirmarnos disponibilidad y horario de envío. ¡Muchas gracias!`;

    const urlWa = telefonoLimpio
      ? `https://wa.me/${telefonoLimpio}?text=${encodeURIComponent(mensaje)}`
      : `https://wa.me/?text=${encodeURIComponent(mensaje)}`;

    window.open(urlWa, '_blank', 'noopener,noreferrer');
    onNotificar(
      telefonoLimpio
        ? `Abriendo WhatsApp con ${ac.proveedor}...`
        : `WhatsApp listo (elegí el contacto de ${ac.proveedor})`
    );
  };

  const cambiarEstadoAcopioDirecto = async (ac: any, nuevoEstado: EstadoAcopio) => {
    if (ac.esVirtualDeCompra) {
      const { data, error } = await supabase
        .from('acopios_obras')
        .insert([
          {
            proyecto_codigo: ac.proyecto_codigo,
            proyecto_nombre: ac.proyecto_nombre,
            proveedor: ac.proveedor,
            nro_orden_compra: ac.nro_orden_compra,
            fecha_compra: ac.fecha_compra,
            moneda: ac.moneda,
            monto_total: ac.monto_total,
            estado: nuevoEstado,
            items: ac.items,
            remitos: [],
            notas: ac.notas,
          },
        ])
        .select()
        .single();

      if (!error && data) {
        setAcopios((prev) => [data, ...prev]);
        onNotificar(`Estado actualizado a ${nuevoEstado}`);
      }
      return;
    }

    setAcopios((prev) =>
      prev.map((item) => (item.id === ac.id ? { ...item, estado: nuevoEstado } : item))
    );
    await supabase.from('acopios_obras').update({ estado: nuevoEstado }).eq('id', ac.id);
    onNotificar(`Estado actualizado a ${nuevoEstado}`);
  };

  const importarDesdeOc = (ocId: string) => {
    setOcOrigenId(ocId);
    const oc = ordenesCompra.find((o) => String(o.id) === String(ocId));
    if (!oc) return;
    setProyectoCodigo(oc.proyecto_codigo || '');
    setProveedor(oc.proveedor || '');
    setNroOcRef(oc.nro_orden || '');
    setMoneda(String(oc.moneda || 'ARS').toUpperCase() === 'USD' ? 'USD' : 'ARS');
    const detItems = oc.detalle_oc?.items;
    if (Array.isArray(detItems) && detItems.length > 0) {
      setItemsNuevo(
        detItems.map((it: any, idx: number) => ({
          id: `oc-it-${idx}-${Date.now()}`,
          descripcion: it.descripcion || '',
          unidad: it.unidad || 'C/U',
          cantidad_comprada: Number(it.cantidad || 0),
          cantidad_retirada: 0,
          precio_unitario: Number(it.precioUnitario || 0),
        }))
      );
    }
  };

  const guardarNuevoAcopio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    const validos = itemsNuevo.filter((i) => i.descripcion.trim() && i.cantidad_comprada > 0);
    if (!proveedor.trim() || validos.length === 0) {
      onNotificar('Completá el proveedor y al menos un material acopiado con cantidad mayor a 0.');
      return;
    }

    setGuardando(true);
    try {
      const proy = proyectos.find((p) => p.codigo === proyectoCodigo);
      const montoTotal = validos.reduce(
        (acc, it) => acc + Number(it.cantidad_comprada) * Number(it.precio_unitario || 0),
        0
      );

      const payload = {
        proyecto_codigo: proy?.codigo || proyectoCodigo || null,
        proyecto_nombre: proy?.nombre || null,
        proveedor: proveedor.trim(),
        nro_orden_compra: nroOcRef.trim() || null,
        fecha_compra: fechaCompra,
        moneda,
        monto_total: Math.round(montoTotal * 100) / 100,
        estado: estadoNuevoAcopio,
        items: validos,
        remitos: [],
        notas: notasAcopio.trim() || null,
      };

      const { data, error } = await supabase
        .from('acopios_obras')
        .insert([payload])
        .select()
        .single();

      if (error) {
        onNotificar('Error al guardar acopio: ' + error.message);
        return;
      }

      if (data) setAcopios((prev) => [data, ...prev]);
      setModalNuevo(false);
      onNotificar('Acopio registrado correctamente');
    } finally {
      setGuardando(false);
    }
  };

  const abrirModalRetiro = async (ac: any) => {
    let targetAc = ac;
    if (ac.esVirtualDeCompra) {
      const { data, error } = await supabase
        .from('acopios_obras')
        .insert([
          {
            proyecto_codigo: ac.proyecto_codigo,
            proyecto_nombre: ac.proyecto_nombre,
            proveedor: ac.proveedor,
            nro_orden_compra: ac.nro_orden_compra,
            fecha_compra: ac.fecha_compra,
            moneda: ac.moneda,
            monto_total: ac.monto_total,
            estado: normalizarEstadoAcopio(ac.estado),
            items: ac.items,
            remitos: [],
            notas: ac.notas,
          },
        ])
        .select()
        .single();

      if (!error && data) {
        setAcopios((prev) => [data, ...prev]);
        targetAc = data;
      }
    }

    setAcopioRetiro(targetAc);
    setFechaRemito(new Date().toISOString().split('T')[0]);
    setNroRemito('');
    setRecibeEnObra('');
    setEstadoEntregaModal('Entrega Parcial');
    setLinkRemito('');
    setFotoRemitoDataUrl('');
    setInfoOcrRemito(null);
    setObsRemito('');

    const inicial: Record<string, number> = {};
    (targetAc.items || []).forEach((it: ItemAcopio) => {
      inicial[it.id] = 0;
    });
    setCantidadesARetirar(inicial);
  };

  // Carga foto de remito en calidad mínima + lectura automática OCR de N° remito, fecha y cantidades
  const procesarFotoRemitoAuto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !acopioRetiro) return;
    setProcesandoFotoRemito(true);
    setInfoOcrRemito(null);

    try {
      if (file.type.startsWith('image/')) {
        const comprimida = await comprimirFotoRemitoUltraliviana(file);
        if (comprimida) setFotoRemitoDataUrl(comprimida);
      }

      const [datosCabecera, datosItems] = await Promise.all([
        extraerDatosFacturaPdf(file),
        extraerItemsPresupuestoPdf(file),
      ]);

      const detectados: string[] = [];

      if (datosCabecera.nroFactura) {
        setNroRemito(datosCabecera.nroFactura);
        detectados.push(`Remito N° ${datosCabecera.nroFactura}`);
      }

      if (datosCabecera.fechaDetectada) {
        setFechaRemito(datosCabecera.fechaDetectada);
        detectados.push(
          `Fecha ${datosCabecera.fechaDetectada.split('-').reverse().join('/')}`
        );
      }

      if (Array.isArray(datosItems.items) && datosItems.items.length > 0) {
        const nuevasCants = { ...cantidadesARetirar };
        let coincidencias = 0;

        for (const itAcopio of acopioRetiro.items || []) {
          const saldo = Math.max(
            0,
            Number(itAcopio.cantidad_comprada) - Number(itAcopio.cantidad_retirada)
          );
          if (saldo <= 0) continue;

          const palabrasClave = String(itAcopio.descripcion || '')
            .toLowerCase()
            .split(/[\s,.-]+/)
            .filter((w) => w.length >= 4);

          const match = datosItems.items.find((det) => {
            const descDet = String(det.descripcion || '').toLowerCase();
            return palabrasClave.some((pal) => descDet.includes(pal));
          });

          if (match && Number(match.cantidad) > 0) {
            nuevasCants[itAcopio.id] = Math.min(saldo, Number(match.cantidad));
            coincidencias++;
          }
        }

        if (coincidencias > 0) {
          setCantidadesARetirar(nuevasCants);
          detectados.push(`${coincidencias} cantidades autocompletadas`);
        }
      }

      setInfoOcrRemito(
        detectados.length > 0
          ? `Foto optimizada (~35 KB) y lectura automática: ${detectados.join(' · ')}`
          : 'Foto del remito optimizada en calidad liviana (~35 KB). Completá los datos que falten.'
      );
    } finally {
      e.target.value = '';
      setProcesandoFotoRemito(false);
    }
  };

  const registrarRetiroRemito = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acopioRetiro || guardando) return;

    const detalleRetiro: RemitoAcopio['detalle_retiro'] = [];
    const itemsActualizados: ItemAcopio[] = (acopioRetiro.items || []).map((it: ItemAcopio) => {
      const disponible = Math.max(0, Number(it.cantidad_comprada) - Number(it.cantidad_retirada));
      const cantInput =
        estadoEntregaModal === 'Entrega Total' && Number(cantidadesARetirar[it.id] || 0) === 0
          ? disponible
          : Math.max(0, Number(cantidadesARetirar[it.id] || 0));

      const realRetirado = Math.min(cantInput, disponible);

      if (realRetirado > 0) {
        detalleRetiro.push({
          item_id: it.id,
          descripcion: it.descripcion,
          unidad: it.unidad,
          cantidad: realRetirado,
        });
      }

      return {
        ...it,
        cantidad_retirada: Math.round((Number(it.cantidad_retirada) + realRetirado) * 100) / 100,
      };
    });

    if (
      detalleRetiro.length === 0 &&
      estadoEntregaModal !== 'Depósito Proveedor' &&
      estadoEntregaModal !== 'Depósito propio'
    ) {
      onNotificar('Ingresá al menos una cantidad recibida en este remito.');
      return;
    }

    setGuardando(true);
    try {
      const nuevoRemito: RemitoAcopio = {
        id: `rem-${Date.now()}`,
        fecha: fechaRemito,
        nro_remito: nroRemito.trim() || 'S/N',
        recibe_en_obra: recibeEnObra.trim() || 'Encargado de obra',
        estado_entrega: estadoEntregaModal,
        link_remito: linkRemito.trim(),
        foto_remito_url: fotoRemitoDataUrl || undefined,
        detalle_retiro: detalleRetiro,
        observaciones: obsRemito.trim() || undefined,
      };

      const remitosActualizados = [nuevoRemito, ...(acopioRetiro.remitos || [])];
      const todoRetirado = itemsActualizados.every(
        (it) => Number(it.cantidad_retirada) >= Number(it.cantidad_comprada)
      );

      const estadoFinal: EstadoAcopio = todoRetirado ? 'Entrega Total' : estadoEntregaModal;
      const notasActualizadas = obsRemito.trim()
        ? `[${estadoFinal} · ${fechaRemito}] ${obsRemito.trim()}`
        : acopioRetiro.notas;

      const { error } = await supabase
        .from('acopios_obras')
        .update({
          items: itemsActualizados,
          remitos: remitosActualizados,
          estado: estadoFinal,
          notas: notasActualizadas,
        })
        .eq('id', acopioRetiro.id);

      if (error) {
        onNotificar('Error al registrar remito: ' + error.message);
        return;
      }

      setAcopios((prev) =>
        prev.map((a) =>
          a.id === acopioRetiro.id
            ? {
                ...a,
                items: itemsActualizados,
                remitos: remitosActualizados,
                estado: estadoFinal,
                notas: notasActualizadas,
              }
            : a
        )
      );
      setAcopioRetiro(null);
      onNotificar(`Remito ${nuevoRemito.nro_remito} registrado (${estadoFinal})`);
    } finally {
      setGuardando(false);
    }
  };

  // Eliminación confirmada desde el modal con estética ObraClick
  const confirmarEliminarAcopio = async () => {
    if (!acopioAEliminar || eliminandoAcopio) return;
    setEliminandoAcopio(true);
    try {
      if (!acopioAEliminar.esVirtualDeCompra) {
        await supabase.from('acopios_obras').delete().eq('id', acopioAEliminar.id);
        setAcopios((prev) => prev.filter((a) => a.id !== acopioAEliminar.id));
      }
      setAcopioAEliminar(null);
      onNotificar('Registro de acopio eliminado');
    } finally {
      setEliminandoAcopio(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* CABECERA DEL MÓDULO */}
      <div className="bg-[#242424] border border-white/10 rounded-2xl p-5 flex flex-wrap justify-between items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <PackageCheck className="w-5 h-5 text-[#D4EE36]" />
            <h2 className="text-base font-extrabold text-white">
              Control de Acopio Digital y Remitos en Obra ({acopiosFiltrados.length})
            </h2>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Controlá el estado de cada acopio, solicitá entregas por WhatsApp al proveedor en 1 clic y registrá remitos con foto ultraliviana.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setOcOrigenId('');
            setProyectoCodigo(proyectos[0]?.codigo || '');
            setProveedor('');
            setNroOcRef('');
            setEstadoNuevoAcopio('Depósito Proveedor');
            setNotasAcopio('');
            setItemsNuevo([
              {
                id: `it-${Date.now()}`,
                descripcion: '',
                unidad: 'BOLSAS',
                cantidad_comprada: 100,
                cantidad_retirada: 0,
                precio_unitario: 0,
              },
            ]);
            setModalNuevo(true);
          }}
          className="bg-[#D4EE36] hover:bg-[#c3de28] text-black px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" /> Nuevo Acopio Manual
        </button>
      </div>

      {/* BARRA DE FILTROS POR PROVEEDOR, PROYECTO Y ESTADO */}
      <div className="bg-[#242424] border border-white/10 rounded-2xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busquedaAcopio}
            onChange={(e) => setBusquedaAcopio(e.target.value)}
            placeholder="Buscar material acopiado, N° factura o proveedor..."
            className="w-full bg-[#181818] border border-white/10 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-gray-400"
          />
        </div>

        <select
          value={filtroProveedorAcopio}
          onChange={(e) => setFiltroProveedorAcopio(e.target.value)}
          className="bg-[#181818] border border-white/10 rounded-xl px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <option value="Todos">Proveedor: Todos</option>
          {proveedoresUnicosAcopio.map((prov) => (
            <option key={prov} value={prov}>
              {prov}
            </option>
          ))}
        </select>

        <select
          value={filtroProyectoAcopio}
          onChange={(e) => setFiltroProyectoAcopio(e.target.value)}
          className="bg-[#181818] border border-white/10 rounded-xl px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <option value="Todos">Proyecto / Obra: Todos</option>
          {proyectos.map((p) => (
            <option key={p.codigo} value={p.codigo}>
              {p.codigo} · {p.nombre}
            </option>
          ))}
        </select>

        <select
          value={filtroEstadoAcopio}
          onChange={(e) => setFiltroEstadoAcopio(e.target.value)}
          className="bg-[#181818] border border-white/10 rounded-xl px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <option value="Todos">Estado: Todos</option>
          {ESTADOS_ACOPIO.map((est) => (
            <option key={est} value={est}>
              {est}
            </option>
          ))}
        </select>
      </div>

      {/* LISTADO DE ACOPIOS ACTIVOS */}
      {acopiosFiltrados.length === 0 ? (
        <div className="bg-[#242424] border border-white/10 rounded-2xl p-10 text-center space-y-2">
          <PackageCheck className="w-8 h-8 text-gray-500 mx-auto" />
          <div className="text-sm font-bold text-white">No hay acopios para mostrar con este filtro</div>
          <p className="text-xs text-gray-400 max-w-md mx-auto">
            Marcá cualquier compra con estado &ldquo;Acopio&rdquo; en el Listado de Compras o cargá un acopio manual para verlo aquí.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {acopiosFiltrados.map((ac) => {
            const items: ItemAcopio[] = Array.isArray(ac.items) ? ac.items : [];
            const remitos: RemitoAcopio[] = Array.isArray(ac.remitos) ? ac.remitos : [];
            const estadoActual = normalizarEstadoAcopio(ac.estado);
            const totalComprado = items.reduce((s, i) => s + Number(i.cantidad_comprada || 0), 0);
            const totalRetirado = items.reduce((s, i) => s + Number(i.cantidad_retirada || 0), 0);
            const pctGlobal =
              totalComprado > 0 ? Math.min(100, Math.round((totalRetirado / totalComprado) * 100)) : 0;

            return (
              <div
                key={ac.id}
                className="bg-[#242424] border border-white/10 rounded-2xl p-5 space-y-4 shadow-xl"
              >
                <div className="flex flex-wrap justify-between items-start gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold text-white">{ac.proveedor}</span>
                      {ac.proyecto_codigo && (
                        <span className="px-2 py-0.5 rounded bg-[#EAB308]/15 border border-[#EAB308]/40 text-[#EAB308] text-[10px] font-extrabold">
                          {ac.proyecto_codigo} · {ac.proyecto_nombre || ''}
                        </span>
                      )}
                      {ac.nro_orden_compra && (
                        <span className="px-2 py-0.5 rounded bg-white/10 text-gray-200 text-[10px] font-bold">
                          Factura / Comp. {ac.nro_orden_compra}
                        </span>
                      )}

                      {/* DESPLEGABLE DIRECTO DE ESTADO DEL ACOPIO */}
                      <select
                        value={estadoActual}
                        onChange={(e) =>
                          cambiarEstadoAcopioDirecto(ac, e.target.value as EstadoAcopio)
                        }
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border cursor-pointer outline-none ${estiloBadgeEstadoAcopio(
                          estadoActual
                        )}`}
                      >
                        {ESTADOS_ACOPIO.map((est) => (
                          <option key={est} value={est} className="bg-[#181818] text-white">
                            {est}
                          </option>
                        ))}
                      </select>

                      <span className="text-[11px] text-gray-400 font-semibold">
                        ({pctGlobal}% entregado)
                      </span>
                    </div>

                    <p className="text-xs text-gray-400 mt-1">
                      Fecha acopio: {ac.fecha_compra || '—'} · Valor acopiado:{' '}
                      <strong className="text-white">
                        {ac.moneda || 'ARS'} ${numArg(ac.monto_total)}
                      </strong>
                    </p>

                    {ac.notas && (
                      <div className="mt-1.5 inline-block px-2.5 py-1 rounded-lg bg-amber-950/50 border border-amber-700/40 text-[11px] text-amber-200">
                        <strong>Nota / Faltantes:</strong> {ac.notas}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* BOTÓN DIRECTO SOLICITAR ACOPIO POR WHATSAPP */}
                    <button
                      type="button"
                      onClick={() => solicitarAcopioPorWhatsapp(ac)}
                      className="bg-emerald-500 hover:bg-emerald-400 text-black px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
                      title="Enviar WhatsApp predeterminado al proveedor solicitando este acopio"
                    >
                      <MessageCircle className="w-3.5 h-3.5 stroke-[2.5]" /> Solicitar Acopio
                    </button>

                    {estadoActual !== 'Entrega Total' && (
                      <button
                        type="button"
                        onClick={() => abrirModalRetiro(ac)}
                        className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Truck className="w-3.5 h-3.5" /> Registrar Entrega / Remito
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setAcopioAEliminar(ac)}
                      className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                      title="Eliminar acopio"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* TABLA DE SALDOS POR MATERIAL */}
                <div className="overflow-x-auto border border-white/10 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#181818] border-b border-white/10 text-[10px] font-bold uppercase text-gray-400">
                        <th className="py-2.5 px-3">MATERIAL ACOPIADO</th>
                        <th className="py-2.5 px-3 text-right">COMPRADO</th>
                        <th className="py-2.5 px-3 text-right">ENTREGADO</th>
                        <th className="py-2.5 px-3 text-right">PENDIENTE / SALDO</th>
                        <th className="py-2.5 px-3 w-40">AVANCE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {items.map((it) => {
                        const saldo = Math.max(
                          0,
                          Number(it.cantidad_comprada) - Number(it.cantidad_retirada)
                        );
                        const pct =
                          it.cantidad_comprada > 0
                            ? Math.min(
                                100,
                                Math.round((it.cantidad_retirada / it.cantidad_comprada) * 100)
                              )
                            : 0;
                        return (
                          <tr key={it.id} className="hover:bg-white/5">
                            <td className="py-2.5 px-3 font-bold text-white">{it.descripcion}</td>
                            <td className="py-2.5 px-3 text-right text-gray-300">
                              {it.cantidad_comprada} {it.unidad}
                            </td>
                            <td className="py-2.5 px-3 text-right text-sky-300 font-semibold">
                              {it.cantidad_retirada} {it.unidad}
                            </td>
                            <td className="py-2.5 px-3 text-right font-extrabold text-[#D4EE36]">
                              {saldo} {it.unidad}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-2 bg-[#141414] rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-[#D4EE36]"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="text-[10px] font-bold text-gray-300 w-8 text-right">
                                  {pct}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* HISTORIAL DE REMITOS ENTREGADOS */}
                {remitos.length > 0 && (
                  <div className="bg-[#181818] border border-white/10 rounded-xl p-3 space-y-2">
                    <div className="text-[11px] font-extrabold text-gray-300 flex items-center gap-1.5">
                      <FileCheck2 className="w-3.5 h-3.5 text-emerald-400" />
                      Remitos recibidos ({remitos.length})
                    </div>
                    <div className="divide-y divide-white/10 text-xs">
                      {remitos.map((rem) => (
                        <div
                          key={rem.id}
                          className="py-2 flex flex-wrap justify-between items-center gap-2"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-extrabold text-white">
                                Remito N° {rem.nro_remito}
                              </span>
                              {rem.estado_entrega && (
                                <span
                                  className={`px-2 py-0.2 rounded-full text-[10px] font-bold border ${estiloBadgeEstadoAcopio(
                                    rem.estado_entrega
                                  )}`}
                                >
                                  {rem.estado_entrega}
                                </span>
                              )}
                              <span className="text-gray-400">
                                · {rem.fecha} · Recibió: {rem.recibe_en_obra}
                              </span>
                            </div>

                            {rem.detalle_retiro.length > 0 && (
                              <div className="text-[11px] text-[#D4EE36]">
                                Entregado:{' '}
                                {rem.detalle_retiro
                                  .map((d) => `${d.cantidad} ${d.unidad} de ${d.descripcion}`)
                                  .join(' · ')}
                              </div>
                            )}

                            {rem.observaciones && (
                              <div className="text-[11px] text-amber-300">
                                <strong>Faltantes / Comentario:</strong> {rem.observaciones}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {rem.foto_remito_url && (
                              <button
                                type="button"
                                onClick={() => setFotoAmpliadaUrl(rem.foto_remito_url!)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" /> Foto remito
                              </button>
                            )}
                            {rem.link_remito && (
                              <a
                                href={rem.link_remito}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/40 text-sky-300 text-[11px] font-bold inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" /> Enlace
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL CONFIRMAR ELIMINACIÓN DE ACOPIO (DISEÑO OBRACLICK) */}
      {acopioAEliminar &&
        montado &&
        createPortal(
          <div
            onClick={() => !eliminandoAcopio && setAcopioAEliminar(null)}
            className="fixed inset-0 bg-black/80 flex items-center justify-center z-[10050] p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#181818] border border-white/10 rounded-2xl w-full max-w-sm p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center flex-shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">
                    Eliminar registro de acopio
                  </h3>
                  <p className="text-xs text-gray-400 mt-1 leading-relaxed">
                    ¿Querés eliminar el acopio de{' '}
                    <strong className="text-white">{acopioAEliminar.proveedor}</strong>? Esta acción
                    quitará el seguimiento de saldos y remitos asociados.
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  disabled={eliminandoAcopio}
                  onClick={() => setAcopioAEliminar(null)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-gray-300 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={eliminandoAcopio}
                  onClick={confirmarEliminarAcopio}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                >
                  {eliminandoAcopio ? 'Eliminando...' : 'Eliminar Acopio'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL NUEVO ACOPIO */}
      {modalNuevo &&
        montado &&
        createPortal(
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4 backdrop-blur-sm">
            <div className="bg-[#161616] border border-gray-800 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
              <div className="px-6 py-4 border-b border-gray-800 flex justify-between items-center">
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Registrar Nuevo Acopio en Proveedor
                  </h3>
                  <p className="text-xs text-gray-400">
                    Podés importar los renglones desde una Orden de Compra ya emitida o cargarlos manualmente
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalNuevo(false)}
                  className="p-1.5 rounded-full bg-[#222] text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={guardarNuevoAcopio} className="p-6 overflow-y-auto space-y-4 text-xs">
                {ordenesCompra.length > 0 && (
                  <div className="bg-[#1E1E1E] border border-[#D4EE36]/30 rounded-xl p-3">
                    <label className="block text-[11px] font-bold text-[#D4EE36] mb-1">
                      Importar datos desde Orden de Compra (opcional):
                    </label>
                    <select
                      value={ocOrigenId}
                      onChange={(e) => importarDesdeOc(e.target.value)}
                      className="w-full bg-[#141414] border border-gray-700 rounded-lg px-3 py-2 text-xs text-white"
                    >
                      <option value="">-- Carga manual sin Orden de Compra --</option>
                      {ordenesCompra.map((oc) => (
                        <option key={oc.id} value={oc.id}>
                          {oc.nro_orden} · {oc.proveedor} ({oc.proyecto_codigo || 'General'})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-bold text-gray-300 mb-1">Proyecto / Obra *</label>
                    <select
                      value={proyectoCodigo}
                      onChange={(e) => setProyectoCodigo(e.target.value)}
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    >
                      <option value="">General del Estudio</option>
                      {proyectos.map((p) => (
                        <option key={p.codigo} value={p.codigo}>
                          {p.codigo} · {p.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-300 mb-1">
                      Corralón / Proveedor *
                    </label>
                    <input
                      type="text"
                      required
                      list="lista-prov-acopio"
                      value={proveedor}
                      onChange={(e) => setProveedor(e.target.value)}
                      placeholder="Nombre del comercio"
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    />
                    <datalist id="lista-prov-acopio">
                      {proveedores.map((pr) => (
                        <option key={pr.id} value={pr.nombre} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-300 mb-1">N° Factura Acopio</label>
                    <input
                      type="text"
                      value={nroOcRef}
                      onChange={(e) => setNroOcRef(e.target.value)}
                      placeholder="Ej. 0004-00005141"
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-300 mb-1">Estado Inicial</label>
                    <select
                      value={estadoNuevoAcopio}
                      onChange={(e) => setEstadoNuevoAcopio(e.target.value as EstadoAcopio)}
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white font-bold"
                    >
                      {ESTADOS_ACOPIO.map((est) => (
                        <option key={est} value={est}>
                          {est}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-extrabold text-white">Materiales Acopiados</span>
                    <button
                      type="button"
                      onClick={() =>
                        setItemsNuevo((prev) => [
                          ...prev,
                          {
                            id: `it-${Date.now()}`,
                            descripcion: '',
                            unidad: 'BOLSAS',
                            cantidad_comprada: 1,
                            cantidad_retirada: 0,
                            precio_unitario: 0,
                          },
                        ])
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#D4EE36] text-black font-extrabold cursor-pointer"
                    >
                      + Agregar material
                    </button>
                  </div>

                  {itemsNuevo.map((it, idx) => (
                    <div key={it.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Descripción (ej. Cemento Loma Negra 50kg)"
                        value={it.descripcion}
                        onChange={(e) =>
                          setItemsNuevo((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, descripcion: e.target.value } : x
                            )
                          )
                        }
                        className="col-span-6 bg-[#141414] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                      />
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Cant."
                        value={it.cantidad_comprada || ''}
                        onChange={(e) =>
                          setItemsNuevo((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? { ...x, cantidad_comprada: parseFloat(e.target.value) || 0 }
                                : x
                            )
                          )
                        }
                        className="col-span-2 bg-[#141414] border border-gray-700 rounded-lg px-2 py-1.5 text-white text-center font-bold"
                      />
                      <input
                        type="text"
                        placeholder="Unidad"
                        value={it.unidad}
                        onChange={(e) =>
                          setItemsNuevo((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, unidad: e.target.value } : x))
                          )
                        }
                        className="col-span-2 bg-[#141414] border border-gray-700 rounded-lg px-2 py-1.5 text-white text-center"
                      />
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="P. Unit."
                        value={it.precio_unitario || ''}
                        onChange={(e) =>
                          setItemsNuevo((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? { ...x, precio_unitario: parseFloat(e.target.value) || 0 }
                                : x
                            )
                          )
                        }
                        className="col-span-2 bg-[#141414] border border-gray-700 rounded-lg px-2 py-1.5 text-white text-right"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-gray-800">
                  <button
                    type="button"
                    onClick={() => setModalNuevo(false)}
                    className="px-4 py-2 text-gray-400 hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardando}
                    className="bg-[#EAB308] text-black px-5 py-2 rounded-xl font-extrabold cursor-pointer"
                  >
                    {guardando ? 'Guardando...' : 'Guardar Acopio'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL REGISTRAR ENTREGA / REMITO CON FOTO ULTRACOMPACTA + OCR + ESTADO + FALTANTES */}
      {acopioRetiro &&
        montado &&
        createPortal(
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4 backdrop-blur-sm">
            <div className="bg-[#161616] border border-gray-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
              <div className="px-6 py-4 border-b border-gray-800 flex justify-between items-center">
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Registrar Entrega / Remito · {acopioRetiro.proveedor}
                  </h3>
                  <p className="text-xs text-gray-400">
                    Sacá o cargá la foto del remito para autocompletar los datos (calidad ultraliviana) y registrá el estado
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAcopioRetiro(null)}
                  className="p-1.5 rounded-full bg-[#222] text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={registrarRetiroRemito} className="p-6 overflow-y-auto space-y-4 text-xs">
                <div className="bg-[#1E1E1E] border border-gray-800 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-white flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-[#D4EE36]" />
                      Foto del Remito (Lectura automática y compresión ultraliviana)
                    </span>
                    {fotoRemitoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setFotoAmpliadaUrl(fotoRemitoDataUrl)}
                        className="text-[11px] font-bold text-[#D4EE36] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Ver foto cargada
                      </button>
                    )}
                  </div>

                  <label className="border-2 border-dashed border-gray-700 hover:border-[#D4EE36] rounded-xl p-3.5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors bg-[#141414]">
                    {procesandoFotoRemito ? (
                      <Loader2 className="w-5 h-5 text-[#D4EE36] animate-spin mb-1" />
                    ) : (
                      <Camera className="w-5 h-5 text-[#D4EE36] mb-1" />
                    )}
                    <span className="text-xs font-extrabold text-[#D4EE36]">
                      {procesandoFotoRemito
                        ? 'Comprimiendo foto y leyendo datos del remito...'
                        : fotoRemitoDataUrl
                        ? 'Foto cargada ✓ (Hacé clic para reemplazar)'
                        : 'Cargar o sacar foto del remito'}
                    </span>
                    <span className="text-[10px] text-gray-400 mt-0.5">
                      Se guarda en calidad mínima (~35 KB) y autocompleta N° de remito, fecha y cantidades
                    </span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      capture="environment"
                      onChange={procesarFotoRemitoAuto}
                      className="hidden"
                    />
                  </label>

                  {infoOcrRemito && (
                    <div className="bg-emerald-950/60 border border-emerald-700/50 rounded-lg px-3 py-1.5 text-[11px] text-emerald-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>{infoOcrRemito}</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-bold text-gray-300 mb-1">N° de Remito *</label>
                    <input
                      type="text"
                      required
                      value={nroRemito}
                      onChange={(e) => setNroRemito(e.target.value)}
                      placeholder="Ej. 0004-00012458"
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-300 mb-1">Fecha Entrega</label>
                    <input
                      type="date"
                      value={fechaRemito}
                      onChange={(e) => setFechaRemito(e.target.value)}
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-2.5 py-2 text-white [color-scheme:dark]"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-300 mb-1">Estado *</label>
                    <select
                      value={estadoEntregaModal}
                      onChange={(e) => setEstadoEntregaModal(e.target.value as EstadoAcopio)}
                      className="w-full bg-[#141414] border border-[#EAB308]/60 rounded-xl px-2.5 py-2 text-[#EAB308] font-extrabold cursor-pointer"
                    >
                      {ESTADOS_ACOPIO.map((est) => (
                        <option key={est} value={est} className="bg-[#181818] text-white">
                          {est}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-300 mb-1">Recibe</label>
                    <input
                      type="text"
                      value={recibeEnObra}
                      onChange={(e) => setRecibeEnObra(e.target.value)}
                      placeholder="Capataz / Depósito"
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                </div>

                <div className="border border-gray-800 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#1E1E1E] text-[10px] uppercase text-gray-400">
                        <th className="py-2 px-3">Material</th>
                        <th className="py-2 px-3 text-right">Saldo Disponible</th>
                        <th className="py-2 px-3 w-32 text-right">Recibido Hoy</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                      {(acopioRetiro.items || []).map((it: ItemAcopio) => {
                        const saldo = Math.max(
                          0,
                          Number(it.cantidad_comprada) - Number(it.cantidad_retirada)
                        );
                        return (
                          <tr key={it.id}>
                            <td className="py-2 px-3 font-bold text-white">{it.descripcion}</td>
                            <td className="py-2 px-3 text-right text-[#D4EE36] font-extrabold">
                              {saldo} {it.unidad}
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                min="0"
                                max={saldo}
                                step="any"
                                disabled={saldo <= 0}
                                value={
                                  estadoEntregaModal === 'Entrega Total' &&
                                  !cantidadesARetirar[it.id]
                                    ? saldo
                                    : cantidadesARetirar[it.id] || ''
                                }
                                onChange={(e) =>
                                  setCantidadesARetirar((prev) => ({
                                    ...prev,
                                    [it.id]: parseFloat(e.target.value) || 0,
                                  }))
                                }
                                placeholder="0"
                                className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2 py-1 text-right font-extrabold text-white"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div>
                  <label className="block font-bold text-gray-200 mb-1">
                    Comentarios / Materiales faltantes en caso de entrega parcial:
                  </label>
                  <textarea
                    rows={2}
                    value={obsRemito}
                    onChange={(e) => setObsRemito(e.target.value)}
                    placeholder="Ej. Entregaron 15 placas de durlock; faltan entregar 10 placas y 4 bolsas de masilla."
                    className="w-full bg-[#141414] border border-gray-700 focus:border-[#EAB308] rounded-xl px-3 py-2 text-white resize-none outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-400 mb-1">
                    Link carpeta externa del remito (opcional):
                  </label>
                  <input
                    type="text"
                    value={linkRemito}
                    onChange={(e) => setLinkRemito(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="w-full bg-[#141414] border border-gray-800 rounded-xl px-3 py-1.5 text-white"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-gray-800">
                  <button
                    type="button"
                    onClick={() => setAcopioRetiro(null)}
                    className="px-4 py-2 text-gray-400 hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardando}
                    className="bg-[#D4EE36] text-black px-5 py-2 rounded-xl font-extrabold cursor-pointer"
                  >
                    {guardando ? 'Guardando...' : 'Confirmar Remito y Estado'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* VISOR RÁPIDO DE FOTO DE REMITO */}
      {fotoAmpliadaUrl &&
        montado &&
        createPortal(
          <div
            onClick={() => setFotoAmpliadaUrl(null)}
            className="fixed inset-0 bg-black/85 flex items-center justify-center z-[10050] p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#181818] border border-gray-700 rounded-2xl p-3 max-w-lg w-full space-y-2"
            >
              <div className="flex justify-between items-center px-1">
                <span className="text-xs font-extrabold text-white">Comprobante / Remito</span>
                <button
                  type="button"
                  onClick={() => setFotoAmpliadaUrl(null)}
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <img
                src={fotoAmpliadaUrl}
                alt="Remito"
                className="w-full max-h-[75vh] object-contain rounded-xl bg-black"
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

// ============================================================================
// SUBMÓDULO 2: CONSULTA RÁPIDA DE STOCK / MOSTRADOR (CHAT ESTRUCTURADO)
// ============================================================================
export function SeccionConsultaRapidaStock({
  consultasIniciales = [],
  proyectos = [],
  proveedores = [],
  onNotificar,
}: {
  consultasIniciales: any[];
  proyectos: any[];
  proveedores: any[];
  onNotificar: (msg: string) => void;
}) {
  const [consultas, setConsultas] = useState<any[]>(consultasIniciales);
  const [guardando, setGuardando] = useState(false);

  const [proyectoCodigo, setProyectoCodigo] = useState(proyectos[0]?.codigo || '');
  const [zonaEntrega, setZonaEntrega] = useState('Berazategui / Zona Sur');
  const [rubro, setRubro] = useState(RUBROS_CONSULTA[0]);
  const [materialConsulta, setMaterialConsulta] = useState('');
  const [cantidadEstimada, setCantidadEstimada] = useState('');
  const [urgencia, setUrgencia] = useState('Urgente (Hoy)');

  const [consultaRespondiendoId, setConsultaRespondiendoId] = useState<string | null>(null);
  const [comercioResp, setComercioResp] = useState('');
  const [dispResp, setDispResp] =
    useState<RespuestaComercioStock['disponibilidad']>('En stock inmediato');
  const [precioResp, setPrecioResp] = useState<number>(0);
  const [plazoResp, setPlazoResp] = useState('Entrega hoy en obra');
  const [comentarioResp, setComentarioResp] = useState('');

  useEffect(() => {
    setConsultas(consultasIniciales);
  }, [consultasIniciales]);

  const publicarConsulta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!materialConsulta.trim() || guardando) return;
    setGuardando(true);
    try {
      const proy = proyectos.find((p) => p.codigo === proyectoCodigo);
      const payload = {
        proyecto_codigo: proy?.codigo || proyectoCodigo || null,
        proyecto_nombre: proy?.nombre || null,
        zona_entrega: zonaEntrega.trim() || 'Zona Sur',
        rubro,
        consulta_material: materialConsulta.trim(),
        cantidad_estimada: cantidadEstimada.trim() || null,
        urgencia,
        estado: 'Abierta',
        respuestas: [],
      };

      const { data, error } = await supabase
        .from('consultas_stock')
        .insert([payload])
        .select()
        .single();

      if (error) {
        onNotificar('Error al publicar consulta: ' + error.message);
        return;
      }

      if (data) setConsultas((prev) => [data, ...prev]);
      setMaterialConsulta('');
      setCantidadEstimada('');
      onNotificar(`Consulta publicada para comercios del rubro ${rubro}`);
    } finally {
      setGuardando(false);
    }
  };

  const agregarRespuestaComercio = async (e: React.FormEvent, consulta: any) => {
    e.preventDefault();
    if (!comercioResp.trim() || guardando) return;
    setGuardando(true);
    try {
      const nuevaResp: RespuestaComercioStock = {
        id: `resp-${Date.now()}`,
        comercio: comercioResp.trim(),
        disponibilidad: dispResp,
        precio_unitario: Number(precioResp || 0),
        moneda: 'ARS',
        plazo_entrega: plazoResp.trim() || 'A confirmar',
        comentario: comentarioResp.trim() || undefined,
        fecha: new Date().toLocaleDateString('es-AR'),
      };

      const actuales: RespuestaComercioStock[] = Array.isArray(consulta.respuestas)
        ? consulta.respuestas
        : [];
      const actualizadas = [...actuales, nuevaResp];

      const { error } = await supabase
        .from('consultas_stock')
        .update({ respuestas: actualizadas })
        .eq('id', consulta.id);

      if (error) {
        onNotificar('Error al guardar respuesta: ' + error.message);
        return;
      }

      setConsultas((prev) =>
        prev.map((c) => (c.id === consulta.id ? { ...c, respuestas: actualizadas } : c))
      );
      setConsultaRespondiendoId(null);
      setComercioResp('');
      setPrecioResp(0);
      setComentarioResp('');
      onNotificar('Respuesta de stock registrada');
    } finally {
      setGuardando(false);
    }
  };

  const adjudicarRespuesta = async (consulta: any, respId: string) => {
    const actualizadas = (consulta.respuestas || []).map((r: RespuestaComercioStock) => ({
      ...r,
      adjudicada: r.id === respId,
    }));

    await supabase
      .from('consultas_stock')
      .update({ estado: 'Adjudicada', respuestas: actualizadas })
      .eq('id', consulta.id);

    setConsultas((prev) =>
      prev.map((c) =>
        c.id === consulta.id ? { ...c, estado: 'Adjudicada', respuestas: actualizadas } : c
      )
    );
    onNotificar('Comercio seleccionado y datos de contacto liberados');
  };

  const copiarMensajeDifusion = (c: any) => {
    const texto = `🏗️ *CONSULTA RÁPIDA DE STOCK (${c.rubro})*\n• *Material:* ${
      c.consulta_material
    }${c.cantidad_estimada ? `\n• *Cantidad:* ${c.cantidad_estimada}` : ''}\n• *Zona de entrega:* ${
      c.zona_entrega
    }\n• *Urgencia:* ${c.urgencia}\n\nRespondé disponibilidad, precio y entrega en el portal.`;
    navigator.clipboard.writeText(texto);
    onNotificar('Texto anónimo copiado para enviar a comercios');
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#242424] border border-white/10 rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-[#D4EE36]" />
              Consulta Rápida de Stock / Mostrador (1 a Muchos)
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Preguntá disponibilidad de un material puntual sin revelar los datos de la empresa hasta adjudicar la reserva.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/60 border border-emerald-700/40 text-emerald-300 text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" /> Identidad protegida hasta adjudicar
          </span>
        </div>

        <form onSubmit={publicarConsulta} className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
          <div className="md:col-span-3">
            <label className="block font-bold text-gray-300 mb-1">Rubro Destino</label>
            <select
              value={rubro}
              onChange={(e) => setRubro(e.target.value)}
              className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white font-semibold"
            >
              {RUBROS_CONSULTA.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5">
            <label className="block font-bold text-gray-300 mb-1">
              Material / Especificación buscada *
            </label>
            <input
              type="text"
              required
              value={materialConsulta}
              onChange={(e) => setMaterialConsulta(e.target.value)}
              placeholder="Ej. Porcelanato Cerro Negro 60x60 o equivalente, entrega hoy"
              className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-bold text-gray-300 mb-1">Cantidad</label>
            <input
              type="text"
              value={cantidadEstimada}
              onChange={(e) => setCantidadEstimada(e.target.value)}
              placeholder="Ej. 25 cajas"
              className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-bold text-gray-300 mb-1">Urgencia</label>
            <select
              value={urgencia}
              onChange={(e) => setUrgencia(e.target.value)}
              className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white"
            >
              <option value="Urgente (Hoy)">Urgente (Hoy)</option>
              <option value="48 hs">48 hs</option>
              <option value="Programada">Programada</option>
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block font-bold text-gray-300 mb-1">Obra interna vinculada</label>
            <select
              value={proyectoCodigo}
              onChange={(e) => setProyectoCodigo(e.target.value)}
              className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white"
            >
              <option value="">General del Estudio</option>
              {proyectos.map((p) => (
                <option key={p.codigo} value={p.codigo}>
                  {p.codigo} · {p.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5">
            <label className="block font-bold text-gray-300 mb-1">
              Zona visible para el comercio (sin razón social)
            </label>
            <input
              type="text"
              value={zonaEntrega}
              onChange={(e) => setZonaEntrega(e.target.value)}
              placeholder="Ej. Obra en Berazategui Centro"
              className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white"
            />
          </div>

          <div className="md:col-span-3 flex items-end">
            <button
              type="submit"
              disabled={guardando}
              className="w-full bg-[#D4EE36] hover:bg-[#c3de28] text-black py-2 px-4 rounded-xl font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" /> Publicar Consulta
            </button>
          </div>
        </form>
      </div>

      <div className="space-y-4">
        {consultas.map((c) => {
          const respuestas: RespuestaComercioStock[] = Array.isArray(c.respuestas)
            ? c.respuestas
            : [];

          return (
            <div
              key={c.id}
              className="bg-[#242424] border border-white/10 rounded-2xl p-5 space-y-4"
            >
              <div className="flex flex-wrap justify-between items-start gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded bg-[#EAB308]/15 border border-[#EAB308]/40 text-[#EAB308] text-[10px] font-extrabold">
                      {c.rubro}
                    </span>
                    <span className="text-xs text-gray-400">
                      Zona: <strong className="text-gray-200">{c.zona_entrega}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-950/60 border border-rose-700/40 text-rose-300 text-[10px] font-bold inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {c.urgencia}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        c.estado === 'Adjudicada'
                          ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/50'
                          : 'bg-sky-950/70 text-sky-300 border border-sky-700/50'
                      }`}
                    >
                      {c.estado}
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-white mt-2">
                    {c.consulta_material}
                    {c.cantidad_estimada ? ` · (${c.cantidad_estimada})` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copiarMensajeDifusion(c)}
                    className="px-3 py-1.5 rounded-xl bg-[#181818] hover:bg-white/10 border border-white/10 text-xs font-bold text-gray-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ClipboardCopy className="w-3.5 h-3.5 text-[#EAB308]" /> Copiar para comercios
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConsultaRespondiendoId((prev) => (prev === c.id ? null : c.id))
                    }
                    className="px-3 py-1.5 rounded-xl bg-[#EAB308] text-black text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Store className="w-3.5 h-3.5" /> Cargar Respuesta Comercio
                  </button>
                </div>
              </div>

              {consultaRespondiendoId === c.id && (
                <form
                  onSubmit={(e) => agregarRespuestaComercio(e, c)}
                  className="bg-[#181818] border border-[#EAB308]/40 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs"
                >
                  <div className="sm:col-span-3">
                    <label className="block font-bold text-gray-300 mb-1">Comercio *</label>
                    <input
                      type="text"
                      required
                      list={`prov-stock-${c.id}`}
                      value={comercioResp}
                      onChange={(e) => setComercioResp(e.target.value)}
                      placeholder="Nombre del corralón / casa"
                      className="w-full bg-[#121212] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                    />
                    <datalist id={`prov-stock-${c.id}`}>
                      {proveedores.map((pr) => (
                        <option key={pr.id} value={pr.nombre} />
                      ))}
                    </datalist>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block font-bold text-gray-300 mb-1">Disponibilidad</label>
                    <select
                      value={dispResp}
                      onChange={(e) => setDispResp(e.target.value as any)}
                      className="w-full bg-[#121212] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white font-bold"
                    >
                      <option value="En stock inmediato">En stock inmediato</option>
                      <option value="Por pedido (24-48 hs)">Por pedido (24-48 hs)</option>
                      <option value="Equivalente disponible">Equivalente disponible</option>
                      <option value="Sin stock">Sin stock</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-bold text-gray-300 mb-1">Precio Unit. ($)</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={precioResp || ''}
                      onChange={(e) => setPrecioResp(parseFloat(e.target.value) || 0)}
                      placeholder="0.00"
                      className="w-full bg-[#121212] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white text-right font-bold"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-bold text-gray-300 mb-1">Entrega</label>
                    <input
                      type="text"
                      value={plazoResp}
                      onChange={(e) => setPlazoResp(e.target.value)}
                      placeholder="Hoy / 24 hs"
                      className="w-full bg-[#121212] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                    />
                  </div>

                  <div className="sm:col-span-2 flex items-end">
                    <button
                      type="submit"
                      className="w-full bg-[#D4EE36] text-black py-1.5 px-3 rounded-lg font-extrabold cursor-pointer"
                    >
                      Guardar Oferta
                    </button>
                  </div>

                  <div className="sm:col-span-12">
                    <input
                      type="text"
                      value={comentarioResp}
                      onChange={(e) => setComentarioResp(e.target.value)}
                      placeholder="Aclaración técnica o marca equivalente ofrecida (opcional)"
                      className="w-full bg-[#121212] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                    />
                  </div>
                </form>
              )}

              {respuestas.length === 0 ? (
                <div className="text-xs text-gray-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-gray-500" />
                  Aún sin respuestas de comercios. Usá &ldquo;Cargar Respuesta Comercio&rdquo; o compartí la consulta.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {respuestas.map((r) => (
                    <div
                      key={r.id}
                      className={`p-3.5 rounded-xl border flex justify-between items-center gap-3 ${
                        r.adjudicada
                          ? 'bg-emerald-950/30 border-emerald-500/60'
                          : 'bg-[#181818] border-white/10'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-white">{r.comercio}</span>
                          <span className="px-2 py-0.5 rounded bg-[#D4EE36]/15 text-[#D4EE36] text-[10px] font-bold">
                            {r.disponibilidad}
                          </span>
                        </div>
                        <div className="text-xs text-gray-300">
                          Precio unit.:{' '}
                          <strong className="text-white">
                            {r.moneda} ${numArg(r.precio_unitario)}
                          </strong>{' '}
                          · {r.plazo_entrega}
                        </div>
                        {r.comentario && (
                          <div className="text-[11px] text-gray-400">{r.comentario}</div>
                        )}
                      </div>

                      {r.adjudicada ? (
                        <span className="px-3 py-1.5 rounded-xl bg-emerald-500 text-black text-xs font-extrabold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Adjudicada
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => adjudicarRespuesta(c, r.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#EAB308] hover:bg-[#CA9A04] text-black text-xs font-extrabold cursor-pointer flex-shrink-0"
                        >
                          Reservar
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}