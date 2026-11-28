import { Suspense } from 'react';
import { supabase } from '@/lib/supabase';
import DashboardClient from '@/components/DashboardClient';

export const dynamic = 'force-dynamic';

async function ContenidoDashboard() {
  const [
    { data: proyectos },
    { data: tareas },
    { data: movimientosRaw },
    { data: comprasRaw },
    { data: visitas },
    { data: clientes },
    { data: equipo },
  ] = await Promise.all([
    supabase
      .from('proyectos')
      .select(
        'id, codigo, nombre, cliente_id, cliente_nombre, responsable, tipologia, etapa, etapa_actual, estado, moneda, presupuesto, superficie, portada_url'
      )
      .order('created_at', { ascending: false }),
    supabase
      .from('tareas')
      .select('id, titulo, descripcion, estado, prioridad, rubro, responsable, proyecto_codigo, proyecto_nombre, fecha_vencimiento')
      .order('created_at', { ascending: false }),
    supabase
      .from('movimientos')
      .select('id, tipo, moneda, importe, monto, estado, fecha, proyecto_codigo, comprobante, concepto')
      .order('fecha', { ascending: false }),
    supabase
      .from('compras')
      .select('id, proyecto_codigo, proyecto_nombre, proveedor, concepto, nro_orden, tipo_comprobante, fecha, moneda, importe, valor_usd, importe_usd, estado')
      .order('fecha', { ascending: false }),
    supabase
      .from('visitas')
      .select('id, titulo, motivo, fecha, hora, horario, estado, proyecto_codigo')
      .order('fecha', { ascending: true }),
    supabase.from('clientes').select('id, nombre').order('nombre', { ascending: true }),
    supabase.from('equipo').select('id, nombre, rol').order('id', { ascending: true }),
  ]);

  const movsDb = movimientosRaw || [];
  const comprasDb = comprasRaw || [];

  const nrosEnMovimientos = new Set(
    movsDb
      .map((m: any) => String(m.comprobante || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const conceptosEnMovimientos = new Set(
    movsDb
      .map((m: any) => String(m.concepto || '').trim().toLowerCase())
      .filter(Boolean)
  );

  const comprasComoMovimientos = comprasDb
    .filter((c: any) => {
      const nro = String(c.nro_orden || '').trim().toLowerCase();
      const conc = `${c.proveedor || 'Proveedor'} · ${c.concepto || ''}`
        .trim()
        .toLowerCase();
      if (nro && nrosEnMovimientos.has(nro)) return false;
      if (conceptosEnMovimientos.has(conc)) return false;
      return true;
    })
    .map((c: any) => {
      const esNc = c.tipo_comprobante === 'Nota de Crédito';
      const imp = Number(c.importe || 0);
      const mon = String(c.moneda || 'ARS').toUpperCase();
      return {
        id: `compra-${c.id}`,
        tipo: esNc ? 'Ingreso' : 'Egreso',
        moneda: mon,
        importe: imp,
        monto: imp,
        estado: c.estado === 'Pendiente de pago' ? 'Resta abonar' : 'Abonado',
        fecha: c.fecha || new Date().toISOString().split('T')[0],
        proyecto_codigo: c.proyecto_codigo || null,
        comprobante: c.nro_orden || null,
        concepto: `${c.proveedor || 'Proveedor'} · ${c.concepto || ''}`,
      };
    });

  const movimientosUnificados = [...movsDb, ...comprasComoMovimientos];

  return (
    <DashboardClient
      proyectos={proyectos || []}
      tareas={tareas || []}
      movimientos={movimientosUnificados}
      visitas={visitas || []}
      clientes={clientes || []}
      equipo={equipo || []}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#121212] text-gray-400 p-8">
          Cargando panel de control...
        </div>
      }
    >
      <ContenidoDashboard />
    </Suspense>
  );
}