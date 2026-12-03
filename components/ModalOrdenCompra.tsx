"use client";

import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import {
  extraerItemsPresupuestoPdf,
  ItemPresupuestoDetectado,
  ImpuestosPresupuestoDetectados,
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
  Receipt,
  Truck,
  ShieldCheck,
} from 'lucide-react';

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

const FORMAS_PAGO_OPCIONES = [
  'Contado / Transferencia inmediata',
  'Transferencia 7 días',
  'Transferencia 15 días',
  'Cuenta Corriente 30 días',
  'Cuenta Corriente 60 días',
  '50% Anticipo / 50% contra entrega',
  'Cheque / E-Cheq 30-60 días',
  'Otra condición acordada',
];

const MODALIDADES_FLETE_OPCIONES = [
  'Incluido en el precio (Bonificado)',
  'A cargo de MB Arquitectura SA',
  'Retira MB Arquitectura en depósito',
  'A cotizar / Según remito',
];

const VALIDEZ_OFERTA_OPCIONES = [
  '48 horas',
  '7 días corridos',
  '15 días corridos',
  '30 días corridos',
  'Precio cerrado / Acopio',
];

const NIVELES_AUTORIZACION_MONTO = [
  'Dirección de Obra / Jefe de Obra (hasta USD 2.500)',
  'Administración y Compras (hasta USD 10.000)',
  'Titular / Dirección General — Alejandro Fego (Sin límite de monto)',
];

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
  const [listaEquipo, setListaEquipo] = useState<any[]>([]);

  const [dropAbierto, setDropAbierto] = useState<
    | null
    | 'proyecto'
    | 'proveedor'
    | 'iva'
    | 'estado'
    | 'forma_pago'
    | 'flete'
    | 'validez'
    | 'solicita'
    | 'autoriza_nivel'
    | 'autoriza_persona'
  >(null);
  const refForm = useRef<HTMLFormElement>(null);

  const hoy = new Date().toISOString().split('T')[0];

  const [nroOc, setNroOc] = useState('');
  const [fecha, setFecha] = useState(hoy);
  const [proyectoCodigo, setProyectoCodigo] = useState('');
  const [moneda, setMoneda] = useState<'ARS' | 'USD'>('ARS');
  const [estadoOc, setEstadoOc] = useState('Pendiente');
  const [nroPresupuestoRef, setNroPresupuestoRef] = useState('');

  // Condiciones comerciales
  const [formaPago, setFormaPago] = useState('Contado / Transferencia inmediata');
  const [lugarEntrega, setLugarEntrega] = useState('');
  const [modalidadFlete, setModalidadFlete] = useState('Incluido en el precio (Bonificado)');
  const [costoFlete, setCostoFlete] = useState<number>(0);
  const [validezOferta, setValidezOferta] = useState('15 días corridos');
  const [observacionesComerciales, setObservacionesComerciales] = useState('');

  // Firmas de aprobación internas
  const [solicitadoPor, setSolicitadoPor] = useState('');
  const [nivelAutorizacion, setNivelAutorizacion] = useState(NIVELES_AUTORIZACION_MONTO[2]);
  const [autorizadoPor, setAutorizadoPor] = useState('');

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
      unidad: 'C/U',
      descripcion: '',
      precioUnitario: 0,
      subtotal: 0,
    },
  ]);

  // Impuestos y percepciones
  const [impuestos, setImpuestos] = useState<ImpuestosPresupuestoDetectados>({
    iva21: 0,
    iva105: 0,
    iibb: 0,
    retenciones: 0,
    otrosImpuestos: 0,
  });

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

  // Filtrar personal administrativo (y titular/dirección) del equipo para "Autoriza la Compra"
  const equipoAdministrativo = useMemo(() => {
    const filtrados = listaEquipo.filter((eq) => {
      const rol = String(eq.rol || '').toLowerCase();
      return (
        rol.includes('admin') ||
        rol.includes('titular') ||
        rol.includes('direc') ||
        rol.includes('compra') ||
        rol.includes('geren')
      );
    });
    return filtrados.length > 0 ? filtrados : listaEquipo;
  }, [listaEquipo]);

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

    Promise.all([
      supabase.from('proveedores').select('*').order('nombre', { ascending: true }),
      supabase.from('equipo').select('id, nombre, rol').order('nombre', { ascending: true }),
    ]).then(([resProv, resEq]) => {
      if (Array.isArray(resProv.data) && resProv.data.length > 0) {
        setListaProveedores(resProv.data);
      }
      if (Array.isArray(resEq.data) && resEq.data.length > 0) {
        setListaEquipo(resEq.data);
        if (!ocEditando) {
          setSolicitadoPor((prev) => prev || resEq.data?.[0]?.nombre || 'Alejandro Fego');
          const adminDefault = resEq.data.find((eq: any) => {
            const r = String(eq.rol || '').toLowerCase();
            return r.includes('admin') || r.includes('titular');
          });
          setAutorizadoPor((prev) => prev || adminDefault?.nombre || 'Alejandro Fego');
        }
      }
    });

    if (ocEditando) {
      const det = ocEditando.detalle_oc || {};
      const provDet = det.proveedor_datos || {};
      const impDet = det.impuestos || {};
      const condDet = det.condiciones_comerciales || {};
      const firmasDet = det.firmas_aprobacion || {};

      setNroOc(ocEditando.nro_orden || generarSiguienteCodigoOc());
      setFecha(ocEditando.fecha || hoy);
      setProyectoCodigo(ocEditando.proyecto_codigo || '');
      setMoneda(String(ocEditando.moneda || 'ARS').toUpperCase() === 'USD' ? 'USD' : 'ARS');
      setEstadoOc(ocEditando.estado || 'Pendiente');
      setNroPresupuestoRef(det.nro_presupuesto || '');

      setFormaPago(condDet.forma_pago || det.condiciones_pago || 'Contado / Transferencia inmediata');
      setLugarEntrega(condDet.lugar_entrega || det.lugar_entrega || '');
      setModalidadFlete(condDet.modalidad_flete || 'Incluido en el precio (Bonificado)');
      setCostoFlete(Number(condDet.costo_flete || 0));
      setValidezOferta(condDet.validez_oferta || '15 días corridos');
      setObservacionesComerciales(condDet.observaciones || '');

      setSolicitadoPor(firmasDet.solicitado_por || 'Alejandro Fego');
      setNivelAutorizacion(firmasDet.nivel_autorizacion || NIVELES_AUTORIZACION_MONTO[2]);
      setAutorizadoPor(firmasDet.autorizado_por || 'Alejandro Fego');

      setRazonSocial(provDet.razon_social || ocEditando.proveedor || '');
      setCuit(provDet.cuit || ocEditando.cuit || '');
      setCondicionIva(provDet.condicion_iva || 'Responsable Inscripto');
      setDomicilio(provDet.domicilio || '');
      setEmailProveedor(provDet.email || '');
      setContactoProveedor(provDet.contacto || '');

      setImpuestos({
        iva21: Number(impDet.iva21 || 0),
        iva105: Number(impDet.iva105 || 0),
        iibb: Number(impDet.iibb || 0),
        retenciones: Number(impDet.retenciones || 0),
        otrosImpuestos: Number(impDet.otrosImpuestos || 0),
      });

      if (Array.isArray(det.items) && det.items.length > 0) {
        setItems(det.items);
      } else {
        setItems([
          {
            id: 'edit-1',
            cantidad: 1,
            unidad: 'C/U',
            descripcion: ocEditando.concepto || '',
            precioUnitario: Number(ocEditando.importe || 0),
            subtotal: Number(ocEditando.importe || 0),
          },
        ]);
      }

      setArchivoUrl(ocEditando.archivo_url || '');
      setArchivoNombre(det.archivo_nombre || '');
    } else {
      const proyDefault = proyectos[0];
      setNroOc(generarSiguienteCodigoOc());
      setFecha(hoy);
      setProyectoCodigo(proyDefault?.codigo || '');
      setMoneda('ARS');
      setEstadoOc('Pendiente');
      setNroPresupuestoRef('');

      setFormaPago('Contado / Transferencia inmediata');
      setLugarEntrega(proyDefault?.ubicacion || '');
      setModalidadFlete('Incluido en el precio (Bonificado)');
      setCostoFlete(0);
      setValidezOferta('15 días corridos');
      setObservacionesComerciales('');

      setSolicitadoPor('Alejandro Fego');
      setNivelAutorizacion(NIVELES_AUTORIZACION_MONTO[2]);
      setAutorizadoPor('');

      setRazonSocial('');
      setCuit('');
      setCondicionIva('Responsable Inscripto');
      setDomicilio('');
      setEmailProveedor('');
      setContactoProveedor('');

      setImpuestos({
        iva21: 0,
        iva105: 0,
        iibb: 0,
        retenciones: 0,
        otrosImpuestos: 0,
      });

      setItems([
        {
          id: `new-${Date.now()}`,
          cantidad: 1,
          unidad: 'C/U',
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

  const subtotalNetoItems = useMemo(() => {
    return items.reduce((acc, it) => acc + Number(it.subtotal || 0), 0);
  }, [items]);

  const totalImpuestos = useMemo(() => {
    return (
      Number(impuestos.iva21 || 0) +
      Number(impuestos.iva105 || 0) +
      Number(impuestos.iibb || 0) +
      Number(impuestos.retenciones || 0) +
      Number(impuestos.otrosImpuestos || 0)
    );
  }, [impuestos]);

  const totalOrdenCompra = useMemo(() => {
    return (
      Math.round((subtotalNetoItems + Number(costoFlete || 0) + totalImpuestos) * 100) / 100
    );
  }, [subtotalNetoItems, costoFlete, totalImpuestos]);

  useEffect(() => {
    if (ocEditando) return;
    const equivUsd = moneda === 'USD' ? totalOrdenCompra : totalOrdenCompra / 1450;
    if (equivUsd <= 2500) {
      setNivelAutorizacion(NIVELES_AUTORIZACION_MONTO[0]);
    } else if (equivUsd <= 10000) {
      setNivelAutorizacion(NIVELES_AUTORIZACION_MONTO[1]);
    } else {
      setNivelAutorizacion(NIVELES_AUTORIZACION_MONTO[2]);
    }
  }, [totalOrdenCompra, moneda, ocEditando]);

  if (!abierto || !montado) return null;

  const agregarRenglon = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        cantidad: 1,
        unidad: 'C/U',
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

      const resultado = await extraerItemsPresupuestoPdf(file);
      const resumenDetectado: string[] = [];

      if (resultado.nroPresupuesto) {
        setNroPresupuestoRef(resultado.nroPresupuesto);
        resumenDetectado.push(`Presupuesto ${resultado.nroPresupuesto}`);
      }

      if (resultado.monedaDetectada) {
        setMoneda(resultado.monedaDetectada);
      }

      if (resultado.condicionesPago) {
        setObservacionesComerciales(resultado.condicionesPago);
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

      if (resultado.impuestos) {
        setImpuestos(resultado.impuestos);
        const sumaImp =
          resultado.impuestos.iva21 +
          resultado.impuestos.iva105 +
          resultado.impuestos.iibb +
          resultado.impuestos.retenciones;
        if (sumaImp > 0) {
          resumenDetectado.push(`Impuestos detectados ($${numATextoArg(sumaImp)})`);
        }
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
        <tr style="background:${idx % 2 === 1 ? '#f9fafb' : '#ffffff'};">
          <td style="border-bottom:1px solid #e5e7eb;padding:3px 5px;text-align:center;color:#6b7280;">${
            idx + 1
          }</td>
          <td style="border-bottom:1px solid #e5e7eb;padding:3px 5px;text-align:right;font-weight:700;">${
            it.cantidad
          }</td>
          <td style="border-bottom:1px solid #e5e7eb;padding:3px 6px;">${it.descripcion}</td>
          <td style="border-bottom:1px solid #e5e7eb;padding:3px 5px;text-align:center;color:#374151;">${
            it.unidad
          }</td>
          <td style="border-bottom:1px solid #e5e7eb;padding:3px 5px;text-align:right;">${numATextoArg(
            it.precioUnitario
          )}</td>
          <td style="border-bottom:1px solid #e5e7eb;padding:3px 5px;text-align:right;font-weight:700;">${numATextoArg(
            it.subtotal
          )}</td>
        </tr>
      `
      )
      .join('');

    const filasImpuestosHtml = [
      { label: 'Subtotal Neto Materiales', val: subtotalNetoItems, siempre: true },
      { label: 'Flete / Envío', val: Number(costoFlete || 0), siempre: false },
      { label: 'I.V.A. 21 %', val: impuestos.iva21, siempre: false },
      { label: 'I.V.A. 10,5 %', val: impuestos.iva105, siempre: false },
      { label: 'Percepciones IIBB', val: impuestos.iibb, siempre: false },
      { label: 'Retenciones / Perc. IVA', val: impuestos.retenciones, siempre: false },
      { label: 'Otros Impuestos', val: impuestos.otrosImpuestos, siempre: false },
    ]
      .filter((f) => f.siempre || Number(f.val || 0) > 0)
      .map(
        (f) => `
        <div style="display:flex;justify-content:space-between;padding:2px 0;font-size:9.5px;">
          <span style="font-weight:${f.siempre ? '800' : '600'};color:#111827;">${f.label}</span>
          <span style="font-weight:${f.siempre ? '800' : '600'};color:#111827;">${moneda} $ ${numATextoArg(
          Number(f.val || 0)
        )}</span>
        </div>
      `
      )
      .join('');

    const logoMbSvg = `
      <svg width="78" height="62" viewBox="0 0 220 175" xmlns="http://www.w3.org/2000/svg" style="display:block;flex-shrink:0;">
        <rect x="6" y="6" width="13" height="114" fill="#E5D100" />
        <polygon points="19,6 27,6 63,96 99,6 113,6 113,120 100,120 100,32 67,114 58,114 25,32 25,120 19,120" fill="#4A4A48" />
        <rect x="125" y="6" width="13" height="114" fill="#E5D100" />
        <path d="M138,6 H176 C198,6 210,18 210,36 C210,50 202,58 190,62 C205,66 214,76 214,91 C214,110 200,120 177,120 H138 V108 H176 C192,108 200,101 200,90 C200,78 191,71 174,71 H138 V59 H173 C189,59 197,52 197,38 C197,25 189,18 174,18 H138 Z" fill="#4A4A48" />
        <text x="110" y="146" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="21.5" font-weight="300" letter-spacing="1.2" fill="#4A4A48">ARQUITECTURA S.A.</text>
        <text x="110" y="167" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="14.5" font-weight="600" fill="#4A4A48">Diseño y Construcción</text>
      </svg>
    `;

    ventana.document.write(`
      <html>
        <head>
          <title>Orden de Compra ${nroOc} · MB Arquitectura SA</title>
          <style>
            @page { size: A4; margin: 10mm 12mm; }
            body { font-family: Arial, Helvetica, sans-serif; color: #111827; font-size: 9.5px; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            table { width: 100%; border-collapse: collapse; margin-top: 8px; }
          </style>
        </head>
        <body>
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #E5D100;padding-bottom:8px;">
            <div style="display:flex;align-items:center;gap:14px;">
              ${logoMbSvg}
              <div style="border-left:1.5px solid #e5e7eb;padding-left:12px;">
                <div style="display:flex;align-items:center;gap:8px;">
                  <h1 style="margin:0;font-size:17px;font-weight:900;letter-spacing:0.4px;color:#4A4A48;">ORDEN DE COMPRA</h1>
                  <span style="background:#FEF9C3;border:1px solid #E5D100;color:#4A4A48;font-size:8px;font-weight:800;padding:1.5px 6px;border-radius:4px;">DOCUMENTO OFICIAL</span>
                </div>
                <p style="margin:3px 0 0;font-size:10.5px;font-weight:800;color:#111827;">MB Arquitectura SA</p>
                <p style="margin:1px 0 0;font-size:8.5px;color:#4b5563;">CUIT: 30-71624594-9 · Buenos Aires, Argentina</p>
              </div>
            </div>

            <div style="text-align:right;background:#FEFCE8;border:1.5px solid #E5D100;border-radius:8px;padding:6px 10px;">
              <div style="font-size:14px;font-weight:900;color:#4A4A48;">N° ${nroOc}</div>
              <div style="margin-top:2px;font-size:9px;">Fecha: <strong>${fecha.split('-').reverse().join('/')}</strong></div>
              ${
                nroPresupuestoRef
                  ? `<div style="font-size:9px;">Ref. Presupuesto: <strong>${nroPresupuestoRef}</strong></div>`
                  : ''
              }
              <div style="font-size:9px;">Obra: <strong>${
                proyectoSeleccionado
                  ? `${proyectoSeleccionado.codigo} · ${proyectoSeleccionado.nombre}`
                  : 'General del Estudio'
              }</strong></div>
            </div>
          </div>

          <div style="margin-top:8px;border:1px solid #d1d5db;border-left:4px solid #E5D100;border-radius:6px;padding:7px 10px;background:#f9fafb;">
            <div style="font-size:8px;font-weight:800;text-transform:uppercase;color:#4A4A48;margin-bottom:4px;letter-spacing:0.5px;">Datos del Proveedor</div>
            <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:2.5px 14px;font-size:9px;">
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
              <tr style="background:#4A4A48;color:#ffffff;font-size:8.5px;border-bottom:2px solid #E5D100;">
                <th style="padding:4.5px 5px;width:26px;text-align:center;border-top-left-radius:5px;">#</th>
                <th style="padding:4.5px 5px;width:48px;text-align:right;">CANT.</th>
                <th style="padding:4.5px 6px;text-align:left;">DESCRIPCIÓN / MATERIAL</th>
                <th style="padding:4.5px 5px;width:48px;text-align:center;">UNIDAD</th>
                <th style="padding:4.5px 5px;width:82px;text-align:right;">UNIT. (${moneda})</th>
                <th style="padding:4.5px 5px;width:88px;text-align:right;border-top-right-radius:5px;">TOTAL (${moneda})</th>
              </tr>
            </thead>
            <tbody style="font-size:8.5px;">
              ${filasItems}
            </tbody>
          </table>

          <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:flex-start;gap:14px;">
            <div style="flex:1;border:1px solid #e5e7eb;border-radius:6px;padding:7px 9px;background:#f9fafb;font-size:8.5px;color:#1f2937;">
              <div style="font-size:8px;font-weight:800;text-transform:uppercase;color:#4A4A48;margin-bottom:4px;letter-spacing:0.4px;">Condiciones Comerciales Acordadas</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:3px 10px;">
                <div><strong>Forma de pago:</strong> ${formaPago || '—'}</div>
                <div><strong>Validez de la oferta:</strong> ${validezOferta || '—'}</div>
                <div><strong>Costos de flete:</strong> ${modalidadFlete}${
      Number(costoFlete || 0) > 0 ? ` (${moneda} $${numATextoArg(Number(costoFlete))})` : ''
    }</div>
                <div><strong>Lugar de entrega:</strong> ${lugarEntrega || 'A coordinar en obra'}</div>
              </div>
              ${
                observacionesComerciales
                  ? `<div style="margin-top:4px;padding-top:4px;border-top:1px dashed #d1d5db;"><strong>Observaciones:</strong> ${observacionesComerciales}</div>`
                  : ''
              }
            </div>

            <div style="width:255px;border:1.5px solid #4A4A48;border-radius:8px;padding:7px 10px;background:#ffffff;flex-shrink:0;">
              ${filasImpuestosHtml}
              <div style="margin-top:5px;padding-top:5px;border-top:2px solid #E5D100;background:#FEF9C3;margin-left:-10px;margin-right:-10px;margin-bottom:-7px;padding-left:10px;padding-right:10px;padding-bottom:6px;border-bottom-left-radius:6px;border-bottom-right-radius:6px;display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:11px;font-weight:900;color:#4A4A48;">TOTAL</span>
                <span style="font-size:12px;font-weight:900;color:#111827;">${moneda} $ ${numATextoArg(
      totalOrdenCompra
    )}</span>
              </div>
            </div>
          </div>

          <div style="margin-top:10px;border:1px solid #e5e7eb;border-left:4px solid #4A4A48;border-radius:6px;padding:6px 10px;background:#ffffff;display:grid;grid-template-columns:1fr 1.3fr;gap:12px;font-size:8.5px;">
            <div>
              <div style="font-size:7.5px;font-weight:800;text-transform:uppercase;color:#6b7280;">Solicitado por</div>
              <div style="font-size:9.5px;font-weight:800;color:#111827;margin-top:2px;">${
                solicitadoPor || '—'
              }</div>
            </div>
            <div>
              <div style="font-size:7.5px;font-weight:800;text-transform:uppercase;color:#6b7280;">Autorizado por · Nivel de Aprobación</div>
              <div style="font-size:9.5px;font-weight:800;color:#111827;margin-top:2px;">${
                autorizadoPor || '—'
              }</div>
              <div style="font-size:8px;color:#4A4A48;margin-top:1px;">${nivelAutorizacion}</div>
            </div>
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

      const condicionesResumenTexto = [
        `Pago: ${formaPago}`,
        lugarEntrega ? `Entrega: ${lugarEntrega}` : '',
        `Flete: ${modalidadFlete}${Number(costoFlete) > 0 ? ` ($${numATextoArg(costoFlete)})` : ''}`,
        `Validez: ${validezOferta}`,
        observacionesComerciales.trim(),
      ]
        .filter(Boolean)
        .join(' · ');

      const detalleOcPayload = {
        nro_presupuesto: nroPresupuestoRef.trim() || null,
        condiciones_pago: condicionesResumenTexto,
        lugar_entrega: lugarEntrega.trim() || null,
        archivo_nombre: archivoNombre || null,
        condiciones_comerciales: {
          forma_pago: formaPago,
          lugar_entrega: lugarEntrega.trim() || null,
          modalidad_flete: modalidadFlete,
          costo_flete: Number(costoFlete || 0),
          validez_oferta: validezOferta,
          observaciones: observacionesComerciales.trim() || null,
        },
        firmas_aprobacion: {
          solicitado_por: solicitadoPor.trim() || null,
          nivel_autorizacion: nivelAutorizacion,
          autorizado_por: autorizadoPor.trim() || null,
        },
        proveedor_datos: {
          razon_social: proveedorFinal,
          cuit: cuit.trim() || null,
          condicion_iva: condicionIva,
          domicilio: domicilio.trim() || null,
          email: emailProveedor.trim() || null,
          contacto: contactoProveedor.trim() || null,
        },
        impuestos,
        subtotal_neto: subtotalNetoItems,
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
        notas: condicionesResumenTexto || null,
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
                  Subí un presupuesto para autocompletar materiales e impuestos, o cargalos manualmente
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
                      Cargar Presupuesto del Proveedor (Autocompletado de Materiales e Impuestos)
                    </div>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Subí el presupuesto en PDF o foto para extraer renglones, cantidades, precios, IVA y percepciones, o completalos manualmente abajo.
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
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 relative z-50">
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
                            if (p.ubicacion && !lugarEntrega) {
                              setLugarEntrega(p.ubicacion);
                            }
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
              <div className="bg-[#1C1C1C] border border-gray-800 rounded-2xl p-4 space-y-3 relative z-40">
                <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-[#EAB308]" />
                  Datos del Proveedor (Autocompletado desde directorio o editable)
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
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
              <div className="bg-[#1C1C1C] border border-gray-800 rounded-2xl p-4 space-y-3 relative z-30">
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
                          <td className="py-1.5 px-1">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={it.cantidad || ''}
                              onChange={(e) =>
                                actualizarRenglon(it.id, 'cantidad', parseFloat(e.target.value) || 0)
                              }
                              className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2 py-1 text-xs font-bold text-white text-center"
                            />
                          </td>
                          <td className="py-1.5 px-1">
                            <input
                              type="text"
                              value={it.unidad}
                              onChange={(e) => actualizarRenglon(it.id, 'unidad', e.target.value)}
                              placeholder="C/U / MTS"
                              className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2 py-1 text-xs text-gray-200 text-center"
                            />
                          </td>
                          <td className="py-1.5 px-1">
                            <input
                              type="text"
                              required
                              value={it.descripcion}
                              onChange={(e) =>
                                actualizarRenglon(it.id, 'descripcion', e.target.value)
                              }
                              placeholder="Ej. CAM-7604 MODULO TOMA C/TIERRA"
                              className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2.5 py-1 text-xs text-white"
                            />
                          </td>
                          <td className="py-1.5 px-1">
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
                              className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2.5 py-1 text-xs font-bold text-white text-right"
                            />
                          </td>
                          <td className="py-1.5 px-1.5 text-right font-extrabold text-[#EAB308]">
                            {moneda} ${numATextoArg(it.subtotal)}
                          </td>
                          <td className="py-1.5 px-1 text-center">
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

                {/* IMPUESTOS, PERCEPCIONES Y RETENCIONES */}
                <div className="pt-3 border-t border-gray-800 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-gray-200 flex items-center gap-1.5">
                      <Receipt className="w-3.5 h-3.5 text-[#EAB308]" />
                      Impuestos, IVA y Retenciones (opcional)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setImpuestos((prev) => ({
                          ...prev,
                          iva21: Math.round(subtotalNetoItems * 0.21 * 100) / 100,
                        }))
                      }
                      className="text-[11px] font-bold text-[#D4EE36] hover:underline cursor-pointer"
                    >
                      Calcular IVA 21% automático
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-gray-400 mb-1">
                        I.V.A. 21%
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={impuestos.iva21 || ''}
                        onChange={(e) =>
                          setImpuestos((prev) => ({
                            ...prev,
                            iva21: parseFloat(e.target.value) || 0,
                          }))
                        }
                        placeholder="0.00"
                        className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white text-right"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-400 mb-1">
                        I.V.A. 10,5%
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={impuestos.iva105 || ''}
                        onChange={(e) =>
                          setImpuestos((prev) => ({
                            ...prev,
                            iva105: parseFloat(e.target.value) || 0,
                          }))
                        }
                        placeholder="0.00"
                        className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white text-right"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-400 mb-1">
                        Percepciones IIBB
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={impuestos.iibb || ''}
                        onChange={(e) =>
                          setImpuestos((prev) => ({
                            ...prev,
                            iibb: parseFloat(e.target.value) || 0,
                          }))
                        }
                        placeholder="0.00"
                        className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white text-right"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-400 mb-1">
                        Retenciones / Perc. IVA
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={impuestos.retenciones || ''}
                        onChange={(e) =>
                          setImpuestos((prev) => ({
                            ...prev,
                            retenciones: parseFloat(e.target.value) || 0,
                          }))
                        }
                        placeholder="0.00"
                        className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white text-right"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-400 mb-1">
                        Otros Impuestos
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={impuestos.otrosImpuestos || ''}
                        onChange={(e) =>
                          setImpuestos((prev) => ({
                            ...prev,
                            otrosImpuestos: parseFloat(e.target.value) || 0,
                          }))
                        }
                        placeholder="0.00"
                        className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white text-right"
                      />
                    </div>
                  </div>
                </div>

                {/* RESUMEN DE SUBTOTAL + FLETE + IMPUESTOS + TOTAL */}
                <div className="pt-3 border-t border-gray-800 flex flex-wrap justify-between items-center gap-3">
                  <span className="text-[11px] text-gray-400">
                    No suma como gasto en Finanzas hasta vincularla al cargar la factura de compra.
                  </span>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-right text-xs">
                      <div className="text-gray-400">
                        Subtotal Neto:{' '}
                        <strong className="text-white">
                          {moneda} ${numATextoArg(subtotalNetoItems)}
                        </strong>
                      </div>
                      {Number(costoFlete || 0) > 0 && (
                        <div className="text-gray-400">
                          Flete:{' '}
                          <strong className="text-gray-200">
                            {moneda} ${numATextoArg(Number(costoFlete))}
                          </strong>
                        </div>
                      )}
                      {totalImpuestos > 0 && (
                        <div className="text-gray-400">
                          Impuestos:{' '}
                          <strong className="text-gray-200">
                            {moneda} ${numATextoArg(totalImpuestos)}
                          </strong>
                        </div>
                      )}
                    </div>

                    <div className="bg-[#141414] border border-[#EAB308]/50 rounded-xl px-4 py-2 text-right">
                      <span className="text-[10px] font-bold uppercase text-gray-400 mr-2">
                        TOTAL OC:
                      </span>
                      <span className="text-sm font-extrabold text-[#EAB308]">
                        {moneda} $ {numATextoArg(totalOrdenCompra)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 5. CONDICIONES COMERCIALES ACORDADAS */}
              <div className="bg-[#1C1C1C] border border-gray-800 rounded-2xl p-4 space-y-3 relative z-25">
                <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-[#EAB308]" />
                  Condiciones Comerciales
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-4 relative">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Forma de Pago Acordada
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDropAbierto((prev) => (prev === 'forma_pago' ? null : 'forma_pago'))
                      }
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs font-semibold text-white flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">{formaPago}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                    </button>
                    {dropAbierto === 'forma_pago' && (
                      <div className="absolute left-0 right-0 mt-1 bg-[#181818] border border-gray-700 rounded-xl shadow-2xl py-1 z-[210] max-h-52 overflow-y-auto">
                        {FORMAS_PAGO_OPCIONES.map((fp) => (
                          <button
                            key={fp}
                            type="button"
                            onClick={() => {
                              setFormaPago(fp);
                              setDropAbierto(null);
                            }}
                            className="w-full px-3 py-2 text-left text-xs text-white hover:bg-white/5 cursor-pointer"
                          >
                            {fp}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-3 relative">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Validez de la Oferta
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDropAbierto((prev) => (prev === 'validez' ? null : 'validez'))
                      }
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs font-semibold text-white flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">{validezOferta}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                    </button>
                    {dropAbierto === 'validez' && (
                      <div className="absolute left-0 right-0 mt-1 bg-[#181818] border border-gray-700 rounded-xl shadow-2xl py-1 z-[210]">
                        {VALIDEZ_OFERTA_OPCIONES.map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => {
                              setValidezOferta(val);
                              setDropAbierto(null);
                            }}
                            className="w-full px-3 py-2 text-left text-xs text-white hover:bg-white/5 cursor-pointer"
                          >
                            {val}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-3 relative">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Costos de Flete
                    </label>
                    <button
                      type="button"
                      onClick={() => setDropAbierto((prev) => (prev === 'flete' ? null : 'flete'))}
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs font-semibold text-white flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">{modalidadFlete}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                    </button>
                    {dropAbierto === 'flete' && (
                      <div className="absolute left-0 right-0 mt-1 bg-[#181818] border border-gray-700 rounded-xl shadow-2xl py-1 z-[210]">
                        {MODALIDADES_FLETE_OPCIONES.map((mf) => (
                          <button
                            key={mf}
                            type="button"
                            onClick={() => {
                              setModalidadFlete(mf);
                              if (mf === 'Incluido en el precio (Bonificado)') setCostoFlete(0);
                              setDropAbierto(null);
                            }}
                            className="w-full px-3 py-2 text-left text-xs text-white hover:bg-white/5 cursor-pointer"
                          >
                            {mf}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Importe Flete
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={costoFlete || ''}
                      onChange={(e) => setCostoFlete(parseFloat(e.target.value) || 0)}
                      placeholder="0.00"
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-2.5 py-2 text-xs font-bold text-white text-right"
                    />
                  </div>

                  <div className="md:col-span-6">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Lugar de Entrega
                    </label>
                    <input
                      type="text"
                      value={lugarEntrega}
                      onChange={(e) => setLugarEntrega(e.target.value)}
                      placeholder="Dirección de obra / depósito destino"
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Ref. N° Presupuesto
                    </label>
                    <input
                      type="text"
                      value={nroPresupuestoRef}
                      onChange={(e) => setNroPresupuestoRef(e.target.value)}
                      placeholder="Ej. 10150"
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1 flex items-center gap-1">
                      <Link2 className="w-3 h-3 text-[#EAB308]" /> Enlace Drive
                    </label>
                    <input
                      type="text"
                      value={archivoUrl.startsWith('data:') ? '' : archivoUrl}
                      onChange={(e) => setArchivoUrl(e.target.value)}
                      placeholder={
                        archivoUrl.startsWith('data:')
                          ? 'Archivo adjunto ✓'
                          : 'https://drive.google.com/...'
                      }
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div className="md:col-span-12">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Notas Adicionales de Entrega / Acopio
                    </label>
                    <input
                      type="text"
                      value={observacionesComerciales}
                      onChange={(e) => setObservacionesComerciales(e.target.value)}
                      placeholder="Horarios de descarga en obra, contacto de recepción, etc."
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
              </div>

              {/* 6. FIRMAS DE APROBACIÓN (SOLICITA Y AUTORIZA PERSONAL ADMINISTRATIVO) */}
              <div className="bg-[#1C1C1C] border border-gray-800 rounded-2xl p-4 space-y-3 relative z-20">
                <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#D4EE36]" />
                  Firmas de Aprobación Interna (Solicitud y Autorización por Monto)
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  {/* Quién solicita la compra */}
                  <div className="md:col-span-4 relative">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Solicita la Compra
                    </label>
                    <div className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={solicitadoPor}
                        onFocus={() => setDropAbierto('solicita')}
                        onChange={(e) => setSolicitadoPor(e.target.value)}
                        placeholder="Responsable que solicita..."
                        className="w-full bg-transparent text-xs font-semibold text-white outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDropAbierto((prev) => (prev === 'solicita' ? null : 'solicita'))
                        }
                        className="text-gray-400 hover:text-white cursor-pointer"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {dropAbierto === 'solicita' && listaEquipo.length > 0 && (
                      <div className="absolute left-0 right-0 mt-1 bg-[#181818] border border-gray-700 rounded-xl shadow-2xl py-1 z-[210] max-h-48 overflow-y-auto">
                        {listaEquipo.map((eq) => (
                          <button
                            key={eq.id}
                            type="button"
                            onClick={() => {
                              setSolicitadoPor(eq.nombre);
                              setDropAbierto(null);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-white/5 cursor-pointer flex items-center justify-between"
                          >
                            <span className="text-xs font-bold text-white">{eq.nombre}</span>
                            <span className="text-[10px] text-gray-400">{eq.rol || ''}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Nivel de autorización según monto */}
                  <div className="md:col-span-5 relative">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Nivel de Autorización según Monto
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDropAbierto((prev) =>
                          prev === 'autoriza_nivel' ? null : 'autoriza_nivel'
                        )
                      }
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs font-semibold text-[#D4EE36] flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">{nivelAutorizacion}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                    </button>

                    {dropAbierto === 'autoriza_nivel' && (
                      <div className="absolute left-0 right-0 mt-1 bg-[#181818] border border-gray-700 rounded-xl shadow-2xl py-1 z-[210]">
                        {NIVELES_AUTORIZACION_MONTO.map((niv) => (
                          <button
                            key={niv}
                            type="button"
                            onClick={() => {
                              setNivelAutorizacion(niv);
                              if (niv.includes('Alejandro Fego')) {
                                setAutorizadoPor('Alejandro Fego');
                              }
                              setDropAbierto(null);
                            }}
                            className="w-full px-3 py-2 text-left text-xs text-white hover:bg-white/5 cursor-pointer"
                          >
                            {niv}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quién autoriza la compra (Personal Administrativo / Titular) */}
                  <div className="md:col-span-3 relative">
                    <label className="block text-[11px] font-bold text-gray-300 mb-1">
                      Autoriza (Personal Admin.)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDropAbierto((prev) =>
                          prev === 'autoriza_persona' ? null : 'autoriza_persona'
                        )
                      }
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs font-semibold text-white flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">
                        {autorizadoPor || 'Seleccionar administrativo...'}
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                    </button>

                    {dropAbierto === 'autoriza_persona' && (
                      <div className="absolute left-0 right-0 mt-1 bg-[#181818] border border-gray-700 rounded-xl shadow-2xl py-1 z-[210] max-h-48 overflow-y-auto">
                        {equipoAdministrativo.length === 0 ? (
                          <div className="px-3 py-2 text-xs text-gray-400">
                            Sin personal administrativo cargado en Equipo.
                          </div>
                        ) : (
                          equipoAdministrativo.map((eq) => (
                            <button
                              key={eq.id}
                              type="button"
                              onClick={() => {
                                setAutorizadoPor(eq.nombre);
                                setDropAbierto(null);
                              }}
                              className="w-full px-3 py-2 text-left hover:bg-white/5 cursor-pointer flex items-center justify-between gap-2"
                            >
                              <span className="text-xs font-bold text-white truncate">
                                {eq.nombre}
                              </span>
                              <span className="text-[10px] text-[#EAB308] flex-shrink-0">
                                {eq.rol || ''}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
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