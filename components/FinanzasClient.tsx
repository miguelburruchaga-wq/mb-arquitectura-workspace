"use client";

import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { moverAPapelera } from '@/lib/papelera';
import { extraerDatosFacturaPdf } from '@/lib/leerFacturaPdf';
import CurvaInversion from '@/components/CurvaInversion';
import ModalCompraPedido from '@/components/ModalCompraPedido';
import ModalEmitirFactura from '@/components/ModalEmitirFactura';
import ModuloXubioFinanzas, { CUENTAS_TESORERIA_MB } from '@/components/ModuloXubioFinanzas';
import {
  Plus,
  Search,
  Upload,
  Download,
  Lock,
  ArrowRight,
  X,
  CheckCircle2,
  Trash2,
  Calendar,
  FileText,
  RefreshCw,
  Loader2,
  List,
  Truck,
  SlidersHorizontal,
  Receipt,
  KeyRound,
  Building,
  Landmark,
  Calculator,
} from 'lucide-react';

const CATEGORIAS_INGRESO = [
  'Honorarios Proyecto',
  'Anticipo de Obra',
  'Certificación de Avance',
  'Dirección de Obra',
  'Consultoría / Asesoramiento',
  'Otros Ingresos',
];

const CATEGORIAS_EGRESO = [
  'Compras y Materiales de Obra',
  'Compra / Materiales',
  'Mano de Obra / Subcontratistas',
  'Asesores y Calculistas',
  'Gastos de Obra',
  'Fletes y Logística',
  'Impuestos y Tasas',
  'Gastos Administrativos',
];

const ESTADOS_MOVIMIENTO = [
  'Abonado',
  'Resta abonar',
  'Cobrado',
  'Facturado',
  'Pendiente',
  'Finalizado',
];

export default function FinanzasClient({
  movimientosIniciales = [],
  proyectos = [],
  clientes = [],
  proveedores = [],
}: {
  movimientosIniciales: any[];
  proyectos?: any[];
  clientes?: any[];
  proveedores?: any[];
}) {
  const router = useRouter();
  const [montado, setMontado] = useState(false);
  const [movimientos, setMovimientos] = useState<any[]>(movimientosIniciales);

  const [monedaVista, setMonedaVista] = useState<'USD' | 'ARS'>('ARS');

  // Pestaña principal estilo Xubio
  const [seccionXubio, setSeccionXubio] = useState<
    'movimientos' | 'tesoreria' | 'ctacte' | 'impuestos'
  >('movimientos');

  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('Todos');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [filtroPeriodo, setFiltroPeriodo] = useState('Todos');
  const [vistaRestringida, setVistaRestringida] = useState(false);

  // Controles móviles
  const [tabMovilFinanzas, setTabMovilFinanzas] = useState<'movimientos' | 'saldos'>('movimientos');
  const [filtrosMovilAbiertos, setFiltrosMovilAbiertos] = useState(false);

  // Seguridad con PIN exclusivo para Finanzas
  const [pinConfigurado, setPinConfigurado] = useState('');
  const [finanzasDesbloqueado, setFinanzasDesbloqueado] = useState(false);
  const [pinIngresado, setPinIngresado] = useState('');
  const [errorPin, setErrorPin] = useState(false);

  // Modal Emitir Factura Electrónica
  const [modalFactura, setModalFactura] = useState(false);

  // Modal Gastos Fijos Mensuales y Oficina
  const [modalGastosFijos, setModalGastosFijos] = useState(false);
  const [gastosFijosPlantilla, setGastosFijosPlantilla] = useState<
    {
      id: string;
      concepto: string;
      categoria: string;
      moneda: 'ARS' | 'USD';
      importe: string;
      estado: 'Abonado' | 'Resta abonar';
    }[]
  >([
    {
      id: 'gf-1',
      concepto: 'Alquiler Estudio y Expensas',
      categoria: 'Gastos Administrativos',
      moneda: 'ARS',
      importe: '850.000',
      estado: 'Resta abonar',
    },
    {
      id: 'gf-2',
      concepto: 'Honorarios Estudio Contable',
      categoria: 'Impuestos y Tasas',
      moneda: 'ARS',
      importe: '220.000',
      estado: 'Resta abonar',
    },
    {
      id: 'gf-3',
      concepto: 'Internet, Luz y Telefonía Estudio',
      categoria: 'Gastos Administrativos',
      moneda: 'ARS',
      importe: '145.000',
      estado: 'Resta abonar',
    },
    {
      id: 'gf-4',
      concepto: 'Licencias Software Arquitectura / Cloud',
      categoria: 'Gastos Administrativos',
      moneda: 'USD',
      importe: '95',
      estado: 'Abonado',
    },
  ]);
  const [guardandoGastosFijos, setGuardandoGastosFijos] = useState(false);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [movEditando, setMovEditando] = useState<any | null>(null);
  const [compraEditandoModal, setCompraEditandoModal] = useState<any | null>(null);
  const [modalCompraAbierto, setModalCompraAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [subiendoPdf, setSubiendoPdf] = useState(false);
  const [leyendoPdf, setLeyendoPdf] = useState(false);
  const [consultandoBna, setConsultandoBna] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [tipo, setTipo] = useState<'Ingreso' | 'Egreso'>('Ingreso');
  const [categoria, setCategoria] = useState('Honorarios Proyecto');
  const [comprobante, setComprobante] = useState('');
  const [concepto, setConcepto] = useState('');
  const [moneda, setMoneda] = useState<'USD' | 'ARS'>('USD');
  const [importe, setImporte] = useState('');
  const [tipoComprobante, setTipoComprobante] = useState('Factura A');
  const [estado, setEstado] = useState('Abonado');
  const [archivoUrl, setArchivoUrl] = useState('');
  const [archivoNombre, setArchivoNombre] = useState('');
  const [formaPago, setFormaPago] = useState('Banco Galicia ARS');
  const [fecha, setFecha] = useState(() => new Date().toISOString().split('T')[0]);
  const [proyectoCodigo, setProyectoCodigo] = useState('');
  const [clienteId, setClienteId] = useState('');
  const [proveedorNombre, setProveedorNombre] = useState('');
  const [notas, setNotas] = useState('');

  const [mostrarMasDatos, setMostrarMasDatos] = useState(false);
  const [fechaConversion, setFechaConversion] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [valorUsd, setValorUsd] = useState('');
  const [importeUsd, setImporteUsd] = useState('');

  useEffect(() => {
    setMontado(true);
    try {
      const ajustesRaw = localStorage.getItem('mb_ajustes_estudio');
      const ajustes = ajustesRaw ? JSON.parse(ajustesRaw) : null;
      const pin = String(ajustes?.pinFinanzas || '').trim();
      setPinConfigurado(pin);
      if (!pin) {
        setFinanzasDesbloqueado(true);
      }

      const plantillaRaw = localStorage.getItem('mb_gastos_fijos_estudio');
      if (plantillaRaw) {
        const parsed = JSON.parse(plantillaRaw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setGastosFijosPlantilla(parsed);
        }
      }
    } catch {
      setFinanzasDesbloqueado(true);
    }
  }, []);

  useEffect(() => {
    setMovimientos(movimientosIniciales);
  }, [movimientosIniciales]);

  const verificarPinFinanzas = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinIngresado === pinConfigurado) {
      setFinanzasDesbloqueado(true);
      setErrorPin(false);
    } else {
      setErrorPin(true);
      setPinIngresado('');
    }
  };

  const mostrarToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const parsearNumero = (val: string) => {
    if (!val) return 0;
    const limpio = String(val).replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
    const num = parseFloat(limpio);
    return isNaN(num) ? 0 : num;
  };

  const registrarGastosFijosDelMes = async () => {
    setGuardandoGastosFijos(true);
    try {
      localStorage.setItem('mb_gastos_fijos_estudio', JSON.stringify(gastosFijosPlantilla));
      const hoy = new Date().toISOString().split('T')[0];
      const mesEtiqueta = new Date().toLocaleDateString('es-AR', {
        month: 'long',
        year: 'numeric',
      });

      const filas = gastosFijosPlantilla
        .filter((g) => g.concepto.trim() && parsearNumero(g.importe) > 0)
        .map((g) => {
          const imp = parsearNumero(g.importe);
          return {
            fecha: hoy,
            tipo: 'Egreso',
            categoria: g.categoria || 'Gastos Administrativos',
            concepto: `${g.concepto.trim()} (${mesEtiqueta})`,
            moneda: g.moneda,
            importe: imp,
            monto: imp,
            estado: g.estado,
            proyecto: 'General · Gastos Fijos Estudio',
            proyecto_codigo: null,
            forma_pago: g.moneda === 'USD' ? 'Banco Galicia USD' : 'Banco Galicia ARS',
          };
        });

      if (filas.length > 0) {
        const { error } = await supabase.from('movimientos').insert(filas);
        if (error) {
          alert('Error al cargar gastos fijos: ' + error.message);
          return;
        }
        mostrarToast(`${filas.length} gastos fijos registrados en Finanzas`);
        setModalGastosFijos(false);
        router.refresh();
      }
    } finally {
      setGuardandoGastosFijos(false);
    }
  };

  const cambiarEstadoMovimientoDirecto = async (
    e: React.ChangeEvent<HTMLSelectElement>,
    m: any
  ) => {
    e.stopPropagation();
    const nuevoEstado = e.target.value;
    const estadoAnterior = m.estado;

    setMovimientos((prev) =>
      prev.map((item) => (item.id === m.id ? { ...item, estado: nuevoEstado } : item))
    );

    if (m.es_desde_compra && m.compra_origen_id) {
      const estadoCompra =
        nuevoEstado === 'Resta abonar' || nuevoEstado === 'Pendiente'
          ? 'Pendiente de pago'
          : 'Entregado';
      const { error } = await supabase
        .from('compras')
        .update({ estado: estadoCompra })
        .eq('id', m.compra_origen_id);

      if (error) {
        setMovimientos((prev) =>
          prev.map((item) => (item.id === m.id ? { ...item, estado: estadoAnterior } : item))
        );
        alert('Error al actualizar estado de compra: ' + error.message);
        return;
      }
    } else {
      const { error } = await supabase
        .from('movimientos')
        .update({ estado: nuevoEstado })
        .eq('id', m.id);

      if (error) {
        setMovimientos((prev) =>
          prev.map((item) => (item.id === m.id ? { ...item, estado: estadoAnterior } : item))
        );
        alert('Error al actualizar estado: ' + error.message);
        return;
      }
    }

    mostrarToast(`Estado actualizado a ${nuevoEstado}`);
    router.refresh();
  };

  const obtenerImporteFila = (m: any) => {
    const imp = Number(m.importe ?? 0);
    const mon = Number(m.monto ?? 0);
    return imp !== 0 ? imp : mon;
  };

  const esEgresoFila = (m: any) => {
    const t = String(m.tipo || '').toLowerCase();
    return t === 'egreso' || t === 'gasto' || t === 'compra';
  };

  const esEstadoAbonado = (est: string) => {
    const e = String(est || '').toLowerCase();
    return (
      e === 'abonado' ||
      e === 'cobrado' ||
      e === 'pagado' ||
      e === 'finalizado' ||
      e === 'cobrado / pagado'
    );
  };

  const formatearMiles = (val: string) => {
    const soloDigitos = val.replace(/\D/g, '');
    if (!soloDigitos) return '';
    return Number(soloDigitos).toLocaleString('es-AR');
  };

  const formatearFechaTabla = (iso: string) => {
    if (!iso) return '—';
    const [y, m, d] = String(iso).split('T')[0].split('-');
    if (!y || !m || !d) return iso;
    return `${d}/${m}/${y}`;
  };

  const recalcularImporteUsd = (impStr: string, cotStr: string) => {
    const imp = parsearNumero(impStr);
    const cot = parsearNumero(cotStr);
    if (imp > 0 && cot > 0) {
      const res = imp / cot;
      setImporteUsd(
        res.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      );
    } else {
      setImporteUsd('');
    }
  };

  const consultarDolarBna = async (fechaTarget: string, importeActual = importe) => {
    if (!fechaTarget) return;
    setConsultandoBna(true);
    try {
      const res = await fetch(`/api/dolar-bna?fecha=${fechaTarget}`);
      const data = await res.json();
      if (data?.valor) {
        const cotStr = Number(data.valor).toLocaleString('es-AR', {
          minimumFractionDigits: data.valor % 1 === 0 ? 0 : 2,
          maximumFractionDigits: 2,
        });
        setValorUsd(cotStr);
        recalcularImporteUsd(importeActual, cotStr);
      }
    } catch {
      // Silencioso
    } finally {
      setConsultandoBna(false);
    }
  };

  const manejarAdjuntoPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    setSubiendoPdf(true);
    setArchivoNombre(archivo.name);

    try {
      const ruta = `finanzas/${Date.now()}_${archivo.name.replace(/\s+/g, '_')}`;
      const { error: upErr } = await supabase.storage
        .from('comprobantes')
        .upload(ruta, archivo, { upsert: true });

      if (!upErr) {
        const { data: pub } = supabase.storage.from('comprobantes').getPublicUrl(ruta);
        setArchivoUrl(pub.publicUrl);
      } else {
        const reader = new FileReader();
        reader.onload = () => setArchivoUrl(String(reader.result || ''));
        reader.readAsDataURL(archivo);
      }
    } catch {
      const reader = new FileReader();
      reader.onload = () => setArchivoUrl(String(reader.result || ''));
      reader.readAsDataURL(archivo);
    } finally {
      setSubiendoPdf(false);
    }

    if (archivo.type === 'application/pdf' || archivo.name.toLowerCase().endsWith('.pdf')) {
      setLeyendoPdf(true);
      const extraido = await extraerDatosFacturaPdf(archivo);
      setLeyendoPdf(false);

      const nuevoImporte = extraido.importe || importe;
      const nuevaFecha = extraido.fechaDetectada || fecha;

      if (extraido.importe) setImporte(extraido.importe);
      if (extraido.nroFactura) setComprobante(extraido.nroFactura);
      if (extraido.fechaDetectada) {
        setFecha(extraido.fechaDetectada);
        setFechaConversion(extraido.fechaDetectada);
      }
      if (!concepto.trim() && extraido.conceptoSugerido) {
        setConcepto(extraido.conceptoSugerido);
      }

      if (moneda === 'ARS') {
        setMostrarMasDatos(true);
        await consultarDolarBna(nuevaFecha, nuevoImporte);
      }

      if (extraido.importe || extraido.nroFactura || extraido.fechaDetectada) {
        mostrarToast('Datos extraídos del comprobante PDF');
      }
    }
  };

  const abrirArchivoAdjunto = (url: string) => {
    if (!url) return;
    if (url.startsWith('data:')) {
      const win = window.open();
      if (win) {
        win.document.write(
          `<iframe src="${url}" frameborder="0" style="border:0;width:100%;height:100vh;" allowfullscreen></iframe>`
        );
      }
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const cambiarTipoMovimiento = (nuevoTipo: 'Ingreso' | 'Egreso') => {
    setTipo(nuevoTipo);
    if (nuevoTipo === 'Ingreso') {
      setCategoria('Honorarios Proyecto');
      setEstado('Abonado');
    } else {
      setCategoria('Compras y Materiales de Obra');
      setEstado('Resta abonar');
    }
  };

  const abrirModalNuevo = () => {
    const hoy = new Date().toISOString().split('T')[0];
    setMovEditando(null);
    setTipo('Ingreso');
    setCategoria('Honorarios Proyecto');
    setComprobante('');
    setConcepto('');
    setMoneda(monedaVista);
    setImporte('');
    setTipoComprobante('Factura A');
    setEstado('Abonado');
    setArchivoUrl('');
    setArchivoNombre('');
    setFormaPago(monedaVista === 'USD' ? 'Banco Galicia USD' : 'Banco Galicia ARS');
    setFecha(hoy);
    setProyectoCodigo('');
    setClienteId('');
    setProveedorNombre('');
    setNotas('');
    setMostrarMasDatos(monedaVista === 'ARS');
    setFechaConversion(hoy);
    setValorUsd('');
    setImporteUsd('');
    setModalAbierto(true);
    if (monedaVista === 'ARS') {
      consultarDolarBna(hoy, '');
    }
  };

  const abrirModalEditar = async (m: any) => {
    if (m.es_desde_compra && m.compra_origen_id) {
      const { data: compRow } = await supabase
        .from('compras')
        .select('*')
        .eq('id', m.compra_origen_id)
        .maybeSingle();
      if (compRow) {
        setCompraEditandoModal(compRow);
        setModalCompraAbierto(true);
        return;
      }
    }

    setMovEditando(m);
    const tipoMov = esEgresoFila(m) ? 'Egreso' : 'Ingreso';
    const monMov = (m.moneda || 'USD').toUpperCase() === 'ARS' ? 'ARS' : 'USD';
    const valorActual = obtenerImporteFila(m);

    setTipo(tipoMov);
    setCategoria(
      m.categoria || (tipoMov === 'Ingreso' ? 'Honorarios Proyecto' : 'Compras y Materiales de Obra')
    );
    setComprobante(m.comprobante || '');
    setConcepto(m.concepto || '');
    setMoneda(monMov);
    setImporte(
      valorActual
        ? valorActual.toLocaleString('es-AR', {
            minimumFractionDigits: valorActual % 1 === 0 ? 0 : 2,
            maximumFractionDigits: 2,
          })
        : ''
    );
    setTipoComprobante(m.tipo_comprobante || 'Factura A');
    setEstado(m.estado || (tipoMov === 'Ingreso' ? 'Abonado' : 'Resta abonar'));
    setArchivoUrl(m.archivo_url || '');
    setArchivoNombre(m.archivo_nombre || '');
    setFormaPago(m.forma_pago || (monMov === 'USD' ? 'Banco Galicia USD' : 'Banco Galicia ARS'));
    setFecha(m.fecha || new Date().toISOString().split('T')[0]);

    const proyEncontrado = proyectos.find(
      (p) =>
        m.proyecto_codigo === p.codigo ||
        m.proyecto === `${p.codigo} · ${p.nombre}` ||
        m.proyecto === p.codigo ||
        m.proyecto === p.nombre
    );
    setProyectoCodigo(proyEncontrado ? proyEncontrado.codigo : '');
    setClienteId(m.cliente_id ? String(m.cliente_id) : '');
    setProveedorNombre(m.proveedor || '');
    setNotas(m.notas || '');
    setMostrarMasDatos(Boolean(m.valor_usd || m.importe_usd || monMov === 'ARS'));
    setFechaConversion(m.fecha_conversion || m.fecha || new Date().toISOString().split('T')[0]);
    setValorUsd(
      m.valor_usd
        ? Number(m.valor_usd).toLocaleString('es-AR', {
            minimumFractionDigits: Number(m.valor_usd) % 1 === 0 ? 0 : 2,
            maximumFractionDigits: 2,
          })
        : ''
    );
    setImporteUsd(
      m.importe_usd
        ? Number(m.importe_usd).toLocaleString('es-AR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })
        : ''
    );
    setModalAbierto(true);

    if (!m.archivo_url && m.id) {
      const { data: docRow } = await supabase
        .from('movimientos')
        .select('archivo_url')
        .eq('id', m.id)
        .maybeSingle();
      if (docRow?.archivo_url) setArchivoUrl(docRow.archivo_url);
    }
  };

  const seleccionarProyecto = (cod: string) => {
    setProyectoCodigo(cod);
    if (cod) {
      const proy = proyectos.find((p) => p.codigo === cod);
      if (proy?.cliente_id && !clienteId) {
        setClienteId(String(proy.cliente_id));
      }
    }
  };

  const guardarMovimiento = async (e: React.FormEvent) => {
    e.preventDefault();
    setCargando(true);

    const proy = proyectos.find((p) => p.codigo === proyectoCodigo);
    const etiquetaProyecto = proy ? `${proy.codigo} · ${proy.nombre}` : 'General';
    const impNum = parsearNumero(importe);
    const cotNum = parsearNumero(valorUsd);
    const impUsdNum =
      moneda === 'USD'
        ? impNum
        : parsearNumero(importeUsd) || (cotNum > 0 ? Number((impNum / cotNum).toFixed(2)) : 0);

    const datos = {
      fecha,
      tipo,
      categoria:
        categoria.trim() ||
        (tipo === 'Ingreso' ? 'Honorarios Proyecto' : 'Compras y Materiales de Obra'),
      comprobante: comprobante.trim() || null,
      tipo_comprobante: tipoComprobante,
      concepto: concepto.trim(),
      moneda,
      importe: impNum,
      monto: impNum,
      estado,
      proyecto: etiquetaProyecto,
      proyecto_codigo: proy?.codigo || null,
      proyecto_nombre: proy?.nombre || null,
      cliente_id: clienteId ? Number(clienteId) : proy?.cliente_id || null,
      proveedor: proveedorNombre || null,
      forma_pago: formaPago,
      archivo_url: archivoUrl || null,
      archivo_nombre: archivoNombre || null,
      notas: notas.trim() || null,
      fecha_conversion: fechaConversion || fecha,
      valor_usd: cotNum || null,
      importe_usd: impUsdNum || null,
    };

    const { error } = movEditando
      ? await supabase.from('movimientos').update(datos).eq('id', movEditando.id)
      : await supabase.from('movimientos').insert([datos]);

    setCargando(false);

    if (!error) {
      setModalAbierto(false);
      setMonedaVista(moneda);
      mostrarToast(
        movEditando
          ? 'Movimiento actualizado'
          : proy
          ? `Movimiento registrado y vinculado a ${proy.nombre}`
          : 'Movimiento financiero registrado'
      );
      router.refresh();
    } else {
      alert('Error al guardar movimiento: ' + error.message);
    }
  };

  const eliminarMovimiento = async () => {
    if (!movEditando) return;
    setCargando(true);
    try {
      const val = obtenerImporteFila(movEditando);
      const mon = (movEditando.moneda || monedaVista).toUpperCase();
      await moverAPapelera({
        tabla: 'movimientos',
        modulo: 'Finanzas',
        titulo: movEditando.concepto || 'Movimiento sin concepto',
        subtitulo: `${movEditando.tipo || ''} · ${mon} $${val.toLocaleString('es-AR')} ${
          movEditando.proyecto ? `· ${movEditando.proyecto}` : ''
        }`.trim(),
        registro: movEditando,
      });
      setModalAbierto(false);
      mostrarToast('Movimiento enviado a papelera');
      router.refresh();
    } catch (error: any) {
      alert('Error al mover a papelera: ' + error.message);
    } finally {
      setCargando(false);
    }
  };

  const movimientosFiltrados = useMemo(() => {
    const hoy = new Date();
    const mesActual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
    const anioActual = String(hoy.getFullYear());

    return movimientos.filter((m) => {
      const monMov = (m.moneda || 'USD').toUpperCase();
      if (monMov !== monedaVista) return false;

      const q = busqueda.toLowerCase().trim();
      const coincideBusq =
        !q ||
        (m.concepto || '').toLowerCase().includes(q) ||
        (m.proyecto || '').toLowerCase().includes(q) ||
        (m.proyecto_codigo || '').toLowerCase().includes(q) ||
        (m.categoria || '').toLowerCase().includes(q) ||
        (m.comprobante || '').toLowerCase().includes(q) ||
        (m.proveedor || '').toLowerCase().includes(q);

      const esEg = esEgresoFila(m);
      const coincideTipo =
        filtroTipo === 'Todos' ||
        (filtroTipo === 'Ingreso' && !esEg) ||
        (filtroTipo === 'Egreso' && esEg);

      const coincideEstado =
        filtroEstado === 'Todos' ||
        String(m.estado || '').toLowerCase() === filtroEstado.toLowerCase();

      let coincidePeriodo = true;
      if (filtroPeriodo === 'Este mes' && m.fecha) {
        coincidePeriodo = String(m.fecha).startsWith(mesActual);
      } else if (filtroPeriodo === 'Este año' && m.fecha) {
        coincidePeriodo = String(m.fecha).startsWith(anioActual);
      }

      return coincideBusq && coincideTipo && coincideEstado && coincidePeriodo;
    });
  }, [movimientos, monedaVista, busqueda, filtroTipo, filtroEstado, filtroPeriodo]);

  const saldosPorProveedor = useMemo(() => {
    const mapa = new Map<
      string,
      { proveedor: string; totalPagado: number; totalPendiente: number; cantidad: number }
    >();

    for (const m of movimientosFiltrados) {
      if (!esEgresoFila(m)) continue;
      const nombreProv =
        String(m.proveedor || '').trim() ||
        String(m.concepto || '').split('·')[0].trim() ||
        'Proveedor general';
      const val = obtenerImporteFila(m);
      const abonado = esEstadoAbonado(m.estado);

      const actual = mapa.get(nombreProv) || {
        proveedor: nombreProv,
        totalPagado: 0,
        totalPendiente: 0,
        cantidad: 0,
      };
      if (abonado) actual.totalPagado += val;
      else actual.totalPendiente += val;
      actual.cantidad += 1;
      mapa.set(nombreProv, actual);
    }

    return Array.from(mapa.values()).sort(
      (a, b) => b.totalPendiente + b.totalPagado - (a.totalPendiente + a.totalPagado)
    );
  }, [movimientosFiltrados]);

  const { totalCobrado, totalPendiente, totalGastos, pctCobrado, pctPendiente, pctGastos } =
    useMemo(() => {
      let cobrado = 0;
      let pendiente = 0;
      let gastos = 0;

      for (const m of movimientosFiltrados) {
        const val = obtenerImporteFila(m);
        if (!esEgresoFila(m)) {
          if (esEstadoAbonado(m.estado)) {
            cobrado += val;
          } else {
            pendiente += val;
          }
        } else {
          gastos += val;
        }
      }

      const suma = cobrado + pendiente + gastos;
      const pCob = suma > 0 ? Math.round((cobrado / suma) * 100) : 0;
      const pPen = suma > 0 ? Math.round((pendiente / suma) * 100) : 0;
      const pGas = suma > 0 ? Math.max(0, 100 - pCob - pPen) : 0;

      return {
        totalCobrado: cobrado,
        totalPendiente: pendiente,
        totalGastos: gastos,
        pctCobrado: pCob,
        pctPendiente: pPen,
        pctGastos: pGas,
      };
    }, [movimientosFiltrados]);

  const filtrosActivosCount =
    (filtroTipo !== 'Todos' ? 1 : 0) +
    (filtroEstado !== 'Todos' ? 1 : 0) +
    (filtroPeriodo !== 'Todos' ? 1 : 0);

  const exportarCsv = () => {
    const encabezados = [
      'Fecha',
      'Tipo',
      'Categoria',
      'Concepto',
      'Proyecto',
      'Cuenta / Medio',
      'Estado',
      'Moneda',
      'Importe',
    ];
    const filas = movimientosFiltrados.map((m) => [
      m.fecha || '',
      m.tipo || '',
      m.categoria || '',
      `"${String(m.concepto || '').replace(/"/g, '""')}"`,
      `"${String(m.proyecto || 'General').replace(/"/g, '""')}"`,
      `"${String(m.forma_pago || '').replace(/"/g, '""')}"`,
      m.estado || '',
      m.moneda || monedaVista,
      obtenerImporteFila(m),
    ]);
    const csv = [encabezados.join(','), ...filas.map((f) => f.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finanzas_${monedaVista}_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatearMonedaKPI = (num: number) =>
    `${monedaVista} $${num.toLocaleString('es-AR', {
      minimumFractionDigits: num % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })}`;

  const obtenerBadgeEstado = (est: string) => {
    if (esEstadoAbonado(est)) {
      return 'bg-emerald-950/70 border-emerald-700/50 text-emerald-400';
    }
    const e = String(est || '').toLowerCase();
    if (e.includes('resta') || e.includes('pendiente') || e.includes('facturado')) {
      return 'bg-rose-950/70 border-rose-800/60 text-rose-400';
    }
    return 'bg-gray-800 border-gray-700 text-gray-300';
  };

  // PANTALLA DE BLOQUEO CON PIN EXCLUSIVA PARA FINANZAS
  if (montado && pinConfigurado && !finanzasDesbloqueado) {
    return (
      <div className="min-h-[82vh] flex items-center justify-center p-4">
        <form
          onSubmit={verificarPinFinanzas}
          className="bg-[#181818] border border-white/15 rounded-3xl p-7 w-full max-w-sm shadow-2xl text-center space-y-5"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#D4EE36]/15 border border-[#D4EE36]/40 text-[#D4EE36] flex items-center justify-center mx-auto">
            <KeyRound className="w-6 h-6" />
          </div>

          <div>
            <h2 className="text-lg font-extrabold text-white">Acceso Restringido · Finanzas</h2>
            <p className="text-xs text-gray-400 mt-1">
              Ingresá el PIN de 4 dígitos configurado por el Titular del estudio
            </p>
          </div>

          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            autoFocus
            value={pinIngresado}
            onChange={(e) => {
              setErrorPin(false);
              setPinIngresado(e.target.value.replace(/\D/g, '').slice(0, 4));
            }}
            placeholder="••••"
            className="w-40 mx-auto block text-center bg-[#121212] border border-white/20 focus:border-[#D4EE36] rounded-2xl py-3 text-2xl font-black tracking-[0.5em] text-white outline-none"
          />

          {errorPin && (
            <p className="text-xs font-bold text-rose-400">PIN incorrecto. Intentá nuevamente.</p>
          )}

          <button
            type="submit"
            disabled={pinIngresado.length < 4}
            className="w-full py-3 rounded-xl bg-[#D4EE36] hover:bg-[#c3de28] disabled:opacity-40 text-black text-xs font-extrabold cursor-pointer"
          >
            Desbloquear Finanzas
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-white p-4 sm:p-8 font-sans">
      {/* CABECERA */}
      <div className="flex flex-wrap justify-between items-start gap-4 mb-5">
        <div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">
            Finanzas ({monedaVista})
          </h1>
          <p className="text-xs sm:text-sm text-gray-300 mt-1">
            Honorarios cobrados, facturación electrónica, tesorería, cuentas corrientes e IVA
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="bg-[#242424] border border-white/10 rounded-xl p-1 flex items-center">
            <button
              type="button"
              onClick={() => setMonedaVista('USD')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                monedaVista === 'USD'
                  ? 'bg-[#D4EE36] text-black shadow'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              USD
            </button>
            <button
              type="button"
              onClick={() => setMonedaVista('ARS')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                monedaVista === 'ARS'
                  ? 'bg-[#D4EE36] text-black shadow'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              ARS
            </button>
          </div>

          <button
            type="button"
            onClick={() => setModalGastosFijos(true)}
            className="hidden md:flex bg-[#242424] hover:bg-white/10 border border-white/15 text-gray-200 px-4 py-2.5 rounded-xl font-bold text-xs items-center gap-2 cursor-pointer"
          >
            <Building className="w-4 h-4 text-[#D4EE36]" /> Gastos Fijos / Oficina
          </button>

          <button
            type="button"
            onClick={() => setModalFactura(true)}
            className="hidden md:flex bg-[#242424] hover:bg-white/10 border border-[#D4EE36]/50 text-[#D4EE36] px-4 py-2.5 rounded-xl font-bold text-xs items-center gap-2 cursor-pointer"
          >
            <Receipt className="w-4 h-4" /> Emitir Factura
          </button>

          <button
            type="button"
            onClick={abrirModalNuevo}
            className="hidden md:flex bg-[#EAB308] hover:bg-[#CA9A04] text-black px-5 py-2.5 rounded-xl font-bold text-sm items-center gap-2 transition-colors shadow-[0_0_20px_rgba(234,179,8,0.2)] cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Registrar movimiento
          </button>
        </div>
      </div>

      {/* TARJETAS KPI */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4 mb-5">
        <div className="bg-[#242424] border border-white/10 rounded-2xl p-4 sm:p-5 shadow-xl">
          <div className="text-xs font-medium text-gray-400">
            Honorarios cobrados ({monedaVista})
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-emerald-400 mt-2 truncate">
            {vistaRestringida ? '••••••' : formatearMonedaKPI(totalCobrado)}
          </div>
        </div>

        <div className="bg-[#242424] border border-white/10 rounded-2xl p-4 sm:p-5 shadow-xl">
          <div className="text-xs font-medium text-gray-400">
            Por cobrar / Honorarios ({monedaVista})
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#D4EE36] mt-2 truncate">
            {vistaRestringida ? '••••••' : formatearMonedaKPI(totalPendiente)}
          </div>
        </div>

        <div className="col-span-2 md:col-span-1 bg-[#242424] border border-white/10 rounded-2xl p-4 sm:p-5 shadow-xl">
          <div className="text-xs font-medium text-gray-400">
            Gastos y compras ({monedaVista})
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-rose-500 mt-2 truncate">
            {vistaRestringida ? '••••••' : formatearMonedaKPI(totalGastos)}
          </div>
        </div>
      </div>

      {/* BARRA: REPARTO DEL PERÍODO */}
      <div className="bg-[#242424] border border-white/10 rounded-2xl p-4 sm:p-5 mb-5 shadow-xl">
        <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
            REPARTO DEL PERÍODO ({monedaVista})
          </span>
          {movimientosFiltrados.length === 0 && (
            <span className="text-xs text-gray-400">
              Sin movimientos registrados en este período
            </span>
          )}
        </div>

        <div className="h-2 bg-gray-800 rounded-full overflow-hidden flex">
          {pctCobrado > 0 && (
            <div className="bg-emerald-400 h-full" style={{ width: `${pctCobrado}%` }} />
          )}
          {pctPendiente > 0 && (
            <div className="bg-[#D4EE36] h-full" style={{ width: `${pctPendiente}%` }} />
          )}
          {pctGastos > 0 && (
            <div className="bg-rose-500 h-full" style={{ width: `${pctGastos}%` }} />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-5 sm:gap-6 mt-3 text-xs">
          <span className="inline-flex items-center gap-2 text-gray-300">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Cobrado <strong className="text-white">{pctCobrado}%</strong>
          </span>
          <span className="inline-flex items-center gap-2 text-gray-300">
            <span className="w-2 h-2 rounded-full bg-[#D4EE36]" />
            Pendiente <strong className="text-white">{pctPendiente}%</strong>
          </span>
          <span className="inline-flex items-center gap-2 text-gray-300">
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            Gastos <strong className="text-white">{pctGastos}%</strong>
          </span>
        </div>
      </div>

      {/* PESTAÑAS DEL CIRCUITO CONTABLE XUBIO (PC Y MÓVIL) */}
      <div className="flex items-center gap-2 mb-5 bg-[#181818] p-1.5 rounded-2xl border border-white/10 overflow-x-auto no-scrollbar">
        {[
          { id: 'movimientos', label: 'Movimientos y Facturación', icon: List },
          { id: 'tesoreria', label: 'Tesorería (6 Cuentas y Cheques)', icon: Landmark },
          { id: 'ctacte', label: 'Cuentas Corrientes y Pagos', icon: Truck },
          { id: 'impuestos', label: 'Impuestos y Libros IVA', icon: Calculator },
        ].map((tab) => {
          const Icon = tab.icon;
          const activo = seccionXubio === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSeccionXubio(tab.id as any)}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 flex-shrink-0 cursor-pointer transition-colors ${
                activo ? 'bg-[#D4EE36] text-black shadow' : 'text-gray-300 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* VISTAS XUBIO: TESORERÍA, CUENTAS CORRIENTES O IMPUESTOS */}
      {seccionXubio !== 'movimientos' && (
        <ModuloXubioFinanzas
          vistaActiva={seccionXubio}
          movimientos={movimientos}
          clientes={clientes}
          proveedores={proveedores}
          vistaRestringida={vistaRestringida}
          onActualizado={(msg) => {
            mostrarToast(msg);
            router.refresh();
          }}
        />
      )}

      {/* VISTA PRINCIPAL: MOVIMIENTOS Y FACTURACIÓN */}
      {seccionXubio === 'movimientos' && (
        <>
          {/* VISTA MÓVIL NATIVA (< 768px) */}
          <div className="md:hidden space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setModalFactura(true)}
                className="py-2.5 rounded-xl bg-[#242424] border border-[#D4EE36]/50 text-xs font-extrabold text-[#D4EE36] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" /> Emitir Factura
              </button>

              <button
                type="button"
                onClick={() => setModalGastosFijos(true)}
                className="py-2.5 rounded-xl bg-[#242424] border border-white/10 text-xs font-bold text-gray-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Building className="w-3.5 h-3.5 text-[#D4EE36]" /> Gastos Fijos
              </button>
            </div>

            <button
              type="button"
              onClick={() => setVistaRestringida(!vistaRestringida)}
              className="w-full py-2.5 rounded-xl bg-[#242424] border border-white/10 text-xs font-bold text-gray-200 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              {vistaRestringida ? 'Mostrar importes' : 'Restringir vista'}
            </button>

            <div className="grid grid-cols-2 gap-1.5 bg-[#181818] p-1 rounded-2xl border border-white/10">
              <button
                type="button"
                onClick={() => setTabMovilFinanzas('movimientos')}
                className={`py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  tabMovilFinanzas === 'movimientos'
                    ? 'bg-[#242424] text-[#D4EE36]'
                    : 'text-gray-400'
                }`}
              >
                <List className="w-3.5 h-3.5" /> Movimientos
              </button>
              <button
                type="button"
                onClick={() => setTabMovilFinanzas('saldos')}
                className={`py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  tabMovilFinanzas === 'saldos'
                    ? 'bg-[#242424] text-[#D4EE36]'
                    : 'text-gray-400'
                }`}
              >
                <Truck className="w-3.5 h-3.5" /> Saldos por proveedor
              </button>
            </div>

            <div className="bg-[#181818] border border-white/10 rounded-2xl p-4 space-y-4">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar por concepto, código de obra..."
                    className="w-full bg-[#121212] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-gray-400"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setFiltrosMovilAbiertos((prev) => !prev)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer flex-shrink-0 transition-colors ${
                    filtrosMovilAbiertos || filtrosActivosCount > 0
                      ? 'bg-[#D4EE36]/15 border-[#D4EE36] text-[#D4EE36]'
                      : 'bg-[#121212] border-white/10 text-gray-200'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Filtros{filtrosActivosCount > 0 ? ` (${filtrosActivosCount})` : ''}
                </button>
              </div>

              {filtrosMovilAbiertos && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <select
                    value={filtroTipo}
                    onChange={(e) => setFiltroTipo(e.target.value)}
                    className="w-full bg-[#121212] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white"
                  >
                    <option value="Todos">Tipo: Todos</option>
                    <option value="Ingreso">Ingreso</option>
                    <option value="Egreso">Egreso</option>
                  </select>

                  <select
                    value={filtroEstado}
                    onChange={(e) => setFiltroEstado(e.target.value)}
                    className="w-full bg-[#121212] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white"
                  >
                    <option value="Todos">Estado: Todos</option>
                    {ESTADOS_MOVIMIENTO.map((est) => (
                      <option key={est} value={est}>
                        {est}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#D4EE36] flex-shrink-0" />
                    <select
                      value={filtroPeriodo}
                      onChange={(e) => setFiltroPeriodo(e.target.value)}
                      className="flex-1 bg-[#121212] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white"
                    >
                      <option value="Todos">Período: Todos</option>
                      <option value="Este mes">Período: Este mes</option>
                      <option value="Este año">Período: Este año</option>
                    </select>
                  </div>
                </div>
              )}

              {tabMovilFinanzas === 'movimientos' ? (
                movimientosFiltrados.length === 0 ? (
                  <div className="py-10 text-center text-xs text-gray-400">
                    No se encontraron movimientos registrados en {monedaVista} para el filtro
                    seleccionado.
                  </div>
                ) : (
                  <div className="divide-y divide-white/10 border-t border-white/10">
                    {movimientosFiltrados.map((m) => {
                      const esEg = esEgresoFila(m);
                      const estadoActualFila = m.estado || (esEg ? 'Resta abonar' : 'Abonado');
                      const badgeClase = obtenerBadgeEstado(estadoActualFila);
                      const valorFila = obtenerImporteFila(m);
                      const montoFormateado = `${esEg ? '-' : '+'}${monedaVista} $${valorFila.toLocaleString(
                        'es-AR',
                        {
                          minimumFractionDigits: valorFila % 1 === 0 ? 0 : 2,
                          maximumFractionDigits: 2,
                        }
                      )}`;

                      return (
                        <div
                          key={m.id}
                          onClick={() => abrirModalEditar(m)}
                          className="py-4 space-y-2 cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-extrabold text-white leading-snug">
                                {m.concepto}
                              </div>
                              <div className="text-[11px] text-gray-400 mt-0.5">
                                {formatearFechaTabla(m.fecha)} · {m.proyecto || 'General'}
                                {m.forma_pago ? ` · ${m.forma_pago}` : ''}
                              </div>
                            </div>

                            <span
                              className={`text-xs font-extrabold flex-shrink-0 ${
                                esEg ? 'text-rose-400' : 'text-emerald-400'
                              }`}
                            >
                              {vistaRestringida ? '••••••' : montoFormateado}
                            </span>
                          </div>

                          <div
                            className="flex items-center justify-between gap-2 pt-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <select
                              value={estadoActualFila}
                              onChange={(e) => cambiarEstadoMovimientoDirecto(e, m)}
                              className={`px-3 py-1 rounded-full border text-[11px] font-bold cursor-pointer outline-none ${badgeClase}`}
                            >
                              {ESTADOS_MOVIMIENTO.map((est) => (
                                <option key={est} value={est} className="bg-[#181818] text-white">
                                  {est}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              onClick={() => abrirModalEditar(m)}
                              className="px-3 py-1.5 rounded-xl bg-[#242424] border border-white/10 text-xs font-bold text-white cursor-pointer"
                            >
                              Más info →
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : saldosPorProveedor.length === 0 ? (
                <div className="py-10 text-center text-xs text-gray-400">
                  No hay compras o gastos por proveedor registrados en {monedaVista}.
                </div>
              ) : (
                <div className="divide-y divide-white/10 border-t border-white/10">
                  {saldosPorProveedor.map((sp) => (
                    <div key={sp.proveedor} className="py-3.5 space-y-1.5">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-sm font-extrabold text-white">{sp.proveedor}</span>
                        <span className="text-xs text-gray-400">
                          {sp.cantidad} {sp.cantidad === 1 ? 'mov.' : 'movs.'}
                        </span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-400">
                          Abonado:{' '}
                          <strong className="text-emerald-400">
                            {vistaRestringida ? '••••' : formatearMonedaKPI(sp.totalPagado)}
                          </strong>
                        </span>
                        <span className="text-gray-400">
                          Pendiente:{' '}
                          <strong className="text-rose-400">
                            {vistaRestringida ? '••••' : formatearMonedaKPI(sp.totalPendiente)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* BOTÓN FLOTANTE + NUEVO MOVIMIENTO ENCIMA DEL DOCK INFERIOR */}
            <button
              type="button"
              onClick={abrirModalNuevo}
              className="fixed bottom-24 right-4 z-40 bg-[#D4EE36] text-black px-4 py-3 rounded-2xl font-extrabold text-xs inline-flex items-center gap-1.5 shadow-2xl cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" /> Nuevo movimiento
            </button>
          </div>

          {/* CONTENEDOR DESKTOP (>= 768px) */}
          <div className="hidden md:block">
            <CurvaInversion
              movimientos={movimientosFiltrados}
              moneda={monedaVista}
              vistaRestringida={vistaRestringida}
              titulo={`Curva de Inversión y Flujo de Caja (${monedaVista})`}
              subtitulo="Evolución acumulada de honorarios cobrados, facturados y gastos en la moneda seleccionada"
            />

            {/* BARRA DE BÚSQUEDA Y FILTROS */}
            <div className="bg-[#242424] border border-white/10 rounded-2xl p-4 mb-5 shadow-xl space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[260px]">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar por concepto, código de obra (OBR-2026-01), categoría o comprobante"
                    className="w-full bg-[#181818] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-gray-400 focus:outline-none focus:border-white/25"
                  />
                </div>

                <select
                  value={filtroTipo}
                  onChange={(e) => setFiltroTipo(e.target.value)}
                  className="bg-[#181818] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-gray-200 cursor-pointer"
                >
                  <option value="Todos">Tipo: Todos</option>
                  <option value="Ingreso">Ingreso</option>
                  <option value="Egreso">Egreso</option>
                </select>

                <select
                  value={filtroEstado}
                  onChange={(e) => setFiltroEstado(e.target.value)}
                  className="bg-[#181818] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-gray-200 cursor-pointer"
                >
                  <option value="Todos">Estado: Todos</option>
                  <option value="Abonado">Abonado</option>
                  <option value="Resta abonar">Resta abonar</option>
                  <option value="Cobrado">Cobrado</option>
                  <option value="Facturado">Facturado</option>
                  <option value="Pendiente">Pendiente</option>
                  <option value="Finalizado">Finalizado</option>
                </select>

                <div className="w-px h-6 bg-white/10 hidden xl:block" />

                <button
                  type="button"
                  onClick={abrirModalNuevo}
                  className="bg-[#181818] hover:bg-white/10 border border-white/10 text-gray-200 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" /> Importar
                </button>

                <button
                  type="button"
                  onClick={exportarCsv}
                  className="bg-[#181818] hover:bg-white/10 border border-white/10 text-gray-200 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Exportar
                </button>

                <div className="w-px h-6 bg-white/10 hidden xl:block" />

                <button
                  type="button"
                  onClick={() => setVistaRestringida(!vistaRestringida)}
                  className={`border px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 cursor-pointer ${
                    vistaRestringida
                      ? 'bg-[#EAB308]/15 border-[#EAB308]/40 text-[#EAB308]'
                      : 'bg-[#181818] hover:bg-white/10 border-white/10 text-gray-200'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />{' '}
                  {vistaRestringida ? 'Mostrar importes' : 'Restringir vista'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#EAB308]" />
                <select
                  value={filtroPeriodo}
                  onChange={(e) => setFiltroPeriodo(e.target.value)}
                  className="bg-[#181818] border border-white/10 rounded-xl px-3.5 py-2 text-xs font-semibold text-gray-200 cursor-pointer"
                >
                  <option value="Todos">Período: Todos</option>
                  <option value="Este mes">Período: Este mes</option>
                  <option value="Este año">Período: Este año</option>
                </select>
              </div>
            </div>

            {/* TABLA DE MOVIMIENTOS */}
            <div className="bg-[#242424] border border-white/10 rounded-2xl p-5 shadow-2xl">
              <h2 className="text-sm font-bold text-white mb-4">
                Movimientos en {monedaVista} ({movimientosFiltrados.length})
              </h2>

              {movimientosFiltrados.length === 0 ? (
                <div className="py-12 text-center text-xs text-gray-400">
                  No se encontraron movimientos registrados en {monedaVista} para el filtro
                  seleccionado.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                        <th className="py-3 px-3">FECHA</th>
                        <th className="py-3 px-3">CONCEPTO</th>
                        <th className="py-3 px-3">PROYECTO</th>
                        <th className="py-3 px-3">CUENTA / MEDIO</th>
                        <th className="py-3 px-3">ESTADO</th>
                        <th className="py-3 px-3 text-right">IMPORTE</th>
                        <th className="py-3 px-3 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10 text-sm">
                      {movimientosFiltrados.map((m) => {
                        const esEg = esEgresoFila(m);
                        const estadoActualFila = m.estado || (esEg ? 'Resta abonar' : 'Abonado');
                        const badgeClase = obtenerBadgeEstado(estadoActualFila);
                        const valorFila = obtenerImporteFila(m);
                        const montoFormateado = `${esEg ? '-' : '+'}${monedaVista} $${valorFila.toLocaleString(
                          'es-AR',
                          {
                            minimumFractionDigits: valorFila % 1 === 0 ? 0 : 2,
                            maximumFractionDigits: 2,
                          }
                        )}`;

                        return (
                          <tr
                            key={m.id}
                            onClick={() => abrirModalEditar(m)}
                            className="group cursor-pointer hover:bg-[#EAB308]/10 hover:outline hover:outline-1 hover:-outline-offset-1 hover:outline-[#EAB308]/60 transition-all"
                          >
                            <td className="py-4 px-3 text-xs text-gray-300">
                              {formatearFechaTabla(m.fecha)}
                            </td>

                            <td className="py-4 px-3">
                              <div className="font-bold text-white group-hover:text-[#EAB308] text-xs transition-colors">
                                {m.concepto}
                              </div>
                              <div className="text-[11px] text-gray-400 mt-0.5">
                                {m.categoria ||
                                  (esEg ? 'Compras y Materiales de Obra' : 'Honorarios Proyecto')}
                                {m.comprobante ? ` · ${m.comprobante}` : ''}
                              </div>
                            </td>

                            <td className="py-4 px-3 text-xs font-semibold text-gray-200">
                              {m.proyecto || 'General'}
                            </td>

                            <td className="py-4 px-3 text-xs text-gray-300">
                              {m.forma_pago || 'Banco Galicia ARS'}
                            </td>

                            <td
                              className="py-4 px-3 text-xs"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <select
                                value={estadoActualFila}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => cambiarEstadoMovimientoDirecto(e, m)}
                                className={`px-3 py-1 rounded-full border text-[11px] font-bold cursor-pointer outline-none transition-colors ${badgeClase}`}
                              >
                                {ESTADOS_MOVIMIENTO.map((est) => (
                                  <option
                                    key={est}
                                    value={est}
                                    className="bg-[#181818] text-white"
                                  >
                                    {est}
                                  </option>
                                ))}
                              </select>
                            </td>

                            <td
                              className={`py-4 px-3 text-right text-xs font-extrabold ${
                                esEg ? 'text-rose-400' : 'text-emerald-400'
                              }`}
                            >
                              {vistaRestringida ? '••••••' : montoFormateado}
                            </td>

                            <td className="py-4 px-3 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  abrirModalEditar(m);
                                }}
                                className="px-3.5 py-1.5 rounded-xl border border-white/20 bg-white/5 text-white group-hover:border-[#EAB308] group-hover:bg-[#EAB308] group-hover:text-black text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                              >
                                Más info <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* MODAL GASTOS FIJOS MENSUALES Y OFICINA */}
      {modalGastosFijos &&
        montado &&
        createPortal(
          <div
            onClick={() => setModalGastosFijos(false)}
            className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#1A1A1A] border border-gray-800 rounded-2xl w-full max-w-2xl shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-base font-extrabold text-white">
                    Gastos Fijos Mensuales y de Oficina
                  </h2>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Cargá o editá los costos fijos del estudio para imputarlos en 1 clic a Finanzas
                    (sin afectar el costo de las obras)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalGastosFijos(false)}
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2.5">
                {gastosFijosPlantilla.map((item, idx) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 bg-[#121212] border border-gray-800 rounded-xl p-3 items-center"
                  >
                    <input
                      type="text"
                      value={item.concepto}
                      onChange={(e) =>
                        setGastosFijosPlantilla((prev) =>
                          prev.map((g, i) => (i === idx ? { ...g, concepto: e.target.value } : g))
                        )
                      }
                      placeholder="Ej. Alquiler estudio"
                      className="sm:col-span-5 bg-[#1A1A1A] border border-gray-700 rounded-lg px-2.5 py-2 text-xs text-white font-semibold"
                    />
                    <select
                      value={item.moneda}
                      onChange={(e) =>
                        setGastosFijosPlantilla((prev) =>
                          prev.map((g, i) =>
                            i === idx ? { ...g, moneda: e.target.value as 'ARS' | 'USD' } : g
                          )
                        )
                      }
                      className="sm:col-span-2 bg-[#1A1A1A] border border-gray-700 rounded-lg px-2 py-2 text-xs font-extrabold text-white"
                    >
                      <option value="ARS">ARS</option>
                      <option value="USD">USD</option>
                    </select>
                    <input
                      type="text"
                      value={item.importe}
                      onChange={(e) =>
                        setGastosFijosPlantilla((prev) =>
                          prev.map((g, i) => (i === idx ? { ...g, importe: e.target.value } : g))
                        )
                      }
                      placeholder="Importe"
                      className="sm:col-span-2 bg-[#1A1A1A] border border-gray-700 rounded-lg px-2.5 py-2 text-xs font-bold text-white"
                    />
                    <select
                      value={item.estado}
                      onChange={(e) =>
                        setGastosFijosPlantilla((prev) =>
                          prev.map((g, i) =>
                            i === idx
                              ? { ...g, estado: e.target.value as 'Abonado' | 'Resta abonar' }
                              : g
                          )
                        )
                      }
                      className="sm:col-span-2 bg-[#1A1A1A] border border-gray-700 rounded-lg px-2 py-2 text-xs text-white"
                    >
                      <option value="Resta abonar">Resta abonar</option>
                      <option value="Abonado">Abonado</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setGastosFijosPlantilla((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="sm:col-span-1 text-rose-400 hover:text-rose-300 flex justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  setGastosFijosPlantilla((prev) => [
                    ...prev,
                    {
                      id: String(Date.now()),
                      concepto: '',
                      categoria: 'Gastos Administrativos',
                      moneda: 'ARS',
                      importe: '',
                      estado: 'Resta abonar',
                    },
                  ])
                }
                className="text-xs font-bold text-[#D4EE36] hover:underline cursor-pointer"
              >
                + Agregar línea de gasto fijo
              </button>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-800">
                <button
                  type="button"
                  onClick={() => setModalGastosFijos(false)}
                  className="px-4 py-2 rounded-xl text-xs text-gray-300 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={guardandoGastosFijos}
                  onClick={registrarGastosFijosDelMes}
                  className="bg-[#D4EE36] hover:bg-[#c3de28] text-black px-5 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer"
                >
                  {guardandoGastosFijos
                    ? 'Registrando...'
                    : 'Registrar Gastos Fijos del Mes en Finanzas'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL EMISOR DE FACTURA ELECTRÓNICA */}
      <ModalEmitirFactura
        abierto={modalFactura}
        onClose={() => setModalFactura(false)}
        onEmitida={(msg) => {
          mostrarToast(msg);
          router.refresh();
        }}
        proyectos={proyectos}
        clientes={clientes}
        movimientosExistentes={movimientos}
      />

      {/* MODAL: NUEVO / EDITAR MOVIMIENTO FINANCIERO */}
      {modalAbierto &&
        montado &&
        createPortal(
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4">
            <div className="bg-[#1A1A1A] rounded-2xl border border-gray-800 w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
              <div className="px-6 pt-6 pb-4 flex justify-between items-start border-b border-gray-800">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    {movEditando
                      ? 'Detalle del Movimiento Financiero'
                      : 'Nuevo Movimiento Financiero'}
                  </h2>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Registro multimoneda imputado a Cajas y Bancos del estudio
                  </p>
                </div>
                <button
                  onClick={() => setModalAbierto(false)}
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={guardarMovimiento} className="px-6 py-5 overflow-y-auto space-y-4">
                <div className="grid grid-cols-2 bg-[#121212] border border-gray-800 rounded-xl p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => cambiarTipoMovimiento('Ingreso')}
                    className={`py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                      tipo === 'Ingreso'
                        ? 'bg-emerald-500 text-black shadow'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    + Ingreso / Honorario
                  </button>
                  <button
                    type="button"
                    onClick={() => cambiarTipoMovimiento('Egreso')}
                    className={`py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                      tipo === 'Egreso'
                        ? 'bg-rose-500 text-white shadow'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    − Egreso / Costo
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Categoría
                    </label>
                    <select
                      value={categoria}
                      onChange={(e) => setCategoria(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-700/80 rounded-lg px-3 py-2.5 text-sm text-white"
                    >
                      {(tipo === 'Ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS_EGRESO).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Nro. Factura / Recibo
                    </label>
                    <input
                      type="text"
                      value={comprobante}
                      onChange={(e) => setComprobante(e.target.value)}
                      placeholder="Ej. FAC-A-0001-00000189"
                      className="w-full bg-[#121212] border border-gray-700/80 rounded-lg px-3 py-2.5 text-sm text-white placeholder-gray-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                    Concepto / Detalle *
                  </label>
                  <input
                    type="text"
                    required
                    value={concepto}
                    onChange={(e) => setConcepto(e.target.value)}
                    placeholder="Ej. Certificación #02 Proyecto Ejecutivo Casa Terrazas"
                    className="w-full bg-[#121212] border border-gray-700/80 rounded-lg px-3 py-2.5 text-sm text-white placeholder-gray-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Moneda *
                    </label>
                    <select
                      value={moneda}
                      onChange={(e) => {
                        const m = e.target.value as 'USD' | 'ARS';
                        setMoneda(m);
                        setFormaPago(m === 'USD' ? 'Banco Galicia USD' : 'Banco Galicia ARS');
                        if (m === 'ARS') {
                          setMostrarMasDatos(true);
                          consultarDolarBna(fechaConversion || fecha, importe);
                        }
                      }}
                      className="w-full bg-[#121212] border border-gray-700/80 rounded-lg px-3 py-2.5 text-sm text-white"
                    >
                      <option value="USD">USD</option>
                      <option value="ARS">ARS</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Importe *
                    </label>
                    <input
                      type="text"
                      required
                      value={importe}
                      onChange={(e) => {
                        setImporte(e.target.value);
                        recalcularImporteUsd(e.target.value, valorUsd);
                      }}
                      placeholder="0,00"
                      className="w-full bg-[#121212] border border-gray-700/80 rounded-lg px-3 py-2.5 text-sm text-white font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Comprobante
                    </label>
                    <select
                      value={tipoComprobante}
                      onChange={(e) => setTipoComprobante(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-700/80 rounded-lg px-3 py-2.5 text-sm text-white"
                    >
                      <option value="Factura A">Factura A</option>
                      <option value="Factura de Crédito Electrónica MiPyME (FCE)">
                        FCE MiPyME A
                      </option>
                      <option value="Factura B">Factura B</option>
                      <option value="Factura C">Factura C</option>
                      <option value="Recibo">Recibo</option>
                      <option value="Remito">Remito</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Archivo PDF del Comprobante
                    </label>
                    <label className="border border-dashed border-[#EAB308]/60 hover:border-[#EAB308] bg-[#EAB308]/5 rounded-lg px-3 py-2.5 flex items-center justify-center gap-2 text-xs font-bold text-[#EAB308] cursor-pointer transition-colors">
                      {leyendoPdf || subiendoPdf ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{leyendoPdf ? 'Leyendo PDF...' : 'Subiendo...'}</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4" />
                          <span className="truncate">{archivoNombre || 'Cargar archivo PDF'}</span>
                        </>
                      )}
                      <input
                        type="file"
                        accept=".pdf,image/*"
                        onChange={manejarAdjuntoPdf}
                        className="hidden"
                      />
                    </label>
                    {archivoUrl && (
                      <div className="flex items-center justify-between text-[11px] mt-1.5 px-1">
                        <button
                          type="button"
                          onClick={() => abrirArchivoAdjunto(archivoUrl)}
                          className="text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FileText className="w-3 h-3" /> Ver comprobante
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setArchivoUrl('');
                            setArchivoNombre('');
                          }}
                          className="text-rose-400 hover:underline cursor-pointer"
                        >
                          Quitar
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Cuenta de Tesorería / Medio de pago
                    </label>
                    <select
                      value={formaPago}
                      onChange={(e) => setFormaPago(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-700/80 rounded-lg px-3 py-2.5 text-sm text-white font-bold"
                    >
                      {CUENTAS_TESORERIA_MB.map((cta) => (
                        <option key={cta.id} value={cta.nombre}>
                          {cta.nombre}
                        </option>
                      ))}
                      <option value="Cheque / E-Cheq">Cheque / E-Cheq</option>
                      <option value="Tarjeta de Crédito / Débito">Tarjeta de Crédito / Débito</option>
                    </select>
                  </div>
                </div>

                <div className="bg-[#141414] border border-gray-800 rounded-xl p-3.5 space-y-3">
                  <button
                    type="button"
                    onClick={() => setMostrarMasDatos(!mostrarMasDatos)}
                    className="w-full flex items-center justify-between text-xs font-bold text-white cursor-pointer"
                  >
                    <span>
                      {mostrarMasDatos ? '−' : '+'} Más datos (opcional){' '}
                      <span className="text-gray-400 font-normal">
                        conversión ARS a USD: fecha de cobro, valor USD e importe USD
                      </span>
                    </span>
                  </button>

                  {mostrarMasDatos && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                          Fecha de cobro
                        </label>
                        <input
                          type="date"
                          value={fechaConversion}
                          onChange={(e) => {
                            setFechaConversion(e.target.value);
                            consultarDolarBna(e.target.value, importe);
                          }}
                          className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white [color-scheme:dark]"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-[11px] font-semibold text-gray-300">
                            Valor USD
                          </label>
                          <button
                            type="button"
                            onClick={() => consultarDolarBna(fechaConversion || fecha, importe)}
                            disabled={consultandoBna}
                            className="text-[10px] font-bold text-[#EAB308] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw
                              className={`w-2.5 h-2.5 ${consultandoBna ? 'animate-spin' : ''}`}
                            />
                            Traer BNA
                          </button>
                        </div>
                        <input
                          type="text"
                          value={valorUsd}
                          onChange={(e) => {
                            const f = formatearMiles(e.target.value);
                            setValorUsd(f);
                            recalcularImporteUsd(importe, f);
                          }}
                          placeholder="Ej. 1.430"
                          className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                          Importe USD
                        </label>
                        <input
                          type="text"
                          value={importeUsd}
                          readOnly
                          placeholder="0,00"
                          className="w-full bg-[#121212] border border-[#EAB308]/40 rounded-lg px-3 py-2 text-xs font-extrabold text-[#EAB308]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Fecha *
                    </label>
                    <input
                      type="date"
                      required
                      value={fecha}
                      onChange={(e) => {
                        setFecha(e.target.value);
                        setFechaConversion(e.target.value);
                        if (moneda === 'ARS') consultarDolarBna(e.target.value, importe);
                      }}
                      className="w-full bg-[#121212] border border-gray-700/80 rounded-lg px-3 py-2.5 text-sm text-white [color-scheme:dark]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Corresponde al Proyecto (Opcional)
                    </label>
                    <select
                      value={proyectoCodigo}
                      onChange={(e) => seleccionarProyecto(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-700/80 rounded-lg px-3 py-2.5 text-sm text-white"
                    >
                      <option value="">General (Sin proyecto específico)</option>
                      {proyectos.map((p) => (
                        <option key={p.codigo} value={p.codigo}>
                          {p.codigo} · {p.nombre} ({p.estado || 'En Diseño'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Cliente (Opcional)
                    </label>
                    <select
                      value={clienteId}
                      onChange={(e) => setClienteId(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-700/80 rounded-lg px-3 py-2.5 text-sm text-white"
                    >
                      <option value="">Ninguno</option>
                      {clientes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.codigo ? `${c.codigo} - ` : ''}
                          {c.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Proveedor / Asesor (Opcional)
                    </label>
                    <select
                      value={proveedorNombre}
                      onChange={(e) => setProveedorNombre(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-700/80 rounded-lg px-3 py-2.5 text-sm text-white"
                    >
                      <option value="">Ninguno</option>
                      {proveedores.map((prov) => (
                        <option key={prov.id} value={prov.nombre}>
                          {prov.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">Estado</label>
                    <select
                      value={estado}
                      onChange={(e) => setEstado(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-700/80 rounded-lg px-3 py-2.5 text-sm text-white"
                    >
                      {ESTADOS_MOVIMIENTO.map((est) => (
                        <option key={est} value={est}>
                          {est}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                    Notas / Observaciones
                  </label>
                  <textarea
                    rows={2}
                    value={notas}
                    onChange={(e) => setNotas(e.target.value)}
                    placeholder="Medio de pago, cuenta bancaria, cuotas o aclaraciones..."
                    className="w-full bg-[#121212] border border-gray-700/80 rounded-lg px-3 py-2.5 text-sm text-white placeholder-gray-500 resize-none"
                  />
                </div>

                <div className="flex justify-between items-center pt-3 border-t border-gray-800/80">
                  <div>
                    {movEditando && (
                      <button
                        type="button"
                        onClick={eliminarMovimiento}
                        disabled={cargando}
                        className="text-red-500 hover:bg-red-500/15 px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" /> Enviar a papelera
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setModalAbierto(false)}
                      className="text-gray-300 hover:text-white px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={cargando}
                      className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-5 py-2.5 rounded-lg font-bold text-xs cursor-pointer"
                    >
                      {cargando
                        ? 'Guardando...'
                        : movEditando
                        ? 'Guardar Cambios'
                        : 'Registrar Movimiento'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL DE COMPRA CUANDO SE TOCA UN MOVIMIENTO ORIGINADO EN COMPRAS */}
      <ModalCompraPedido
        abierto={modalCompraAbierto}
        onClose={() => {
          setModalCompraAbierto(false);
          setCompraEditandoModal(null);
        }}
        onGuardado={(msg) => {
          mostrarToast(msg);
          router.refresh();
        }}
        compraEditando={compraEditandoModal}
        proyectos={proyectos}
        proveedores={proveedores}
      />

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