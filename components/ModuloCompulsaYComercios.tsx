"use client";

import { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { extraerItemsPresupuestoPdf } from '@/lib/leerFacturaPdf';
import {
  Scale,
  Store,
  Building2,
  Plus,
  Trash2,
  X,
  Upload,
  Loader2,
  CheckCircle2,
  ShieldCheck,
  Award,
  Truck,
  CreditCard,
  Clock,
  ClipboardCopy,
  FileCheck,
  MessageSquare,
  Send,
  FileSpreadsheet,
  Sparkles,
  MapPin,
  AlertCircle,
  ChevronDown,
  MessageCircle,
  Mail,
  Copy,
  Crown,
} from 'lucide-react';

export interface ItemSolicitudRfq {
  id: string;
  cantidad: number;
  unidad: string;
  descripcion: string;
}

export interface PrecioItemCotizado {
  item_id: string;
  precio_unitario: number;
  subtotal: number;
  disponible: boolean;
}

export interface AclaracionPublicaRfq {
  id: string;
  pregunta: string;
  fecha_pregunta: string;
  respuesta?: string;
  fecha_respuesta?: string;
}

const NOMBRE_MARCA_APP = 'ObraClick';

const RUBROS_B2B = [
  'Corralón / Obra Gruesa',
  'Electricidad e Iluminación',
  'Sanitarios y Gas',
  'Construcción en Seco (Durlock)',
  'Pinturería y Revestimientos',
  'Aberturas y Herrería',
  'Otros Materiales',
];

const FORMAS_PAGO_RFQ = [
  'Transferencia / Contado',
  'E-Cheq 30 días',
  'E-Cheq 30 / 60 días',
  'E-Cheq 30 / 60 / 90 días',
  'Cuenta Corriente 15 días',
];

const ZONAS_ENTREGA_OPCIONES: { id: 'obra' | 'empresa' | 'otro'; label: string }[] = [
  { id: 'obra', label: 'Ubicación de la Obra seleccionada' },
  { id: 'empresa', label: 'Ubicación de Mi Empresa (Depósito / Sede)' },
  { id: 'otro', label: 'Otro (Pegar Google Maps o dirección)' },
];

function numArg(n: number): string {
  return Number(n || 0).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function parsearTextoWhatsAppAItems(textoRaw: string): ItemSolicitudRfq[] {
  const lineas = textoRaw
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s•\-*–—>]+/, '').trim())
    .filter((l) => l.length > 0);

  const unidadesConocidas =
    /^(bolsas?|bolsa|barras?|barra|m3|m2|mts?|metros?|unidades?|unidad|c\/u|un|u|cajas?|caja|latas?|lata|baldes?|balde|rollos?|rollo|placas?|placa|caños?|caño|kg|kilos?|litros?|lts?|pallets?|pallet|bolsones?|bolson)$/i;

  const resultado: ItemSolicitudRfq[] = [];

  lineas.forEach((linea, idx) => {
    const matchInicio = linea.match(/^(\d+(?:[.,]\d+)?)\s*(?:x\s*)?(.*)$/i);
    if (matchInicio) {
      const cant = parseFloat(matchInicio[1].replace(',', '.')) || 1;
      const resto = matchInicio[2].trim();
      if (!resto) return;

      const palabras = resto.split(/\s+/);
      let unidad = 'C/U';
      let descripcion = resto;

      if (palabras.length >= 2 && unidadesConocidas.test(palabras[0])) {
        unidad = palabras[0].toUpperCase();
        descripcion = palabras.slice(1).join(' ');
      }

      resultado.push({
        id: `wa-${Date.now()}-${idx}`,
        cantidad: cant,
        unidad,
        descripcion,
      });
      return;
    }

    const matchFinal = linea.match(/^(.*?)\s*(?:x|:|-)\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z/²³]+)?$/i);
    if (matchFinal && matchFinal[1].trim()) {
      const desc = matchFinal[1].trim();
      const cant = parseFloat(matchFinal[2].replace(',', '.')) || 1;
      const unRaw = (matchFinal[3] || '').trim();
      const unidad = unRaw && unidadesConocidas.test(unRaw) ? unRaw.toUpperCase() : 'C/U';

      resultado.push({
        id: `wa-${Date.now()}-${idx}`,
        cantidad: cant,
        unidad,
        descripcion: desc,
      });
      return;
    }

    resultado.push({
      id: `wa-${Date.now()}-${idx}`,
      cantidad: 1,
      unidad: 'C/U',
      descripcion: linea,
    });
  });

  return resultado;
}

async function extraerItemsDesdeExcelOCsv(file: File): Promise<ItemSolicitudRfq[]> {
  const nombre = file.name.toLowerCase();

  if (nombre.endsWith('.csv') || file.type === 'text/csv') {
    const texto = await file.text();
    const lineas = texto.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const items: ItemSolicitudRfq[] = [];

    lineas.forEach((linea, idx) => {
      const sep = linea.includes(';') ? ';' : ',';
      const cols = linea.split(sep).map((c) => c.replace(/^["']|["']$/g, '').trim());
      if (cols.length === 0) return;

      const numColIdx = cols.findIndex((c) => /^\d+(?:[.,]\d+)?$/.test(c));
      if (idx === 0 && numColIdx === -1) return;

      if (numColIdx !== -1) {
        const cant = parseFloat(cols[numColIdx].replace(',', '.')) || 1;
        const otrasCols = cols.filter((_, i) => i !== numColIdx && _.length > 0);
        const unidadCol = otrasCols.find((c) => c.length <= 8 && /^[a-zA-Z/²³]+$/.test(c));
        const descCol =
          otrasCols.find((c) => c !== unidadCol) || otrasCols[0] || `Ítem ${idx + 1}`;

        items.push({
          id: `csv-${Date.now()}-${idx}`,
          cantidad: cant,
          unidad: (unidadCol || 'C/U').toUpperCase(),
          descripcion: descCol,
        });
      }
    });

    return items;
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    try {
      const entradas = await leerEntradasZip(bytes);
      const sharedStringsXml = entradas['xl/sharedStrings.xml'] || '';
      const sheet1Xml =
        entradas['xl/worksheets/sheet1.xml'] ||
        Object.entries(entradas).find(([k]) => k.startsWith('xl/worksheets/sheet'))?.[1] ||
        '';

      const sharedStrings: string[] = [];
      if (sharedStringsXml) {
        const docSs = new DOMParser().parseFromString(sharedStringsXml, 'application/xml');
        const siNodes = Array.from(docSs.getElementsByTagName('si'));
        for (const si of siNodes) {
          const tNodes = Array.from(si.getElementsByTagName('t'));
          sharedStrings.push(tNodes.map((t) => t.textContent || '').join(''));
        }
      }

      if (sheet1Xml) {
        const docSheet = new DOMParser().parseFromString(sheet1Xml, 'application/xml');
        const rows = Array.from(docSheet.getElementsByTagName('row'));
        const items: ItemSolicitudRfq[] = [];

        rows.forEach((row, rIdx) => {
          const cells = Array.from(row.getElementsByTagName('c'));
          const valores: string[] = [];

          for (const c of cells) {
            const tipo = c.getAttribute('t');
            const vNode = c.getElementsByTagName('v')[0];
            const isNode = c.getElementsByTagName('is')[0];
            let val = '';

            if (tipo === 's' && vNode?.textContent) {
              val = sharedStrings[parseInt(vNode.textContent, 10)] || '';
            } else if (tipo === 'inlineStr' && isNode) {
              val = isNode.textContent || '';
            } else if (vNode?.textContent) {
              val = vNode.textContent;
            }
            if (val.trim()) valores.push(val.trim());
          }

          if (valores.length === 0) return;
          const numVal = valores.find((v) => /^\d+(?:[.,]\d+)?$/.test(v));
          if (rIdx === 0 && !numVal) return;

          if (numVal) {
            const cant = parseFloat(numVal.replace(',', '.')) || 1;
            const textos = valores.filter((v) => v !== numVal);
            const unidad = textos.find((t) => t.length <= 8 && /^[a-zA-Z/²³]+$/.test(t));
            const desc = textos.find((t) => t !== unidad) || textos[0] || '';
            if (desc) {
              items.push({
                id: `xlsx-${Date.now()}-${rIdx}`,
                cantidad: cant,
                unidad: (unidad || 'C/U').toUpperCase(),
                descripcion: desc,
              });
            }
          }
        });

        return items;
      }
    } catch {
      // Silencioso
    }
  }

  return [];
}

async function leerEntradasZip(bytes: Uint8Array): Promise<Record<string, string>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8');
  const resultado: Record<string, string> = {};
  let offset = 0;

  while (offset + 30 < bytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;

    const compMethod = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);

    const nameBytes = bytes.slice(offset + 30, offset + 30 + nameLen);
    const fileName = decoder.decode(nameBytes);
    const dataStart = offset + 30 + nameLen + extraLen;
    const compData = bytes.slice(dataStart, dataStart + compSize);

    if (
      fileName === 'xl/sharedStrings.xml' ||
      fileName.startsWith('xl/worksheets/sheet')
    ) {
      if (compMethod === 0) {
        resultado[fileName] = decoder.decode(compData);
      } else if (compMethod === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(compData);
        writer.close();
        const rawBuf = await new Response(ds.readable).arrayBuffer();
        resultado[fileName] = decoder.decode(rawBuf);
      }
    }

    offset = dataStart + compSize;
  }

  return resultado;
}

export default function ModuloCompulsaYComercios({
  empresasIniciales = [],
  solicitudesIniciales = [],
  cotizacionesIniciales = [],
  proyectos = [],
  soloComercio = false,
  nombreComercioLogueado = '',
  onNotificar,
  onOcGenerada,
}: {
  empresasIniciales: any[];
  solicitudesIniciales: any[];
  cotizacionesIniciales: any[];
  proyectos: any[];
  soloComercio?: boolean;
  nombreComercioLogueado?: string;
  onNotificar: (msg: string) => void;
  onOcGenerada: () => void;
}) {
  const [montado, setMontado] = useState(false);
  const [subVista, setSubVista] = useState<'compulsas' | 'portal_comercio' | 'empresas'>(
    soloComercio ? 'portal_comercio' : 'compulsas'
  );

  const [ubicacionEmpresaConfig, setUbicacionEmpresaConfig] = useState(
    'Berazategui, Buenos Aires (https://maps.google.com/?q=Berazategui,+Buenos+Aires)'
  );
  const [nombreEstudioConfig, setNombreEstudioConfig] = useState('MB Arquitectura SA');

  const sincronizarConfiguracion = () => {
    try {
      const raw = localStorage.getItem('mb_ajustes_estudio');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.ubicacionEmpresa) setUbicacionEmpresaConfig(parsed.ubicacionEmpresa);
        if (parsed.nombreEstudio) setNombreEstudioConfig(parsed.nombreEstudio);
      }
    } catch {
      // Silencioso
    }
  };

  useEffect(() => {
    if (soloComercio) setSubVista('portal_comercio');
  }, [soloComercio]);

  const [empresas, setEmpresas] = useState<any[]>(empresasIniciales);
  const [solicitudes, setSolicitudes] = useState<any[]>(solicitudesIniciales);
  const [cotizaciones, setCotizaciones] = useState<any[]>(cotizacionesIniciales);

  const [dropAbierto, setDropAbierto] = useState<
    null | 'rubro_sol' | 'obra_sol' | 'zona_sol' | 'forma_pago_cot' | 'rubro_emp'
  >(null);
  const refModalSol = useRef<HTMLFormElement>(null);
  const refModalCot = useRef<HTMLFormElement>(null);
  const refModalEmp = useRef<HTMLFormElement>(null);

  const [modalNuevaSol, setModalNuevaSol] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [leyendoArchivo, setLeyendoArchivo] = useState(false);
  const [textoWhatsAppPegado, setTextoWhatsAppPegado] = useState('');
  const [proyectoCodigo, setProyectoCodigo] = useState(proyectos[0]?.codigo || '');
  const [rubroSol, setRubroSol] = useState(RUBROS_B2B[0]);
  const [tipoZonaEntrega, setTipoZonaEntrega] = useState<'obra' | 'empresa' | 'otro'>('obra');
  const [zonaEntregaOtroTexto, setZonaEntregaOtroTexto] = useState('');
  const [fechaLimiteSol] = useState(
    new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0]
  );
  const [itemsSol, setItemsSol] = useState<ItemSolicitudRfq[]>([
    { id: 'rfq-1', cantidad: 100, unidad: 'BOLSAS', descripcion: '' },
  ]);

  const [nuevaPreguntaPorSol, setNuevaPreguntaPorSol] = useState<Record<string, string>>({});
  const [nuevaRespuestaPorAcl, setNuevaRespuestaPorAcl] = useState<Record<string, string>>({});

  const [solicitudCotizando, setSolicitudCotizando] = useState<any | null>(null);
  const [comercioSeleccionadoId, setComercioSeleccionadoId] = useState('');
  const [comercioNombreManual, setComercioNombreManual] = useState('');
  const [monedaCot, setMonedaCot] = useState<'ARS' | 'USD'>('ARS');
  const [costoFleteCot, setCostoFleteCot] = useState<number>(0);
  const [formaPagoCot, setFormaPagoCot] = useState(FORMAS_PAGO_RFQ[0]);
  const [plazoEntregaCot, setPlazoEntregaCot] = useState('48 hs');
  const [obsCot, setObsCot] = useState('');
  const [preciosPorItem, setPreciosPorItem] = useState<Record<string, number>>({});
  const [leyendoPresupuestoProveedor, setLeyendoPresupuestoProveedor] = useState(false);
  const [infoLecturaProveedor, setInfoLecturaProveedor] = useState<string | null>(null);

  // Modal Alta Empresa / Comercio (App Maestra)
  const [modalNuevaEmpresa, setModalNuevaEmpresa] = useState(false);
  const [empNombre, setEmpNombre] = useState('');
  const [empTitularNombre, setEmpTitularNombre] = useState('');
  const [empCuit, setEmpCuit] = useState('');
  const [empTipo, setEmpTipo] = useState<'constructora' | 'comercio'>('comercio');
  const [empZona, setEmpZona] = useState('Berazategui / Quilmes / Zona Sur');
  const [empRubro, setEmpRubro] = useState(RUBROS_B2B[0]);
  const [empWhatsapp, setEmpWhatsapp] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empresaBienvenidaModal, setEmpresaBienvenidaModal] = useState<any | null>(null);

  useEffect(() => {
    setMontado(true);
    sincronizarConfiguracion();
    window.addEventListener('mb_ajustes_actualizados', sincronizarConfiguracion);
    return () => window.removeEventListener('mb_ajustes_actualizados', sincronizarConfiguracion);
  }, []);

  useEffect(() => {
    setEmpresas(empresasIniciales);
    setSolicitudes(solicitudesIniciales);
    setCotizaciones(cotizacionesIniciales);
  }, [empresasIniciales, solicitudesIniciales, cotizacionesIniciales]);

  useEffect(() => {
    const cerrarDrops = (e: MouseEvent) => {
      const target = e.target as Node;
      const dentroSol = refModalSol.current?.contains(target);
      const dentroCot = refModalCot.current?.contains(target);
      const dentroEmp = refModalEmp.current?.contains(target);
      if (!dentroSol && !dentroCot && !dentroEmp) {
        setDropAbierto(null);
      }
    };
    document.addEventListener('mousedown', cerrarDrops);
    return () => document.removeEventListener('mousedown', cerrarDrops);
  }, []);

  const comerciosRegistrados = useMemo(
    () => empresas.filter((e) => e.tipo === 'comercio'),
    [empresas]
  );

  const constructorasRegistradas = useMemo(
    () => empresas.filter((e) => e.tipo === 'constructora'),
    [empresas]
  );

  const proyectoSeleccionadoSol = useMemo(
    () => proyectos.find((p) => p.codigo === proyectoCodigo),
    [proyectos, proyectoCodigo]
  );

  const zonaEntregaCalculada = useMemo(() => {
    if (tipoZonaEntrega === 'obra') {
      if (proyectoSeleccionadoSol?.ubicacion) {
        return `Obra ${proyectoSeleccionadoSol.nombre || proyectoSeleccionadoSol.codigo} · ${proyectoSeleccionadoSol.ubicacion}`;
      }
      if (proyectoSeleccionadoSol) {
        return `Obra ${proyectoSeleccionadoSol.nombre || proyectoSeleccionadoSol.codigo} (Zona Sur / Buenos Aires)`;
      }
      return 'Obra en ejecución · Zona Sur';
    }
    if (tipoZonaEntrega === 'empresa') {
      return `Sede / Depósito ${nombreEstudioConfig} · ${ubicacionEmpresaConfig}`;
    }
    return zonaEntregaOtroTexto.trim() || 'Dirección a coordinar';
  }, [
    tipoZonaEntrega,
    proyectoSeleccionadoSol,
    nombreEstudioConfig,
    ubicacionEmpresaConfig,
    zonaEntregaOtroTexto,
  ]);

  // =========================================================================
  // MENSAJE DE BIENVENIDA SIN CARACTERES ROTOS Y CON LINK VERDE COMPLETO
  // =========================================================================
  const generarMensajeBienvenidaEmpresa = (emp: any) => {
    const origin =
      typeof window !== 'undefined' &&
      window.location.origin &&
      !window.location.origin.includes('localhost')
        ? window.location.origin
        : 'https://mb-arquitectura-workspace.vercel.app';

    const correoLimpio = String(emp.email || '').trim().toLowerCase();
    const linkAcceso = correoLimpio ? `${origin}/?invitado=${correoLimpio}` : origin;
    const nombreEmp = String(emp.nombre || '').trim();
    const nombreTitular = String(emp.titular_nombre || emp.nombre || '').trim();
    const esComercio = emp.tipo === 'comercio';

    if (esComercio) {
      return [
        `Hola *${nombreTitular}* de *${nombreEmp}*, te damos la bienvenida a *${NOMBRE_MARCA_APP}*.`,
        '',
        'Ya tenes tu cuenta activa como Titular de Comercio para recibir pedidos de cotizacion de obras en tu zona sin comisiones.',
        '',
        '*Ingresa y descarga la App desde este enlace directo:*',
        linkAcceso,
        '',
        `Inicia sesion con tu correo *${correoLimpio || 'habilitado'}* o tocando Continuar con Google. Te esperamos!`,
      ].join('\n');
    }

    return [
      `Hola *${nombreTitular}* de *${nombreEmp}*, te damos la bienvenida a *${NOMBRE_MARCA_APP}*.`,
      '',
      'Ya habilitamos tu cuenta como Titular de Empresa para gestionar tus obras, cargar computos de materiales, recibir cotizaciones comparadas e invitar a tu propio equipo de trabajo.',
      '',
      '*Ingresa y descarga la App desde este enlace directo:*',
      linkAcceso,
      '',
      `Inicia sesion con tu correo *${correoLimpio || 'habilitado'}* o tocando Continuar con Google. Bienvenido!`,
    ].join('\n');
  };

  const enviarBienvenidaWhatsApp = async (emp: any) => {
    const mensaje = generarMensajeBienvenidaEmpresa(emp);
    try {
      await navigator.clipboard.writeText(mensaje);
    } catch {
      // Silencioso
    }

    const digitos = String(emp.telefono_whatsapp || '').replace(/\D/g, '');
    const telFinal =
      digitos.startsWith('54')
        ? digitos
        : digitos.startsWith('0')
        ? `549${digitos.slice(1)}`
        : digitos.length === 10
        ? `549${digitos}`
        : digitos;

    const url = telFinal
      ? `https://api.whatsapp.com/send?phone=${telFinal}&text=${encodeURIComponent(mensaje)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(mensaje)}`;

    window.open(url, '_blank', 'noopener,noreferrer');
    onNotificar(`Mensaje copiado y abriendo WhatsApp para ${emp.nombre}`);
  };

  const enviarBienvenidaGmail = (emp: any) => {
    const mensaje = generarMensajeBienvenidaEmpresa(emp).replace(/\*/g, '');
    const asunto = `Bienvenido a ${NOMBRE_MARCA_APP} - Acceso y descarga de la App`;
    const url = `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(
      emp.email || ''
    )}&su=${encodeURIComponent(asunto)}&body=${encodeURIComponent(mensaje)}`;

    window.open(url, '_blank', 'noopener,noreferrer');
    onNotificar(`Abriendo Gmail para enviar bienvenida a ${emp.nombre}`);
  };

  const copiarBienvenida = async (emp: any) => {
    const mensaje = generarMensajeBienvenidaEmpresa(emp);
    try {
      await navigator.clipboard.writeText(mensaje);
      onNotificar(`Mensaje de bienvenida y link copiados para ${emp.nombre}`);
    } catch {
      onNotificar('Mensaje listo para compartir');
    }
  };

  const importarItemsDesdeArchivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLeyendoArchivo(true);
    try {
      const nombreLower = file.name.toLowerCase();
      const esExcelOCsv =
        nombreLower.endsWith('.xlsx') ||
        nombreLower.endsWith('.xls') ||
        nombreLower.endsWith('.csv');

      if (esExcelOCsv) {
        const itemsExcel = await extraerItemsDesdeExcelOCsv(file);
        if (itemsExcel.length > 0) {
          setItemsSol(itemsExcel);
          onNotificar(`${itemsExcel.length} materiales importados desde ${file.name}`);
        } else {
          onNotificar('No se detectaron filas con cantidades en la planilla; pegá el texto o cargalo manual.');
        }
        return;
      }

      const res = await extraerItemsPresupuestoPdf(file);
      if (Array.isArray(res.items) && res.items.length > 0) {
        setItemsSol(
          res.items.map((it, idx) => ({
            id: `pdf-rfq-${Date.now()}-${idx}`,
            cantidad: Number(it.cantidad || 1),
            unidad: it.unidad || 'C/U',
            descripcion: it.descripcion || '',
          }))
        );
        onNotificar(`${res.items.length} materiales extraídos para la compulsa`);
      } else {
        onNotificar('No se detectaron renglones automáticos; pegá el listado desde WhatsApp');
      }
    } finally {
      e.target.value = '';
      setLeyendoArchivo(false);
    }
  };

  const procesarTextoWhatsApp = () => {
    if (!textoWhatsAppPegado.trim()) return;
    const detectados = parsearTextoWhatsAppAItems(textoWhatsAppPegado);
    if (detectados.length > 0) {
      setItemsSol(detectados);
      setTextoWhatsAppPegado('');
      onNotificar(`${detectados.length} materiales cargados desde el mensaje de WhatsApp`);
    }
  };

  const crearSolicitudCotizacion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    const validos = itemsSol.filter((i) => i.descripcion.trim() && i.cantidad > 0);
    if (validos.length === 0) {
      alert('Agregá al menos un material con cantidad mayor a 0.');
      return;
    }

    if (tipoZonaEntrega === 'otro' && !zonaEntregaOtroTexto.trim()) {
      alert('Ingresá la dirección o pegá el enlace de Google Maps para la entrega.');
      return;
    }

    setGuardando(true);
    try {
      const empMatch = constructorasRegistradas.find(
        (c) => c.nombre.toLowerCase() === nombreEstudioConfig.trim().toLowerCase()
      );

      const payload = {
        empresa_constructora_id: empMatch?.id || null,
        constructora_nombre: nombreEstudioConfig.trim() || 'MB Arquitectura SA',
        proyecto_codigo: proyectoSeleccionadoSol?.codigo || proyectoCodigo || null,
        proyecto_nombre: proyectoSeleccionadoSol?.nombre || null,
        rubro: rubroSol,
        zona_entrega: zonaEntregaCalculada,
        fecha_limite: fechaLimiteSol || null,
        estado: 'Abierta',
        items: validos,
        aclaraciones: [],
      };

      const { data, error } = await supabase
        .from('solicitudes_cotizacion')
        .insert([payload])
        .select()
        .single();

      if (error) {
        alert('Error al publicar compulsa: ' + error.message);
        return;
      }

      if (data) setSolicitudes((prev) => [data, ...prev]);
      setModalNuevaSol(false);
      onNotificar('Compulsa publicada · Alarma enviada a los comercios de la zona');
    } finally {
      setGuardando(false);
    }
  };

  const enviarPreguntaAnonimaComercio = async (sol: any) => {
    const texto = String(nuevaPreguntaPorSol[sol.id] || '').trim();
    if (!texto || guardando) return;

    setGuardando(true);
    try {
      const actuales: AclaracionPublicaRfq[] = Array.isArray(sol.aclaraciones)
        ? sol.aclaraciones
        : [];
      const nuevaAcl: AclaracionPublicaRfq = {
        id: `acl-${Date.now()}`,
        pregunta: texto,
        fecha_pregunta: new Date().toLocaleDateString('es-AR'),
      };
      const actualizadas = [...actuales, nuevaAcl];

      const { error } = await supabase
        .from('solicitudes_cotizacion')
        .update({ aclaraciones: actualizadas })
        .eq('id', sol.id);

      if (error) {
        alert('Error al publicar consulta: ' + error.message);
        return;
      }

      setSolicitudes((prev) =>
        prev.map((s) => (s.id === sol.id ? { ...s, aclaraciones: actualizadas } : s))
      );
      setNuevaPreguntaPorSol((prev) => ({ ...prev, [sol.id]: '' }));
      onNotificar('Consulta anónima publicada para todos los comercios');
    } finally {
      setGuardando(false);
    }
  };

  const responderAclaracionPublica = async (sol: any, aclId: string) => {
    const respTexto = String(nuevaRespuestaPorAcl[aclId] || '').trim();
    if (!respTexto || guardando) return;

    setGuardando(true);
    try {
      const actuales: AclaracionPublicaRfq[] = Array.isArray(sol.aclaraciones)
        ? sol.aclaraciones
        : [];
      const actualizadas = actuales.map((a) =>
        a.id === aclId
          ? {
              ...a,
              respuesta: respTexto,
              fecha_respuesta: new Date().toLocaleDateString('es-AR'),
            }
          : a
      );

      const { error } = await supabase
        .from('solicitudes_cotizacion')
        .update({ aclaraciones: actualizadas })
        .eq('id', sol.id);

      if (error) {
        alert('Error al guardar respuesta: ' + error.message);
        return;
      }

      setSolicitudes((prev) =>
        prev.map((s) => (s.id === sol.id ? { ...s, aclaraciones: actualizadas } : s))
      );
      setNuevaRespuestaPorAcl((prev) => ({ ...prev, [aclId]: '' }));
      onNotificar('Aclaración publicada para todos los comercios cotizantes');
    } finally {
      setGuardando(false);
    }
  };

  const abrirModalCotizarComercio = (sol: any) => {
    setSolicitudCotizando(sol);
    setDropAbierto(null);
    const primerComercio = comerciosRegistrados[0];
    setComercioSeleccionadoId(primerComercio ? String(primerComercio.id) : '');
    setComercioNombreManual(
      nombreComercioLogueado || (primerComercio ? primerComercio.nombre : '')
    );
    setMonedaCot('ARS');
    setCostoFleteCot(0);
    setFormaPagoCot(FORMAS_PAGO_RFQ[0]);
    setPlazoEntregaCot('48 hs');
    setObsCot('');
    setInfoLecturaProveedor(null);
    const initPrecios: Record<string, number> = {};
    (sol.items || []).forEach((it: ItemSolicitudRfq) => {
      initPrecios[it.id] = 0;
    });
    setPreciosPorItem(initPrecios);
  };

  const leerPresupuestoProveedorEfimero = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !solicitudCotizando) return;
    setLeyendoPresupuestoProveedor(true);
    setInfoLecturaProveedor(null);

    try {
      const detectado = await extraerItemsPresupuestoPdf(file);
      const nuevosPrecios = { ...preciosPorItem };
      let coincidencias = 0;

      if (Array.isArray(detectado.items) && detectado.items.length > 0) {
        (solicitudCotizando.items || []).forEach((itSol: ItemSolicitudRfq, idxSol: number) => {
          const palabrasClave = String(itSol.descripcion || '')
            .toLowerCase()
            .split(/[\s,.-]+/)
            .filter((w) => w.length >= 4);

          const matchPorTexto = detectado.items.find((itPdf) => {
            const descPdf = String(itPdf.descripcion || '').toLowerCase();
            return palabrasClave.some((pal) => descPdf.includes(pal));
          });

          const elegido = matchPorTexto || detectado.items[idxSol];
          if (elegido && Number(elegido.precioUnitario) > 0) {
            nuevosPrecios[itSol.id] = Number(elegido.precioUnitario);
            coincidencias++;
          }
        });
      }

      if (detectado.condicionesPago) {
        setObsCot((prev) => prev || `Condición: ${detectado.condicionesPago}`);
      }

      setPreciosPorItem(nuevosPrecios);
      setInfoLecturaProveedor(
        coincidencias > 0
          ? `Se cargaron ${coincidencias} precios unitarios automáticamente. El PDF no se guarda ni se envía al comprador.`
          : 'Presupuesto analizado y descartado de memoria. Verificá los precios unitarios.'
      );
    } finally {
      e.target.value = '';
      setLeyendoPresupuestoProveedor(false);
    }
  };

  const totalCotizacionActual = useMemo(() => {
    if (!solicitudCotizando) return 0;
    const sumaItems = (solicitudCotizando.items || []).reduce(
      (acc: number, it: ItemSolicitudRfq) => {
        const pu = Number(preciosPorItem[it.id] || 0);
        return acc + Number(it.cantidad || 0) * pu;
      },
      0
    );
    return Math.round((sumaItems + Number(costoFleteCot || 0)) * 100) / 100;
  }, [solicitudCotizando, preciosPorItem, costoFleteCot]);

  const enviarCotizacionComercio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!solicitudCotizando || guardando) return;
    const nombreComercioFinal = comercioNombreManual.trim();
    if (!nombreComercioFinal) {
      alert('Indicá el nombre del comercio / corralón que cotiza.');
      return;
    }

    setGuardando(true);
    try {
      const preciosItems: PrecioItemCotizado[] = (solicitudCotizando.items || []).map(
        (it: ItemSolicitudRfq) => {
          const pu = Number(preciosPorItem[it.id] || 0);
          return {
            item_id: it.id,
            precio_unitario: pu,
            subtotal: Math.round(Number(it.cantidad || 0) * pu * 100) / 100,
            disponible: pu > 0,
          };
        }
      );

      const payload = {
        solicitud_id: solicitudCotizando.id,
        empresa_comercio_id: comercioSeleccionadoId || null,
        comercio_nombre: nombreComercioFinal,
        moneda: monedaCot,
        precios_items: preciosItems,
        costo_flete: Number(costoFleteCot || 0),
        forma_pago: formaPagoCot,
        plazo_entrega: plazoEntregaCot.trim() || '48 hs',
        total: totalCotizacionActual,
        adjudicada: false,
        observaciones: obsCot.trim() || null,
      };

      const { data, error } = await supabase
        .from('cotizaciones_proveedores')
        .insert([payload])
        .select()
        .single();

      if (error) {
        alert('Error al enviar cotización: ' + error.message);
        return;
      }

      if (data) setCotizaciones((prev) => [data, ...prev]);
      setSolicitudCotizando(null);
      onNotificar(`Cotización de ${nombreComercioFinal} enviada al comprador (sin adjuntos)`);
    } finally {
      setGuardando(false);
    }
  };

  const adjudicarYGenerarOc = async (sol: any, cotGanadora: any) => {
    if (guardando) return;
    setGuardando(true);
    try {
      await Promise.all([
        supabase
          .from('cotizaciones_proveedores')
          .update({ adjudicada: true })
          .eq('id', cotGanadora.id),
        supabase
          .from('solicitudes_cotizacion')
          .update({ estado: 'Adjudicada' })
          .eq('id', sol.id),
      ]);

      const itemsOc = (sol.items || []).map((it: ItemSolicitudRfq, idx: number) => {
        const precioObj = (cotGanadora.precios_items || []).find(
          (p: PrecioItemCotizado) => p.item_id === it.id
        );
        const pu = Number(precioObj?.precio_unitario || 0);
        return {
          id: `rfq-oc-${idx}-${Date.now()}`,
          cantidad: Number(it.cantidad || 1),
          unidad: it.unidad || 'C/U',
          descripcion: it.descripcion,
          precioUnitario: pu,
          subtotal: Math.round(Number(it.cantidad || 1) * pu * 100) / 100,
        };
      });

      const nroOcGenerada = `OC-${new Date().getFullYear()}-${String(
        Math.floor(100 + Math.random() * 899)
      )}`;
      const monedaOc = String(cotGanadora.moneda || 'ARS').toUpperCase();
      const totalOc = Number(cotGanadora.total || 0);
      const cotRef = 1450;

      await supabase.from('compras').insert([
        {
          proyecto_codigo: sol.proyecto_codigo || null,
          proyecto_nombre: sol.proyecto_nombre || null,
          proveedor: cotGanadora.comercio_nombre,
          concepto:
            itemsOc.length === 1
              ? `${itemsOc[0].cantidad} ${itemsOc[0].unidad} · ${itemsOc[0].descripcion}`
              : `${itemsOc[0]?.descripcion || sol.rubro} (+${itemsOc.length - 1} ítems)`,
          nro_orden: nroOcGenerada,
          tipo_comprobante: 'Orden de Compra',
          fecha: new Date().toISOString().split('T')[0],
          moneda: monedaOc,
          importe: totalOc,
          valor_usd: cotRef,
          importe_usd: monedaOc === 'USD' ? totalOc : Math.round((totalOc / cotRef) * 100) / 100,
          estado: 'Aprobada',
          notas: `Adjudicada por Compulsa (${cotGanadora.forma_pago} · Entrega: ${cotGanadora.plazo_entrega})`,
          detalle_oc: {
            condiciones_comerciales: {
              forma_pago: cotGanadora.forma_pago,
              modalidad_flete:
                Number(cotGanadora.costo_flete || 0) > 0
                  ? 'A cargo de la empresa'
                  : 'Incluido en el precio (Bonificado)',
              costo_flete: Number(cotGanadora.costo_flete || 0),
              lugar_entrega: sol.zona_entrega,
            },
            subtotal_neto: totalOc - Number(cotGanadora.costo_flete || 0),
            items: itemsOc,
          },
        },
      ]);

      setCotizaciones((prev) =>
        prev.map((c) => (c.id === cotGanadora.id ? { ...c, adjudicada: true } : c))
      );
      setSolicitudes((prev) =>
        prev.map((s) => (s.id === sol.id ? { ...s, estado: 'Adjudicada' } : s))
      );

      onOcGenerada();
      onNotificar(
        `¡Adjudicada a ${cotGanadora.comercio_nombre}! Orden de Compra ${nroOcGenerada} generada.`
      );
    } finally {
      setGuardando(false);
    }
  };

  const guardarNuevaEmpresa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empNombre.trim() || guardando) return;
    setGuardando(true);
    try {
      const correoLimpio = empEmail.trim().toLowerCase();
      const titularFinal = empTitularNombre.trim() || empNombre.trim();

      const payload = {
        nombre: empNombre.trim(),
        titular_nombre: titularFinal,
        cuit: empCuit.trim() || null,
        tipo: empTipo,
        zona: empZona.trim() || 'Berazategui / Zona Sur',
        rubros: [empRubro],
        telefono_whatsapp: empWhatsapp.trim() || null,
        email: correoLimpio || null,
        plan_activo: true,
        estado_plan: 'Activo',
      };

      const { data, error } = await supabase
        .from('empresas')
        .insert([payload])
        .select()
        .single();

      if (error) {
        alert('Error al guardar empresa: ' + error.message);
        return;
      }

      // Crear también su registro como Titular en `equipo` para que pueda sumar sus propios invitados
      if (correoLimpio) {
        const { data: yaEnEquipo } = await supabase
          .from('equipo')
          .select('id')
          .ilike('email', correoLimpio)
          .limit(1);

        if (!yaEnEquipo || yaEnEquipo.length === 0) {
          await supabase.from('equipo').insert([
            {
              nombre: titularFinal,
              email: correoLimpio,
              rol: empTipo === 'comercio' ? 'Titular de Comercio' : 'Titular de Empresa',
              tipo_acceso: empTipo === 'comercio' ? 'Titular Comercio' : 'Titular Empresa',
              telefono: empWhatsapp.trim() || null,
              estado: 'Invitado',
              empresa_id: data?.id || null,
              empresa_nombre: empNombre.trim(),
            },
          ]);
        }
      }

      if (data) {
        setEmpresas((prev) => [data, ...prev]);
        setEmpresaBienvenidaModal(data);
      }
      setModalNuevaEmpresa(false);
      setEmpNombre('');
      setEmpTitularNombre('');
      setEmpCuit('');
      setEmpWhatsapp('');
      setEmpEmail('');
      onNotificar(
        `${empTipo === 'comercio' ? 'Comercio' : 'Empresa'} registrado como Titular en ${NOMBRE_MARCA_APP}.`
      );
    } finally {
      setGuardando(false);
    }
  };

  const copiarInvitacionCotizar = (sol: any) => {
    const itemsTxt = (sol.items || [])
      .map((i: ItemSolicitudRfq) => `- ${i.cantidad} ${i.unidad} - ${i.descripcion}`)
      .join('\n');
    const aclaraciones: AclaracionPublicaRfq[] = Array.isArray(sol.aclaraciones)
      ? sol.aclaraciones
      : [];
    const aclTxt =
      aclaraciones.length > 0
        ? `\n\n*Aclaraciones tecnicas:*\n` +
          aclaraciones
            .map((a) => `- P: ${a.pregunta}${a.respuesta ? ` -> R: ${a.respuesta}` : ''}`)
            .join('\n')
        : '';

    const msg = `*PEDIDO DE COTIZACION ANONIMO (${sol.rubro})*\n*Zona de entrega:* ${
      sol.zona_entrega
    }\n*Cierre de ofertas:* ${
      sol.fecha_limite || 'A la brevedad'
    }\n\n*Listado de materiales:*\n${itemsTxt}${aclTxt}\n\nCotiza precios, flete y financiacion en *${NOMBRE_MARCA_APP}*.`;
    navigator.clipboard.writeText(msg);
    onNotificar('Pedido anónimo copiado para enviar a comercios de la zona');
  };

  const renderBloqueAclaracionesPublicas = (sol: any, modoComercio: boolean) => {
    const aclaraciones: AclaracionPublicaRfq[] = Array.isArray(sol.aclaraciones)
      ? sol.aclaraciones
      : [];

    return (
      <div className="bg-[#181818] border border-white/10 rounded-xl p-3.5 space-y-3 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <span className="font-extrabold text-gray-200 flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-[#EAB308]" />
            Consultas y Aclaraciones Técnicas ({aclaraciones.length})
          </span>
          <span className="text-[10px] text-gray-400">
            Preguntas anónimas · Las aclaraciones las ven todos los comercios para cotizar igual
          </span>
        </div>

        {aclaraciones.length > 0 && (
          <div className="space-y-2">
            {aclaraciones.map((acl) => (
              <div
                key={acl.id}
                className="bg-[#121212] border border-white/10 rounded-lg p-2.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-gray-200">
                    <span className="px-1.5 py-0.2 rounded bg-white/10 text-[10px] font-bold text-gray-300 mr-1.5">
                      Comercio (Anónimo)
                    </span>
                    <span className="font-semibold">{acl.pregunta}</span>
                  </div>
                  <span className="text-[10px] text-gray-500 flex-shrink-0">
                    {acl.fecha_pregunta}
                  </span>
                </div>

                {acl.respuesta ? (
                  <div className="pl-3 border-l-2 border-[#D4EE36] text-[#D4EE36] font-semibold">
                    <span className="text-[10px] uppercase font-extrabold mr-1.5">
                      Aclaración Obra:
                    </span>
                    {acl.respuesta}
                  </div>
                ) : !modoComercio ? (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={nuevaRespuestaPorAcl[acl.id] || ''}
                      onChange={(e) =>
                        setNuevaRespuestaPorAcl((prev) => ({
                          ...prev,
                          [acl.id]: e.target.value,
                        }))
                      }
                      placeholder="Escribí la aclaración técnica (ej. Cemento Portland normal, Cal hidráulica)..."
                      className="flex-1 bg-[#1C1C1C] border border-gray-700 rounded-lg px-2.5 py-1 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => responderAclaracionPublica(sol, acl.id)}
                      className="px-3 py-1 rounded-lg bg-[#D4EE36] text-black font-extrabold text-[11px] cursor-pointer"
                    >
                      Responder a todos
                    </button>
                  </div>
                ) : (
                  <div className="text-[10px] text-amber-400 italic">
                    Aguardando aclaración técnica de la obra...
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={nuevaPreguntaPorSol[sol.id] || ''}
            onChange={(e) =>
              setNuevaPreguntaPorSol((prev) => ({ ...prev, [sol.id]: e.target.value }))
            }
            placeholder="Consultar marca, tipo o especificación faltante de forma anónima..."
            className="flex-1 bg-[#121212] border border-gray-700 focus:border-[#EAB308] rounded-lg px-3 py-1.5 text-xs text-white outline-none"
          />
          <button
            type="button"
            onClick={() => enviarPreguntaAnonimaComercio(sol)}
            className="px-3 py-1.5 rounded-lg bg-[#242424] hover:bg-white/10 border border-white/15 text-xs font-bold text-[#EAB308] inline-flex items-center gap-1 cursor-pointer flex-shrink-0"
          >
            <Send className="w-3 h-3" /> Preguntar anónimamente
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* BARRA SUPERIOR DE NAVEGACIÓN */}
      {!soloComercio && (
        <div className="bg-[#242424] border border-white/10 rounded-2xl p-4 flex flex-wrap justify-between items-center gap-3">
          <div className="bg-[#161616] border border-white/10 rounded-xl p-1 inline-flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setSubVista('compulsas')}
              className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                subVista === 'compulsas'
                  ? 'bg-[#D4EE36] text-black'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              <Scale className="w-3.5 h-3.5" /> Compulsas y Comparador ({solicitudes.length})
            </button>

            <button
              type="button"
              onClick={() => setSubVista('portal_comercio')}
              className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                subVista === 'portal_comercio'
                  ? 'bg-[#D4EE36] text-black'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              <Store className="w-3.5 h-3.5" /> Portal de Comercios (Mostrador)
            </button>

            <button
              type="button"
              onClick={() => setSubVista('empresas')}
              className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                subVista === 'empresas'
                  ? 'bg-[#D4EE36] text-black'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              <Crown className="w-3.5 h-3.5" /> App Maestra · Empresas y Comercios ({empresas.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            {subVista === 'empresas' ? (
              <button
                type="button"
                onClick={() => {
                  setDropAbierto(null);
                  setModalNuevaEmpresa(true);
                }}
                className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" /> Alta Titular Empresa / Comercio
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDropAbierto(null);
                  setTextoWhatsAppPegado('');
                  setTipoZonaEntrega('obra');
                  setZonaEntregaOtroTexto('');
                  setItemsSol([
                    { id: `rfq-${Date.now()}`, cantidad: 100, unidad: 'BOLSAS', descripcion: '' },
                  ]);
                  setModalNuevaSol(true);
                }}
                className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" /> Nueva Compulsa de Precios
              </button>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBVISTA 1: COMPULSAS DE PRECIOS Y COMPARADOR DE OFERTAS              */}
      {/* ===================================================================== */}
      {subVista === 'compulsas' && !soloComercio && (
        <div className="space-y-4">
          {solicitudes.length === 0 ? (
            <div className="bg-[#242424] border border-white/10 rounded-2xl p-10 text-center space-y-2">
              <Scale className="w-8 h-8 text-[#D4EE36] mx-auto" />
              <div className="text-sm font-extrabold text-white">
                Todavía no creaste ninguna Compulsa de Precios
              </div>
              <p className="text-xs text-gray-400 max-w-md mx-auto">
                Cargá un listado de materiales (desde PDF, Excel, imagen o pegando un mensaje de WhatsApp) y recibí ofertas anónimas de varios corralones.
              </p>
            </div>
          ) : (
            solicitudes.map((sol) => {
              const ofertas = cotizaciones
                .filter((c) => String(c.solicitud_id) === String(sol.id))
                .sort((a, b) => Number(a.total || 0) - Number(b.total || 0));

              const mejorOferta = ofertas[0] || null;

              return (
                <div
                  key={sol.id}
                  className="bg-[#242424] border border-white/10 rounded-2xl p-5 space-y-4 shadow-xl"
                >
                  <div className="flex flex-wrap justify-between items-start gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded bg-[#EAB308]/15 border border-[#EAB308]/40 text-[#EAB308] text-[10px] font-extrabold">
                          {sol.rubro}
                        </span>
                        {sol.proyecto_codigo && (
                          <span className="px-2 py-0.5 rounded bg-white/10 text-white text-[10px] font-bold">
                            {sol.proyecto_codigo} · {sol.proyecto_nombre || ''}
                          </span>
                        )}
                        <span className="text-xs text-gray-400">
                          Zona visible: <strong className="text-gray-200">{sol.zona_entrega}</strong>
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            sol.estado === 'Adjudicada'
                              ? 'bg-emerald-950/70 border-emerald-600/50 text-emerald-300'
                              : 'bg-sky-950/70 border-sky-600/50 text-sky-300'
                          }`}
                        >
                          {sol.estado} · {ofertas.length}{' '}
                          {ofertas.length === 1 ? 'oferta recibida' : 'ofertas recibidas'}
                        </span>
                      </div>

                      <div className="text-xs text-gray-400 mt-1.5">
                        Solicita: <strong className="text-gray-200">{sol.constructora_nombre}</strong>{' '}
                        (oculta al comercio hasta adjudicar) · {(sol.items || []).length} ítems solicitados
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copiarInvitacionCotizar(sol)}
                        className="px-3 py-1.5 rounded-xl bg-[#181818] hover:bg-white/10 border border-white/10 text-xs font-bold text-gray-200 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ClipboardCopy className="w-3.5 h-3.5 text-[#EAB308]" /> Copiar Pedido Anónimo
                      </button>

                      {sol.estado !== 'Adjudicada' && (
                        <button
                          type="button"
                          onClick={() => abrirModalCotizarComercio(sol)}
                          className="px-3.5 py-1.5 rounded-xl bg-[#D4EE36] hover:bg-[#c3de28] text-black text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Store className="w-3.5 h-3.5" /> Simular / Cargar Cotización Comercio
                        </button>
                      )}
                    </div>
                  </div>

                  {renderBloqueAclaracionesPublicas(sol, false)}

                  {ofertas.length === 0 ? (
                    <div className="bg-[#181818] border border-dashed border-white/10 rounded-xl p-4 text-xs text-gray-400">
                      Esperando cotizaciones de los comercios de la zona.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-white/10 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#181818] border-b border-white/10 text-[10px] font-bold uppercase text-gray-400">
                            <th className="py-2.5 px-3">COMERCIO / CORRALÓN</th>
                            <th className="py-2.5 px-3">FINANCIACIÓN / PAGO</th>
                            <th className="py-2.5 px-3">PLAZO ENTREGA</th>
                            <th className="py-2.5 px-3 text-right">FLETE</th>
                            <th className="py-2.5 px-3 text-right">SUBTOTAL S/IMP.</th>
                            <th className="py-2.5 px-3 text-right">ADJUDICACIÓN</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {ofertas.map((of, idx) => {
                            const esMasBarata = idx === 0;
                            const diferenciaPct =
                              mejorOferta && Number(mejorOferta.total) > 0 && idx > 0
                                ? Math.round(
                                    ((Number(of.total) - Number(mejorOferta.total)) /
                                      Number(mejorOferta.total)) *
                                      100
                                  )
                                : 0;

                            return (
                              <tr
                                key={of.id}
                                className={
                                  of.adjudicada
                                    ? 'bg-emerald-950/30'
                                    : esMasBarata
                                    ? 'bg-[#D4EE36]/5'
                                    : 'hover:bg-white/5'
                                }
                              >
                                <td className="py-3 px-3">
                                  <div className="flex items-center gap-2">
                                    <span className="font-extrabold text-white">
                                      {of.comercio_nombre}
                                    </span>
                                    {esMasBarata && (
                                      <span className="px-2 py-0.5 rounded bg-[#D4EE36]/20 text-[#D4EE36] text-[10px] font-extrabold inline-flex items-center gap-1">
                                        <Award className="w-3 h-3" /> Mejor Precio
                                      </span>
                                    )}
                                    {diferenciaPct > 0 && (
                                      <span className="text-[10px] text-rose-300 font-semibold">
                                        (+{diferenciaPct}%)
                                      </span>
                                    )}
                                  </div>
                                  {of.observaciones && (
                                    <div className="text-[11px] text-gray-400 mt-0.5">
                                      {of.observaciones}
                                    </div>
                                  )}
                                </td>

                                <td className="py-3 px-3 text-gray-200 font-semibold">
                                  <span className="inline-flex items-center gap-1">
                                    <CreditCard className="w-3.5 h-3.5 text-[#EAB308]" />
                                    {of.forma_pago}
                                  </span>
                                </td>

                                <td className="py-3 px-3 text-gray-200">
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="w-3.5 h-3.5 text-sky-400" />
                                    {of.plazo_entrega}
                                  </span>
                                </td>

                                <td className="py-3 px-3 text-right text-gray-300">
                                  {Number(of.costo_flete || 0) > 0
                                    ? `${of.moneda} $${numArg(of.costo_flete)}`
                                    : 'Bonificado'}
                                </td>

                                <td className="py-3 px-3 text-right font-extrabold text-white text-sm">
                                  {of.moneda} ${numArg(of.total)}
                                </td>

                                <td className="py-3 px-3 text-right">
                                  {of.adjudicada ? (
                                    <span className="px-3 py-1.5 rounded-xl bg-emerald-500 text-black text-xs font-extrabold inline-flex items-center gap-1">
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Adjudicada (OC Emitida)
                                    </span>
                                  ) : sol.estado !== 'Adjudicada' ? (
                                    <button
                                      type="button"
                                      onClick={() => adjudicarYGenerarOc(sol, of)}
                                      className="px-3 py-1.5 rounded-xl bg-[#EAB308] hover:bg-[#CA9A04] text-black text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <FileCheck className="w-3.5 h-3.5" /> Adjudicar y Generar OC
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-gray-500">No seleccionada</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBVISTA 2: PORTAL DE COMERCIOS (VISTA DE MOSTRADOR)                  */}
      {/* ===================================================================== */}
      {subVista === 'portal_comercio' && (
        <div className="space-y-4">
          <div className="bg-[#242424] border border-[#D4EE36]/30 rounded-2xl p-5 flex flex-wrap justify-between items-center gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Store className="w-4 h-4 text-[#D4EE36]" />
                Bandeja de Pedidos Abiertos en la Zona ({NOMBRE_MARCA_APP})
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Si falta especificar marca, tipo de cal o cemento, consultá de forma anónima y todos verán la respuesta antes de cotizar.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/70 border border-emerald-700/50 text-emerald-300 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" /> Identidad protegida hasta adjudicación
            </span>
          </div>

          {solicitudes.filter((s) => s.estado === 'Abierta').length === 0 ? (
            <div className="bg-[#242424] border border-white/10 rounded-2xl p-10 text-center text-xs text-gray-400">
              No hay pedidos abiertos pendientes de cotización en este momento.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {solicitudes
                .filter((s) => s.estado === 'Abierta')
                .map((sol) => (
                  <div
                    key={sol.id}
                    className="bg-[#242424] border border-white/10 rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex flex-wrap justify-between items-start gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded bg-[#EAB308]/15 border border-[#EAB308]/40 text-[#EAB308] text-[10px] font-extrabold">
                            {sol.rubro}
                          </span>
                          <span className="text-[11px] text-gray-400">
                            Cierre: <strong className="text-white">{sol.fecha_limite || 'Abierto'}</strong>
                          </span>
                        </div>

                        <div className="text-sm font-extrabold text-white mt-1.5 flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-[#D4EE36] flex-shrink-0" />
                          <span>Entrega: {sol.zona_entrega}</span>
                        </div>
                        <div className="text-[11px] text-gray-400 mt-0.5">
                          Comitente: <span className="italic">Constructora verificada (Identidad oculta hasta adjudicación)</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => abrirModalCotizarComercio(sol)}
                        className="bg-[#D4EE36] hover:bg-[#c3de28] text-black px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Truck className="w-4 h-4" /> Cotizar este Pedido Ahora
                      </button>
                    </div>

                    <div className="bg-[#181818] border border-white/10 rounded-xl p-3 space-y-1 text-xs">
                      {(sol.items || []).map((it: ItemSolicitudRfq) => (
                        <div key={it.id} className="flex justify-between gap-2 text-gray-200">
                          <span className="truncate">{it.descripcion}</span>
                          <span className="font-extrabold text-[#D4EE36] flex-shrink-0">
                            {it.cantidad} {it.unidad}
                          </span>
                        </div>
                      ))}
                    </div>

                    {renderBloqueAclaracionesPublicas(sol, true)}
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBVISTA 3: APP MAESTRA · TITULARES DE EMPRESAS Y COMERCIOS           */}
      {/* ===================================================================== */}
      {subVista === 'empresas' && !soloComercio && (
        <div className="space-y-4">
          <div className="bg-[#242424] border border-[#EAB308]/40 rounded-2xl p-4 flex flex-wrap justify-between items-center gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Crown className="w-4 h-4 text-[#EAB308]" />
                Panel Maestro de {NOMBRE_MARCA_APP} (Control del Creador)
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Cada empresa o comercio que das de alta ingresa como <strong>Titular</strong> de su propia cuenta y puede sumar a sus propios invitados en Equipo.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#242424] border border-white/10 rounded-2xl p-5 space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <Store className="w-4 h-4 text-[#D4EE36]" />
                  Comercios y Corralones Titulares ({comerciosRegistrados.length})
                </h3>
              </div>
              {comerciosRegistrados.length === 0 ? (
                <p className="text-xs text-gray-400 py-4">
                  Todavía no cargaste comercios. Agregá tus corralones y casas de sanitarios/electricidad de confianza para enviarles su bienvenida.
                </p>
              ) : (
                <div className="divide-y divide-white/10 text-xs">
                  {comerciosRegistrados.map((com) => (
                    <div key={com.id} className="py-3.5 space-y-2.5">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="font-extrabold text-white">{com.nombre}</div>
                          <div className="text-[11px] text-gray-400">
                            Titular: <strong className="text-gray-200">{com.titular_nombre || com.nombre}</strong> · {(com.rubros || []).join(', ')}
                          </div>
                          {com.email && (
                            <div className="text-[11px] text-[#D4EE36] mt-0.5">{com.email}</div>
                          )}
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-950/70 border border-emerald-700/50 text-emerald-300 text-[10px] font-bold">
                          Titular Comercio
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => enviarBienvenidaWhatsApp(com)}
                          className="px-2.5 py-1 rounded-full bg-[#181818] hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-gray-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MessageCircle className="w-3 h-3 text-emerald-400" /> Bienvenida WhatsApp
                        </button>
                        <button
                          type="button"
                          onClick={() => enviarBienvenidaGmail(com)}
                          className="px-2.5 py-1 rounded-full bg-[#181818] hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-gray-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Mail className="w-3 h-3 text-[#D4EE36]" /> Bienvenida Gmail
                        </button>
                        <button
                          type="button"
                          onClick={() => copiarBienvenida(com)}
                          className="px-2.5 py-1 rounded-full bg-[#181818] hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-gray-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3 text-[#EAB308]" /> Copiar mensaje
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-[#242424] border border-white/10 rounded-2xl p-5 space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#EAB308]" />
                  Empresas Constructoras Titulares ({constructorasRegistradas.length})
                </h3>
              </div>
              {constructorasRegistradas.length === 0 ? (
                <p className="text-xs text-gray-400 py-4">
                  Cargá aquí las empresas constructoras (como MB Arquitectura SA o MF Constructora). Cada una entra como Titular independiente con su propio Equipo.
                </p>
              ) : (
                <div className="divide-y divide-white/10 text-xs">
                  {constructorasRegistradas.map((cons) => (
                    <div key={cons.id} className="py-3.5 space-y-2.5">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="font-extrabold text-white">{cons.nombre}</div>
                          <div className="text-[11px] text-gray-400">
                            Titular: <strong className="text-gray-200">{cons.titular_nombre || cons.nombre}</strong> · {cons.zona}
                          </div>
                          {cons.email && (
                            <div className="text-[11px] text-[#EAB308] mt-0.5">{cons.email}</div>
                          )}
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#EAB308]/15 border border-[#EAB308]/40 text-[#EAB308] text-[10px] font-bold">
                          Titular Empresa
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => enviarBienvenidaWhatsApp(cons)}
                          className="px-2.5 py-1 rounded-full bg-[#181818] hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-gray-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MessageCircle className="w-3 h-3 text-emerald-400" /> Bienvenida WhatsApp
                        </button>
                        <button
                          type="button"
                          onClick={() => enviarBienvenidaGmail(cons)}
                          className="px-2.5 py-1 rounded-full bg-[#181818] hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-gray-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Mail className="w-3 h-3 text-[#D4EE36]" /> Bienvenida Gmail
                        </button>
                        <button
                          type="button"
                          onClick={() => copiarBienvenida(cons)}
                          className="px-2.5 py-1 rounded-full bg-[#181818] hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-gray-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3 text-[#EAB308]" /> Copiar mensaje
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: NUEVA COMPULSA DE PRECIOS                                    */}
      {/* ===================================================================== */}
      {modalNuevaSol &&
        montado &&
        createPortal(
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4 backdrop-blur-sm">
            <div className="bg-[#161616] border border-gray-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
              <div className="px-6 py-4 border-b border-gray-800 flex justify-between items-center">
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Nueva Compulsa de Precios (Pedido Anónimo a Comercios)
                  </h3>
                  <p className="text-xs text-gray-400">
                    Subí un Excel, PDF o imagen, o pegá directamente un listado copiado de WhatsApp
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalNuevaSol(false)}
                  className="p-1.5 rounded-full bg-[#222] text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                ref={refModalSol}
                onSubmit={crearSolicitudCotizacion}
                className="p-6 overflow-y-auto space-y-4 text-xs"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="border-2 border-dashed border-gray-700 hover:border-[#D4EE36] rounded-xl p-4 flex flex-col items-center justify-center text-center cursor-pointer bg-[#1C1C1C] transition-colors">
                    {leyendoArchivo ? (
                      <Loader2 className="w-5 h-5 text-[#D4EE36] animate-spin mb-1.5" />
                    ) : (
                      <div className="flex items-center gap-2 mb-1.5">
                        <Upload className="w-5 h-5 text-[#D4EE36]" />
                        <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                      </div>
                    )}
                    <span className="font-extrabold text-[#D4EE36]">
                      {leyendoArchivo
                        ? 'Leyendo archivo...'
                        : 'Subir Excel (.xlsx/.csv), PDF o Imagen'}
                    </span>
                    <span className="text-[10px] text-gray-400 mt-1">
                      Detecta automáticamente cantidades, unidades y materiales
                    </span>
                    <input
                      type="file"
                      accept=".pdf,image/*,.xlsx,.xls,.csv"
                      onChange={importarItemsDesdeArchivo}
                      className="hidden"
                    />
                  </label>

                  <div className="bg-[#1C1C1C] border border-gray-700 rounded-xl p-3 flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-emerald-400 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5" />
                        Pegar lista desde WhatsApp:
                      </span>
                      <button
                        type="button"
                        onClick={procesarTextoWhatsApp}
                        disabled={!textoWhatsAppPegado.trim()}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black font-extrabold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" /> Convertir a ítems
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={textoWhatsAppPegado}
                      onChange={(e) => setTextoWhatsAppPegado(e.target.value)}
                      placeholder={`Pegá acá el mensaje de WhatsApp, ej:\n100 bolsas cemento Loma Negra\n50 barras hierro del 8\n20 m3 arena gruesa`}
                      className="w-full bg-[#141414] border border-gray-800 focus:border-emerald-500 rounded-lg px-2.5 py-1.5 text-xs text-white resize-none outline-none"
                    />
                  </div>
                </div>

                {/* RUBRO + OBRA INTERNA + ZONA DE ENTREGA */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className={`relative ${dropAbierto === 'rubro_sol' ? 'z-[200]' : 'z-40'}`}>
                    <label className="block font-bold text-gray-200 mb-1.5">
                      Rubro de la Compulsa <span className="text-[#EAB308]">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDropAbierto((prev) => (prev === 'rubro_sol' ? null : 'rubro_sol'))
                      }
                      className="w-full bg-[#1C1C1C] border border-gray-700 hover:border-gray-600 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">{rubroSol}</span>
                      <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    </button>
                    {dropAbierto === 'rubro_sol' && (
                      <div className="absolute left-0 right-0 mt-1.5 bg-[#1C1C1C] border border-gray-700 rounded-2xl shadow-2xl py-2 z-[210] max-h-56 overflow-y-auto">
                        {RUBROS_B2B.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => {
                              setRubroSol(r);
                              setDropAbierto(null);
                            }}
                            className={`w-full px-4 py-2 text-left text-xs font-extrabold hover:bg-white/5 cursor-pointer ${
                              rubroSol === r ? 'text-[#D4EE36]' : 'text-white'
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className={`relative ${dropAbierto === 'obra_sol' ? 'z-[200]' : 'z-30'}`}>
                    <label className="block font-bold text-gray-200 mb-1.5">Obra Interna</label>
                    <button
                      type="button"
                      onClick={() =>
                        setDropAbierto((prev) => (prev === 'obra_sol' ? null : 'obra_sol'))
                      }
                      className="w-full bg-[#1C1C1C] border border-gray-700 hover:border-gray-600 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">
                        {proyectoSeleccionadoSol
                          ? `${proyectoSeleccionadoSol.codigo} · ${proyectoSeleccionadoSol.nombre}`
                          : 'General del Estudio'}
                      </span>
                      <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    </button>
                    {dropAbierto === 'obra_sol' && (
                      <div className="absolute left-0 right-0 mt-1.5 bg-[#1C1C1C] border border-gray-700 rounded-2xl shadow-2xl py-2 z-[210] max-h-56 overflow-y-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setProyectoCodigo('');
                            setDropAbierto(null);
                          }}
                          className="w-full px-4 py-2 text-left text-xs font-bold text-gray-300 hover:bg-white/5 cursor-pointer"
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
                            className="w-full px-4 py-2 text-left text-xs font-extrabold hover:bg-white/5 cursor-pointer flex items-center gap-2"
                          >
                            <span className="text-[#D4EE36]">{p.codigo}</span>
                            <span className="text-white truncate">{p.nombre}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className={`relative ${dropAbierto === 'zona_sol' ? 'z-[200]' : 'z-20'}`}>
                    <label className="block font-bold text-gray-200 mb-1.5">
                      Zona de Entrega (Visible al comercio) <span className="text-[#EAB308]">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDropAbierto((prev) => (prev === 'zona_sol' ? null : 'zona_sol'))
                      }
                      className="w-full bg-[#1C1C1C] border border-[#D4EE36]/60 rounded-xl px-3.5 py-2.5 text-xs font-extrabold text-[#D4EE36] flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">
                        {ZONAS_ENTREGA_OPCIONES.find((z) => z.id === tipoZonaEntrega)?.label}
                      </span>
                      <ChevronDown className="w-4 h-4 text-[#D4EE36] flex-shrink-0" />
                    </button>
                    {dropAbierto === 'zona_sol' && (
                      <div className="absolute left-0 right-0 mt-1.5 bg-[#1C1C1C] border border-gray-700 rounded-2xl shadow-2xl py-2 z-[210]">
                        {ZONAS_ENTREGA_OPCIONES.map((z) => (
                          <button
                            key={z.id}
                            type="button"
                            onClick={() => {
                              setTipoZonaEntrega(z.id);
                              setDropAbierto(null);
                            }}
                            className={`w-full px-4 py-2 text-left text-xs font-extrabold hover:bg-white/5 cursor-pointer ${
                              tipoZonaEntrega === z.id ? 'text-[#D4EE36]' : 'text-white'
                            }`}
                          >
                            {z.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-[#1C1C1C] border border-gray-800 rounded-xl p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-300">
                    <MapPin className="w-3.5 h-3.5 text-[#EAB308]" />
                    <span>Ubicación de entrega que verá el comercio:</span>
                  </div>

                  {tipoZonaEntrega === 'otro' ? (
                    <input
                      type="text"
                      required
                      value={zonaEntregaOtroTexto}
                      onChange={(e) => setZonaEntregaOtroTexto(e.target.value)}
                      placeholder="Pegá el enlace de Google Maps (https://maps.app.goo.gl/...) o escribí la dirección exacta de entrega"
                      className="w-full bg-[#141414] border border-[#EAB308]/60 rounded-lg px-3 py-2 text-xs text-white outline-none"
                    />
                  ) : (
                    <div className="text-xs font-semibold text-[#D4EE36] bg-[#141414] border border-gray-800 rounded-lg px-3 py-2">
                      {zonaEntregaCalculada}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-extrabold text-white">
                      Listado de Materiales ({itemsSol.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setItemsSol((prev) => [
                          ...prev,
                          { id: `rfq-${Date.now()}`, cantidad: 1, unidad: 'C/U', descripcion: '' },
                        ])
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#D4EE36] text-black font-extrabold cursor-pointer"
                    >
                      + Agregar ítem
                    </button>
                  </div>

                  <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                    {itemsSol.map((it, idx) => (
                      <div key={it.id} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={it.cantidad || ''}
                          onChange={(e) =>
                            setItemsSol((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, cantidad: parseFloat(e.target.value) || 0 } : x
                              )
                            )
                          }
                          className="col-span-2 bg-[#141414] border border-gray-700 rounded-lg px-2 py-1.5 text-white text-center font-bold"
                        />
                        <input
                          type="text"
                          value={it.unidad}
                          onChange={(e) =>
                            setItemsSol((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, unidad: e.target.value } : x))
                            )
                          }
                          className="col-span-2 bg-[#141414] border border-gray-700 rounded-lg px-2 py-1.5 text-white text-center"
                        />
                        <input
                          type="text"
                          placeholder="Descripción técnica del material (marca, tipo, medida)"
                          value={it.descripcion}
                          onChange={(e) =>
                            setItemsSol((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, descripcion: e.target.value } : x
                              )
                            )
                          }
                          className="col-span-7 bg-[#141414] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setItemsSol((prev) =>
                              prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
                            )
                          }
                          className="col-span-1 text-gray-400 hover:text-rose-400 flex justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-gray-800">
                  <button
                    type="button"
                    onClick={() => setModalNuevaSol(false)}
                    className="px-4 py-2 text-gray-400 hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardando}
                    className="bg-[#EAB308] text-black px-5 py-2 rounded-xl font-extrabold cursor-pointer"
                  >
                    {guardando ? 'Publicando...' : 'Publicar Compulsa'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* ===================================================================== */}
      {/* MODAL 2: COTIZAR PEDIDO                                               */}
      {/* ===================================================================== */}
      {solicitudCotizando &&
        montado &&
        createPortal(
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4 backdrop-blur-sm">
            <div className="bg-[#161616] border border-gray-800 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
              <div className="px-6 py-4 border-b border-gray-800 flex justify-between items-center">
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Cotizar Pedido · {solicitudCotizando.zona_entrega}
                  </h3>
                  <p className="text-xs text-gray-400">
                    Autocompletá desde tu presupuesto en PDF o cargá precios unitarios, flete y financiación
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSolicitudCotizando(null)}
                  className="p-1.5 rounded-full bg-[#222] text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                ref={refModalCot}
                onSubmit={enviarCotizacionComercio}
                className="p-6 overflow-y-auto space-y-4 text-xs"
              >
                <div className="bg-[#1C1C1C] border border-dashed border-[#D4EE36]/50 rounded-xl p-3.5 space-y-2">
                  <label className="flex flex-col sm:flex-row items-center justify-between gap-3 cursor-pointer">
                    <div className="flex items-center gap-2.5">
                      {leyendoPresupuestoProveedor ? (
                        <Loader2 className="w-5 h-5 text-[#D4EE36] animate-spin flex-shrink-0" />
                      ) : (
                        <Upload className="w-5 h-5 text-[#D4EE36] flex-shrink-0" />
                      )}
                      <div>
                        <div className="font-extrabold text-[#D4EE36]">
                          {leyendoPresupuestoProveedor
                            ? 'Leyendo valores de tu presupuesto...'
                            : 'Autocompletar precios desde tu Presupuesto en PDF o Imagen'}
                        </div>
                        <div className="text-[10px] text-gray-400">
                          Solo extrae los valores numéricos. El PDF se descarta al instante y nunca se envía al comprador.
                        </div>
                      </div>
                    </div>
                    <span className="px-3 py-1.5 rounded-lg bg-[#D4EE36] text-black font-extrabold text-[11px] flex-shrink-0">
                      Seleccionar PDF
                    </span>
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={leerPresupuestoProveedorEfimero}
                      className="hidden"
                    />
                  </label>

                  {infoLecturaProveedor && (
                    <div className="bg-emerald-950/60 border border-emerald-700/50 rounded-lg px-3 py-1.5 text-[11px] text-emerald-300 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>{infoLecturaProveedor}</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-gray-200 mb-1.5">
                      Comercio / Corralón que cotiza <span className="text-[#EAB308]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      list="comercios-rfq-list"
                      value={comercioNombreManual}
                      onChange={(e) => setComercioNombreManual(e.target.value)}
                      placeholder="Nombre del comercio"
                      className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-3.5 py-2.5 text-white font-bold"
                    />
                    <datalist id="comercios-rfq-list">
                      {comerciosRegistrados.map((c) => (
                        <option key={c.id} value={c.nombre} />
                      ))}
                    </datalist>
                  </div>

                  <div
                    className={`relative ${dropAbierto === 'forma_pago_cot' ? 'z-[200]' : 'z-30'}`}
                  >
                    <label className="block font-bold text-gray-200 mb-1.5">Financiación / Pago</label>
                    <button
                      type="button"
                      onClick={() =>
                        setDropAbierto((prev) =>
                          prev === 'forma_pago_cot' ? null : 'forma_pago_cot'
                        )
                      }
                      className="w-full bg-[#1C1C1C] border border-gray-700 hover:border-gray-600 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">{formaPagoCot}</span>
                      <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    </button>
                    {dropAbierto === 'forma_pago_cot' && (
                      <div className="absolute left-0 right-0 mt-1.5 bg-[#1C1C1C] border border-gray-700 rounded-2xl shadow-2xl py-2 z-[210]">
                        {FORMAS_PAGO_RFQ.map((fp) => (
                          <button
                            key={fp}
                            type="button"
                            onClick={() => {
                              setFormaPagoCot(fp);
                              setDropAbierto(null);
                            }}
                            className={`w-full px-4 py-2 text-left text-xs font-extrabold hover:bg-white/5 cursor-pointer ${
                              formaPagoCot === fp ? 'text-[#D4EE36]' : 'text-white'
                            }`}
                          >
                            {fp}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-gray-200 mb-1.5">Plazo de Entrega</label>
                    <input
                      type="text"
                      value={plazoEntregaCot}
                      onChange={(e) => setPlazoEntregaCot(e.target.value)}
                      placeholder="Ej. 24 hs / Inmediato"
                      className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-3.5 py-2.5 text-white"
                    />
                  </div>
                </div>

                <div className="bg-amber-950/50 border border-[#EAB308]/50 rounded-xl px-3.5 py-2 flex items-center gap-2 text-xs font-extrabold text-[#EAB308]">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>* Estos valores no incluyen impuestos (IVA / Percepciones).</span>
                </div>

                <div className="border border-gray-800 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#1E1E1E] text-[10px] uppercase text-gray-400">
                        <th className="py-2 px-3">Cant.</th>
                        <th className="py-2 px-3">Material Solicitado</th>
                        <th className="py-2 px-3 w-32 text-right">Precio Unit. ($)</th>
                        <th className="py-2 px-3 w-32 text-right">Subtotal s/Imp.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                      {(solicitudCotizando.items || []).map((it: ItemSolicitudRfq) => {
                        const pu = Number(preciosPorItem[it.id] || 0);
                        const sub = Number(it.cantidad || 0) * pu;
                        return (
                          <tr key={it.id}>
                            <td className="py-2 px-3 font-bold text-gray-300">
                              {it.cantidad} {it.unidad}
                            </td>
                            <td className="py-2 px-3 text-white">{it.descripcion}</td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={preciosPorItem[it.id] || ''}
                                onChange={(e) =>
                                  setPreciosPorItem((prev) => ({
                                    ...prev,
                                    [it.id]: parseFloat(e.target.value) || 0,
                                  }))
                                }
                                placeholder="0.00"
                                className="w-full bg-[#141414] border border-gray-700 rounded-lg px-2 py-1 text-right font-extrabold text-white"
                              />
                            </td>
                            <td className="py-2 px-3 text-right font-extrabold text-[#D4EE36]">
                              ${numArg(sub)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                  <div>
                    <label className="block font-bold text-gray-300 mb-1">Costo de Flete ($)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={costoFleteCot || ''}
                      onChange={(e) => setCostoFleteCot(parseFloat(e.target.value) || 0)}
                      placeholder="0 (Bonificado)"
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white text-right font-bold"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block font-bold text-gray-300 mb-1">
                      Observaciones / Marcas ofrecidas
                    </label>
                    <input
                      type="text"
                      value={obsCot}
                      onChange={(e) => setObsCot(e.target.value)}
                      placeholder="Ej. Incluye descarga con hidrogrúa en obra"
                      className="w-full bg-[#141414] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap justify-between items-center gap-3 pt-3 border-t border-gray-800">
                  <div>
                    <div className="text-sm font-extrabold text-[#D4EE36]">
                      Subtotal Oferta: {monedaCot} ${numArg(totalCotizacionActual)}
                    </div>
                    <div className="text-[11px] font-bold text-[#EAB308]">
                      * Estos valores no incluyen impuestos
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSolicitudCotizando(null)}
                      className="px-4 py-2 text-gray-400 hover:text-white cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={guardando}
                      className="bg-[#D4EE36] text-black px-5 py-2 rounded-xl font-extrabold cursor-pointer"
                    >
                      {guardando ? 'Enviando...' : 'Enviar Cotización al Comparador'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* ===================================================================== */}
      {/* MODAL 3: ALTA TITULAR DE EMPRESA O COMERCIO (APP MAESTRA)             */}
      {/* ===================================================================== */}
      {modalNuevaEmpresa &&
        montado &&
        createPortal(
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4 backdrop-blur-sm">
            <div className="bg-[#161616] border border-gray-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-800 flex justify-between items-center">
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Alta de Titular en {NOMBRE_MARCA_APP}
                  </h3>
                  <p className="text-xs text-gray-400 mt-0.5">
                    El titular podrá ingresar con su cuenta y sumar a su propio equipo
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalNuevaEmpresa(false)}
                  className="p-1.5 rounded-full bg-[#222] text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form ref={refModalEmp} onSubmit={guardarNuevaEmpresa} className="p-6 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-2 bg-[#1E1E1E] p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setEmpTipo('comercio')}
                    className={`py-2 rounded-lg font-extrabold cursor-pointer ${
                      empTipo === 'comercio' ? 'bg-[#D4EE36] text-black' : 'text-gray-300'
                    }`}
                  >
                    Comercio / Corralón
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmpTipo('constructora')}
                    className={`py-2 rounded-lg font-extrabold cursor-pointer ${
                      empTipo === 'constructora' ? 'bg-[#EAB308] text-black' : 'text-gray-300'
                    }`}
                  >
                    Empresa / Constructora
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-gray-300 mb-1">
                      Nombre de la Empresa / Comercio *
                    </label>
                    <input
                      type="text"
                      required
                      value={empNombre}
                      onChange={(e) => setEmpNombre(e.target.value)}
                      placeholder="Ej. MF Constructora"
                      className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-3.5 py-2.5 text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-300 mb-1">
                      Nombre del Titular *
                    </label>
                    <input
                      type="text"
                      required
                      value={empTitularNombre}
                      onChange={(e) => setEmpTitularNombre(e.target.value)}
                      placeholder="Ej. Zoe Fego"
                      className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-3.5 py-2.5 text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-gray-300 mb-1">CUIT</label>
                    <input
                      type="text"
                      value={empCuit}
                      onChange={(e) => setEmpCuit(e.target.value)}
                      placeholder="30-XXXXXXXX-X"
                      className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-3.5 py-2.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-300 mb-1">WhatsApp</label>
                    <input
                      type="text"
                      value={empWhatsapp}
                      onChange={(e) => setEmpWhatsapp(e.target.value)}
                      placeholder="11 XXXX-XXXX"
                      className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-3.5 py-2.5 text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-300 mb-1">
                    Correo del Titular (Google / Email) *
                  </label>
                  <input
                    type="email"
                    required
                    value={empEmail}
                    onChange={(e) => setEmpEmail(e.target.value)}
                    placeholder="titular@gmail.com"
                    className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-3.5 py-2.5 text-white"
                  />
                </div>

                {empTipo === 'comercio' && (
                  <div className={`relative ${dropAbierto === 'rubro_emp' ? 'z-[200]' : 'z-30'}`}>
                    <label className="block font-bold text-gray-300 mb-1">Rubro Principal</label>
                    <button
                      type="button"
                      onClick={() =>
                        setDropAbierto((prev) => (prev === 'rubro_emp' ? null : 'rubro_emp'))
                      }
                      className="w-full bg-[#1C1C1C] border border-gray-700 hover:border-gray-600 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white flex items-center justify-between cursor-pointer"
                    >
                      <span>{empRubro}</span>
                      <ChevronDown className="w-4 h-4 text-gray-400" />
                    </button>
                    {dropAbierto === 'rubro_emp' && (
                      <div className="absolute left-0 right-0 mt-1.5 bg-[#1C1C1C] border border-gray-700 rounded-2xl shadow-2xl py-2 z-[210] max-h-48 overflow-y-auto">
                        {RUBROS_B2B.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => {
                              setEmpRubro(r);
                              setDropAbierto(null);
                            }}
                            className={`w-full px-4 py-2 text-left text-xs font-extrabold hover:bg-white/5 cursor-pointer ${
                              empRubro === r ? 'text-[#D4EE36]' : 'text-white'
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block font-bold text-gray-300 mb-1">Zona de Cobertura</label>
                  <input
                    type="text"
                    value={empZona}
                    onChange={(e) => setEmpZona(e.target.value)}
                    className="w-full bg-[#1C1C1C] border border-gray-700 rounded-xl px-3.5 py-2.5 text-white"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-gray-800">
                  <button
                    type="button"
                    onClick={() => setModalNuevaEmpresa(false)}
                    className="px-4 py-2 text-gray-400 hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardando}
                    className="bg-[#D4EE36] text-black px-5 py-2 rounded-xl font-extrabold cursor-pointer"
                  >
                    {guardando ? 'Guardando...' : 'Registrar Titular y Enviar Bienvenida'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* ===================================================================== */}
      {/* MODAL 4: BIENVENIDA CÁLIDA INMEDIATA + LINK DE DESCARGA DE LA APP     */}
      {/* ===================================================================== */}
      {empresaBienvenidaModal &&
        montado &&
        createPortal(
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[10010] p-4 backdrop-blur-sm">
            <div className="bg-[#161616] border border-[#D4EE36]/60 rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D4EE36]/15 border border-[#D4EE36]/40 text-[#D4EE36] text-[10px] font-extrabold uppercase">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Titular Habilitado
                  </span>
                  <h3 className="text-lg font-extrabold text-white mt-1.5">
                    ¡{empresaBienvenidaModal.nombre} ya está en {NOMBRE_MARCA_APP}!
                  </h3>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Enviale ahora mismo el mensaje de bienvenida con el enlace directo de ingreso e instalación:
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEmpresaBienvenidaModal(null)}
                  className="p-1.5 rounded-full bg-[#222] text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-[#121212] border border-white/10 rounded-xl p-3.5 text-xs text-gray-200 whitespace-pre-line leading-relaxed max-h-52 overflow-y-auto">
                {generarMensajeBienvenidaEmpresa(empresaBienvenidaModal)}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    enviarBienvenidaWhatsApp(empresaBienvenidaModal);
                    setEmpresaBienvenidaModal(null);
                  }}
                  className="bg-emerald-500 hover:bg-emerald-400 text-black py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" /> Enviar WhatsApp
                </button>

                <button
                  type="button"
                  onClick={() => {
                    enviarBienvenidaGmail(empresaBienvenidaModal);
                    setEmpresaBienvenidaModal(null);
                  }}
                  className="bg-[#D4EE36] hover:bg-[#c3de28] text-black py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Mail className="w-4 h-4" /> Enviar por Gmail
                </button>

                <button
                  type="button"
                  onClick={() => {
                    copiarBienvenida(empresaBienvenidaModal);
                    setEmpresaBienvenidaModal(null);
                  }}
                  className="bg-[#242424] hover:bg-white/10 border border-white/15 text-white py-2.5 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-4 h-4 text-[#EAB308]" /> Copiar mensaje
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}