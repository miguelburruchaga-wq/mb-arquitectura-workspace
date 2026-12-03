"use client";

import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import {
  extraerItemsPresupuestoPdf,
  ItemPresupuestoDetectado,
  ImpuestosPresupuestoDetectados,
} from '@/lib/leerFacturaPdf';
import { imprimirOrdenCompraDocumento } from '@/lib/imprimirOrdenCompraPdf';
import { FORMAS_PAGO_DEFAULT } from '@/components/ModalAjustesEstudio';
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
  Check,
  Package,
  FileCheck,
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

interface OpcionSelectPortal {
  valor: string;
  etiqueta: string;
  subtitulo?: string;
  badge?: string;
}

function SelectPortalOscuro({
  valor,
  placeholder,
  opciones,
  onChange,
  accentColor = 'white',
}: {
  valor: string;
  placeholder?: string;
  opciones: OpcionSelectPortal[];
  onChange: (nuevoValor: string) => void;
  accentColor?: 'white' | 'lime' | 'gold';
}) {
  const [abierto, setAbierto] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    abrirArriba: boolean;
  }>({ top: 0, left: 0, width: 240, abrirArriba: false });

  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const toggleMenu = () => {
    if (!abierto && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const espacioAbajo = window.innerHeight - rect.bottom;
      const abrirArriba = espacioAbajo < 230 && rect.top > 230;
      setCoords({
        top: abrirArriba ? rect.top - 6 : rect.bottom + 6,
        left: rect.left,
        width: Math.max(rect.width, 220),
        abrirArriba,
      });
    }
    setAbierto((prev) => !prev);
  };

  useEffect(() => {
    if (!abierto) return;
    const cerrar = (e: MouseEvent) => {
      if (
        btnRef.current &&
        !btnRef.current.contains(e.target as Node) &&
        menuRef.current &&
        !menuRef.current.contains(e.target as Node)
      ) {
        setAbierto(false);
      }
    };
    const cerrarScroll = (e: Event) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      setAbierto(false);
    };
    document.addEventListener('mousedown', cerrar);
    window.addEventListener('scroll', cerrarScroll, true);
    window.addEventListener('resize', cerrarScroll);
    return () => {
      document.removeEventListener('mousedown', cerrar);
      window.removeEventListener('scroll', cerrarScroll, true);
      window.removeEventListener('resize', cerrarScroll);
    };
  }, [abierto]);

  const seleccionada = opciones.find((o) => o.valor === valor);
  const textoColor =
    accentColor === 'lime'
      ? 'text-[#D4EE36]'
      : accentColor === 'gold'
      ? 'text-[#EAB308]'
      : 'text-white';

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggleMenu}
        className={`w-full bg-[#141414] border transition-colors rounded-xl px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer ${
          abierto
            ? 'border-[#EAB308] ring-1 ring-[#EAB308]/40'
            : 'border-gray-700 hover:border-gray-500'
        }`}
      >
        <span className={`truncate ${seleccionada ? textoColor : 'text-gray-400'}`}>
          {seleccionada ? seleccionada.etiqueta : placeholder || 'Seleccionar...'}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-gray-400 flex-shrink-0 transition-transform ${
            abierto ? 'rotate-180 text-[#EAB308]' : ''
          }`}
        />
      </button>

      {abierto &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              top: coords.abrirArriba ? 'auto' : `${coords.top}px`,
              bottom: coords.abrirArriba ? `${window.innerHeight - coords.top}px` : 'auto',
              zIndex: 99999,
            }}
            className="bg-[#181818] border border-gray-600 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.95)] py-1.5 max-h-56 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:#4b5563_#181818]"
          >
            {opciones.length === 0 ? (
              <div className="px-3.5 py-2.5 text-xs text-gray-400">Sin opciones disponibles</div>
            ) : (
              opciones.map((op) => {
                const activo = op.valor === valor;
                return (
                  <button
                    key={op.valor}
                    type="button"
                    onClick={() => {
                      onChange(op.valor);
                      setAbierto(false);
                    }}
                    className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      activo
                        ? 'bg-[#EAB308]/15 text-[#EAB308]'
                        : 'text-gray-100 hover:bg-white/10'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{op.etiqueta}</div>
                      {op.subtitulo && (
                        <div className="text-[10px] text-gray-400 truncate mt-0.5">
                          {op.subtitulo}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {op.badge && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/50 text-[#D4EE36] border border-white/10">
                          {op.badge}
                        </span>
                      )}
                      {activo && <Check className="w-3.5 h-3.5 text-[#EAB308]" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>,
          document.body
        )}
    </>
  );
}

function leerFormasPagoGuardadas(): string[] {
  try {
    if (typeof window === 'undefined') return FORMAS_PAGO_DEFAULT;
    const raw = localStorage.getItem('mb_ajustes_estudio');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.formasPago) && parsed.formasPago.length > 0) {
        return parsed.formasPago;
      }
    }
  } catch {
    // Silencioso
  }
  return FORMAS_PAGO_DEFAULT;
}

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
  const [solapaActiva, setSolapaActiva] = useState<'materiales' | 'condiciones'>('materiales');
  const [cargando, setCargando] = useState(false);
  const [analizandoPresupuesto, setAnalizandoPresupuesto] = useState(false);
  const [infoLectura, setInfoLectura] = useState<string | null>(null);
  const [visorPrevio, setVisorPrevio] = useState(false);

  const [listaProveedores, setListaProveedores] = useState<any[]>(proveedores);
  const [listaEquipo, setListaEquipo] = useState<any[]>([]);
  const [formasPagoConfig, setFormasPagoConfig] = useState<string[]>(FORMAS_PAGO_DEFAULT);

  const sesionInicializadaRef = useRef<string | null>(null);
  const inputCarpetaLinkRef = useRef<HTMLInputElement>(null);

  const hoy = new Date().toISOString().split('T')[0];

  const [nroOc, setNroOc] = useState('');
  const [fecha, setFecha] = useState(hoy);
  const [proyectoCodigo, setProyectoCodigo] = useState('');
  const [moneda, setMoneda] = useState<'ARS' | 'USD'>('ARS');
  const [estadoOc, setEstadoOc] = useState('Pendiente');
  const [nroPresupuestoRef, setNroPresupuestoRef] = useState('');

  // Condiciones comerciales
  const [formaPago, setFormaPago] = useState(FORMAS_PAGO_DEFAULT[0]);
  const [lugarEntrega, setLugarEntrega] = useState('');
  const [modalidadFlete, setModalidadFlete] = useState('Incluido en el precio (Bonificado)');
  const [costoFlete, setCostoFlete] = useState<number>(0);
  const [validezOferta, setValidezOferta] = useState('15 días corridos');
  const [observacionesComerciales, setObservacionesComerciales] = useState('');

  // Firmas de aprobación internas
  const [solicitadoPor, setSolicitadoPor] = useState('');
  const [autorizadoPor, setAutorizadoPor] = useState('');

  // Datos fiscales y de contacto completos del proveedor
  const [proveedorSelectId, setProveedorSelectId] = useState('');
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

  // Link de la carpeta destino (Google Drive / carpeta compartida)
  const [archivoUrl, setArchivoUrl] = useState('');

  useEffect(() => {
    setMontado(true);
    setFormasPagoConfig(leerFormasPagoGuardadas());

    const actualizarFp = () => setFormasPagoConfig(leerFormasPagoGuardadas());
    window.addEventListener('mb_ajustes_actualizados', actualizarFp);
    return () => window.removeEventListener('mb_ajustes_actualizados', actualizarFp);
  }, []);

  const equipoAdministrativo = useMemo(() => {
    const filtrados = listaEquipo.filter((eq) => {
      const rol = String(eq.rol || '').toLowerCase();
      return (
        rol.includes('admin') ||
        rol.includes('titular') ||
        rol.includes('direc') ||
        rol.includes('compra') ||
        rol.includes('geren') ||
        rol.includes('finanz')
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
    setProveedorSelectId(String(pr.id || ''));
    setRazonSocial(pr.nombre || pr.razon_social || '');
    setCuit(pr.cuit || '');
    if (pr.condicion_iva) setCondicionIva(pr.condicion_iva);
    setDomicilio(pr.direccion || pr.domicilio || '');
    setEmailProveedor(pr.email || '');
    setContactoProveedor(pr.contacto || pr.telefono || '');
  };

  useEffect(() => {
    if (!abierto) {
      sesionInicializadaRef.current = null;
      return;
    }

    const claveSesion = ocEditando ? `edit-${ocEditando.id}` : 'nuevo';
    if (sesionInicializadaRef.current === claveSesion) return;
    sesionInicializadaRef.current = claveSesion;

    const fpActuales = leerFormasPagoGuardadas();
    setFormasPagoConfig(fpActuales);
    setSolapaActiva('materiales');
    setInfoLectura(null);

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
          setSolicitadoPor((prev) => prev || resEq.data?.[0]?.nombre || '');
          const adminDefault = resEq.data.find((eq: any) => {
            const r = String(eq.rol || '').toLowerCase();
            return r.includes('admin') || r.includes('titular');
          });
          setAutorizadoPor((prev) => prev || adminDefault?.nombre || '');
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

      setFormaPago(
        condDet.forma_pago || det.condiciones_pago || fpActuales[0] || FORMAS_PAGO_DEFAULT[0]
      );
      setLugarEntrega(condDet.lugar_entrega || det.lugar_entrega || '');
      setModalidadFlete(condDet.modalidad_flete || 'Incluido en el precio (Bonificado)');
      setCostoFlete(Number(condDet.costo_flete || 0));
      setValidezOferta(condDet.validez_oferta || '15 días corridos');
      setObservacionesComerciales(condDet.observaciones || '');

      setSolicitadoPor(firmasDet.solicitado_por || '');
      setAutorizadoPor(firmasDet.autorizado_por || '');

      setProveedorSelectId('');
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

      const urlExistente = String(ocEditando.archivo_url || '');
      setArchivoUrl(urlExistente.startsWith('data:') ? '' : urlExistente);
    } else {
      const proyDefault = proyectos[0];
      setNroOc(generarSiguienteCodigoOc());
      setFecha(hoy);
      setProyectoCodigo(proyDefault?.codigo || '');
      setMoneda('ARS');
      setEstadoOc('Pendiente');
      setNroPresupuestoRef('');

      setFormaPago(fpActuales[0] || FORMAS_PAGO_DEFAULT[0]);
      setLugarEntrega(proyDefault?.ubicacion || '');
      setModalidadFlete('Incluido en el precio (Bonificado)');
      setCostoFlete(0);
      setValidezOferta('15 días corridos');
      setObservacionesComerciales('');

      setSolicitadoPor('');
      setAutorizadoPor('');

      setProveedorSelectId('');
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
    }
  }, [abierto, ocEditando]);

  const proyectoSeleccionado = useMemo(
    () => proyectos.find((p) => p.codigo === proyectoCodigo),
    [proyectos, proyectoCodigo]
  );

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

  const opcionesFormasPago: OpcionSelectPortal[] = useMemo(() => {
    const lista = [...formasPagoConfig];
    if (formaPago && !lista.includes(formaPago)) {
      lista.unshift(formaPago);
    }
    return lista.map((fp) => ({ valor: fp, etiqueta: fp }));
  }, [formasPagoConfig, formaPago]);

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

  // Lee el presupuesto al vuelo y descarta el archivo inmediatamente sin guardarlo ni dejarlo cargado
  const procesarPresupuestoLocalSinGuardar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalizandoPresupuesto(true);
    setInfoLectura(null);

    try {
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
        resumenDetectado.push(`${resultado.items.length} materiales extraídos`);
      }

      if (resultado.impuestos) {
        setImpuestos(resultado.impuestos);
        const sumaImp =
          resultado.impuestos.iva21 +
          resultado.impuestos.iva105 +
          resultado.impuestos.iibb +
          resultado.impuestos.retenciones;
        if (sumaImp > 0) {
          resumenDetectado.push(`Impuestos ($${numATextoArg(sumaImp)})`);
        }
      }

      setInfoLectura(
        resumenDetectado.length > 0
          ? `Datos extraídos (${resumenDetectado.join(' · ')}). Pegá el link de la carpeta destino a la derecha.`
          : 'Lectura completada. Pegá el link de la carpeta destino a la derecha si querés vincularla.'
      );

      // Enfocar automáticamente el campo del link de carpeta destino
      setTimeout(() => inputCarpetaLinkRef.current?.focus(), 100);
    } finally {
      e.target.value = '';
      setAnalizandoPresupuesto(false);
    }
  };

  const imprimirOrdenCompraPdf = () => {
    imprimirOrdenCompraDocumento({
      nroOc,
      fecha,
      nroPresupuestoRef,
      proyectoTexto: proyectoSeleccionado
        ? `${proyectoSeleccionado.codigo} · ${proyectoSeleccionado.nombre}`
        : 'General del Estudio',
      razonSocial,
      cuit,
      condicionIva,
      domicilio,
      emailProveedor,
      contactoProveedor,
      moneda,
      items,
      subtotalNeto: subtotalNetoItems,
      costoFlete,
      impuestos,
      totalOrdenCompra,
      formaPago,
      validezOferta,
      modalidadFlete,
      lugarEntrega,
      observacionesComerciales,
      solicitadoPor,
      autorizadoPor,
    });
  };

  const guardarOrdenCompra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cargando) return;
    setCargando(true);

    try {
      const itemsValidos = items.filter((it) => it.descripcion.trim().length > 0);
      if (itemsValidos.length === 0) {
        alert('Agregá al menos un material o ítem en la Orden de Compra.');
        setSolapaActiva('materiales');
        setCargando(false);
        return;
      }

      if (!razonSocial.trim()) {
        alert('Completá la Razón Social del proveedor en la solapa 2.');
        setSolapaActiva('condiciones');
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

      const enlaceLimpio = archivoUrl.trim();
      const enlaceSeguro = enlaceLimpio.startsWith('data:') ? null : enlaceLimpio || null;

      const detalleOcPayload = {
        nro_presupuesto: nroPresupuestoRef.trim() || null,
        condiciones_pago: condicionesResumenTexto,
        lugar_entrega: lugarEntrega.trim() || null,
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
        archivo_url: enlaceSeguro,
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

  const opcionesProyectos: OpcionSelectPortal[] = [
    { valor: '', etiqueta: 'General del Estudio' },
    ...proyectos.map((p) => ({
      valor: p.codigo,
      etiqueta: `${p.codigo} · ${p.nombre}`,
      badge: p.estado || 'En Curso',
    })),
  ];

  const opcionesProveedoresSelect: OpcionSelectPortal[] = listaProveedores.map((pr) => ({
    valor: String(pr.id),
    etiqueta: pr.nombre,
    subtitulo: [pr.rubro, pr.direccion].filter(Boolean).join(' · '),
    badge: pr.cuit || undefined,
  }));

  const opcionesSolicita: OpcionSelectPortal[] = listaEquipo.map((eq) => ({
    valor: eq.nombre,
    etiqueta: eq.nombre,
    subtitulo: eq.rol || 'Equipo MB',
  }));

  const opcionesAutorizaAdmin: OpcionSelectPortal[] = equipoAdministrativo.map((eq) => ({
    valor: eq.nombre,
    etiqueta: eq.nombre,
    subtitulo: eq.rol || 'Administración',
  }));

  return (
    <>
      {createPortal(
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4 backdrop-blur-sm">
          <div className="bg-[#161616] border border-gray-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            {/* ENCABEZADO + NAVEGACIÓN POR 2 SOLAPAS */}
            <div className="px-6 pt-5 pb-3 border-b border-gray-800 space-y-3 bg-[#141414]">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg font-extrabold text-white">
                      {ocEditando ? `Editar Orden de Compra · ${nroOc}` : 'Nueva Orden de Compra'}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-md bg-[#EAB308]/15 border border-[#EAB308]/40 text-[#EAB308] text-xs font-extrabold">
                      {nroOc}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-[#D4EE36]/15 border border-[#D4EE36]/40 text-[#D4EE36] text-xs font-extrabold">
                      Total: {moneda} $ {numATextoArg(totalOrdenCompra)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Completá los materiales en la Solapa 1 y los datos del proveedor, condiciones y firmas en la Solapa 2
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

              {/* SELECTOR DE 2 SOLAPAS */}
              <div className="grid grid-cols-2 gap-2 bg-[#1C1C1C] p-1 rounded-xl border border-gray-800">
                <button
                  type="button"
                  onClick={() => setSolapaActiva('materiales')}
                  className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    solapaActiva === 'materiales'
                      ? 'bg-[#EAB308] text-black shadow'
                      : 'text-gray-300 hover:text-white'
                  }`}
                >
                  <Package className="w-4 h-4" />
                  1. Presupuesto, Materiales e Impuestos ({items.length})
                </button>

                <button
                  type="button"
                  onClick={() => setSolapaActiva('condiciones')}
                  className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    solapaActiva === 'condiciones'
                      ? 'bg-[#EAB308] text-black shadow'
                      : 'text-gray-300 hover:text-white'
                  }`}
                >
                  <FileCheck className="w-4 h-4" />
                  2. Obra, Proveedor, Condiciones y Firmas
                </button>
              </div>
            </div>

            <form onSubmit={guardarOrdenCompra} className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {/* ===================================================================== */}
              {/* SOLAPA 1: PRESUPUESTO, MATERIALES E IMPUESTOS                         */}
              {/* ===================================================================== */}
              {solapaActiva === 'materiales' && (
                <>
                  {/* EXTRACCIÓN RÁPIDA + LINK DE CARPETA DESTINO */}
                  <div className="bg-[#1C1C1C] border border-gray-800 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                          <FileSpreadsheet className="w-4 h-4 text-[#D4EE36]" />
                          Leer Presupuesto (Extracción rápida sin cargar peso en la base)
                        </div>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          Seleccioná el PDF o imagen para autocompletar materiales, precios e IVA. El archivo no queda guardado; pegá el link de la carpeta destino a la derecha.
                        </p>
                      </div>

                      {archivoUrl && (
                        <button
                          type="button"
                          onClick={() => setVisorPrevio(true)}
                          className="px-3 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/40 text-sky-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Abrir carpeta / enlace
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                      <label className="md:col-span-6 border-2 border-dashed border-gray-700 hover:border-[#D4EE36] rounded-xl p-3 flex flex-col items-center justify-center text-center cursor-pointer transition-colors bg-[#141414]">
                        {analizandoPresupuesto ? (
                          <Loader2 className="w-5 h-5 text-[#D4EE36] animate-spin mb-1" />
                        ) : (
                          <Upload className="w-5 h-5 text-[#D4EE36] mb-1" />
                        )}
                        <span className="text-xs font-extrabold text-[#D4EE36]">
                          {analizandoPresupuesto
                            ? 'Extrayendo datos del presupuesto...'
                            : 'Leer datos desde PDF o Imagen'}
                        </span>
                        <span className="text-[10px] text-gray-400 mt-0.5">
                          Lectura instantánea (el archivo no se guarda)
                        </span>
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          onChange={procesarPresupuestoLocalSinGuardar}
                          className="hidden"
                        />
                      </label>

                      <div className="md:col-span-6 space-y-1.5">
                        <label className="block text-[11px] font-bold text-gray-300 flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5 text-[#EAB308]" />
                          Link de la carpeta destino (Google Drive / ubicación):
                        </label>
                        <input
                          ref={inputCarpetaLinkRef}
                          type="text"
                          value={archivoUrl}
                          onChange={(e) => setArchivoUrl(e.target.value)}
                          placeholder="https://drive.google.com/drive/folders/..."
                          className="w-full bg-[#141414] border border-gray-700 focus:border-[#EAB308] rounded-xl px-3 py-2 text-xs text-white outline-none"
                        />
                        <p className="text-[10px] text-gray-400">
                          Se guarda únicamente el link de la carpeta destino sin ralentizar el sistema.
                        </p>
                      </div>
                    </div>

                    {infoLectura && (
                      <div className="bg-emerald-950/60 border border-emerald-700/50 rounded-xl px-3.5 py-2 text-xs text-emerald-300 flex items-center gap-2">
                        <Sparkles className="w-4 h-4 flex-shrink-0" />
                        <span>{infoLectura}</span>
                      </div>
                    )}
                  </div>

                  {/* TABLA DE MATERIALES */}
                  <div className="bg-[#1C1C1C] border border-gray-800 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div className="text-xs font-extrabold text-white">
                        Detalle de Materiales y Precios ({items.length})
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="w-40">
                          <SelectPortalOscuro
                            valor={moneda}
                            opciones={[
                              { valor: 'ARS', etiqueta: 'Moneda: ARS ($)' },
                              { valor: 'USD', etiqueta: 'Moneda: USD (U$S)' },
                            ]}
                            onChange={(v) => setMoneda(v as 'ARS' | 'USD')}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={agregarRenglon}
                          className="bg-[#D4EE36] hover:bg-[#c3de28] text-black px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 stroke-[2.5]" /> Agregar material
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto max-h-60 overflow-y-auto">
                      <table className="w-full text-left border-collapse min-w-[640px]">
                        <thead className="sticky top-0 bg-[#1C1C1C] z-10">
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
                                    actualizarRenglon(
                                      it.id,
                                      'cantidad',
                                      parseFloat(e.target.value) || 0
                                    )
                                  }
                                  className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2 py-1 text-xs font-bold text-white text-center"
                                />
                              </td>
                              <td className="py-1.5 px-1">
                                <input
                                  type="text"
                                  value={it.unidad}
                                  onChange={(e) =>
                                    actualizarRenglon(it.id, 'unidad', e.target.value)
                                  }
                                  placeholder="C/U"
                                  className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2 py-1 text-xs text-gray-200 text-center"
                                />
                              </td>
                              <td className="py-1.5 px-1">
                                <input
                                  type="text"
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

                    {/* IMPUESTOS, IVA Y RETENCIONES */}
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
                  </div>
                </>
              )}

              {/* ===================================================================== */}
              {/* SOLAPA 2: OBRA, PROVEEDOR, CONDICIONES COMERCIALES Y FIRMAS           */}
              {/* ===================================================================== */}
              {solapaActiva === 'condiciones' && (
                <>
                  {/* PROYECTO / OBRA + NRO OC + FECHA + ESTADO */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-5">
                      <label className="block text-xs font-bold text-gray-200 mb-1.5">
                        Proyecto / Obra Destino <span className="text-[#EAB308]">*</span>
                      </label>
                      <SelectPortalOscuro
                        valor={proyectoCodigo}
                        opciones={opcionesProyectos}
                        accentColor="gold"
                        onChange={(cod) => {
                          setProyectoCodigo(cod);
                          const p = proyectos.find((x) => x.codigo === cod);
                          if (p?.ubicacion && !lugarEntrega) {
                            setLugarEntrega(p.ubicacion);
                          }
                        }}
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-gray-200 mb-1.5">N° Orden</label>
                      <input
                        type="text"
                        required
                        value={nroOc}
                        onChange={(e) => setNroOc(e.target.value)}
                        className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-3 py-2 text-xs font-extrabold text-[#EAB308]"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-gray-200 mb-1.5">Fecha</label>
                      <input
                        type="date"
                        value={fecha}
                        onChange={(e) => setFecha(e.target.value)}
                        className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-2.5 py-2 text-xs text-white [color-scheme:dark]"
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-xs font-bold text-gray-200 mb-1.5">Estado OC</label>
                      <SelectPortalOscuro
                        valor={estadoOc}
                        opciones={ESTADOS_OC.map((e) => ({ valor: e, etiqueta: e }))}
                        onChange={setEstadoOc}
                      />
                    </div>
                  </div>

                  {/* FICHA COMPLETA DEL PROVEEDOR */}
                  <div className="bg-[#1C1C1C] border border-gray-800 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-[#EAB308]" />
                        Datos del Proveedor
                      </div>

                      <div className="w-64">
                        <SelectPortalOscuro
                          valor={proveedorSelectId}
                          placeholder="Autocompletar desde directorio..."
                          opciones={opcionesProveedoresSelect}
                          accentColor="lime"
                          onChange={(idSel) => {
                            const encontrado = listaProveedores.find(
                              (p) => String(p.id) === String(idSel)
                            );
                            if (encontrado) aplicarDatosProveedor(encontrado);
                          }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      <div className="md:col-span-6">
                        <label className="block text-[11px] font-bold text-gray-300 mb-1">
                          Razón Social <span className="text-[#EAB308]">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={razonSocial}
                          onChange={(e) => setRazonSocial(e.target.value)}
                          placeholder="Nombre o Razón Social del proveedor"
                          className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs font-semibold text-white"
                        />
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

                      <div className="md:col-span-3">
                        <label className="block text-[11px] font-bold text-gray-300 mb-1">
                          Cond. IVA
                        </label>
                        <SelectPortalOscuro
                          valor={condicionIva}
                          opciones={CONDICIONES_IVA.map((iva) => ({ valor: iva, etiqueta: iva }))}
                          onChange={setCondicionIva}
                        />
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
                        <label className="block text-[11px] font-bold text-gray-300 mb-1">
                          E-mail
                        </label>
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

                  {/* CONDICIONES COMERCIALES */}
                  <div className="bg-[#1C1C1C] border border-gray-800 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                        <Truck className="w-4 h-4 text-[#EAB308]" />
                        Condiciones Comerciales
                      </div>
                      <span className="text-[10px] text-gray-400">
                        Podés agregar o quitar formas de pago desde Configuración (Ajustes del Estudio)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      <div className="md:col-span-4">
                        <label className="block text-[11px] font-bold text-gray-300 mb-1">
                          Forma de Pago Acordada
                        </label>
                        <SelectPortalOscuro
                          valor={formaPago}
                          opciones={opcionesFormasPago}
                          onChange={setFormaPago}
                        />
                      </div>

                      <div className="md:col-span-3">
                        <label className="block text-[11px] font-bold text-gray-300 mb-1">
                          Validez de la Oferta
                        </label>
                        <SelectPortalOscuro
                          valor={validezOferta}
                          opciones={VALIDEZ_OFERTA_OPCIONES.map((v) => ({ valor: v, etiqueta: v }))}
                          onChange={setValidezOferta}
                        />
                      </div>

                      <div className="md:col-span-3">
                        <label className="block text-[11px] font-bold text-gray-300 mb-1">
                          Costos de Flete
                        </label>
                        <SelectPortalOscuro
                          valor={modalidadFlete}
                          opciones={MODALIDADES_FLETE_OPCIONES.map((mf) => ({
                            valor: mf,
                            etiqueta: mf,
                          }))}
                          onChange={(mf) => {
                            setModalidadFlete(mf);
                            if (mf === 'Incluido en el precio (Bonificado)') setCostoFlete(0);
                          }}
                        />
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
                          <Link2 className="w-3 h-3 text-[#EAB308]" /> Link Carpeta Destino
                        </label>
                        <input
                          type="text"
                          value={archivoUrl}
                          onChange={(e) => setArchivoUrl(e.target.value)}
                          placeholder="https://drive.google.com/drive/folders/..."
                          className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* FIRMAS DE APROBACIÓN INTERNA */}
                  <div className="bg-[#1C1C1C] border border-gray-800 rounded-2xl p-4 space-y-3">
                    <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#D4EE36]" />
                      Firmas de Aprobación Interna
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-300 mb-1">
                          Solicita la Compra
                        </label>
                        <SelectPortalOscuro
                          valor={solicitadoPor}
                          placeholder="Seleccionar solicitante..."
                          opciones={opcionesSolicita}
                          onChange={setSolicitadoPor}
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-gray-300 mb-1">
                          Autoriza (Personal Admin.)
                        </label>
                        <SelectPortalOscuro
                          valor={autorizadoPor}
                          placeholder="Seleccionar administrativo..."
                          accentColor="gold"
                          opciones={opcionesAutorizaAdmin}
                          onChange={setAutorizadoPor}
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* PIE FIJO DE ACCIONES Y TOTALES */}
              <div className="flex flex-wrap justify-between items-center gap-3 pt-3 border-t border-gray-800">
                <div className="flex items-center gap-4 text-xs">
                  <span className="text-gray-400">
                    Neto: <strong className="text-white">{moneda} ${numATextoArg(subtotalNetoItems)}</strong>
                  </span>
                  {totalImpuestos > 0 && (
                    <span className="text-gray-400">
                      Impuestos: <strong className="text-gray-200">{moneda} ${numATextoArg(totalImpuestos)}</strong>
                    </span>
                  )}
                  <span className="text-[#EAB308] font-extrabold">
                    Total: {moneda} ${numATextoArg(totalOrdenCompra)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-300 hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>

                  {solapaActiva === 'materiales' ? (
                    <button
                      type="button"
                      onClick={() => setSolapaActiva('condiciones')}
                      className="bg-[#D4EE36] hover:bg-[#c3de28] text-black px-5 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer"
                    >
                      Siguiente: Proveedor y Firmas →
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={cargando}
                      className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-5 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      {cargando ? 'Guardando...' : 'Guardar Orden de Compra'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      <VisorArchivoModal
        abierto={visorPrevio}
        url={archivoUrl}
        titulo={`Carpeta Destino · ${nroOc}`}
        onClose={() => setVisorPrevio(false)}
      />
    </>
  );
}