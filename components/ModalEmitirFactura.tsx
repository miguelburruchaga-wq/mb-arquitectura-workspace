"use client";

import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import {
  X,
  Receipt,
  CheckCircle2,
  Printer,
  RefreshCw,
  Plus,
  Trash2,
  UserPlus,
  Send,
  Save,
} from 'lucide-react';

export type TipoFacturaArca =
  | 'Factura A'
  | 'Factura de Crédito Electrónica MiPyME (FCE)'
  | 'Factura B'
  | 'Nota de Crédito A';

const CODIGOS_AFIP: Record<TipoFacturaArca, string> = {
  'Factura A': '001',
  'Factura de Crédito Electrónica MiPyME (FCE)': '201',
  'Factura B': '006',
  'Nota de Crédito A': '003',
};

interface ItemFactura {
  id: string;
  descripcion: string;
  cantidad: string;
  precioUnitario: string;
  descuentoPct: string;
  alicuotaIva: 21 | 10.5 | 0;
}

export default function ModalEmitirFactura({
  abierto,
  onClose,
  onEmitida,
  proyectos = [],
  clientes = [],
  proyectoFijoCodigo = '',
  movimientosExistentes = [],
}: {
  abierto: boolean;
  onClose: () => void;
  onEmitida: (msg: string) => void;
  proyectos?: any[];
  clientes?: any[];
  proyectoFijoCodigo?: string;
  movimientosExistentes?: any[];
}) {
  const [montado, setMontado] = useState(false);

  // Datos fiscales del emisor (desde Configuración)
  const [emisor, setEmisor] = useState({
    nombreEstudio: 'MB Arquitectura SA',
    cuitEstudio: '30-71654321-9',
    cbuEstudio: '0110599520000012345678',
    aliasEstudio: 'MB.ARQUITECTURA.SA',
    inicioActividades: '01/03/2020',
  });

  // Cabecera estilo Xubio
  const [clienteId, setClienteId] = useState('');
  const [cuitReceptor, setCuitReceptor] = useState('');
  const [razonSocialReceptor, setRazonSocialReceptor] = useState('');
  const [condicionIvaReceptor, setCondicionIvaReceptor] = useState('IVA Responsable Inscripto');
  const [domicilioReceptor, setDomicilioReceptor] = useState('');

  const [puntoVenta, setPuntoVenta] = useState<'00001' | '00002' | '00003'>('00001');
  const [tipoFactura, setTipoFactura] = useState<TipoFacturaArca>('Factura A');
  const [condicionPago, setCondicionPago] = useState<'Cuenta Corriente' | 'Contado' | 'Transferencia'>('Cuenta Corriente');
  const [fechaEmision, setFechaEmision] = useState(() => new Date().toISOString().split('T')[0]);
  const [plazoFce, setPlazoFce] = useState<'misma' | '30' | '60'>('30');
  const [sistemaTransmisionFce, setSistemaTransmisionFce] = useState<
    'Sistema de Circulación Abierta' | 'Agente de Depósito Colectivo'
  >('Sistema de Circulación Abierta');

  const [moneda, setMoneda] = useState<'ARS' | 'USD'>('ARS');
  const [valorUsd, setValorUsd] = useState('1.430');
  const [consultandoBna, setConsultandoBna] = useState(false);
  const [proyectoCodigo, setProyectoCodigo] = useState(proyectoFijoCodigo || '');
  const [estadoCobro, setEstadoCobro] = useState<'Abonado' | 'Resta abonar'>('Resta abonar');
  const [observaciones, setObservaciones] = useState('');

  // Grilla de ítems estilo Xubio
  const [items, setItems] = useState<ItemFactura[]>([
    {
      id: 'item-1',
      descripcion: 'Honorarios Profesionales de Arquitectura y Dirección de Obra',
      cantidad: '1',
      precioUnitario: '',
      descuentoPct: '0',
      alicuotaIva: 21,
    },
  ]);

  const [emitiendo, setEmitiendo] = useState(false);
  const [facturaGenerada, setFacturaGenerada] = useState<any | null>(null);

  useEffect(() => {
    setMontado(true);
  }, []);

  useEffect(() => {
    if (!abierto) return;
    setFacturaGenerada(null);
    const hoy = new Date().toISOString().split('T')[0];
    setFechaEmision(hoy);
    setProyectoCodigo(proyectoFijoCodigo || '');

    try {
      const raw = localStorage.getItem('mb_ajustes_estudio');
      if (raw) {
        const p = JSON.parse(raw);
        setEmisor({
          nombreEstudio: p.nombreEstudio || 'MB Arquitectura SA',
          cuitEstudio: p.cuitEstudio || '30-71654321-9',
          cbuEstudio: p.cbuEstudio || '0110599520000012345678',
          aliasEstudio: p.aliasEstudio || '',
          inicioActividades: p.inicioActividades || '01/03/2020',
        });
      }
    } catch {
      // Silencioso
    }

    if (proyectoFijoCodigo) {
      const proy = proyectos.find((pr) => pr.codigo === proyectoFijoCodigo);
      if (proy?.cliente_id) {
        seleccionarClienteExistente(String(proy.cliente_id));
      }
    }
  }, [abierto, proyectoFijoCodigo]);

  const consultarDolarBna = async (fechaTarget: string) => {
    setConsultandoBna(true);
    try {
      const res = await fetch(`/api/dolar-bna?fecha=${fechaTarget}`);
      const data = await res.json();
      if (data?.valor) {
        setValorUsd(
          Number(data.valor).toLocaleString('es-AR', {
            minimumFractionDigits: data.valor % 1 === 0 ? 0 : 2,
            maximumFractionDigits: 2,
          })
        );
      }
    } catch {
      // Silencioso
    } finally {
      setConsultandoBna(false);
    }
  };

  const proximoNumeroComprobante = useMemo(() => {
    const prefijo = `${puntoVenta}-`;
    let maxNro = 0;
    for (const m of movimientosExistentes) {
      const comp = String(m.comprobante || '');
      if (comp.includes(prefijo)) {
        const match = comp.match(/(\d{8})$/);
        if (match) {
          const n = parseInt(match[1], 10);
          if (n > maxNro) maxNro = n;
        }
      }
    }
    return String(maxNro + 1).padStart(8, '0');
  }, [puntoVenta, movimientosExistentes]);

  const fechaVencimientoCalculada = useMemo(() => {
    if (
      tipoFactura !== 'Factura de Crédito Electrónica MiPyME (FCE)' ||
      plazoFce === 'misma'
    ) {
      return fechaEmision;
    }
    const base = new Date(fechaEmision + 'T12:00:00');
    if (Number.isNaN(base.getTime())) return fechaEmision;
    base.setDate(base.getDate() + (plazoFce === '60' ? 60 : 30));
    return base.toISOString().split('T')[0];
  }, [tipoFactura, plazoFce, fechaEmision]);

  const parsearNum = (val: string) => {
    if (!val) return 0;
    const limpio = String(val).replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
    const n = parseFloat(limpio);
    return isNaN(n) ? 0 : n;
  };

  // Cálculo estilo Xubio por cada renglón
  const resumenCalculado = useMemo(() => {
    let subtotalBruto = 0;
    let totalDescuento = 0;
    let netoGravado = 0;
    let iva21 = 0;
    let iva105 = 0;

    const filasCalculadas = items.map((it) => {
      const cant = Math.max(0, parsearNum(it.cantidad) || 0);
      const precio = Math.max(0, parsearNum(it.precioUnitario) || 0);
      const descPct = Math.min(100, Math.max(0, parsearNum(it.descuentoPct) || 0));

      const bruto = cant * precio;
      const descMonto = bruto * (descPct / 100);
      const netoFila = bruto - descMonto;
      const ivaFila = netoFila * (it.alicuotaIva / 100);
      const totalFila = netoFila + ivaFila;

      subtotalBruto += bruto;
      totalDescuento += descMonto;
      netoGravado += netoFila;
      if (it.alicuotaIva === 21) iva21 += ivaFila;
      if (it.alicuotaIva === 10.5) iva105 += ivaFila;

      return {
        ...it,
        cantNum: cant,
        precioNum: precio,
        descPctNum: descPct,
        netoFila: Math.round(netoFila * 100) / 100,
        ivaFila: Math.round(ivaFila * 100) / 100,
        totalFila: Math.round(totalFila * 100) / 100,
      };
    });

    const netoRed = Math.round(netoGravado * 100) / 100;
    const iva21Red = Math.round(iva21 * 100) / 100;
    const iva105Red = Math.round(iva105 * 100) / 100;
    const totalFinal = Math.round((netoRed + iva21Red + iva105Red) * 100) / 100;

    return {
      filasCalculadas,
      subtotalBruto: Math.round(subtotalBruto * 100) / 100,
      totalDescuento: Math.round(totalDescuento * 100) / 100,
      netoGravado: netoRed,
      iva21: iva21Red,
      iva105: iva105Red,
      totalFinal,
    };
  }, [items]);

  const cotizacionNum = parsearNum(valorUsd) || 1430;
  const equivalenteUsdNum =
    moneda === 'USD'
      ? resumenCalculado.totalFinal
      : Math.round((resumenCalculado.totalFinal / cotizacionNum) * 100) / 100;

  const seleccionarClienteExistente = (idStr: string) => {
    setClienteId(idStr);
    if (!idStr) {
      setCuitReceptor('');
      setRazonSocialReceptor('');
      setDomicilioReceptor('');
      return;
    }
    const cli = clientes.find((c) => String(c.id) === String(idStr));
    if (cli) {
      setRazonSocialReceptor(cli.nombre || '');
      setCuitReceptor(cli.cuit || '');
      setDomicilioReceptor(cli.direccion || '');
      setCondicionIvaReceptor('IVA Responsable Inscripto');
    }
  };

  const agregarFilaItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}`,
        descripcion: '',
        cantidad: '1',
        precioUnitario: '',
        descuentoPct: '0',
        alicuotaIva: 21,
      },
    ]);
  };

  const actualizarItem = (id: string, campo: keyof ItemFactura, valor: any) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, [campo]: valor } : it)));
  };

  const eliminarItem = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const procesarComprobante = async (modo: 'borrador' | 'emitir') => {
    if (emitiendo || resumenCalculado.totalFinal <= 0 || !clienteId) return;
    setEmitiendo(true);

    try {
      const proy = proyectos.find((p) => p.codigo === proyectoCodigo);
      const etiquetaProyecto = proy ? `${proy.codigo} · ${proy.nombre}` : 'General';
      const nroCompleto = `${puntoVenta}-${proximoNumeroComprobante}`;
      const caeSimulado =
        modo === 'emitir'
          ? `76${Math.floor(100000000000 + Math.random() * 899999999999)}`
          : 'BORRADOR-SIN-CAE';
      const vtoCaeDate = new Date();
      vtoCaeDate.setDate(vtoCaeDate.getDate() + 10);
      const vtoCaeStr = vtoCaeDate.toISOString().split('T')[0];

      const esNotaCredito = tipoFactura === 'Nota de Crédito A';
      const prefijoComp =
        tipoFactura === 'Factura de Crédito Electrónica MiPyME (FCE)'
          ? 'FCE-A'
          : tipoFactura === 'Factura A'
          ? 'FAC-A'
          : tipoFactura === 'Factura B'
          ? 'FAC-B'
          : 'NC-A';

      const resumenConceptos = resumenCalculado.filasCalculadas
        .map((f) => f.descripcion.trim())
        .filter(Boolean)
        .join(' + ');

      const payloadMovimiento = {
        fecha: fechaEmision,
        tipo: esNotaCredito ? 'Egreso' : 'Ingreso',
        categoria: 'Honorarios Proyecto',
        comprobante: `${prefijoComp} ${nroCompleto}`,
        tipo_comprobante: tipoFactura,
        concepto: `${razonSocialReceptor.trim()} · ${resumenConceptos || 'Servicios Profesionales'}`,
        moneda,
        importe: resumenCalculado.totalFinal,
        monto: resumenCalculado.totalFinal,
        estado: modo === 'borrador' ? 'Resta abonar' : estadoCobro,
        proyecto: etiquetaProyecto,
        proyecto_codigo: proy?.codigo || null,
        proyecto_nombre: proy?.nombre || null,
        cliente_id: Number(clienteId),
        forma_pago: condicionPago,
        fecha_conversion: fechaEmision,
        valor_usd: cotizacionNum,
        importe_usd: equivalenteUsdNum,
        notas: `CAE: ${caeSimulado} · Neto: ${moneda} $${resumenCalculado.netoGravado.toLocaleString(
          'es-AR'
        )} + IVA: $${(resumenCalculado.iva21 + resumenCalculado.iva105).toLocaleString(
          'es-AR'
        )} · Vto: ${fechaVencimientoCalculada}${observaciones ? ` · ${observaciones}` : ''}`,
      };

      const { error } = await supabase.from('movimientos').insert([payloadMovimiento]);
      if (error) {
        alert('Error al registrar el comprobante en Finanzas: ' + error.message);
        return;
      }

      if (modo === 'borrador') {
        onEmitida(`Borrador ${nroCompleto} guardado en Finanzas`);
        onClose();
        return;
      }

      setFacturaGenerada({
        puntoVenta,
        numero: proximoNumeroComprobante,
        nroCompleto,
        tipoFactura,
        codigoAfip: CODIGOS_AFIP[tipoFactura],
        condicionPago,
        fechaEmision,
        fechaVencimiento: fechaVencimientoCalculada,
        sistemaTransmisionFce,
        cuitReceptor,
        razonSocialReceptor,
        condicionIvaReceptor,
        domicilioReceptor,
        filas: resumenCalculado.filasCalculadas,
        subtotalBruto: resumenCalculado.subtotalBruto,
        totalDescuento: resumenCalculado.totalDescuento,
        netoGravado: resumenCalculado.netoGravado,
        iva21: resumenCalculado.iva21,
        iva105: resumenCalculado.iva105,
        totalFinal: resumenCalculado.totalFinal,
        moneda,
        cotizacionNum,
        estadoCobro,
        observaciones,
        cae: caeSimulado,
        vtoCae: vtoCaeStr,
      });

      onEmitida(`Factura ${nroCompleto} emitida y registrada en Finanzas`);
    } finally {
      setEmitiendo(false);
    }
  };

  if (!abierto || !montado) return null;

  const letraComprobante = tipoFactura === 'Factura B' ? 'B' : 'A';
  const qrPayload = facturaGenerada
    ? encodeURIComponent(
        JSON.stringify({
          ver: 1,
          fecha: facturaGenerada.fechaEmision,
          cuit: Number(emisor.cuitEstudio.replace(/\D/g, '') || 30716543219),
          ptoVta: Number(facturaGenerada.puntoVenta),
          tipoCmp: Number(facturaGenerada.codigoAfip),
          nroCmp: Number(facturaGenerada.numero),
          importe: facturaGenerada.totalFinal,
          moneda: facturaGenerada.moneda === 'USD' ? 'DOL' : 'PES',
          ctz: facturaGenerada.moneda === 'USD' ? facturaGenerada.cotizacionNum : 1,
          tipoDocRec: 80,
          nroDocRec: Number(String(facturaGenerada.cuitReceptor || '').replace(/\D/g, '') || 0),
          tipoCodAut: 'E',
          codAut: Number(facturaGenerada.cae),
        })
      )
    : '';

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/85 flex items-center justify-center z-[9999] p-2 sm:p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#161616] border border-gray-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh]"
      >
        {/* BARRA SUPERIOR ESTILO XUBIO */}
        <div className="px-5 sm:px-6 py-4 bg-[#10141B] border-b border-gray-800 flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#D4EE36]/15 border border-[#D4EE36]/40 text-[#D4EE36] flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-white">
                  Nuevo Comprobante de Venta
                </h2>
                <span className="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-700/60 text-[#EAB308] text-[10px] font-extrabold">
                  ARCA · MODO PRUEBA
                </span>
              </div>
              <p className="text-[11px] text-gray-400">
                Formato estándar de facturación electrónica · Impacta directo en Finanzas
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-white cursor-pointer p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* VISTA PREVIA DEL PDF EMITIDO CON QR */}
        {facturaGenerada ? (
          <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
            <div className="bg-emerald-950/40 border border-emerald-700/50 rounded-xl p-3.5 flex items-center gap-3 text-xs text-emerald-300">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
              <div>
                <strong>Comprobante autorizado y registrado en Finanzas</strong> como{' '}
                <span className="underline">{facturaGenerada.estadoCobro}</span>.
              </div>
            </div>

            <div className="bg-white text-black rounded-xl p-6 space-y-4 shadow-xl text-xs">
              <div className="border-b-2 border-black pb-4 flex justify-between items-start gap-4">
                <div>
                  <div className="text-lg font-black uppercase">{emisor.nombreEstudio}</div>
                  <div className="text-gray-700 mt-1">
                    <strong>CUIT:</strong> {emisor.cuitEstudio}
                  </div>
                  <div className="text-gray-700">
                    <strong>Condición frente al IVA:</strong> IVA Responsable Inscripto
                  </div>
                  <div className="text-gray-700">
                    <strong>Inicio de Actividades:</strong> {emisor.inicioActividades}
                  </div>
                </div>

                <div className="border-2 border-black px-4 py-2 text-center">
                  <div className="text-2xl font-black leading-none">{letraComprobante}</div>
                  <div className="text-[9px] font-bold mt-1">
                    COD. {facturaGenerada.codigoAfip}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-sm font-black uppercase">
                    {facturaGenerada.tipoFactura}
                  </div>
                  <div className="text-sm font-extrabold mt-1">
                    Comp. Nro: {facturaGenerada.nroCompleto}
                  </div>
                  <div className="text-gray-700 mt-1">
                    <strong>Fecha de Emisión:</strong> {facturaGenerada.fechaEmision}
                  </div>
                  <div className="text-gray-700">
                    <strong>Fecha Vto. Pago:</strong> {facturaGenerada.fechaVencimiento}
                  </div>
                </div>
              </div>

              <div className="bg-gray-100 rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <strong>Apellido y Nombre / Razón Social:</strong>{' '}
                  {facturaGenerada.razonSocialReceptor}
                </div>
                <div>
                  <strong>CUIT:</strong> {facturaGenerada.cuitReceptor || 'Sin CUIT cargado'}
                </div>
                <div>
                  <strong>Condición frente al IVA:</strong> {facturaGenerada.condicionIvaReceptor}
                </div>
                <div>
                  <strong>Condición de Venta:</strong> {facturaGenerada.condicionPago}
                </div>
                <div className="sm:col-span-2">
                  <strong>Domicilio:</strong> {facturaGenerada.domicilioReceptor || '—'}
                </div>
                {facturaGenerada.tipoFactura ===
                  'Factura de Crédito Electrónica MiPyME (FCE)' && (
                  <div className="sm:col-span-2 pt-1.5 border-t border-gray-300 text-[11px] flex flex-wrap justify-between gap-2">
                    <span>
                      <strong>CBU Emisor:</strong> {emisor.cbuEstudio}{' '}
                      {emisor.aliasEstudio ? `(${emisor.aliasEstudio})` : ''}
                    </span>
                    <span>
                      <strong>Transmisión:</strong> {facturaGenerada.sistemaTransmisionFce}
                    </span>
                  </div>
                )}
              </div>

              <table className="w-full text-left border-collapse border border-gray-300">
                <thead>
                  <tr className="bg-gray-200 border-b border-gray-300 font-bold">
                    <th className="p-2">Producto / Servicio</th>
                    <th className="p-2 text-right">Cant.</th>
                    <th className="p-2 text-right">Precio Unit.</th>
                    <th className="p-2 text-right">% Bonif.</th>
                    <th className="p-2 text-right">Alíc. IVA</th>
                    <th className="p-2 text-right">Subtotal c/IVA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-300">
                  {facturaGenerada.filas.map((f: any) => (
                    <tr key={f.id}>
                      <td className="p-2">{f.descripcion}</td>
                      <td className="p-2 text-right">{f.cantNum}</td>
                      <td className="p-2 text-right">
                        {facturaGenerada.moneda} $
                        {f.precioNum.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-2 text-right">{f.descPctNum}%</td>
                      <td className="p-2 text-right">{f.alicuotaIva}%</td>
                      <td className="p-2 text-right font-bold">
                        {facturaGenerada.moneda} $
                        {f.totalFila.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {facturaGenerada.observaciones && (
                <div className="text-[11px] text-gray-700 bg-gray-50 p-2.5 rounded border border-gray-200">
                  <strong>Observaciones:</strong> {facturaGenerada.observaciones}
                </div>
              )}

              <div className="flex flex-wrap justify-between items-end gap-4 pt-3 border-t border-gray-300">
                <div className="flex items-center gap-3">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=96x96&data=https://www.afip.gob.ar/fe/qr/?p=${qrPayload}`}
                    alt="QR ARCA"
                    className="w-20 h-20 border border-gray-300 p-1"
                  />
                  <div className="space-y-1 text-[11px]">
                    <div className="font-black text-gray-800">
                      Comprobante Autorizado (Homologación)
                    </div>
                    <div>
                      <strong>CAE N°:</strong> {facturaGenerada.cae}
                    </div>
                    <div>
                      <strong>Fecha de Vto. de CAE:</strong> {facturaGenerada.vtoCae}
                    </div>
                  </div>
                </div>

                <div className="text-right space-y-1">
                  <div>
                    Importe Neto Gravado:{' '}
                    <strong>
                      {facturaGenerada.moneda} $
                      {facturaGenerada.netoGravado.toLocaleString('es-AR', {
                        minimumFractionDigits: 2,
                      })}
                    </strong>
                  </div>
                  {facturaGenerada.iva21 > 0 && (
                    <div>
                      IVA 21%:{' '}
                      <strong>
                        {facturaGenerada.moneda} $
                        {facturaGenerada.iva21.toLocaleString('es-AR', {
                          minimumFractionDigits: 2,
                        })}
                      </strong>
                    </div>
                  )}
                  {facturaGenerada.iva105 > 0 && (
                    <div>
                      IVA 10,5%:{' '}
                      <strong>
                        {facturaGenerada.moneda} $
                        {facturaGenerada.iva105.toLocaleString('es-AR', {
                          minimumFractionDigits: 2,
                        })}
                      </strong>
                    </div>
                  )}
                  <div className="text-base font-black pt-1 border-t border-black">
                    Importe Total: {facturaGenerada.moneda} $
                    {facturaGenerada.totalFinal.toLocaleString('es-AR', {
                      minimumFractionDigits: 2,
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-xl bg-[#242424] hover:bg-white/10 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#D4EE36]" /> Imprimir / Guardar PDF
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-[#D4EE36] text-black text-xs font-extrabold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : (
          /* FORMULARIO ESTILO XUBIO */
          <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
            {/* BLOQUE SUPERIOR EN 2 COLUMNAS (IDÉNTICO A XUBIO) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#121212] border border-gray-800 rounded-2xl p-4">
              {/* COLUMNA IZQUIERDA: CLIENTE, CONDICIÓN DE PAGO, MONEDA, CENTRO DE COSTO */}
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-xs font-bold text-gray-200">Cliente *</label>
                    <Link
                      href="/clientes"
                      onClick={onClose}
                      className="text-[11px] font-bold text-[#D4EE36] hover:underline inline-flex items-center gap-1"
                    >
                      <UserPlus className="w-3 h-3" /> Nuevo cliente
                    </Link>
                  </div>
                  <select
                    required
                    value={clienteId}
                    onChange={(e) => seleccionarClienteExistente(e.target.value)}
                    className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl px-3 py-2 text-xs font-bold text-white"
                  >
                    <option value="">Seleccionar cliente cargado...</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} {c.cuit ? `· ${c.cuit}` : ''}
                      </option>
                    ))}
                  </select>
                  {clienteId && (
                    <div className="text-[11px] text-gray-400 mt-1 px-1">
                      CUIT: <strong className="text-gray-200">{cuitReceptor || 'Sin CUIT'}</strong>{' '}
                      · {condicionIvaReceptor}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Condición de Pago
                    </label>
                    <select
                      value={condicionPago}
                      onChange={(e) => setCondicionPago(e.target.value as any)}
                      className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value="Cuenta Corriente">Cuenta Corriente</option>
                      <option value="Transferencia">Transferencia</option>
                      <option value="Contado">Contado</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Centro de Costo / Obra
                    </label>
                    <select
                      value={proyectoCodigo}
                      onChange={(e) => setProyectoCodigo(e.target.value)}
                      className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value="">General Estudio</option>
                      {proyectos.map((p) => (
                        <option key={p.codigo} value={p.codigo}>
                          {p.codigo} · {p.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">Moneda</label>
                    <select
                      value={moneda}
                      onChange={(e) => setMoneda(e.target.value as 'ARS' | 'USD')}
                      className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl px-3 py-2 text-xs font-extrabold text-white"
                    >
                      <option value="ARS">ARS · Peso Argentino</option>
                      <option value="USD">USD · Dólar</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-xs font-semibold text-gray-300">Cotización</label>
                      <button
                        type="button"
                        onClick={() => consultarDolarBna(fechaEmision)}
                        className="text-[10px] font-bold text-[#D4EE36] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-2.5 h-2.5 ${consultandoBna ? 'animate-spin' : ''}`}
                        />
                        BNA
                      </button>
                    </div>
                    <input
                      type="text"
                      value={valorUsd}
                      onChange={(e) => setValorUsd(e.target.value)}
                      className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* COLUMNA DERECHA: PUNTO DE VENTA, COMPROBANTE, NÚMERO, FECHA, VENCIMIENTO */}
              <div className="space-y-3">
                <div className="grid grid-cols-12 gap-2.5">
                  <div className="col-span-4">
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Punto de Venta
                    </label>
                    <select
                      value={puntoVenta}
                      onChange={(e) => setPuntoVenta(e.target.value as any)}
                      className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl px-2.5 py-2 text-xs font-extrabold text-white"
                    >
                      <option value="00001">00001</option>
                      <option value="00002">00002</option>
                      <option value="00003">00003</option>
                    </select>
                  </div>

                  <div className="col-span-8">
                    <label className="block text-xs font-bold text-gray-200 mb-1">
                      Comprobante *
                    </label>
                    <select
                      value={tipoFactura}
                      onChange={(e) => setTipoFactura(e.target.value as TipoFacturaArca)}
                      className="w-full bg-[#1A1A1A] border border-[#D4EE36]/60 rounded-xl px-3 py-2 text-xs font-extrabold text-white"
                    >
                      <option value="Factura A">Factura A</option>
                      <option value="Factura de Crédito Electrónica MiPyME (FCE)">
                        Factura de Crédito Electrónica MiPyME (FCE)
                      </option>
                      <option value="Factura B">Factura B</option>
                      <option value="Nota de Crédito A">Nota de Crédito A</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Número (Automático)
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={`${puntoVenta}-${proximoNumeroComprobante}`}
                      className="w-full bg-[#1A1A1A] border border-gray-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#D4EE36]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">Fecha *</label>
                    <input
                      type="date"
                      value={fechaEmision}
                      onChange={(e) => setFechaEmision(e.target.value)}
                      className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white [color-scheme:dark]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {tipoFactura === 'Factura de Crédito Electrónica MiPyME (FCE)' ? (
                    <div>
                      <label className="block text-xs font-bold text-[#D4EE36] mb-1">
                        Plazo FCE MiPyME
                      </label>
                      <select
                        value={plazoFce}
                        onChange={(e) => setPlazoFce(e.target.value as 'misma' | '30' | '60')}
                        className="w-full bg-[#1A1A1A] border border-[#D4EE36]/60 rounded-xl px-3 py-2 text-xs font-extrabold text-white"
                      >
                        <option value="misma">Misma fecha</option>
                        <option value="30">30 días</option>
                        <option value="60">60 días</option>
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-gray-300 mb-1">
                        Estado en Finanzas
                      </label>
                      <select
                        value={estadoCobro}
                        onChange={(e) =>
                          setEstadoCobro(e.target.value as 'Abonado' | 'Resta abonar')
                        }
                        className={`w-full border rounded-xl px-3 py-2 text-xs font-extrabold ${
                          estadoCobro === 'Abonado'
                            ? 'bg-emerald-950/70 border-emerald-700/60 text-emerald-400'
                            : 'bg-rose-950/70 border-rose-700/60 text-rose-400'
                        }`}
                      >
                        <option value="Resta abonar" className="bg-[#181818] text-white">
                          Resta abonar
                        </option>
                        <option value="Abonado" className="bg-[#181818] text-white">
                          Abonado
                        </option>
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Vencimiento del Cobro
                    </label>
                    <input
                      type="date"
                      readOnly
                      value={fechaVencimientoCalculada}
                      className="w-full bg-[#1A1A1A] border border-gray-800 rounded-xl px-3 py-2 text-xs text-gray-300 [color-scheme:dark]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* BLOQUE ESPECÍFICO DE XUBIO PARA FCE MiPyME */}
            {tipoFactura === 'Factura de Crédito Electrónica MiPyME (FCE)' && (
              <div className="bg-[#1C1B12] border border-[#D4EE36]/40 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                <div>
                  <label className="block text-[11px] font-bold text-[#D4EE36] mb-1">
                    Sistema de Transmisión FCE
                  </label>
                  <select
                    value={sistemaTransmisionFce}
                    onChange={(e) => setSistemaTransmisionFce(e.target.value as any)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white font-semibold"
                  >
                    <option value="Sistema de Circulación Abierta">
                      Sistema de Circulación Abierta
                    </option>
                    <option value="Agente de Depósito Colectivo">
                      Agente de Depósito Colectivo
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-300 mb-1">
                    CBU del Estudio (Obligatorio FCE)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={emisor.cbuEstudio || 'Configurar en Ajustes'}
                    className="w-full bg-[#121212] border border-gray-800 rounded-xl px-3 py-2 text-xs font-mono text-gray-200"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-300 mb-1">
                    Estado en Finanzas
                  </label>
                  <select
                    value={estadoCobro}
                    onChange={(e) =>
                      setEstadoCobro(e.target.value as 'Abonado' | 'Resta abonar')
                    }
                    className={`w-full border rounded-xl px-3 py-2 text-xs font-extrabold ${
                      estadoCobro === 'Abonado'
                        ? 'bg-emerald-950/70 border-emerald-700/60 text-emerald-400'
                        : 'bg-rose-950/70 border-rose-700/60 text-rose-400'
                    }`}
                  >
                    <option value="Resta abonar" className="bg-[#181818] text-white">
                      Resta abonar
                    </option>
                    <option value="Abonado" className="bg-[#181818] text-white">
                      Abonado
                    </option>
                  </select>
                </div>
              </div>
            )}

            {/* GRILLA DE PRODUCTOS / SERVICIOS ESTILO XUBIO */}
            <div className="bg-[#121212] border border-gray-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-2.5 bg-[#181818] border-b border-gray-800 flex justify-between items-center">
                <span className="text-xs font-extrabold text-white">
                  Detalle de Productos / Servicios
                </span>
                <button
                  type="button"
                  onClick={agregarFilaItem}
                  className="text-xs font-bold text-[#D4EE36] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Agregar ítem
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[660px]">
                  <thead>
                    <tr className="border-b border-gray-800 text-[10px] font-extrabold uppercase text-gray-400">
                      <th className="py-2.5 px-3">Producto / Servicio</th>
                      <th className="py-2.5 px-2 w-20 text-right">Cantidad</th>
                      <th className="py-2.5 px-2 w-32 text-right">Precio Unit.</th>
                      <th className="py-2.5 px-2 w-20 text-right">% Desc.</th>
                      <th className="py-2.5 px-2 w-24">IVA</th>
                      <th className="py-2.5 px-3 w-32 text-right">Importe</th>
                      <th className="py-2.5 px-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800 text-xs">
                    {resumenCalculado.filasCalculadas.map((it) => (
                      <tr key={it.id}>
                        <td className="p-2">
                          <input
                            type="text"
                            value={it.descripcion}
                            onChange={(e) =>
                              actualizarItem(it.id, 'descripcion', e.target.value)
                            }
                            placeholder="Ej. Honorarios Proyecto Ejecutivo"
                            className="w-full bg-[#1A1A1A] border border-gray-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={it.cantidad}
                            onChange={(e) => actualizarItem(it.id, 'cantidad', e.target.value)}
                            className="w-full bg-[#1A1A1A] border border-gray-700 rounded-lg px-2 py-1.5 text-xs text-right text-white"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={it.precioUnitario}
                            onChange={(e) =>
                              actualizarItem(it.id, 'precioUnitario', e.target.value)
                            }
                            placeholder="0,00"
                            className="w-full bg-[#1A1A1A] border border-gray-700 rounded-lg px-2.5 py-1.5 text-xs text-right font-bold text-white"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={it.descuentoPct}
                            onChange={(e) =>
                              actualizarItem(it.id, 'descuentoPct', e.target.value)
                            }
                            className="w-full bg-[#1A1A1A] border border-gray-700 rounded-lg px-2 py-1.5 text-xs text-right text-white"
                          />
                        </td>
                        <td className="p-2">
                          <select
                            value={it.alicuotaIva}
                            onChange={(e) =>
                              actualizarItem(
                                it.id,
                                'alicuotaIva',
                                Number(e.target.value) as 21 | 10.5 | 0
                              )
                            }
                            className="w-full bg-[#1A1A1A] border border-gray-700 rounded-lg px-2 py-1.5 text-xs text-white"
                          >
                            <option value={21}>21%</option>
                            <option value={10.5}>10,5%</option>
                            <option value={0}>0%</option>
                          </select>
                        </td>
                        <td className="p-2 text-right font-extrabold text-white">
                          {moneda} $
                          {it.totalFila.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-2 text-center">
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => eliminarItem(it.id)}
                              className="text-gray-500 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* PIE ESTILO XUBIO: OBSERVACIONES A LA IZQUIERDA + TOTALES A LA DERECHA */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-7">
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Observaciones (se imprimen en el comprobante)
                </label>
                <textarea
                  rows={3}
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  placeholder="Ej. Corresponde a Certificación N° 02 · Transferir a cuenta corriente del estudio..."
                  className="w-full bg-[#121212] border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs text-white resize-none"
                />
              </div>

              <div className="md:col-span-5 bg-[#121212] border border-gray-800 rounded-2xl p-4 space-y-2 text-xs">
                <div className="flex justify-between text-gray-400">
                  <span>Subtotal Neto Gravado:</span>
                  <span className="font-bold text-white">
                    {moneda} $
                    {resumenCalculado.netoGravado.toLocaleString('es-AR', {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
                {resumenCalculado.totalDescuento > 0 && (
                  <div className="flex justify-between text-gray-400">
                    <span>Descuentos:</span>
                    <span className="font-bold text-emerald-400">
                      -{moneda} $
                      {resumenCalculado.totalDescuento.toLocaleString('es-AR', {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-gray-400">
                  <span>IVA 21%:</span>
                  <span className="font-bold text-white">
                    {moneda} $
                    {resumenCalculado.iva21.toLocaleString('es-AR', {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
                {resumenCalculado.iva105 > 0 && (
                  <div className="flex justify-between text-gray-400">
                    <span>IVA 10,5%:</span>
                    <span className="font-bold text-white">
                      {moneda} $
                      {resumenCalculado.iva105.toLocaleString('es-AR', {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-gray-800 flex justify-between items-center text-sm font-black text-[#D4EE36]">
                  <span>TOTAL:</span>
                  <span>
                    {moneda} $
                    {resumenCalculado.totalFinal.toLocaleString('es-AR', {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
              </div>
            </div>

            {/* BOTONES DE ACCIÓN ESTILO XUBIO */}
            <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t border-gray-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-300 hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={emitiendo || resumenCalculado.totalFinal <= 0 || !clienteId}
                onClick={() => procesarComprobante('borrador')}
                className="px-4 py-2.5 rounded-xl bg-[#242424] hover:bg-white/10 border border-white/15 disabled:opacity-45 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Guardar Borrador
              </button>
              <button
                type="button"
                disabled={emitiendo || resumenCalculado.totalFinal <= 0 || !clienteId}
                onClick={() => procesarComprobante('emitir')}
                className="px-5 py-2.5 rounded-xl bg-[#D4EE36] hover:bg-[#c3de28] disabled:opacity-45 text-black text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {emitiendo ? 'Enviando a ARCA...' : 'Guardar y Enviar a ARCA (Prueba)'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}