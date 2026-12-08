import { supabase } from '@/lib/supabase';
import ComprasClient from '@/components/ComprasClient';

export const dynamic = 'force-dynamic';

export default async function PaginaCompras() {
  const [
    { data: compras },
    { data: proyectos },
    { data: proveedores },
    { data: acopios },
    { data: consultasStock },
    { data: empresas },
    { data: solicitudes },
    { data: cotizaciones },
  ] = await Promise.all([
    supabase
      .from('compras')
      .select(
        'id, proyecto_codigo, proyecto_nombre, proveedor, cuit, concepto, nro_orden, tipo_comprobante, fecha, moneda, importe, valor_usd, importe_usd, estado, notas, detalle_oc, created_at'
      )
      .order('fecha', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('proyectos')
      .select('id, codigo, nombre, estado, ubicacion')
      .order('created_at', { ascending: false }),
    supabase
      .from('proveedores')
      .select('*')
      .order('nombre', { ascending: true }),
    supabase
      .from('acopios_obras')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('consultas_stock')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('empresas')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('solicitudes_cotizacion')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('cotizaciones_proveedores')
      .select('*')
      .order('created_at', { ascending: false }),
  ]);

  return (
    <ComprasClient
      comprasIniciales={compras || []}
      proyectos={proyectos || []}
      proveedores={proveedores || []}
      acopiosIniciales={acopios || []}
      consultasIniciales={consultasStock || []}
      empresasIniciales={empresas || []}
      solicitudesIniciales={solicitudes || []}
      cotizacionesIniciales={cotizaciones || []}
    />
  );
}