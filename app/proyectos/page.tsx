import { supabase } from '@/lib/supabase';
import ProyectosClient from '@/components/ProyectosClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function PaginaProyectos() {
  const columnas =
    'id, codigo, nombre, cliente_id, cliente_nombre, responsable, tipologia, etapa, etapa_actual, estado, moneda, presupuesto, certificaciones, redeterminacion_tipo, cac_mes_base, cac_valor_base, fecha_inicio, entrega_estimada, fecha_fin_plan, fecha_inicio_real, fecha_fin_real, ubicacion, drive_url, superficie, proxima_visita, notas, portada_url';

  let [resProyectos, resClientes, resEquipo] = await Promise.all([
    supabase
      .from('proyectos')
      .select(columnas)
      .order('created_at', { ascending: false }),
    supabase
      .from('clientes')
      .select('id, codigo, nombre, tipo, estado')
      .order('nombre', { ascending: true }),
    supabase
      .from('equipo')
      .select('id, nombre, rol')
      .order('nombre', { ascending: true }),
  ]);

  if (resProyectos.error || !resProyectos.data) {
    await new Promise((r) => setTimeout(r, 400));
    resProyectos = await supabase
      .from('proyectos')
      .select(columnas)
      .order('created_at', { ascending: false });
  }

  return (
    <ProyectosClient
      proyectosIniciales={resProyectos.data || []}
      clientes={resClientes.data || []}
      equipo={resEquipo.data || []}
    />
  );
}