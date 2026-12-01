"use client";

import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import {
  X,
  Receipt,
  CheckCircle2,
  Printer,
  RefreshCw,
  Building2,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';

export type TipoFacturaArca =
  | 'Factura A'
  | 'Factura de Crédito Electrónica MiPyME A'
  | 'Factura B'
  | 'Nota de Crédito A';

const CODIGOS_AFIP: Record<TipoFacturaArca, string> = {
  'Factura A': '001',
  'Factura de Crédito Electrónica MiPyME A': '201',
  'Factura B': '006',
  'Nota de Crédito A': '003',
};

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

  const [emisor, setEmisor] = useState({
    nombreEstudio: 'MB Arquitectura SA',
    cuitEstudio: '30-71654321-9',
    cbuEstudio: '0110599520000012345678',
    aliasEstudio: 'MB.ARQUITECTURA.SA',
    inicioActividades: '01/03/2020',
  });

  const [puntoVenta, setPuntoVenta] = useState<'00001' | '00002' | '00003'>('00001');
  const [tipoFactura, setTipoFactura] = useState<TipoFacturaArca>('Factura A');
  const [fechaEmision, setFechaEmision] = useState(() => new Date().toISOString().split('T')[0]);
  const [plazoFce, setPlazoFce] = useState<'misma' | '30' | '60'>('30');

  // Destinatario desde módulo Clientes
  const [clienteId, setClienteId] = useState('');
  const [cuitReceptor, setCuitReceptor] = useState('');
  const [razonSocialReceptor, setRazonSocialReceptor] = useState('');
  const [condicionIvaReceptor, setCondicionIvaReceptor] = useState('IVA Responsable Inscripto');
  const [domicilioReceptor, setDomicilioReceptor] = useState('');

  // Proyecto, concepto, importes y estado
  const [proyectoCodigo, setProyectoCodigo] = useState(proyectoFijoCodigo || '');
  const [concepto, setConcepto] = useState(
    'Honorarios Profesionales de Arquitectura y Dirección de Obra'
  );
  const [moneda, setMoneda] = useState<'ARS' | 'USD'>('ARS');
  const [netoTexto, setNetoTexto] = useState('');
  const [valorUsd, setValorUsd] = useState('1.430');
  const [consultandoBna, setConsultandoBna] = useState(false);
  const [estadoCobro, setEstadoCobro] = useState<'Abonado' | 'Resta abonar'>('Resta abonar');
  const [formaPago] = useState('Transferencia Bancaria');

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
    if (tipoFactura !== 'Factura de Crédito Electrónica MiPyME A' || plazoFce === 'misma') {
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

  const netoNum = parsearNum(netoTexto);
  const iva21Num = Math.round(netoNum * 0.21 * 100) / 100;
  const totalConIvaNum = Math.round((netoNum + iva21Num) * 100) / 100;
  const cotizacionNum = parsearNum(valorUsd) || 1430;
  const equivalenteUsdNum =
    moneda === 'USD'
      ? totalConIvaNum
      : Math.round((totalConIvaNum / cotizacionNum) * 100) / 100;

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

  const emitirFacturaPrueba = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emitiendo || netoNum <= 0 || !clienteId) return;
    setEmitiendo(true);

    try {
      const proy = proyectos.find((p) => p.codigo === proyectoCodigo);
      const etiquetaProyecto = proy ? `${proy.codigo} · ${proy.nombre}` : 'General';
      const nroCompleto = `${puntoVenta}-${proximoNumeroComprobante}`;
      const caeSimulado = `76${Math.floor(100000000000 + Math.random() * 899999999999)}`;
      const vtoCaeDate = new Date();
      vtoCaeDate.setDate(vtoCaeDate.getDate() + 10);
      const vtoCaeStr = vtoCaeDate.toISOString().split('T')[0];

      const esNotaCredito = tipoFactura === 'Nota de Crédito A';
      const prefijoComp =
        tipoFactura === 'Factura de Crédito Electrónica MiPyME A'
          ? 'FCE-A'
          : tipoFactura === 'Factura A'
          ? 'FAC-A'
          : tipoFactura === 'Factura B'
          ? 'FAC-B'
          : 'NC-A';

      const payloadMovimiento = {
        fecha: fechaEmision,
        tipo: esNotaCredito ? 'Egreso' : 'Ingreso',
        categoria: 'Honorarios Proyecto',
        comprobante: `${prefijoComp} ${nroCompleto}`,
        tipo_comprobante: tipoFactura,
        concepto: `${razonSocialReceptor.trim()} · ${concepto.trim()}`,
        moneda,
        importe: totalConIvaNum,
        monto: totalConIvaNum,
        estado: estadoCobro,
        proyecto: etiquetaProyecto,
        proyecto_codigo: proy?.codigo || null,
        proyecto_nombre: proy?.nombre || null,
        cliente_id: Number(clienteId),
        forma_pago: formaPago,
        fecha_conversion: fechaEmision,
        valor_usd: cotizacionNum,
        importe_usd: equivalenteUsdNum,
        notas: `CAE Homologación: ${caeSimulado} · Neto: ${moneda} $${netoNum.toLocaleString(
          'es-AR'
        )} + IVA 21%: $${iva21Num.toLocaleString('es-AR')} · Vto: ${fechaVencimientoCalculada}`,
      };

      const { error } = await supabase.from('movimientos').insert([payloadMovimiento]);
      if (error) {
        alert('Error al registrar la factura en Finanzas: ' + error.message);
        return;
      }

      setFacturaGenerada({
        puntoVenta,
        numero: proximoNumeroComprobante,
        nroCompleto,
        tipoFactura,
        codigoAfip: CODIGOS_AFIP[tipoFactura],
        fechaEmision,
        fechaVencimiento: fechaVencimientoCalculada,
        cuitReceptor,
        razonSocialReceptor,
        condicionIvaReceptor,
        domicilioReceptor,
        concepto,
        moneda,
        netoNum,
        iva21Num,
        totalConIvaNum,
        cotizacionNum,
        estadoCobro,
        cae: caeSimulado,
        vtoCae: vtoCaeStr,
      });

      onEmitida(`Factura ${nroCompleto} emitida (Modo Prueba) y registrada en Finanzas`);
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
          importe: facturaGenerada.totalConIvaNum,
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
      className="fixed inset-0 bg-black/85 flex items-center justify-center z-[9999] p-3 sm:p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#161616] border border-gray-800 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]"
      >
        {/* CABECERA */}
        <div className="px-5 sm:px-6 py-4 bg-[#10141B] border-b border-gray-800 flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#D4EE36]/15 border border-[#D4EE36]/40 text-[#D4EE36] flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-white">
                  Emitir Factura Electrónica
                </h2>
                <span className="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-700/60 text-[#EAB308] text-[10px] font-extrabold">
                  MODO PRUEBA
                </span>
              </div>
              <p className="text-[11px] text-gray-400">
                ARCA WSFEv1 · IVA 21% · Registro automático en Finanzas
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

        {/* VISTA PREVIA COMPROBANTE EMITIDO */}
        {facturaGenerada ? (
          <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
            <div className="bg-emerald-950/40 border border-emerald-700/50 rounded-xl p-3.5 flex items-center gap-3 text-xs text-emerald-300">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
              <div>
                <strong>Comprobante emitido y registrado en Finanzas</strong> como{' '}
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
                    <strong>Condición IVA:</strong> IVA Responsable Inscripto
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
                    N° {facturaGenerada.nroCompleto}
                  </div>
                  <div className="text-gray-700 mt-1">
                    <strong>Fecha Emisión:</strong> {facturaGenerada.fechaEmision}
                  </div>
                  <div className="text-gray-700">
                    <strong>Vencimiento Pago:</strong> {facturaGenerada.fechaVencimiento}
                  </div>
                </div>
              </div>

              <div className="bg-gray-100 rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <strong>Razón Social:</strong> {facturaGenerada.razonSocialReceptor}
                </div>
                <div>
                  <strong>CUIT:</strong> {facturaGenerada.cuitReceptor || 'Sin CUIT cargado'}
                </div>
                <div>
                  <strong>Condición IVA:</strong> {facturaGenerada.condicionIvaReceptor}
                </div>
                <div>
                  <strong>Domicilio:</strong> {facturaGenerada.domicilioReceptor || '—'}
                </div>
                {facturaGenerada.tipoFactura === 'Factura de Crédito Electrónica MiPyME A' && (
                  <div className="sm:col-span-2 pt-1 border-t border-gray-300 text-[11px]">
                    <strong>CBU Emisor FCE MiPyME:</strong> {emisor.cbuEstudio}{' '}
                    {emisor.aliasEstudio ? `(${emisor.aliasEstudio})` : ''}
                  </div>
                )}
              </div>

              <table className="w-full text-left border-collapse border border-gray-300">
                <thead>
                  <tr className="bg-gray-200 border-b border-gray-300 font-bold">
                    <th className="p-2.5">Descripción / Concepto</th>
                    <th className="p-2.5 text-right">Neto Gravado</th>
                    <th className="p-2.5 text-right">IVA (21%)</th>
                    <th className="p-2.5 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-2.5">{facturaGenerada.concepto}</td>
                    <td className="p-2.5 text-right">
                      {facturaGenerada.moneda} $
                      {facturaGenerada.netoNum.toLocaleString('es-AR', {
                        minimumFractionDigits: 2,
                      })}
                    </td>
                    <td className="p-2.5 text-right">
                      {facturaGenerada.moneda} $
                      {facturaGenerada.iva21Num.toLocaleString('es-AR', {
                        minimumFractionDigits: 2,
                      })}
                    </td>
                    <td className="p-2.5 text-right font-bold">
                      {facturaGenerada.moneda} $
                      {facturaGenerada.totalConIvaNum.toLocaleString('es-AR', {
                        minimumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                </tbody>
              </table>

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
                      <strong>Fecha Vto. CAE:</strong> {facturaGenerada.vtoCae}
                    </div>
                  </div>
                </div>

                <div className="text-right space-y-1">
                  <div>
                    Importe Neto Gravado:{' '}
                    <strong>
                      {facturaGenerada.moneda} $
                      {facturaGenerada.netoNum.toLocaleString('es-AR', {
                        minimumFractionDigits: 2,
                      })}
                    </strong>
                  </div>
                  <div>
                    IVA 21%:{' '}
                    <strong>
                      {facturaGenerada.moneda} $
                      {facturaGenerada.iva21Num.toLocaleString('es-AR', {
                        minimumFractionDigits: 2,
                      })}
                    </strong>
                  </div>
                  <div className="text-base font-black pt-1 border-t border-black">
                    Importe Total: {facturaGenerada.moneda} $
                    {facturaGenerada.totalConIvaNum.toLocaleString('es-AR', {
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
                Listo
              </button>
            </div>
          </div>
        ) : (
          /* FORMULARIO DE EMISIÓN */
          <form onSubmit={emitirFacturaPrueba} className="p-5 sm:p-6 overflow-y-auto space-y-4">
            {/* PUNTO DE VENTA + TIPO COMPROBANTE + NÚMERO */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Punto de Venta
                </label>
                <select
                  value={puntoVenta}
                  onChange={(e) => setPuntoVenta(e.target.value as any)}
                  className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2.5 text-xs font-extrabold text-white"
                >
                  <option value="00001">00001 · Estudio</option>
                  <option value="00002">00002 · Obras</option>
                  <option value="00003">00003 · Web ARCA</option>
                </select>
              </div>

              <div className="sm:col-span-6">
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Tipo de Comprobante *
                </label>
                <select
                  value={tipoFactura}
                  onChange={(e) => setTipoFactura(e.target.value as TipoFacturaArca)}
                  className="w-full bg-[#121212] border border-[#D4EE36]/50 rounded-xl px-3 py-2.5 text-xs font-extrabold text-white"
                >
                  <option value="Factura A">Factura A (Cód. 001)</option>
                  <option value="Factura de Crédito Electrónica MiPyME A">
                    Factura de Crédito Electrónica MiPyME A (FCE · Cód. 201)
                  </option>
                  <option value="Factura B">Factura B (Cód. 006)</option>
                  <option value="Nota de Crédito A">Nota de Crédito A (Cód. 003)</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  N° Comprobante
                </label>
                <div className="w-full bg-[#121212] border border-gray-800 rounded-xl px-3 py-2.5 text-xs font-mono font-bold text-[#D4EE36]">
                  {puntoVenta}-{proximoNumeroComprobante}
                </div>
              </div>
            </div>

            {/* DESTINATARIO DESDE MÓDULO CLIENTES */}
            <div className="bg-[#121212] border border-gray-800 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#D4EE36]" /> Cliente Destinatario (desde
                  módulo Clientes)
                </span>

                <Link
                  href="/clientes"
                  onClick={onClose}
                  className="text-[11px] font-bold text-[#D4EE36] hover:underline inline-flex items-center gap-1"
                >
                  <UserPlus className="w-3 h-3" /> Cargar cliente nuevo en Clientes
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7">
                  <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                    Seleccionar Cliente *
                  </label>
                  <select
                    required
                    value={clienteId}
                    onChange={(e) => seleccionarClienteExistente(e.target.value)}
                    className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl px-3 py-2.5 text-xs font-bold text-white"
                  >
                    <option value="">Elegir cliente cargado...</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} {c.cuit ? `· CUIT ${c.cuit}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                    CUIT del Cliente
                  </label>
                  <input
                    type="text"
                    value={cuitReceptor}
                    onChange={(e) => setCuitReceptor(e.target.value)}
                    placeholder="Completar en ficha del cliente"
                    className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                    Condición frente al IVA
                  </label>
                  <select
                    value={condicionIvaReceptor}
                    onChange={(e) => setCondicionIvaReceptor(e.target.value)}
                    className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="IVA Responsable Inscripto">IVA Responsable Inscripto</option>
                    <option value="Responsable Monotributo">Responsable Monotributo</option>
                    <option value="IVA Sujeto Exento">IVA Sujeto Exento</option>
                    <option value="Consumidor Final">Consumidor Final</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                    Domicilio Fiscal
                  </label>
                  <input
                    type="text"
                    value={domicilioReceptor}
                    onChange={(e) => setDomicilioReceptor(e.target.value)}
                    placeholder="Dirección del cliente"
                    className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
            </div>

            {/* FECHAS Y VENCIMIENTO */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Fecha de Emisión *
                </label>
                <input
                  type="date"
                  required
                  value={fechaEmision}
                  onChange={(e) => setFechaEmision(e.target.value)}
                  className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white [color-scheme:dark]"
                />
              </div>

              {tipoFactura === 'Factura de Crédito Electrónica MiPyME A' ? (
                <div>
                  <label className="block text-xs font-bold text-[#D4EE36] mb-1">
                    Plazo Vencimiento FCE *
                  </label>
                  <select
                    value={plazoFce}
                    onChange={(e) => setPlazoFce(e.target.value as 'misma' | '30' | '60')}
                    className="w-full bg-[#121212] border border-[#D4EE36]/60 rounded-xl px-3 py-2 text-xs font-extrabold text-white"
                  >
                    <option value="misma">Misma fecha</option>
                    <option value="30">30 días</option>
                    <option value="60">60 días</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">
                    Proyecto / Obra vinculada
                  </label>
                  <select
                    value={proyectoCodigo}
                    onChange={(e) => setProyectoCodigo(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="">General (Sin obra)</option>
                    {proyectos.map((p) => (
                      <option key={p.codigo} value={p.codigo}>
                        {p.codigo} · {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Fecha de Vencimiento
                </label>
                <input
                  type="date"
                  readOnly
                  value={fechaVencimientoCalculada}
                  className="w-full bg-[#121212] border border-gray-800 rounded-xl px-3 py-2 text-xs text-gray-300 [color-scheme:dark]"
                />
              </div>
            </div>

            {tipoFactura === 'Factura de Crédito Electrónica MiPyME A' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">
                    Proyecto / Obra vinculada
                  </label>
                  <select
                    value={proyectoCodigo}
                    onChange={(e) => setProyectoCodigo(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="">General (Sin obra)</option>
                    {proyectos.map((p) => (
                      <option key={p.codigo} value={p.codigo}>
                        {p.codigo} · {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">
                    CBU Emisor FCE (desde Configuración)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={emisor.cbuEstudio || 'Configurar CBU en Ajustes'}
                    className="w-full bg-[#121212] border border-gray-800 rounded-xl px-3 py-2 text-xs font-mono text-gray-300"
                  />
                </div>
              </div>
            )}

            {/* CONCEPTO */}
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">
                Concepto / Descripción de Servicios *
              </label>
              <input
                type="text"
                required
                value={concepto}
                onChange={(e) => setConcepto(e.target.value)}
                className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            {/* IMPORTES + IVA 21% + ESTADO */}
            <div className="bg-[#121212] border border-gray-800 rounded-2xl p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                    Moneda e Importe Neto *
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={moneda}
                      onChange={(e) => setMoneda(e.target.value as 'ARS' | 'USD')}
                      className="bg-[#1A1A1A] border border-gray-700 rounded-xl px-2.5 py-2 text-xs font-extrabold text-white"
                    >
                      <option value="ARS">ARS</option>
                      <option value="USD">USD</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={netoTexto}
                      onChange={(e) => setNetoTexto(e.target.value)}
                      placeholder="100.000,00"
                      className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl px-3 py-2 text-xs font-bold text-white"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[11px] font-semibold text-gray-300">Cotización BNA</label>
                    <button
                      type="button"
                      onClick={() => consultarDolarBna(fechaEmision)}
                      className="text-[10px] font-bold text-[#D4EE36] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className={`w-2.5 h-2.5 ${consultandoBna ? 'animate-spin' : ''}`} />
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

                <div>
                  <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                    Estado en Finanzas *
                  </label>
                  <select
                    value={estadoCobro}
                    onChange={(e) => setEstadoCobro(e.target.value as 'Abonado' | 'Resta abonar')}
                    className={`w-full border rounded-xl px-3 py-2 text-xs font-extrabold ${
                      estadoCobro === 'Abonado'
                        ? 'bg-emerald-950/70 border-emerald-700/60 text-emerald-400'
                        : 'bg-rose-950/70 border-rose-700/60 text-rose-400'
                    }`}
                  >
                    <option value="Abonado" className="bg-[#181818] text-white">
                      Abonado
                    </option>
                    <option value="Resta abonar" className="bg-[#181818] text-white">
                      Resta abonar
                    </option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-gray-800 flex flex-wrap justify-between items-center gap-3 text-xs">
                <div className="text-gray-400">
                  Neto:{' '}
                  <strong className="text-white">
                    {moneda} ${netoNum.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                  </strong>{' '}
                  + IVA 21%:{' '}
                  <strong className="text-white">
                    {moneda} ${iva21Num.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                  </strong>
                </div>

                <div className="text-sm font-black text-[#D4EE36]">
                  TOTAL FACTURA: {moneda} $
                  {totalConIvaNum.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-gray-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-300 hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={emitiendo || netoNum <= 0 || !clienteId}
                className="bg-[#D4EE36] hover:bg-[#c3de28] disabled:opacity-45 text-black px-5 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <Receipt className="w-4 h-4" />
                {emitiendo ? 'Emitiendo en ARCA (Prueba)...' : 'Emitir Factura (Modo Prueba)'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}