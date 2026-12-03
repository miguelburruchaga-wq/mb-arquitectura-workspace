"use client";

import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import {
  extraerItemsPresupuestoPdf,
  ItemPresupuestoDetectado,
} from '@/lib/leerFacturaPdf';
import VisorArchivoModal from '@/components/VisorArchivoModal';
import {
  X,
  Upload,
  Plus,
  Trash2,
  Loader2,
  ChevronDown,
  Sparkles,
  Printer,
  Building2,
  FileSpreadsheet,
  Eye,
  Link2,
} from 'lucide-react';

function formatearMilesDecimales(valorCrudo: string): string {
  const limpio = valorCrudo.replace(/[^\d,]/g, '');
  if (!limpio) return '';
  const partes = limpio.split(',');
  const enteros = partes[0].replace(/^0+(?=\d)/, '');
  const conPuntos = enteros.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (partes.length > 1) return `${conPuntos || '0'},${partes[1].slice(0, 2)}`;
  return conPuntos;
}

function parsearNum(valor: string | number): number {
  if (typeof valor === 'number') return valor;
  const s = String(valor || '').trim();
  if (!s) return 0;
  const normalizado = s.replace(/\./g, '').replace(',', '.');
  return parseFloat(normalizado) || 0;
}

function numATextoArg(n: number): string {
  if (!n) return '0,00';
  return n.toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const CONDICIONES_IVA = [
  'Responsable Inscripto',
  'Monotributista',
  'Exento',
  'Consumidor Final',
];

const ESTADOS_OC = ['Pendiente', 'Aprobada', 'Convertida en Compra', 'Cancelada'];

export default function ModalOrdenCompra({
  abierto,
  onClose,
  onGuardado,
  ocEditando = null,
  ordenesExistentes = [],
  proyectos = [],
  proveedores = [],
}: {
  abierto: boolean;
  onClose: () => void;
  onGuardado: (mensaje: string) => void;
  ocEditando?: any | null;
  ordenesExistentes?: any[];
  proyectos?: any[];
  proveedores?: any[];
}) {
  const [montado, setMontado] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [analizandoPresupuesto, setAnalizandoPresupuesto] = useState(false);
  const [infoLectura, setInfoLectura] = useState<string | null>(null);
  const [visorPrevio, setVisorPrevio] = useState(false);

  const [listaProveedores, setListaProveedores] = useState<any[]>(proveedores);
  const [dropAbierto, setDropAbierto] = useState<
    null | 'proyecto' | 'proveedor' | 'iva' | 'moneda' | 'estado'
  >(null);
  const refForm = useRef<HTMLFormElement>(null);

  const hoy = new Date().toISOString().split('T')[0];

  // Datos generales de la OC
  const [nroOc, setNroOc] = useState('');
  const [fecha, setFecha] = useState(hoy);
  const [proyectoCodigo, setProyectoCodigo] = useState('');
  const [moneda, setMoneda] = useState<'ARS' | 'USD'>('ARS');
  const [estadoOc, setEstadoOc] = useState('Pendiente');
  const [nroPresupuestoRef, setNroPresupuestoRef] = useState('');
  const [condicionesPago, setCondicionesPago] = useState('');
  const [lugarEntrega, setLugarEntrega] = useState('');

  // Datos fiscales y de contacto completos del proveedor
  const [razonSocial, setRazonSocial] = useState('');
  const [cuit, setCuit] = useState('');
  const [condicionIva, setCondicionIva] = useState('Responsable Inscripto');
  const [domicilio, setDomicilio] = useState('');
  const [emailProveedor, setEmailProveedor] = useState('');
  const [contactoProveedor, setContactoProveedor] = useState('');

  // Renglones de materiales
  const [items, setItems] = useState<ItemPresupuestoDetectado[]>([
    {
      id: 'init-1',
      cantidad: 1,
      unidad: 'un',
      descripcion: '',
      precioUnitario: 0,
      subtotal: 0,
    },
  ]);

  // Presupuesto adjunto
  const [archivoUrl, setArchivoUrl] = useState('');
  const [archivoNombre, setArchivoNombre] = useState('');

  useEffect(() => {
    setMontado(true);
  }, []);

  useEffect(() => {
    const handleClickAfuera = (e: MouseEvent) => {
      if (refForm.current && !refForm.current.contains(e.target as Node)) {
        setDropAbierto(null);
      }
    };
    document.addEventListener('mousedown', handleClickAfuera);
    return () => document.removeEventListener('mousedown', handleClickAfuera);
  }, []);

  const generarSiguienteCodigoOc = () => {
    const anio = new Date().getFullYear();
    const nums = ordenesExistentes
      .map((o) => {
        const m = String(o.nro_orden || '').match(/(\d+)$/);
        return m ? parseInt(m[1], 10) : 0;
      })
      .filter((n) => !Number.isNaN(n));
    const sig = (nums.length > 0 ? Math.max(...nums) : 0) + 1;
    return `OC-${anio}-${String(sig).padStart(2, '0')}`;
  };

  const aplicarDatosProveedor = (pr: any) => {
    setRazonSocial(pr.nombre || pr.razon_social || '');
    setCuit(pr.cuit || '');
    if (pr.condicion_iva) setCondicionIva(pr.condicion_iva);
    setDomicilio(pr.direccion || pr.domicilio || '');
    setEmailProveedor(pr.email || '');
    setContactoProveedor(pr.contacto || pr.telefono || '');
  };

  useEffect(() => {
    if (!abierto) return;
    setInfoLectura(null);
    setDropAbierto(null);

    // Traer todos los campos disponibles del proveedor desde Supabase
    supabase
      .from('proveedores')
      .select('*')
      .order('nombre', { ascending: true })
      .then(({ data }) => {
        if (Array.isArray(data) && data.length > 0) {
          setListaProveedores(data);
        }
      });

    if (ocEditando) {
      const det = ocEditando.detalle_oc || {};
      const provDet = det.proveedor_datos || {};
      setNroOc(ocEditando.nro_orden || generarSiguienteCodigoOc());
      setFecha(ocEditando.fecha || hoy);
      setProyectoCodigo(ocEditando.proyecto_codigo || '');
      setMoneda(String(ocEditando.moneda || 'ARS').toUpperCase() === 'USD' ? 'USD' : 'ARS');
      setEstadoOc(ocEditando.estado || 'Pendiente');
      setNroPresupuestoRef(det.nro_presupuesto || '');
      setCondicionesPago(det.condiciones_pago || ocEditando.notas || '');
      setLugarEntrega(det.lugar_entrega || '');

      setRazonSocial(provDet.razon_social || ocEditando.proveedor || '');
      setCuit(provDet.cuit || ocEditando.cuit || '');
      setCondicionIva(provDet.condicion_iva || 'Responsable Inscripto');
      setDomicilio(provDet.domicilio || '');
      setEmailProveedor(provDet.email || '');
      setContactoProveedor(provDet.contacto || '');

      if (Array.isArray(det.items) && det.items.length > 0) {
        setItems(det.items);
      } else {
        setItems([
          {
            id: 'edit-1',
            cantidad: 1,
            unidad: 'un',
            descripcion: ocEditando.concepto || '',
            precioUnitario: Number(ocEditando.importe || 0),
            subtotal: Number(ocEditando.importe || 0),
          },
        ]);
      }

      setArchivoUrl(ocEditando.archivo_url || '');
      setArchivoNombre(det.archivo_nombre || '');
    } else {
      setNroOc(generarSiguienteCodigoOc());
      setFecha(hoy);
      setProyectoCodigo(proyectos[0]?.codigo || '');
      setMoneda('ARS');
      setEstadoOc('Pendiente');
      setNroPresupuestoRef('');
      setCondicionesPago('');
      setLugarEntrega('');

      setRazonSocial('');
      setCuit('');
      setCondicionIva('Responsable Inscripto');
      setDomicilio('');
      setEmailProveedor('');
      setContactoProveedor('');

      setItems([
        {
          id: `new-${Date.now()}`,
          cantidad: 1,
          unidad: 'un',
          descripcion: '',
          precioUnitario: 0,
          subtotal: 0,
        },
      ]);
      setArchivoUrl('');
      setArchivoNombre('');
    }
  }, [abierto, ocEditando]);

  const proyectoSeleccionado = useMemo(
    () => proyectos.find((p) => p.codigo === proyectoCodigo),
    [proyectos, proyectoCodigo]
  );

  const proveedoresFiltrados = useMemo(() => {
    const q = razonSocial.trim().toLowerCase();
    if (!q) return listaProveedores;
    const matches = listaProveedores.filter(
      (p) =>
        String(p.nombre || '').toLowerCase().includes(q) ||
        String(p.cuit || '').toLowerCase().includes(q)
    );
    return matches.length > 0 ? matches : listaProveedores;
  }, [listaProveedores, razonSocial]);

  const totalOrdenCompra = useMemo(() => {
    return items.reduce((acc, it) => acc + Number(it.subtotal || 0), 0);
  }, [items]);

  if (!abierto || !montado) return null;

  const agregarRenglon = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        cantidad: 1,
        unidad: 'un',
        descripcion: '',
        precioUnitario: 0,
        subtotal: 0,
      },
    ]);
  };

  const actualizarRenglon = (
    id: string,
    campo: 'cantidad' | 'unidad' | 'descripcion' | 'precioUnitario',
    valor: string | number
  ) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const actualizado = { ...it, [campo]: valor };
        const cant = Number(actualizado.cantidad || 0);
        const pu = Number(actualizado.precioUnitario || 0);
        actualizado.subtotal = Math.round(cant * pu * 100) / 100;
        return actualizado;
      })
    );
  };

  const eliminarRenglon = (id: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.id !== id) : prev));
  };

  const procesarPresupuestoSubido = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalizandoPresupuesto(true);
    setInfoLectura(null);

    try {
      // Guardar archivo en Storage (si falla, respaldo DataURL)
      const ruta = `ordenes_compra/${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
      const { error } = await supabase.storage
        .from('documentos')
        .upload(ruta, file, { upsert: true });

      if (!error) {
        const { data } = supabase.storage.from('documentos').getPublicUrl(ruta);
        setArchivoUrl(data.publicUrl);
      } else {
        const reader = new FileReader();
        reader.onload = () => setArchivoUrl(String(reader.result || ''));
        reader.readAsDataURL(file);
      }
      setArchivoNombre(file.name);

      // Extraer materiales, cantidades, importes y cabecera del presupuesto
      const resultado = await extraerItemsPresupuestoPdf(file);
      const resumenDetectado: string[] = [];

      if (resultado.nroPresupuesto) {
        setNroPresupuestoRef(resultado.nroPresupuesto);
        resumenDetectado.push(`Presupuesto ${resultado.nroPresupuesto}`);
      }

      if (resultado.monedaDetectada) {
        setMoneda(resultado.monedaDetectada);
      }

      if (resultado.condicionesPago && !condicionesPago) {
        setCondicionesPago(resultado.condicionesPago);
      }

      if (resultado.cuitDetectado) {
        const cuitLimpio = resultado.cuitDetectado.replace(/\D/g, '');
        const provMatch = listaProveedores.find(
          (pr) => String(pr.cuit || '').replace(/\D/g, '') === cuitLimpio
        );
        if (provMatch) {
          aplicarDatosProveedor(provMatch);
          resumenDetectado.push(`Proveedor ${provMatch.nombre}`);
        } else {
          setCuit(resultado.cuitDetectado);
          if (resultado.proveedorSugerido && !razonSocial) {
            setRazonSocial(resultado.proveedorSugerido);
          }
          resumenDetectado.push(`CUIT ${resultado.cuitDetectado}`);
        }
      } else if (resultado.proveedorSugerido && !razonSocial) {
        const provNombreMatch = listaProveedores.find((pr) =>
          String(pr.nombre || '')
            .toLowerCase()
            .includes(resultado.proveedorSugerido!.toLowerCase())
        );
        if (provNombreMatch) {
          aplicarDatosProveedor(provNombreMatch);
          resumenDetectado.push(`Proveedor ${provNombreMatch.nombre}`);
        } else {
          setRazonSocial(resultado.proveedorSugerido);
        }
      }

      if (resultado.items.length > 0) {
        setItems(resultado.items);
        resumenDetectado.push(`${resultado.items.length} materiales cargados`);
      }

      if (resumenDetectado.length > 0) {
        setInfoLectura(`Presupuesto procesado: ${resumenDetectado.join(' · ')}`);
      } else {
        setInfoLectura(
          'Archivo adjuntado. No se detectaron renglones tabulados automáticamente; podés cargarlos manualmente abajo.'
        );
      }
    } finally {
      setAnalizandoPresupuesto(false);
    }
  };

  const imprimirOrdenCompraPdf = () => {
    const ventana = window.open('', '_blank', 'width=1000,height=850');
    if (!ventana) return;

    const filasItems = items
      .filter((it) => it.descripcion.trim())
      .map(
        (it, idx) => `
        <tr>
          <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:center;">${idx + 1}</td>
          <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:center;font-weight:700;">${
            it.cantidad
          } ${it.unidad}</td>
          <td style="border:1px solid #d1d5db;padding:6px 8px;">${it.descripcion}</td>
          <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">${moneda} $ ${numATextoArg(
          it.precioUnitario
        )}</td>
          <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;font-weight:700;">${moneda} $ ${numATextoArg(
          it.subtotal
        )}</td>
        </tr>
      `
      )
      .join('');

    ventana.document.write(`
      <html>
        <head>
          <title>Orden de Compra ${nroOc} · MB Arquitectura SA</title>
          <style>
            @page { size: A4; margin: 14mm; }
            body { font-family: Arial, sans-serif; color: #111827; font-size: 11px; }
            table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          </style>
        </head>
        <body>
          <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:10px;">
            <div>
              <h1 style="margin:0;font-size:20px;letter-spacing:0.5px;">ORDEN DE COMPRA</h1>
              <p style="margin:3px 0 0;font-size:12px;font-weight:700;">MB Arquitectura SA</p>
              <p style="margin:2px 0 0;font-size:10px;color:#4b5563;">CUIT: 30-71624594-9 · Buenos Aires, Argentina</p>
            </div>
            <div style="text-align:right;">
              <div style="font-size:16px;font-weight:800;">N° ${nroOc}</div>
              <div style="margin-top:3px;">Fecha: <strong>${fecha.split('-').reverse().join('/')}</strong></div>
              ${
                nroPresupuestoRef
                  ? `<div>Ref. Presupuesto: <strong>${nroPresupuestoRef}</strong></div>`
                  : ''
              }
              <div>Obra: <strong>${
                proyectoSeleccionado
                  ? `${proyectoSeleccionado.codigo} · ${proyectoSeleccionado.nombre}`
                  : 'General del Estudio'
              }</strong></div>
            </div>
          </div>

          <div style="margin-top:12px;border:1px solid #d1d5db;border-radius:6px;padding:10px;background:#f9fafb;">
            <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#4b5563;margin-bottom:6px;">Datos del Proveedor</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 16px;">
              <div><strong>Razón Social:</strong> ${razonSocial || '—'}</div>
              <div><strong>CUIT:</strong> ${cuit || '—'}</div>
              <div><strong>Condición IVA:</strong> ${condicionIva || '—'}</div>
              <div><strong>Contacto / Tel.:</strong> ${contactoProveedor || '—'}</div>
              <div><strong>Domicilio:</strong> ${domicilio || '—'}</div>
              <div><strong>E-mail:</strong> ${emailProveedor || '—'}</div>
            </div>
          </div>

          <table>
            <thead>
              <tr style="background:#f3f4f6;">
                <th style="border:1px solid #d1d5db;padding:6px;width:36px;">#</th>
                <th style="border:1px solid #d1d5db;padding:6px;width:85px;">CANTIDAD</th>
                <th style="border:1px solid #d1d5db;padding:6px;text-align:left;">DESCRIPCIÓN / MATERIAL</th>
                <th style="border:1px solid #d1d5db;padding:6px;width:115px;text-align:right;">P. UNITARIO</th>
                <th style="border:1px solid #d1d5db;padding:6px;width:120px;text-align:right;">SUBTOTAL</th>
              </tr>
            </thead>
            <tbody>
              ${filasItems}
            </tbody>
            <tfoot>
              <tr style="background:#fef9c3;">
                <td colspan="4" style="border:1px solid #d1d5db;padding:8px;text-align:right;font-weight:800;font-size:12px;">TOTAL ORDEN DE COMPRA</td>
                <td style="border:1px solid #d1d5db;padding:8px;text-align:right;font-weight:800;font-size:13px;">${moneda} $ ${numATextoArg(
      totalOrdenCompra
    )}</td>
              </tr>
            </tfoot>
          </table>

          ${
            condicionesPago || lugarEntrega
              ? `<div style="margin-top:12px;font-size:10px;color:#374151;">
                  ${condicionesPago ? `<div><strong>Condiciones de pago / notas:</strong> ${condicionesPago}</div>` : ''}
                  ${lugarEntrega ? `<div style="margin-top:3px;"><strong>Lugar / Plazo de entrega:</strong> ${lugarEntrega}</div>` : ''}
                </div>`
              : ''
          }

          <div style="margin-top:42px;display:flex;justify-content:space-between;padding:0 30px;">
            <div style="border-top:1px solid #6b7280;width:200px;text-align:center;padding-top:4px;font-size:10px;">Autorizado por MB Arquitectura SA</div>
            <div style="border-top:1px solid #6b7280;width:200px;text-align:center;padding-top:4px;font-size:10px;">Conformidad Proveedor</div>
          </div>

          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    ventana.document.close();
  };

  const guardarOrdenCompra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cargando) return;
    setCargando(true);

    try {
      const itemsValidos = items.filter((it) => it.descripcion.trim().length > 0);
      if (itemsValidos.length === 0) {
        alert('Agregá al menos un material o ítem en la Orden de Compra.');
        setCargando(false);
        return;
      }

      const proveedorFinal = razonSocial.trim() || 'Proveedor general';
      const proy = proyectos.find((p) => p.codigo === proyectoCodigo);
      const conceptoResumen =
        itemsValidos.length === 1
          ? `${itemsValidos[0].cantidad} ${itemsValidos[0].unidad} · ${itemsValidos[0].descripcion}`
          : `${itemsValidos[0].descripcion} (+${itemsValidos.length - 1} ítems)`;

      const cotizacionRef = 1450;
      const impUsd =
        moneda === 'USD'
          ? totalOrdenCompra
          : Math.round((totalOrdenCompra / cotizacionRef) * 100) / 100;

      const detalleOcPayload = {
        nro_presupuesto: nroPresupuestoRef.trim() || null,
        condiciones_pago: condicionesPago.trim() || null,
        lugar_entrega: lugarEntrega.trim() || null,
        archivo_nombre: archivoNombre || null,
        proveedor_datos: {
          razon_social: proveedorFinal,
          cuit: cuit.trim() || null,
          condicion_iva: condicionIva,
          domicilio: domicilio.trim() || null,
          email: emailProveedor.trim() || null,
          contacto: contactoProveedor.trim() || null,
        },
        items: itemsValidos,
      };

      const payload: Record<string, any> = {
        proyecto_codigo: proy?.codigo || proyectoCodigo || null,
        proyecto_nombre: proy?.nombre || null,
        proveedor: proveedorFinal,
        cuit: cuit.trim() || null,
        concepto: conceptoResumen,
        nro_orden: nroOc.trim() || generarSiguienteCodigoOc(),
        tipo_comprobante: 'Orden de Compra',
        fecha,
        moneda,
        importe: totalOrdenCompra,
        valor_usd: cotizacionRef,
        importe_usd: impUsd,
        estado: estadoOc,
        archivo_url: archivoUrl.trim() || null,
        notas: condicionesPago.trim() || null,
        detalle_oc: detalleOcPayload,
      };

      if (ocEditando) {
        const { error } = await supabase
          .from('compras')
          .update(payload)
          .eq('id', ocEditando.id);
        if (error) {
          alert('Error al actualizar Orden de Compra: ' + error.message);
          return;
        }
      } else {
        const { error } = await supabase.from('compras').insert([payload]);
        if (error) {
          alert('Error al guardar Orden de Compra: ' + error.message);
          return;
        }
      }

      onClose();
      onGuardado(
        ocEditando
          ? `Orden de Compra ${nroOc} actualizada`
          : `Orden de Compra ${nroOc} emitida (disponible para vincular al cargar compra)`
      );
    } finally {
      setCargando(false);
    }
  };

  return (
    <>
      {createPortal(
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4 backdrop-blur-sm">
          <div className="bg-[#161616] border border-gray-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
            {/* ENCABEZADO */}
            <div className="px-6 pt-5 pb-4 border-b border-gray-800/80 flex flex-wrap justify-between items-center gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-extrabold text-white">
                    {ocEditando ? `Editar Orden de Compra · ${nroOc}` : 'Nueva Orden de Compra'}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-md bg-[#EAB308]/15 border border-[#EAB308]/40 text-[#EAB308] text-xs font-extrabold">
                    {nroOc}
                  </span>
                </div>
                <p className="text-xs text-gray-400 mt-0.5">
                  Subí un presupuesto para autocompletar materiales o cargalos manualmente
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={imprimirOrdenCompraPdf}
                  className="px-3 py-2 rounded-xl bg-[#222] hover:bg-gray-800 border border-gray-700 text-xs font-bold text-gray-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#EAB308]" /> Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-8 h-8 rounded-full bg-[#222] hover:bg-gray-800 text-gray-400 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form
              ref={refForm}
              onSubmit={guardarOrdenCompra}
              className="px-6 py-5 overflow-y-auto space-y-5"
            >
              {/* 1. CARGA DE PRESUPUESTO AUTOMÁTICA */}
              <div className="bg-[#1C1C1C] border border-gray-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <FileSpreadsheet className="w-4 h-4 text-[#D4EE36]" />
                      Cargar Presupuesto del Proveedor (Autocompletado de Materiales)
                    </div>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Subí el presupuesto en PDF o foto para extraer renglones, cantidades, precios y datos fiscales, o completalos manualmente abajo.
                    </p>
                  </div>

                  {archivoUrl && (
                    <button
                      type="button"
                      onClick={() => setVisorPrevio(true)}
                      className="px-3 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/40 text-sky-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Ver presupuesto
                    </button>
                  )}
                </div>

                <label className="border-2 border-dashed border-gray-700 hover:border-[#D4EE36] rounded-xl p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-colors bg-[#141414]">
                  {analizandoPresupuesto ? (
                    <Loader2 className="w-6 h-6 text-[#D4EE36] animate-spin mb-1" />
                  ) : (
                    <Upload className="w-6 h-6 text-[#D4EE36] mb-1" />
                  )}
                  <span className="text-xs font-extrabold text-[#D4EE36]">
                    {analizandoPresupuesto
                      ? 'Leyendo presupuesto y extrayendo materiales...'
                      : 'Seleccionar presupuesto (PDF o Imagen JPG/PNG)'}
                  </span>
                  <span className="text-[11px] text-gray-400 mt-0.5">
                    {archivoNombre
                      ? `Archivo cargado: ${archivoNombre}`
                      : 'Si el proveedor no envió presupuesto físico, omití este paso y cargá los ítems abajo'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    onChange={procesarPresupuestoSubido}
                    className="hidden"
                  />
                </label>

                {infoLectura && (
                  <div className="bg-emerald-950/60 border border-emerald-700/50 rounded-xl px-3.5 py-2 text-xs text-emerald-300 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 flex-shrink-0" />
                    <span>{infoLectura}</span>
                  </div>
                )}
              </div>

              {/* 2. PROYECTO / OBRA + NRO OC + FECHA + ESTADO */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 relative z-40">
                <div className="md:col-span-5 relative">
                  <label className="block text-xs font-bold text-gray-200 mb-1.5">
                    Proyecto / Obra Destino <span className="text-[#EAB308]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setDropAbierto((prev) => (prev === 'proyecto' ? null : 'proyecto'))
                    }
                    className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-3.5 py-2.5 text-left flex items-center justify-between cursor-pointer"
                  >
                    <span className="text-xs font-extrabold text-white truncate">
                      {proyectoSeleccionado
                        ? `${proyectoSeleccionado.codigo} · ${proyectoSeleccionado.nombre}`
                        : 'General del Estudio'}
                    </span>
                    <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  </button>

                  {dropAbierto === 'proyecto' && (
                    <div className="absolute left-0 right-0 mt-1.5 bg-[#1C1C1C] border border-gray-700 rounded-2xl shadow-2xl py-1.5 z-[210] max-h-56 overflow-y-auto">
                      <button
                        type="button"
                        onClick={() => {
                          setProyectoCodigo('');
                          setDropAbierto(null);
                        }}
                        className="w-full px-4 py-2 text-left text-xs text-gray-300 hover:bg-white/5 cursor-pointer"
                      >
                        General del Estudio
                      </button>
                      {proyectos.map((p) => (
                        <button
                          key={p.codigo}
                          type="button"
                          onClick={() => {
                            setProyectoCodigo(p.codigo);
                            setDropAbierto(null);
                          }}
                          className="w-full px-4 py-2 text-left text-xs hover:bg-white/5 cursor-pointer"
                        >
                          <span className="font-extrabold text-[#D4EE36] mr-2">{p.codigo}</span>
                          <span className="font-bold text-white">{p.nombre}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-gray-200 mb-1.5">N° Orden</label>
                  <input
                    type="text"
                    required
                    value={nroOc}
                    onChange={(e) => setNroOc(e.target.value)}
                    className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-3 py-2.5 text-xs font-extrabold text-[#EAB308]"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-gray-200 mb-1.5">Fecha</label>
                  <input
                    type="date"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                    className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-2.5 py-2.5 text-xs text-white [color-scheme:dark]"
                  />
                </div>

                <div className="md:col-span-3 relative">
                  <label className="block text-xs font-bold text-gray-200 mb-1.5">Estado OC</label>
                  <button
                    type="button"
                    onClick={() =>
                      setDropAbierto((prev) => (prev === 'estado' ? null : 'estado'))
                    }
                    className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-3 py-2.5 text-xs font-bold text-white flex items-center justify-between cursor-pointer"
                  >
                    <span className="truncate">{estadoOc}</span>
                    <ChevronDown className="w-4 h-4 text-gray-400" />
                  </button>
                  {dropAbierto === 'estado' && (
                    <div className="absolute left-0 right-0 mt-1.5 bg-[#1C1C1C] border border-gray-700 rounded-2xl shadow-2xl py-1.5 z-[210]">
                      {ESTADOS_OC.map((est) => (
                        <button
                          key={est}
                          type="button"
                          onClick={() => {
                            setEstadoOc(est);
                            setDropAbierto(null);
                          }}
                          className="w-full px-4 py-2 text-left text-xs font-bold text-white hover:bg-white/5 cursor-pointer"
                        >
                          {est}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 3. FICHA COMPLETA DEL PROVEEDOR */}
              <div className="bg-[#1C1C1C] border border-gray-800 rounded-2xl p-4 space-y-3 relative z-30">
                <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-[#EAB308]" />
                  Datos del Proveedor (Autocompletado desde directorio o editable)
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  {/* Razón Social */}
                  <div className="md:col-span-6 relative">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Razón Social <span className="text-[#EAB308]">*</span>
                    </label>
                    <div className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                      <input
                        type="text"
                        required
                        value={razonSocial}
                        onFocus={() => setDropAbierto('proveedor')}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRazonSocial(val);
                          setDropAbierto('proveedor');
                          const exacto = listaProveedores.find(
                            (p) => String(p.nombre || '').toLowerCase() === val.trim().toLowerCase()
                          );
                          if (exacto) aplicarDatosProveedor(exacto);
                        }}
                        placeholder="Seleccioná o escribí Razón Social..."
                        className="w-full bg-transparent text-xs font-semibold text-white outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDropAbierto((prev) => (prev === 'proveedor' ? null : 'proveedor'))
                        }
                        className="text-gray-400 hover:text-white cursor-pointer"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>

                    {dropAbierto === 'proveedor' && (
                      <div className="absolute left-0 right-0 mt-1.5 bg-[#181818] border border-gray-700 rounded-2xl shadow-2xl py-1.5 z-[210] max-h-56 overflow-y-auto">
                        {proveedoresFiltrados.length === 0 ? (
                          <div className="px-4 py-2.5 text-xs text-gray-400">
                            Sin coincidencias; se guardará con los datos ingresados.
                          </div>
                        ) : (
                          proveedoresFiltrados.map((pr) => (
                            <button
                              key={pr.id}
                              type="button"
                              onClick={() => {
                                aplicarDatosProveedor(pr);
                                setDropAbierto(null);
                              }}
                              className="w-full px-4 py-2 text-left hover:bg-white/5 cursor-pointer flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold text-white truncate">
                                  {pr.nombre}
                                </div>
                                <div className="text-[10px] text-gray-400 truncate">
                                  {pr.rubro || 'Proveedor'} {pr.direccion ? `· ${pr.direccion}` : ''}
                                </div>
                              </div>
                              <span className="text-[11px] text-[#EAB308] font-bold flex-shrink-0">
                                {pr.cuit || ''}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* CUIT */}
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">CUIT</label>
                    <input
                      type="text"
                      value={cuit}
                      onChange={(e) => setCuit(e.target.value)}
                      placeholder="30-XXXXXXXX-X"
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>

                  {/* Condición IVA */}
                  <div className="md:col-span-3 relative">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Cond. IVA
                    </label>
                    <button
                      type="button"
                      onClick={() => setDropAbierto((prev) => (prev === 'iva' ? null : 'iva'))}
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs font-semibold text-white flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">{condicionIva}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
                    </button>
                    {dropAbierto === 'iva' && (
                      <div className="absolute left-0 right-0 mt-1 bg-[#181818] border border-gray-700 rounded-xl shadow-2xl py-1 z-[210]">
                        {CONDICIONES_IVA.map((iva) => (
                          <button
                            key={iva}
                            type="button"
                            onClick={() => {
                              setCondicionIva(iva);
                              setDropAbierto(null);
                            }}
                            className="w-full px-3 py-1.5 text-left text-xs text-white hover:bg-white/5 cursor-pointer"
                          >
                            {iva}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Domicilio */}
                  <div className="md:col-span-5">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Domicilio
                    </label>
                    <input
                      type="text"
                      value={domicilio}
                      onChange={(e) => setDomicilio(e.target.value)}
                      placeholder="Dirección comercial / depósito"
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>

                  {/* E-mail */}
                  <div className="md:col-span-4">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">E-mail</label>
                    <input
                      type="email"
                      value={emailProveedor}
                      onChange={(e) => setEmailProveedor(e.target.value)}
                      placeholder="ventas@proveedor.com"
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>

                  {/* Contacto */}
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Contacto / Tel.
                    </label>
                    <input
                      type="text"
                      value={contactoProveedor}
                      onChange={(e) => setContactoProveedor(e.target.value)}
                      placeholder="Nombre / Teléfono"
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
              </div>

              {/* 4. DETALLE DE MATERIALES / ÍTEMS DE LA ORDEN DE COMPRA */}
              <div className="bg-[#1C1C1C] border border-gray-800 rounded-2xl p-4 space-y-3 relative z-20">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div className="text-xs font-extrabold text-white">
                    Detalle de Materiales y Precios ({items.length})
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={moneda}
                      onChange={(e) => setMoneda(e.target.value as 'ARS' | 'USD')}
                      className="bg-[#141414] border border-gray-700 rounded-xl px-2.5 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                    >
                      <option value="ARS">Moneda: ARS ($)</option>
                      <option value="USD">Moneda: USD (U$S)</option>
                    </select>

                    <button
                      type="button"
                      onClick={agregarRenglon}
                      className="bg-[#D4EE36] hover:bg-[#c3de28] text-black px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" /> Agregar material
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead>
                      <tr className="border-b border-gray-800 text-[10px] font-bold uppercase text-gray-400">
                        <th className="py-2 px-1.5 w-20">CANT.</th>
                        <th className="py-2 px-1.5 w-20">UNIDAD</th>
                        <th className="py-2 px-1.5">MATERIAL / DESCRIPCIÓN</th>
                        <th className="py-2 px-1.5 w-32 text-right">PRECIO UNIT.</th>
                        <th className="py-2 px-1.5 w-32 text-right">SUBTOTAL</th>
                        <th className="py-2 px-1 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800/70 text-xs">
                      {items.map((it) => (
                        <tr key={it.id}>
                          <td className="py-2 px-1">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={it.cantidad || ''}
                              onChange={(e) =>
                                actualizarRenglon(it.id, 'cantidad', parseFloat(e.target.value) || 0)
                              }
                              className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2 py-1.5 text-xs font-bold text-white text-center"
                            />
                          </td>
                          <td className="py-2 px-1">
                            <input
                              type="text"
                              value={it.unidad}
                              onChange={(e) => actualizarRenglon(it.id, 'unidad', e.target.value)}
                              placeholder="un / m²"
                              className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2 py-1.5 text-xs text-gray-200 text-center"
                            />
                          </td>
                          <td className="py-2 px-1">
                            <input
                              type="text"
                              required
                              value={it.descripcion}
                              onChange={(e) =>
                                actualizarRenglon(it.id, 'descripcion', e.target.value)
                              }
                              placeholder="Ej. Cemento Portland Avellaneda x 50 kg"
                              className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                            />
                          </td>
                          <td className="py-2 px-1">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={it.precioUnitario || ''}
                              onChange={(e) =>
                                actualizarRenglon(
                                  it.id,
                                  'precioUnitario',
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              placeholder="0.00"
                              className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white text-right"
                            />
                          </td>
                          <td className="py-2 px-1.5 text-right font-extrabold text-[#EAB308]">
                            {moneda} ${numATextoArg(it.subtotal)}
                          </td>
                          <td className="py-2 px-1 text-center">
                            <button
                              type="button"
                              onClick={() => eliminarRenglon(it.id)}
                              className="p-1 text-gray-400 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="pt-3 border-t border-gray-800 flex flex-wrap justify-between items-center gap-3">
                  <span className="text-[11px] text-gray-400">
                    No suma como gasto en Finanzas hasta vincularla al cargar la factura de compra.
                  </span>
                  <div className="bg-[#141414] border border-[#EAB308]/40 rounded-xl px-4 py-2 text-right">
                    <span className="text-[10px] font-bold uppercase text-gray-400 mr-2">
                      TOTAL ORDEN DE COMPRA:
                    </span>
                    <span className="text-sm font-extrabold text-[#EAB308]">
                      {moneda} $ {numATextoArg(totalOrdenCompra)}
                    </span>
                  </div>
                </div>
              </div>

              {/* 5. CONDICIONES COMERCIALES Y ENLACE DRIVE OPCIONAL */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 relative z-10">
                <div>
                  <label className="block text-xs font-bold text-gray-200 mb-1">
                    Ref. N° Presupuesto
                  </label>
                  <input
                    type="text"
                    value={nroPresupuestoRef}
                    onChange={(e) => setNroPresupuestoRef(e.target.value)}
                    placeholder="Ej. PRES-0412"
                    className="w-full bg-[#1C1C1C] border border-gray-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-200 mb-1">
                    Condiciones de Pago
                  </label>
                  <input
                    type="text"
                    value={condicionesPago}
                    onChange={(e) => setCondicionesPago(e.target.value)}
                    placeholder="Ej. Transferencia 50% anticipo / 50% entrega"
                    className="w-full bg-[#1C1C1C] border border-gray-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-200 mb-1 flex items-center gap-1">
                    <Link2 className="w-3 h-3 text-[#EAB308]" /> Enlace Drive Presupuesto
                  </label>
                  <input
                    type="text"
                    value={archivoUrl.startsWith('data:') ? '' : archivoUrl}
                    onChange={(e) => setArchivoUrl(e.target.value)}
                    placeholder={
                      archivoUrl.startsWith('data:') ? 'Archivo adjunto ✓' : 'https://drive.google.com/...'
                    }
                    className="w-full bg-[#1C1C1C] border border-gray-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              {/* PIE DE ACCIONES */}
              <div className="flex justify-end items-center gap-2 pt-3 border-t border-gray-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-300 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={cargando}
                  className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-5 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {cargando ? 'Guardando...' : 'Guardar Orden de Compra'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      <VisorArchivoModal
        abierto={visorPrevio}
        url={archivoUrl}
        titulo={archivoNombre || `Presupuesto · ${nroOc}`}
        onClose={() => setVisorPrevio(false)}
      />
    </>
  );
}