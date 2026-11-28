import { supabase } from '@/lib/supabase';
import ProyectosClient from '@/components/ProyectosClient';

export const dynamic = 'force-dynamic';

export default async function PaginaProyectos() {
  const [{ data: proyectos }, { data: clientes }, { data: equipo }] = await Promise.all([
    supabase
      .from('proyectos')
      .select(
        'id, codigo, nombre, cliente_id, cliente_nombre, responsable, tipologia, etapa, etapa_actual, estado, moneda, presupuesto, certificaciones, redeterminacion_tipo, cac_mes_base, cac_valor_base, fecha_inicio, entrega_estimada, fecha_fin_plan, fecha_inicio_real, fecha_fin_real, ubicacion, drive_url, superficie, proxima_visita, notas, portada_url'
      )
      .order('created_at', { ascending: false }),
    supabase
      .from('clientes')
      .select('id, codigo, nombre, tipo, estado')
      .order('nombre', { ascending: true }),
    supabase.from('equipo').select('id, nombre, rol').order('nombre', { ascending: true }),
  ]);

  return (
    <ProyectosClient
      proyectosIniciales={proyectos || []}
      clientes={clientes || []}
      equipo={equipo || []}
    />
  );
}