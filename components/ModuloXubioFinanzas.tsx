"use client";

import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import { supabase } from '@/lib/supabase';
import {
  Landmark,
  Wallet,
  ArrowLeftRight,
  FileSpreadsheet,
  Receipt,
  CreditCard,
  Users,
  Truck,
  CheckCircle2,
  Plus,
  X,
  Download,
  Calculator,
  Edit3,
} from 'lucide-react';

export const CUENTAS_TESORERIA_MB = [
  { id: 'caja_mb_ars', nombre: 'Caja MB ARS', moneda: 'ARS' as const, tipo: 'Caja' },
  { id: 'caja_mb_usd', nombre: 'Caja MB USD', moneda: 'USD' as const, tipo: 'Caja' },
  { id: 'galicia_ars', nombre: 'Banco Galicia ARS', moneda: 'ARS' as const, tipo: 'Banco' },
  { id: 'galicia_usd', nombre: 'Banco Galicia USD', moneda: 'USD' as const, tipo: 'Banco' },
  { id: 'nacion_ars', nombre: 'Banco Nación ARS', moneda: 'ARS' as const, tipo: 'Banco' },
  { id: 'nacion_usd', nombre: 'Banco Nación USD', moneda: 'USD' as const, tipo: 'Banco' },
];

interface ChequeCartera {
  id: string;
  direccion: 'Recibido' | 'Emitido';
  tipo: 'E-Cheq' | 'Cheque Físico';
  numero: string;
  banco: string;
  tercero: string;
  fechaCobro: string;
  moneda: 'ARS' | 'USD';
  importe: number;
  estado: 'En Cartera' | 'Depositado' | 'Endosado' | 'Cobrado / Debitado';
}

function parsearNum(val: string | number): number {
  if (typeof val === 'number') return val;
  const s = String(val || '').trim();
  if (!s) return 0;
  if (s.includes(',')) return parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0;
  const puntos = (s.match(/\./g) || []).length;
  if (puntos > 1) return parseFloat(s.replace(/\./g, '')) || 0;
  return parseFloat(s) || 0;
}

export default function ModuloXubioFinanzas({
  vistaActiva,
  movimientos = [],
  clientes = [],
  proveedores = [],
  vistaRestringida = false,
  onActualizado,
}: {
  vistaActiva: 'tesoreria' | 'ctacte' | 'impuestos';
  movimientos: any[];
  clientes: any[];
  proveedores: any[];
  vistaRestringida?: boolean;
  onActualizado: (msg: string) => void;
}) {
  const [montado, setMontado] = useState(false);

  // Saldos iniciales editables por cuenta
  const [saldosIniciales, setSaldosIniciales] = useState<Record<string, number>>({
    caja_mb_ars: 0,
    caja_mb_usd: 0,
    galicia_ars: 0,
    galicia_usd: 0,
    nacion_ars: 0,
    nacion_usd: 0,
  });
  const [editandoSaldosIniciales, setEditandoSaldosIniciales] = useState(false);

  // Cartera de Cheques y E-Cheqs
  const [cheques, setCheques] = useState<ChequeCartera[]>([]);
  const [modalCheque, setModalCheque] = useState(false);
  const [chDireccion, setChDireccion] = useState<'Recibido' | 'Emitido'>('Recibido');
  const [chTipo, setChTipo] = useState<'E-Cheq' | 'Cheque Físico'>('E-Cheq');
  const [chNumero, setChNumero] = useState('');
  const [chBanco, setChBanco] = useState('Banco Galicia');
  const [chTercero, setChTercero] = useState('');
  const [chFechaCobro, setChFechaCobro] = useState(() => new Date().toISOString().split('T')[0]);
  const [chMoneda, setChMoneda] = useState<'ARS' | 'USD'>('ARS');
  const [chImporte, setChImporte] = useState('');

  // Modal Transferencia / Cambio de Divisas
  const [modalTransferencia, setModalTransferencia] = useState(false);
  const [cuentaOrigen, setCuentaOrigen] = useState('galicia_ars');
  const [cuentaDestino, setCuentaDestino] = useState('caja_mb_ars');
  const [montoOrigen, setMontoOrigen] = useState('');
  const [montoDestino, setMontoDestino] = useState('');
  const [fechaTransf, setFechaTransf] = useState(() => new Date().toISOString().split('T')[0]);
  const [notaTransf, setNotaTransf] = useState('');
  const [guardandoTransf, setGuardandoTransf] = useState(false);

  // Modal Recibo de Cobro (Clientes)
  const [modalRecibo, setModalRecibo] = useState(false);
  const [reciboCliente, setReciboCliente] = useState('');
  const [reciboCuenta, setReciboCuenta] = useState('galicia_ars');
  const [reciboFecha, setReciboFecha] = useState(() => new Date().toISOString().split('T')[0]);
  const [reciboImporte, setReciboImporte] = useState('');
  const [reciboRetIibb, setReciboRetIibb] = useState('');
  const [reciboRetGan, setReciboRetGan] = useState('');
  const [reciboRetIva, setReciboRetIva] = useState('');
  const [facturasSeleccionadasCobro, setFacturasSeleccionadasCobro] = useState<string[]>([]);
  const [guardandoRecibo, setGuardandoRecibo] = useState(false);

  // Modal Orden de Pago (Proveedores)
  const [modalOrdenPago, setModalOrdenPago] = useState(false);
  const [opProveedor, setOpProveedor] = useState('');
  const [opCuenta, setOpCuenta] = useState('galicia_ars');
  const [opFecha, setOpFecha] = useState(() => new Date().toISOString().split('T')[0]);
  const [opImporte, setOpImporte] = useState('');
  const [opRetIibb, setOpRetIibb] = useState('');
  const [opRetGan, setOpRetGan] = useState('');
  const [facturasSeleccionadasPago, setFacturasSeleccionadasPago] = useState<string[]>([]);
  const [guardandoOp, setGuardandoOp] = useState(false);

  // Filtro de período para Libros IVA
  const [mesIva, setMesIva] = useState(() => new Date().toISOString().slice(0, 7));

  useEffect(() => {
    setMontado(true);
    try {
      const sRaw = localStorage.getItem('mb_saldos_iniciales_tesoreria');
      if (sRaw) setSaldosIniciales((prev) => ({ ...prev, ...JSON.parse(sRaw) }));
      const cRaw = localStorage.getItem('mb_cartera_cheques');
      if (cRaw) setCheques(JSON.parse(cRaw));
    } catch {
      // Silencioso
    }
  }, []);

  const guardarSaldosIniciales = (nuevos: Record<string, number>) => {
    setSaldosIniciales(nuevos);
    try {
      localStorage.setItem('mb_saldos_iniciales_tesoreria', JSON.stringify(nuevos));
    } catch {
      // Silencioso
    }
  };

  const guardarCheques = (lista: ChequeCartera[]) => {
    setCheques(lista);
    try {
      localStorage.setItem('mb_cartera_cheques', JSON.stringify(lista));
    } catch {
      // Silencioso
    }
  };

  // Cálculo de saldos por cada una de las 6 cuentas
  const cuentasConSaldo = useMemo(() => {
    return CUENTAS_TESORERIA_MB.map((cta) => {
      const inicial = Number(saldosIniciales[cta.id] || 0);
      let entradas = 0;
      let salidas = 0;

      for (const m of movimientos) {
        const est = String(m.estado || '').toLowerCase();
        const abonado =
          est === 'abonado' || est === 'cobrado' || est === 'pagado' || est === 'finalizado';
        if (!abonado) continue;

        const mon = String(m.moneda || 'ARS').toUpperCase();
        if (mon !== cta.moneda) continue;

        const fp = String(m.forma_pago || '').toLowerCase();
        const notas = String(m.notas || '').toLowerCase();
        const coincideCuenta =
          fp.includes(cta.nombre.toLowerCase()) ||
          notas.includes(cta.nombre.toLowerCase()) ||
          (cta.id === 'caja_mb_ars' &&
            cta.moneda === 'ARS' &&
            (fp.includes('efectivo') || fp.includes('caja mb'))) ||
          (cta.id === 'caja_mb_usd' &&
            cta.moneda === 'USD' &&
            (fp.includes('efectivo') || fp.includes('caja mb'))) ||
          (cta.id === 'galicia_ars' &&
            cta.moneda === 'ARS' &&
            (fp.includes('galicia') ||
              (!fp.includes('nación') &&
                !fp.includes('nacion') &&
                !fp.includes('efectivo') &&
                !fp.includes('caja')))) ||
          (cta.id === 'galicia_usd' &&
            cta.moneda === 'USD' &&
            (fp.includes('galicia') ||
              (!fp.includes('nación') &&
                !fp.includes('nacion') &&
                !fp.includes('efectivo') &&
                !fp.includes('caja')))) ||
          (cta.id === 'nacion_ars' &&
            cta.moneda === 'ARS' &&
            (fp.includes('nación') || fp.includes('nacion'))) ||
          (cta.id === 'nacion_usd' &&
            cta.moneda === 'USD' &&
            (fp.includes('nación') || fp.includes('nacion')));

        if (!coincideCuenta) continue;

        const imp = Number(m.importe ?? m.monto ?? 0);
        const esEg = String(m.tipo || '').toLowerCase() === 'egreso';
        if (esEg) salidas += imp;
        else entradas += imp;
      }

      return {
        ...cta,
        inicial,
        entradas,
        salidas,
        saldoActual: inicial + entradas - salidas,
      };
    });
  }, [movimientos, saldosIniciales]);

  // Cuentas Corrientes Clientes y Proveedores
  const ctaCteClientes = useMemo(() => {
    const mapa = new Map<
      string,
      { cliente: string; facturado: number; cobrado: number; pendientes: any[] }
    >();

    for (const m of movimientos) {
      if (String(m.tipo || '').toLowerCase() === 'egreso') continue;
      const nombreCli = String(m.concepto || '').split('·')[0].trim() || 'Cliente General';
      const imp = Number(m.importe ?? m.monto ?? 0);
      const est = String(m.estado || '').toLowerCase();
      const abonado = est === 'abonado' || est === 'cobrado' || est === 'finalizado';

      const actual = mapa.get(nombreCli) || {
        cliente: nombreCli,
        facturado: 0,
        cobrado: 0,
        pendientes: [],
      };
      actual.facturado += imp;
      if (abonado) actual.cobrado += imp;
      else actual.pendientes.push(m);
      mapa.set(nombreCli, actual);
    }

    return Array.from(mapa.values()).sort(
      (a, b) => b.facturado - b.cobrado - (a.facturado - a.cobrado)
    );
  }, [movimientos]);

  const ctaCteProveedores = useMemo(() => {
    const mapa = new Map<
      string,
      { proveedor: string; comprado: number; pagado: number; pendientes: any[] }
    >();

    for (const m of movimientos) {
      if (String(m.tipo || '').toLowerCase() !== 'egreso') continue;
      const nombreProv =
        String(m.proveedor || '').trim() ||
        String(m.concepto || '').split('·')[0].trim() ||
        'Proveedor General';
      const imp = Number(m.importe ?? m.monto ?? 0);
      const est = String(m.estado || '').toLowerCase();
      const abonado = est === 'abonado' || est === 'pagado' || est === 'finalizado';

      const actual = mapa.get(nombreProv) || {
        proveedor: nombreProv,
        comprado: 0,
        pagado: 0,
        pendientes: [],
      };
      actual.comprado += imp;
      if (abonado) actual.pagado += imp;
      else actual.pendientes.push(m);
      mapa.set(nombreProv, actual);
    }

    return Array.from(mapa.values()).sort(
      (a, b) => b.comprado - b.pagado - (a.comprado - a.pagado)
    );
  }, [movimientos]);

  // Posición Mensual de IVA y Libros IVA Ventas / Compras
  const posicionIva = useMemo(() => {
    const delMes = movimientos.filter((m) => String(m.fecha || '').startsWith(mesIva));
    const ventas: any[] = [];
    const compras: any[] = [];

    let debitoFiscal = 0;
    let creditoFiscal = 0;
    let retencionesSufridas = 0;

    for (const m of delMes) {
      const imp = Number(m.importe ?? m.monto ?? 0);
      const tc = String(m.tipo_comprobante || '');
      const notas = String(m.notas || '');
      const esVenta = String(m.tipo || '').toLowerCase() !== 'egreso';

      // Extraer IVA 21% si es Factura A / FCE / B o calcular proporcional
      const llevaIva21 = /factura a|fce|mipyme|factura b/i.test(tc);
      const neto = llevaIva21 ? Math.round((imp / 1.21) * 100) / 100 : imp;
      const iva = llevaIva21 ? Math.round((imp - neto) * 100) / 100 : 0;

      const matchRet = notas.match(/Retenciones:\s*\$([0-9.,]+)/i);
      const retMonto = matchRet ? parsearNum(matchRet[1]) : 0;

      if (esVenta) {
        debitoFiscal += iva;
        retencionesSufridas += retMonto;
        ventas.push({ ...m, netoCalc: neto, ivaCalc: iva, retCalc: retMonto });
      } else {
        creditoFiscal += iva;
        compras.push({ ...m, netoCalc: neto, ivaCalc: iva, retCalc: retMonto });
      }
    }

    const saldoTecnico = Math.round((debitoFiscal - creditoFiscal - retencionesSufridas) * 100) / 100;

    return {
      ventas,
      compras,
      debitoFiscal: Math.round(debitoFiscal * 100) / 100,
      creditoFiscal: Math.round(creditoFiscal * 100) / 100,
      retencionesSufridas: Math.round(retencionesSufridas * 100) / 100,
      saldoTecnico,
    };
  }, [movimientos, mesIva]);

  const exportarLibroIvaExcel = (tipoLibro: 'Ventas' | 'Compras') => {
    const lista = tipoLibro === 'Ventas' ? posicionIva.ventas : posicionIva.compras;
    const filas = lista.map((m) => ({
      Fecha: m.fecha || '',
      'Tipo Comprobante': m.tipo_comprobante || 'Factura',
      'Nro. Comprobante': m.comprobante || '',
      'Razón Social / Concepto': m.concepto || '',
      Moneda: m.moneda || 'ARS',
      'Neto Gravado': m.netoCalc,
      'IVA 21%': m.ivaCalc,
      Retenciones: m.retCalc,
      'Importe Total': Number(m.importe ?? m.monto ?? 0),
    }));

    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `IVA ${tipoLibro}`);
    XLSX.writeFile(wb, `Libro_IVA_${tipoLibro}_${mesIva}.xlsx`);
    onActualizado(`✓ Libro IVA ${tipoLibro} (${mesIva}) descargado en Excel`);
  };

  const registrarTransferencia = async (e: React.FormEvent) => {
    e.preventDefault();
    const mOrig = parsearNum(montoOrigen);
    if (mOrig <= 0 || cuentaOrigen === cuentaDestino) return;
    setGuardandoTransf(true);

    try {
      const origObj = CUENTAS_TESORERIA_MB.find((c) => c.id === cuentaOrigen)!;
      const destObj = CUENTAS_TESORERIA_MB.find((c) => c.id === cuentaDestino)!;
      const mDest = origObj.moneda === destObj.moneda ? mOrig : parsearNum(montoDestino) || mOrig;

      const filas = [
        {
          fecha: fechaTransf,
          tipo: 'Egreso',
          categoria: 'Transferencia Interna / Cambio Divisas',
          concepto: `Transferencia hacia ${destObj.nombre}${notaTransf ? ` · ${notaTransf}` : ''}`,
          moneda: origObj.moneda,
          importe: mOrig,
          monto: mOrig,
          estado: 'Abonado',
          proyecto: 'General · Tesorería',
          forma_pago: origObj.nombre,
        },
        {
          fecha: fechaTransf,
          tipo: 'Ingreso',
          categoria: 'Transferencia Interna / Cambio Divisas',
          concepto: `Ingreso desde ${origObj.nombre}${notaTransf ? ` · ${notaTransf}` : ''}`,
          moneda: destObj.moneda,
          importe: mDest,
          monto: mDest,
          estado: 'Abonado',
          proyecto: 'General · Tesorería',
          forma_pago: destObj.nombre,
        },
      ];

      const { error } = await supabase.from('movimientos').insert(filas);
      if (error) {
        alert('Error al registrar transferencia: ' + error.message);
        return;
      }

      setModalTransferencia(false);
      setMontoOrigen('');
      setMontoDestino('');
      setNotaTransf('');
      onActualizado(`Transferencia de ${origObj.nombre} a ${destObj.nombre} registrada`);
    } finally {
      setGuardandoTransf(false);
    }
  };

  const registrarReciboCobro = async (e: React.FormEvent) => {
    e.preventDefault();
    const impCobro = parsearNum(reciboImporte);
    const totalRet =
      parsearNum(reciboRetIibb) + parsearNum(reciboRetGan) + parsearNum(reciboRetIva);
    if (impCobro + totalRet <= 0) return;
    setGuardandoRecibo(true);

    try {
      const ctaObj = CUENTAS_TESORERIA_MB.find((c) => c.id === reciboCuenta)!;

      // Marcar facturas seleccionadas como Abonado
      for (const fId of facturasSeleccionadasCobro) {
        if (!String(fId).startsWith('compra-')) {
          await supabase.from('movimientos').update({ estado: 'Abonado' }).eq('id', fId);
        }
      }

      // Si no había facturas seleccionadas, registrar el Recibo como Ingreso directo
      if (facturasSeleccionadasCobro.length === 0) {
        await supabase.from('movimientos').insert([
          {
            fecha: reciboFecha,
            tipo: 'Ingreso',
            categoria: 'Recibo de Cobro',
            tipo_comprobante: 'Recibo X',
            concepto: `Recibo de Cobro · ${reciboCliente || 'Cliente'}`,
            moneda: ctaObj.moneda,
            importe: impCobro + totalRet,
            monto: impCobro + totalRet,
            estado: 'Abonado',
            proyecto: 'General',
            forma_pago: ctaObj.nombre,
            notas: totalRet > 0 ? `Retenciones: $${totalRet.toLocaleString('es-AR')}` : null,
          },
        ]);
      }

      setModalRecibo(false);
      setFacturasSeleccionadasCobro([]);
      setReciboImporte('');
      setReciboRetIibb('');
      setReciboRetGan('');
      setReciboRetIva('');
      onActualizado('Recibo de cobro registrado e imputado en Tesorería');
    } finally {
      setGuardandoRecibo(false);
    }
  };

  const registrarOrdenPago = async (e: React.FormEvent) => {
    e.preventDefault();
    const impPago = parsearNum(opImporte);
    const totalRet = parsearNum(opRetIibb) + parsearNum(opRetGan);
    if (impPago + totalRet <= 0) return;
    setGuardandoOp(true);

    try {
      const ctaObj = CUENTAS_TESORERIA_MB.find((c) => c.id === opCuenta)!;

      for (const fId of facturasSeleccionadasPago) {
        if (String(fId).startsWith('compra-')) {
          const realId = String(fId).replace('compra-', '');
          await supabase.from('compras').update({ estado: 'Entregado' }).eq('id', realId);
        } else {
          await supabase.from('movimientos').update({ estado: 'Abonado' }).eq('id', fId);
        }
      }

      if (facturasSeleccionadasPago.length === 0) {
        await supabase.from('movimientos').insert([
          {
            fecha: opFecha,
            tipo: 'Egreso',
            categoria: 'Orden de Pago a Proveedor',
            tipo_comprobante: 'Orden de Pago',
            proveedor: opProveedor || null,
            concepto: `Orden de Pago · ${opProveedor || 'Proveedor'}`,
            moneda: ctaObj.moneda,
            importe: impPago + totalRet,
            monto: impPago + totalRet,
            estado: 'Abonado',
            proyecto: 'General',
            forma_pago: ctaObj.nombre,
            notas: totalRet > 0 ? `Retenciones: $${totalRet.toLocaleString('es-AR')}` : null,
          },
        ]);
      }

      setModalOrdenPago(false);
      setFacturasSeleccionadasPago([]);
      setOpImporte('');
      setOpRetIibb('');
      setOpRetGan('');
      onActualizado('Orden de pago registrada e imputada');
    } finally {
      setGuardandoOp(false);
    }
  };

  const agregarCheque = (e: React.FormEvent) => {
    e.preventDefault();
    const imp = parsearNum(chImporte);
    if (!chNumero.trim() || imp <= 0) return;

    const nuevo: ChequeCartera = {
      id: String(Date.now()),
      direccion: chDireccion,
      tipo: chTipo,
      numero: chNumero.trim(),
      banco: chBanco.trim(),
      tercero: chTercero.trim() || 'Sin especificar',
      fechaCobro: chFechaCobro,
      moneda: chMoneda,
      importe: imp,
      estado: 'En Cartera',
    };

    guardarCheques([nuevo, ...cheques]);
    setModalCheque(false);
    setChNumero('');
    setChTercero('');
    setChImporte('');
    onActualizado(`${chTipo} N° ${nuevo.numero} agregado a cartera`);
  };

  return (
    <div className="space-y-6">
      {/* ================================================================= */}
      {/* VISTA 1: TESORERÍA (6 CUENTAS + TRANSFERENCIAS + CARTERA CHEQUES) */}
      {/* ================================================================= */}
      {vistaActiva === 'tesoreria' && (
        <div className="space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-white">
                Cajas y Cuentas Bancarias del Estudio
              </h2>
              <p className="text-xs text-gray-400">
                Saldos consolidados en tiempo real de tus 6 cuentas en ARS y USD
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEditandoSaldosIniciales((prev) => !prev)}
                className="px-3.5 py-2 rounded-xl bg-[#181818] hover:bg-white/10 border border-white/15 text-xs font-bold text-gray-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#D4EE36]" />
                {editandoSaldosIniciales ? 'Listo saldos iniciales' : 'Saldos iniciales'}
              </button>

              <button
                type="button"
                onClick={() => setModalTransferencia(true)}
                className="px-4 py-2 rounded-xl bg-[#D4EE36] hover:bg-[#c3de28] text-black text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" /> Transferencia / Cambio Divisas
              </button>
            </div>
          </div>

          {/* 6 TARJETAS DE CUENTAS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {cuentasConSaldo.map((cta) => (
              <div
                key={cta.id}
                className="bg-[#242424] border border-white/10 rounded-2xl p-5 space-y-3 shadow-xl"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-xs font-extrabold text-white">
                    {cta.tipo === 'Caja' ? (
                      <Wallet className="w-4 h-4 text-[#D4EE36]" />
                    ) : (
                      <Landmark className="w-4 h-4 text-sky-400" />
                    )}
                    {cta.nombre}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black ${
                      cta.moneda === 'USD'
                        ? 'bg-emerald-950/80 border border-emerald-700/50 text-emerald-400'
                        : 'bg-sky-950/80 border border-sky-700/50 text-sky-300'
                    }`}
                  >
                    {cta.moneda}
                  </span>
                </div>

                <div className="text-2xl font-black text-white">
                  {vistaRestringida
                    ? '••••••'
                    : `${cta.moneda} $${cta.saldoActual.toLocaleString('es-AR', {
                        minimumFractionDigits: 2,
                      })}`}
                </div>

                {editandoSaldosIniciales ? (
                  <div className="pt-2 border-t border-white/10 flex items-center gap-2">
                    <span className="text-[11px] text-gray-400">Saldo inicial:</span>
                    <input
                      type="number"
                      value={saldosIniciales[cta.id] || 0}
                      onChange={(e) =>
                        guardarSaldosIniciales({
                          ...saldosIniciales,
                          [cta.id]: Number(e.target.value || 0),
                        })
                      }
                      className="flex-1 bg-[#121212] border border-[#D4EE36]/50 rounded-lg px-2.5 py-1 text-xs font-bold text-white"
                    />
                  </div>
                ) : (
                  <div className="pt-2 border-t border-white/10 flex justify-between text-[11px] text-gray-400">
                    <span>
                      Ingresos:{' '}
                      <strong className="text-emerald-400">
                        +${cta.entradas.toLocaleString('es-AR')}
                      </strong>
                    </span>
                    <span>
                      Egresos:{' '}
                      <strong className="text-rose-400">
                        -${cta.salidas.toLocaleString('es-AR')}
                      </strong>
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* CARTERA DE CHEQUES Y E-CHEQS */}
          <div className="bg-[#242424] border border-white/10 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#D4EE36]" />
                  Cartera de Cheques y E-Cheqs ({cheques.length})
                </h3>
                <p className="text-xs text-gray-400">
                  Control de valores recibidos de clientes y cheques propios emitidos con fecha de
                  cobro
                </p>
              </div>

              <button
                type="button"
                onClick={() => setModalCheque(true)}
                className="px-4 py-2 rounded-xl bg-[#181818] hover:bg-white/10 border border-[#D4EE36]/50 text-[#D4EE36] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Registrar Cheque / E-Cheq
              </button>
            </div>

            {cheques.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-400">
                No hay cheques ni E-Cheqs cargados en cartera.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-bold uppercase text-gray-400">
                      <th className="py-2.5 px-3">Tipo / N°</th>
                      <th className="py-2.5 px-3">Banco</th>
                      <th className="py-2.5 px-3">Cliente / Proveedor</th>
                      <th className="py-2.5 px-3">Fecha Cobro</th>
                      <th className="py-2.5 px-3 text-right">Importe</th>
                      <th className="py-2.5 px-3 text-right">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {cheques.map((ch) => (
                      <tr key={ch.id} className="hover:bg-white/5">
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold mr-2 ${
                              ch.direccion === 'Recibido'
                                ? 'bg-emerald-950 text-emerald-400'
                                : 'bg-rose-950 text-rose-400'
                            }`}
                          >
                            {ch.direccion}
                          </span>
                          <strong className="text-white">
                            {ch.tipo} #{ch.numero}
                          </strong>
                        </td>
                        <td className="py-3 px-3 text-gray-300">{ch.banco}</td>
                        <td className="py-3 px-3 text-gray-200">{ch.tercero}</td>
                        <td className="py-3 px-3 text-gray-300">{ch.fechaCobro}</td>
                        <td className="py-3 px-3 text-right font-extrabold text-white">
                          {ch.moneda} ${ch.importe.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <select
                            value={ch.estado}
                            onChange={(e) =>
                              guardarCheques(
                                cheques.map((item) =>
                                  item.id === ch.id
                                    ? { ...item, estado: e.target.value as any }
                                    : item
                                )
                              )
                            }
                            className="bg-[#181818] border border-white/15 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            <option value="En Cartera">En Cartera</option>
                            <option value="Depositado">Depositado</option>
                            <option value="Endosado">Endosado</option>
                            <option value="Cobrado / Debitado">Cobrado / Debitado</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VISTA 2: CUENTAS CORRIENTES + RECIBOS DE COBRO + ÓRDENES DE PAGO  */}
      {/* ================================================================= */}
      {vistaActiva === 'ctacte' && (
        <div className="space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-white">
                Cuentas Corrientes, Recibos y Órdenes de Pago
              </h2>
              <p className="text-xs text-gray-400">
                Imputación de cobranzas a clientes y pagos a proveedores con retenciones
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setReciboCliente(ctaCteClientes[0]?.cliente || '');
                  setFacturasSeleccionadasCobro([]);
                  setModalRecibo(true);
                }}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-4 h-4" /> Nuevo Recibo de Cobro
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpProveedor(ctaCteProveedores[0]?.proveedor || '');
                  setFacturasSeleccionadasPago([]);
                  setModalOrdenPago(true);
                }}
                className="px-4 py-2.5 rounded-xl bg-[#D4EE36] hover:bg-[#c3de28] text-black text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-4 h-4" /> Nueva Orden de Pago
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* CTA CTE CLIENTES */}
            <div className="bg-[#242424] border border-white/10 rounded-2xl p-5 shadow-xl space-y-4">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-400" />
                Cuenta Corriente Clientes ({ctaCteClientes.length})
              </h3>

              {ctaCteClientes.length === 0 ? (
                <p className="text-xs text-gray-400 py-6 text-center">
                  Sin facturas de clientes registradas aún.
                </p>
              ) : (
                <div className="divide-y divide-white/10">
                  {ctaCteClientes.map((c) => {
                    const saldo = Math.max(0, c.facturado - c.cobrado);
                    return (
                      <div
                        key={c.cliente}
                        className="py-3.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-extrabold text-white truncate">{c.cliente}</div>
                          <div className="text-gray-400 mt-0.5">
                            Facturado: ${c.facturado.toLocaleString('es-AR')} · Cobrado: $
                            {c.cobrado.toLocaleString('es-AR')}
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 flex-shrink-0">
                          <div className="text-right">
                            <div className="text-[10px] text-gray-400">Saldo</div>
                            <div
                              className={`font-extrabold ${
                                saldo > 0 ? 'text-[#D4EE36]' : 'text-emerald-400'
                              }`}
                            >
                              ${saldo.toLocaleString('es-AR')}
                            </div>
                          </div>
                          {saldo > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setReciboCliente(c.cliente);
                                setFacturasSeleccionadasCobro(c.pendientes.map((p) => String(p.id)));
                                setReciboImporte(String(saldo));
                                setModalRecibo(true);
                              }}
                              className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold cursor-pointer"
                            >
                              Cobrar
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* CTA CTE PROVEEDORES */}
            <div className="bg-[#242424] border border-white/10 rounded-2xl p-5 shadow-xl space-y-4">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Truck className="w-4 h-4 text-rose-400" />
                Cuenta Corriente Proveedores ({ctaCteProveedores.length})
              </h3>

              {ctaCteProveedores.length === 0 ? (
                <p className="text-xs text-gray-400 py-6 text-center">
                  Sin comprobantes de proveedores registrados aún.
                </p>
              ) : (
                <div className="divide-y divide-white/10">
                  {ctaCteProveedores.map((p) => {
                    const saldo = Math.max(0, p.comprado - p.pagado);
                    return (
                      <div
                        key={p.proveedor}
                        className="py-3.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-extrabold text-white truncate">{p.proveedor}</div>
                          <div className="text-gray-400 mt-0.5">
                            Total: ${p.comprado.toLocaleString('es-AR')} · Pagado: $
                            {p.pagado.toLocaleString('es-AR')}
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 flex-shrink-0">
                          <div className="text-right">
                            <div className="text-[10px] text-gray-400">A pagar</div>
                            <div
                              className={`font-extrabold ${
                                saldo > 0 ? 'text-rose-400' : 'text-emerald-400'
                              }`}
                            >
                              ${saldo.toLocaleString('es-AR')}
                            </div>
                          </div>
                          {saldo > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpProveedor(p.proveedor);
                                setFacturasSeleccionadasPago(p.pendientes.map((x) => String(x.id)));
                                setOpImporte(String(saldo));
                                setModalOrdenPago(true);
                              }}
                              className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 font-bold cursor-pointer"
                            >
                              Pagar
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VISTA 3: IMPUESTOS, POSICIÓN MENSUAL IVA Y LIBROS IVA EXCEL       */}
      {/* ================================================================= */}
      {vistaActiva === 'impuestos' && (
        <div className="space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
                <Calculator className="w-5 h-5 text-[#D4EE36]" />
                Posición Mensual de IVA y Subdiarios Contables
              </h2>
              <p className="text-xs text-gray-400">
                Liquidación estimada para el estudio contable y descarga en Excel (.xlsx)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="month"
                value={mesIva}
                onChange={(e) => setMesIva(e.target.value)}
                className="bg-[#181818] border border-white/15 rounded-xl px-3.5 py-2 text-xs font-bold text-white [color-scheme:dark]"
              />

              <button
                type="button"
                onClick={() => exportarLibroIvaExcel('Ventas')}
                className="px-3.5 py-2 rounded-xl bg-[#242424] hover:bg-white/10 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" /> Libro IVA Ventas (.xlsx)
              </button>

              <button
                type="button"
                onClick={() => exportarLibroIvaExcel('Compras')}
                className="px-3.5 py-2 rounded-xl bg-[#242424] hover:bg-white/10 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#D4EE36]" /> Libro IVA Compras (.xlsx)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#242424] border border-white/10 rounded-2xl p-5">
              <div className="text-xs text-gray-400">IVA Débito Fiscal (Ventas)</div>
              <div className="text-2xl font-black text-rose-400 mt-1.5">
                ${posicionIva.debitoFiscal.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
              </div>
            </div>

            <div className="bg-[#242424] border border-white/10 rounded-2xl p-5">
              <div className="text-xs text-gray-400">IVA Crédito Fiscal (Compras)</div>
              <div className="text-2xl font-black text-emerald-400 mt-1.5">
                ${posicionIva.creditoFiscal.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
              </div>
            </div>

            <div className="bg-[#242424] border border-white/10 rounded-2xl p-5">
              <div className="text-xs text-gray-400">Retenciones / Percepciones</div>
              <div className="text-2xl font-black text-sky-400 mt-1.5">
                $
                {posicionIva.retencionesSufridas.toLocaleString('es-AR', {
                  minimumFractionDigits: 2,
                })}
              </div>
            </div>

            <div className="bg-[#242424] border border-[#D4EE36]/40 rounded-2xl p-5">
              <div className="text-xs text-gray-300 font-bold">
                {posicionIva.saldoTecnico >= 0 ? 'Saldo IVA a Pagar' : 'Saldo IVA a Favor'}
              </div>
              <div
                className={`text-2xl font-black mt-1.5 ${
                  posicionIva.saldoTecnico >= 0 ? 'text-[#D4EE36]' : 'text-emerald-400'
                }`}
              >
                $
                {Math.abs(posicionIva.saldoTecnico).toLocaleString('es-AR', {
                  minimumFractionDigits: 2,
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODALES: TRANSFERENCIA, CHEQUES, RECIBO COBRO Y ORDEN DE PAGO     */}
      {/* ================================================================= */}
      {modalTransferencia &&
        montado &&
        createPortal(
          <div
            onClick={() => setModalTransferencia(false)}
            className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={registrarTransferencia}
              className="bg-[#1A1A1A] border border-gray-800 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-base font-extrabold text-white">
                  Transferencia / Cambio de Divisas
                </h3>
                <button
                  type="button"
                  onClick={() => setModalTransferencia(false)}
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Cuenta Origen *</label>
                  <select
                    value={cuentaOrigen}
                    onChange={(e) => setCuentaOrigen(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2.5 text-white font-bold"
                  >
                    {CUENTAS_TESORERIA_MB.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Cuenta Destino *</label>
                  <select
                    value={cuentaDestino}
                    onChange={(e) => setCuentaDestino(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2.5 text-white font-bold"
                  >
                    {CUENTAS_TESORERIA_MB.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-gray-300 font-semibold mb-1">
                      Importe Salida *
                    </label>
                    <input
                      type="text"
                      required
                      value={montoOrigen}
                      onChange={(e) => setMontoOrigen(e.target.value)}
                      placeholder="0,00"
                      className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-300 font-semibold mb-1">
                      Importe Entrada (si cambia moneda)
                    </label>
                    <input
                      type="text"
                      value={montoDestino}
                      onChange={(e) => setMontoDestino(e.target.value)}
                      placeholder="Igual si misma moneda"
                      className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Fecha</label>
                  <input
                    type="date"
                    value={fechaTransf}
                    onChange={(e) => setFechaTransf(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white [color-scheme:dark]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-800">
                <button
                  type="button"
                  onClick={() => setModalTransferencia(false)}
                  className="px-4 py-2 text-xs text-gray-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoTransf}
                  className="px-5 py-2.5 rounded-xl bg-[#D4EE36] text-black text-xs font-extrabold cursor-pointer"
                >
                  {guardandoTransf ? 'Guardando...' : 'Confirmar Pase'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* MODAL CHEQUE */}
      {modalCheque &&
        montado &&
        createPortal(
          <div
            onClick={() => setModalCheque(false)}
            className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={agregarCheque}
              className="bg-[#1A1A1A] border border-gray-800 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl text-xs"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-base font-extrabold text-white">Registrar Cheque / E-Cheq</h3>
                <button
                  type="button"
                  onClick={() => setModalCheque(false)}
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Movimiento</label>
                  <select
                    value={chDireccion}
                    onChange={(e) => setChDireccion(e.target.value as any)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="Recibido">Recibido (Cliente)</option>
                    <option value="Emitido">Emitido (Propio)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Formato</label>
                  <select
                    value={chTipo}
                    onChange={(e) => setChTipo(e.target.value as any)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="E-Cheq">E-Cheq</option>
                    <option value="Cheque Físico">Cheque Físico</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">N° Cheque *</label>
                  <input
                    type="text"
                    required
                    value={chNumero}
                    onChange={(e) => setChNumero(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Banco Emisor</label>
                  <input
                    type="text"
                    value={chBanco}
                    onChange={(e) => setChBanco(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-300 font-semibold mb-1">
                  Cliente / Proveedor
                </label>
                <input
                  type="text"
                  value={chTercero}
                  onChange={(e) => setChTercero(e.target.value)}
                  className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Moneda</label>
                  <select
                    value={chMoneda}
                    onChange={(e) => setChMoneda(e.target.value as any)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white font-bold"
                  >
                    <option value="ARS">ARS</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Importe *</label>
                  <input
                    type="text"
                    required
                    value={chImporte}
                    onChange={(e) => setChImporte(e.target.value)}
                    placeholder="0,00"
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Fecha Cobro</label>
                  <input
                    type="date"
                    value={chFechaCobro}
                    onChange={(e) => setChFechaCobro(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-2.5 py-2 text-white [color-scheme:dark]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-800">
                <button
                  type="button"
                  onClick={() => setModalCheque(false)}
                  className="px-4 py-2 text-gray-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#D4EE36] text-black font-extrabold cursor-pointer"
                >
                  Guardar Cheque
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* MODAL RECIBO DE COBRO */}
      {modalRecibo &&
        montado &&
        createPortal(
          <div
            onClick={() => setModalRecibo(false)}
            className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={registrarReciboCobro}
              className="bg-[#1A1A1A] border border-gray-800 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl text-xs"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-base font-extrabold text-white">
                  Nuevo Recibo de Cobro (Cliente)
                </h3>
                <button
                  type="button"
                  onClick={() => setModalRecibo(false)}
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Cliente *</label>
                  <input
                    type="text"
                    required
                    value={reciboCliente}
                    onChange={(e) => setReciboCliente(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">
                    Cuenta de Ingreso *
                  </label>
                  <select
                    value={reciboCuenta}
                    onChange={(e) => setReciboCuenta(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white font-bold"
                  >
                    {CUENTAS_TESORERIA_MB.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">
                    Importe Cobrado *
                  </label>
                  <input
                    type="text"
                    required
                    value={reciboImporte}
                    onChange={(e) => setReciboImporte(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Fecha Cobro</label>
                  <input
                    type="date"
                    value={reciboFecha}
                    onChange={(e) => setReciboFecha(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white [color-scheme:dark]"
                  />
                </div>
              </div>

              <div className="bg-[#121212] border border-gray-800 rounded-xl p-3 space-y-2">
                <div className="font-bold text-gray-300">
                  Retenciones Sufridas (Certificados entregados por el cliente)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1">Ret. IIBB</label>
                    <input
                      type="text"
                      value={reciboRetIibb}
                      onChange={(e) => setReciboRetIibb(e.target.value)}
                      placeholder="0,00"
                      className="w-full bg-[#1A1A1A] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1">Ret. Ganancias</label>
                    <input
                      type="text"
                      value={reciboRetGan}
                      onChange={(e) => setReciboRetGan(e.target.value)}
                      placeholder="0,00"
                      className="w-full bg-[#1A1A1A] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1">Ret. IVA</label>
                    <input
                      type="text"
                      value={reciboRetIva}
                      onChange={(e) => setReciboRetIva(e.target.value)}
                      placeholder="0,00"
                      className="w-full bg-[#1A1A1A] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-800">
                <button
                  type="button"
                  onClick={() => setModalRecibo(false)}
                  className="px-4 py-2 text-gray-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoRecibo}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 text-black font-extrabold cursor-pointer"
                >
                  {guardandoRecibo ? 'Registrando...' : 'Registrar Cobro'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* MODAL ORDEN DE PAGO */}
      {modalOrdenPago &&
        montado &&
        createPortal(
          <div
            onClick={() => setModalOrdenPago(false)}
            className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={registrarOrdenPago}
              className="bg-[#1A1A1A] border border-gray-800 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl text-xs"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-base font-extrabold text-white">
                  Nueva Orden de Pago (Proveedor)
                </h3>
                <button
                  type="button"
                  onClick={() => setModalOrdenPago(false)}
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Proveedor *</label>
                  <input
                    type="text"
                    required
                    value={opProveedor}
                    onChange={(e) => setOpProveedor(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">
                    Cuenta de Pago *
                  </label>
                  <select
                    value={opCuenta}
                    onChange={(e) => setOpCuenta(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white font-bold"
                  >
                    {CUENTAS_TESORERIA_MB.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Importe Pagado *</label>
                  <input
                    type="text"
                    required
                    value={opImporte}
                    onChange={(e) => setOpImporte(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Fecha Pago</label>
                  <input
                    type="date"
                    value={opFecha}
                    onChange={(e) => setOpFecha(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-700 rounded-xl px-3 py-2 text-white [color-scheme:dark]"
                  />
                </div>
              </div>

              <div className="bg-[#121212] border border-gray-800 rounded-xl p-3 space-y-2">
                <div className="font-bold text-gray-300">Retenciones Practicadas (Opcional)</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1">Ret. IIBB</label>
                    <input
                      type="text"
                      value={opRetIibb}
                      onChange={(e) => setOpRetIibb(e.target.value)}
                      placeholder="0,00"
                      className="w-full bg-[#1A1A1A] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1">Ret. Ganancias</label>
                    <input
                      type="text"
                      value={opRetGan}
                      onChange={(e) => setOpRetGan(e.target.value)}
                      placeholder="0,00"
                      className="w-full bg-[#1A1A1A] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-800">
                <button
                  type="button"
                  onClick={() => setModalOrdenPago(false)}
                  className="px-4 py-2 text-gray-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoOp}
                  className="px-5 py-2.5 rounded-xl bg-[#D4EE36] text-black font-extrabold cursor-pointer"
                >
                  {guardandoOp ? 'Guardando...' : 'Confirmar Pago'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
}