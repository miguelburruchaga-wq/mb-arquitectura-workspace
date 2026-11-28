import { supabase } from '@/lib/supabase';
import ClientesClient from '@/components/ClientesClient';

export const dynamic = 'force-dynamic';

export default async function PaginaClientes() {
  const [{ data: clientes }, { data: proyectos }, { data: movimientos }] = await Promise.all([
    supabase.from('clientes').select('*').order('created_at', { ascending: false }),
    supabase
      .from('proyectos')
      .select('id, codigo, nombre, cliente_id, cliente_nombre, presupuesto, estado'),
    supabase
      .from('movimientos')
      .select('id, tipo, estado, cliente_id, proyecto_codigo, importe'),
  ]);

  return (
    <ClientesClient
      clientesIniciales={clientes || []}
      proyectos={proyectos || []}
      movimientos={movimientos || []}
    />
  );
}