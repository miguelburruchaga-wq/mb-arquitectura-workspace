import { supabase } from '@/lib/supabase';
import PresupuestosClient from '@/components/PresupuestosClient';

export const dynamic = 'force-dynamic';

export default async function PresupuestosPage() {
  const [{ data: presupuestos }, { data: clientes }, { data: equipo }] = await Promise.all([
    supabase
      .from('presupuestos')
      .select(
        'id, codigo, titulo, cliente_id, cliente_nombre, tipologia, moneda, monto_estimado, asignado_nombre, asignado_foto, fecha_llegada, fecha_inicio, fecha_limite, prioridad, estado, archivo_nombre, notas, alarma_activa, alarma_fecha, alarma_hora, alarma_tono, alarma_volumen, created_at'
      )
      .order('created_at', { ascending: false }),
    supabase.from('clientes').select('id, nombre').order('nombre', { ascending: true }),
    supabase.from('equipo').select('id, nombre, rol, foto_url').order('nombre', { ascending: true }),
  ]);

  return (
    <PresupuestosClient
      presupuestosIniciales={presupuestos || []}
      clientes={clientes || []}
      equipo={equipo || []}
    />
  );
}