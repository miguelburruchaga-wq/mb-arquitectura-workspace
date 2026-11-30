"use client";

import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { moverAPapelera } from '@/lib/papelera';
import {
  Plus,
  Search,
  SlidersHorizontal,
  Upload,
  Download,
  Lock,
  Trash2,
  X,
  CheckCircle2,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export default function ClientesClient({
  clientesIniciales = [],
  proyectos = [],
  movimientos = [],
}: {
  clientesIniciales: any[];
  proyectos?: any[];
  movimientos?: any[];
}) {
  const router = useRouter();
  const [montado, setMontado] = useState(false);
  const [clientes, setClientes] = useState<any[]>(clientesIniciales);

  const [busqueda, setBusqueda] = useState('');
  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [filtroTipo, setFiltroTipo] = useState('Todos');
  const [vistaRestringida, setVistaRestringida] = useState(false);

  const [pagina, setPagina] = useState(1);
  const [filasPorPagina, setFilasPorPagina] = useState(10);

  // Modal Nuevo / Editar Cliente
  const [modalAbierto, setModalAbierto] = useState(false);
  const [clienteEditando, setClienteEditando] = useState<any | null>(null);
  const [guardando, setGuardando] = useState(false);

  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState('Comitente Particular');
  const [cuitDni, setCuitDni] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [direccion, setDireccion] = useState('');
  const [estado, setEstado] = useState('Prospecto');
  const [notas, setNotas] = useState('');

  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setMontado(true);
  }, []);

  useEffect(() => {
    setClientes(clientesIniciales);
  }, [clientesIniciales]);

  const mostrarToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const generarSiguienteCodigo = () => {
    const nums = clientes
      .map((c) => {
        const m = String(c.codigo || '').match(/(\d+)$/);
        return m ? parseInt(m[1], 10) : 0;
      })
      .filter((n) => !Number.isNaN(n));
    const sig = (nums.length > 0 ? Math.max(...nums) : 0) + 1;
    return `CLI-${String(sig).padStart(3, '0')}`;
  };

  const abrirModalNuevo = () => {
    setClienteEditando(null);
    setCodigo(generarSiguienteCodigo());
    setNombre('');
    setTipo('Comitente Particular');
    setCuitDni('');
    setTelefono('');
    setEmail('');
    setDireccion('');
    setEstado('Prospecto');
    setNotas('');
    setModalAbierto(true);
  };

  const abrirModalEditar = (c: any) => {
    setClienteEditando(c);
    setCodigo(c.codigo || '');
    setNombre(c.nombre || '');
    setTipo(c.tipo || 'Comitente Particular');
    setCuitDni(c.cuit || c.dni || '');
    setTelefono(c.telefono || '');
    setEmail(c.email || '');
    setDireccion(c.direccion || '');
    setEstado(c.estado || 'Activo');
    setNotas(c.notas || '');
    setModalAbierto(true);
  };

  const guardarCliente = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    setGuardando(true);

    try {
      const payload: Record<string, any> = {
        codigo: codigo.trim() || generarSiguienteCodigo(),
        nombre: nombre.trim(),
        tipo: tipo.trim() || 'Comitente Particular',
        cuit: cuitDni.trim() || null,
        telefono: telefono.trim() || null,
        email: email.trim() || null,
        direccion: direccion.trim() || null,
        estado,
        notas: notas.trim() || null,
      };

      if (clienteEditando) {
        const { error } = await supabase
          .from('clientes')
          .update(payload)
          .eq('id', clienteEditando.id);
        if (error) {
          alert('Error al actualizar cliente: ' + error.message);
          return;
        }
        setClientes((prev) =>
          prev.map((item) => (item.id === clienteEditando.id ? { ...item, ...payload } : item))
        );
        mostrarToast('Cliente actualizado');
      } else {
        const { data, error } = await supabase.from('clientes').insert([payload]).select();
        if (error) {
          alert('Error al crear cliente: ' + error.message);
          return;
        }
        if (data && data[0]) {
          setClientes((prev) => [data[0], ...prev]);
        }
        mostrarToast('Cliente registrado correctamente');
      }

      setModalAbierto(false);
      router.refresh();
    } finally {
      setGuardando(false);
    }
  };

  const eliminarCliente = async (e: React.MouseEvent, c: any) => {
    e.stopPropagation();
    try {
      await moverAPapelera({
        tabla: 'clientes',
        modulo: 'Clientes',
        titulo: c.nombre || 'Cliente',
        subtitulo: c.codigo || '',
        registro: c,
      });
      setClientes((prev) => prev.filter((item) => item.id !== c.id));
      mostrarToast('Cliente enviado a papelera');
      router.refresh();
    } catch (err: any) {
      alert('Error al enviar a papelera: ' + err.message);
    }
  };

  const datosEnriquecidos = useMemo(() => {
    return clientes.map((c) => {
      const proysCliente = proyectos.filter(
        (p) =>
          String(p.cliente_id || '') === String(c.id) ||
          (c.nombre &&
            String(p.cliente_nombre || '').toLowerCase() === String(c.nombre).toLowerCase())
      );

      const codigosProy = new Set(proysCliente.map((p) => p.codigo));
      const movsPendientes = movimientos.filter((m) => {
        const esIngreso = String(m.tipo || '').toLowerCase() === 'ingreso';
        const est = String(m.estado || '').toLowerCase();
        const pendiente = est !== 'abonado' && est !== 'cobrado' && est !== 'pagado';
        const coincideCliente =
          String(m.cliente_id || '') === String(c.id) ||
          (m.proyecto_codigo && codigosProy.has(m.proyecto_codigo));
        return esIngreso && pendiente && coincideCliente;
      });

      const presupuestoPendiente = proysCliente.some((p) => Number(p.presupuesto || 0) > 0);

      return {
        ...c,
        cantidadProyectos: proysCliente.length,
        tieneSaldoPendiente: movsPendientes.length > 0 || presupuestoPendiente,
      };
    });
  }, [clientes, proyectos, movimientos]);

  const kpis = useMemo(() => {
    let activos = 0;
    let enConsulta = 0;
    let conProyecto = 0;
    let conSaldoPendiente = 0;

    for (const c of datosEnriquecidos) {
      const est = String(c.estado || '').toLowerCase();
      if (est === 'activo') activos++;
      if (est.includes('prospecto') || est.includes('consulta') || est.includes('presupuesto')) {
        enConsulta++;
      }
      if (c.cantidadProyectos > 0) conProyecto++;
      if (c.tieneSaldoPendiente) conSaldoPendiente++;
    }

    return { activos, enConsulta, conProyecto, conSaldoPendiente };
  }, [datosEnriquecidos]);

  const clientesFiltrados = useMemo(() => {
    return datosEnriquecidos.filter((c) => {
      const q = busqueda.trim().toLowerCase();
      if (q) {
        const txt = `${c.codigo || ''} ${c.nombre || ''} ${c.cuit || ''} ${c.email || ''} ${
          c.telefono || ''
        } ${c.tipo || ''}`.toLowerCase();
        if (!txt.includes(q)) return false;
      }
      if (filtroEstado !== 'Todos' && c.estado !== filtroEstado) return false;
      if (filtroTipo !== 'Todos' && c.tipo !== filtroTipo) return false;
      return true;
    });
  }, [datosEnriquecidos, busqueda, filtroEstado, filtroTipo]);

  const totalPaginas = Math.max(1, Math.ceil(clientesFiltrados.length / filasPorPagina));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const inicioIdx = (paginaSegura - 1) * filasPorPagina;
  const clientesPaginados = clientesFiltrados.slice(inicioIdx, inicioIdx + filasPorPagina);

  const exportarCsv = () => {
    const headers = ['Codigo', 'Nombre', 'Tipo', 'CUIT', 'Telefono', 'Email', 'Estado', 'Proyectos'];
    const rows = clientesFiltrados.map((c) => [
      c.codigo || '',
      `"${String(c.nombre || '').replace(/"/g, '""')}"`,
      `"${String(c.tipo || '').replace(/"/g, '""')}"`,
      c.cuit || '',
      c.telefono || '',
      c.email || '',
      c.estado || '',
      c.cantidadProyectos,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clientes_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtrosActivosCount = (filtroEstado !== 'Todos' ? 1 : 0) + (filtroTipo !== 'Todos' ? 1 : 0);

  return (
    <div className="min-h-screen text-white p-4 sm:p-8 font-sans space-y-5">
      {/* 1. CABECERA + 4 TARJETAS KPI */}
      <div className="space-y-4">
        <div className="flex flex-wrap justify-between items-start gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white">Clientes</h1>
            <p className="text-xs text-gray-400 mt-1">
              Gestión de clientes, datos de contacto y acceso a su ficha completa
            </p>
          </div>

          <button
            type="button"
            onClick={abrirModalNuevo}
            className="hidden md:inline-flex bg-[#D4EE36] hover:bg-[#c3de28] text-black px-5 py-2.5 rounded-xl font-extrabold text-xs items-center gap-2 cursor-pointer shadow-lg transition-colors"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Nuevo cliente
          </button>
        </div>

        {/* 4 TARJETAS KPI */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-[#181818] border border-white/10 rounded-2xl p-4">
            <div className="text-xs text-gray-400 font-medium">Activos</div>
            <div className="text-2xl font-extrabold text-emerald-400 mt-1">{kpis.activos}</div>
          </div>

          <div className="bg-[#181818] border border-white/10 rounded-2xl p-4">
            <div className="text-xs text-gray-400 font-medium">En consulta / Presupuesto</div>
            <div className="text-2xl font-extrabold text-[#D4EE36] mt-1">{kpis.enConsulta}</div>
          </div>

          <div className="bg-[#181818] border border-white/10 rounded-2xl p-4">
            <div className="text-xs text-gray-400 font-medium">Con proyecto asignado</div>
            <div className="text-2xl font-extrabold text-[#EAB308] mt-1">{kpis.conProyecto}</div>
          </div>

          <div className="bg-[#181818] border border-white/10 rounded-2xl p-4">
            <div className="text-xs text-gray-400 font-medium">Con saldo pendiente</div>
            <div className="text-2xl font-extrabold text-rose-500 mt-1">
              {kpis.conSaldoPendiente}
            </div>
          </div>
        </div>
      </div>

      {/* 2. DIRECTORIO DE CLIENTES */}
      <div className="bg-[#181818] border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
        {/* BARRA BÚSQUEDA + FILTROS + ACCIONES */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1 md:max-w-md">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => {
                  setBusqueda(e.target.value);
                  setPagina(1);
                }}
                placeholder="Buscar cliente por código (CLI-001)..."
                className="w-full bg-[#121212] border border-white/10 rounded-xl pl-10 pr-3 py-2 text-xs text-white placeholder-gray-400 focus:outline-none focus:border-white/25"
              />
            </div>

            <button
              type="button"
              onClick={() => setMostrarFiltros(!mostrarFiltros)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer flex-shrink-0 transition-colors ${
                mostrarFiltros || filtrosActivosCount > 0
                  ? 'bg-[#D4EE36]/15 border-[#D4EE36] text-[#D4EE36]'
                  : 'bg-[#121212] hover:bg-white/5 border-white/10 text-gray-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filtros{filtrosActivosCount > 0 ? ` (${filtrosActivosCount})` : ''}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-400 w-full md:w-auto md:mr-1">
              {clientesFiltrados.length}{' '}
              {clientesFiltrados.length === 1 ? 'cliente' : 'clientes'}
            </span>

            <button
              type="button"
              onClick={abrirModalNuevo}
              className="bg-[#121212] hover:bg-white/10 border border-white/10 text-gray-200 px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#D4EE36]" /> Importar
            </button>

            <button
              type="button"
              onClick={exportarCsv}
              className="bg-[#121212] hover:bg-white/10 border border-white/10 text-gray-200 px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" /> Exportar
            </button>

            <button
              type="button"
              onClick={() => setVistaRestringida(!vistaRestringida)}
              className={`border px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                vistaRestringida
                  ? 'bg-[#D4EE36]/15 border-[#D4EE36]/40 text-[#D4EE36]'
                  : 'bg-[#121212] hover:bg-white/10 border-white/10 text-gray-200'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              {vistaRestringida ? 'Mostrar datos' : 'Restringir vista'}
            </button>
          </div>
        </div>

        {/* PANEL DESPLEGABLE DE FILTROS (IMAGEN 2) */}
        {mostrarFiltros && (
          <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={filtroEstado}
              onChange={(e) => {
                setFiltroEstado(e.target.value);
                setPagina(1);
              }}
              className="w-full bg-[#121212] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white cursor-pointer"
            >
              <option value="Todos">Estado: Todos</option>
              <option value="Activo">Activo</option>
              <option value="Prospecto">Prospecto</option>
              <option value="Inactivo">Inactivo</option>
            </select>

            <select
              value={filtroTipo}
              onChange={(e) => {
                setFiltroTipo(e.target.value);
                setPagina(1);
              }}
              className="w-full bg-[#121212] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white cursor-pointer"
            >
              <option value="Todos">Tipo: Todos</option>
              <option value="Comitente Particular">Comitente Particular</option>
              <option value="Empresa Desarrolladora">Empresa Desarrolladora</option>
              <option value="Fideicomiso">Fideicomiso</option>
              <option value="Comercio / Corporativo">Comercio / Corporativo</option>
            </select>
          </div>
        )}

        {/* VISTA TARJETAS MÓVIL (< 768px — IMAGEN 1 Y 2) */}
        <div className="md:hidden divide-y divide-white/10 border-t border-white/10">
          {clientesPaginados.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-400">
              No se encontraron clientes con los filtros seleccionados.
            </div>
          ) : (
            clientesPaginados.map((c) => {
              const esActivo = String(c.estado || '').toLowerCase() === 'activo';
              return (
                <div
                  key={c.id}
                  onClick={() => abrirModalEditar(c)}
                  className="py-4 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-white">{c.nombre}</span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
                          esActivo
                            ? 'bg-emerald-950/70 border-emerald-700/50 text-emerald-400'
                            : 'bg-sky-950/70 border-sky-700/50 text-sky-300'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            esActivo ? 'bg-emerald-400' : 'bg-sky-400'
                          }`}
                        />
                        {c.estado || 'Prospecto'}
                      </span>
                    </div>
                    <div className="text-xs text-gray-400 mt-1 leading-snug">
                      {vistaRestringida ? '••••••••••' : c.telefono || 'Sin teléfono'} ·{' '}
                      {c.tipo || 'Comitente Particular'}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <Link
                      href={`/clientes/${c.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="px-3 py-2 rounded-xl bg-[#242424] border border-white/10 text-xs font-bold text-white"
                    >
                      Abrir ficha
                    </Link>

                    <button
                      type="button"
                      onClick={(e) => eliminarCliente(e, c)}
                      className="p-2 rounded-xl bg-[#242424] border border-white/10 text-gray-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* TABLA DESKTOP (>= 768px) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-[11px] font-bold text-gray-400">
                <th className="py-3 px-3">Cliente</th>
                <th className="py-3 px-3">Contacto</th>
                <th className="py-3 px-3">Proyectos</th>
                <th className="py-3 px-3">Estado</th>
                <th className="py-3 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-xs">
              {clientesPaginados.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-gray-400">
                    No se encontraron clientes con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                clientesPaginados.map((c) => {
                  const esActivo = String(c.estado || '').toLowerCase() === 'activo';
                  return (
                    <tr
                      key={c.id}
                      onClick={() => abrirModalEditar(c)}
                      className="hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      <td className="py-4 px-3">
                        <div className="font-extrabold text-white">{c.nombre}</div>
                        <div className="text-[11px] text-gray-400 mt-0.5">
                          {c.codigo || 'CLI'} · {c.tipo || 'Comitente Particular'}
                        </div>
                      </td>

                      <td className="py-4 px-3">
                        <div className="font-bold text-white">
                          {vistaRestringida ? '••••••••••' : c.telefono || 'Sin teléfono'}
                        </div>
                        <div className="text-[11px] text-gray-400 mt-0.5">
                          {vistaRestringida ? '••••••@••••' : c.email || 'Sin correo'}
                        </div>
                      </td>

                      <td className="py-4 px-3 font-extrabold text-white">
                        {c.cantidadProyectos}
                      </td>

                      <td className="py-4 px-3">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-bold ${
                            esActivo
                              ? 'bg-emerald-950/70 border-emerald-700/50 text-emerald-400'
                              : 'bg-sky-950/70 border-sky-700/50 text-sky-300'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              esActivo ? 'bg-emerald-400' : 'bg-sky-400'
                            }`}
                          />
                          {c.estado || 'Prospecto'}
                        </span>
                      </td>

                      <td className="py-4 px-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/clientes/${c.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="px-3 py-1.5 rounded-xl bg-[#121212] hover:bg-white/10 border border-white/10 text-xs font-bold text-white inline-flex items-center gap-1 transition-colors"
                          >
                            Abrir ficha <ArrowRight className="w-3 h-3" />
                          </Link>

                          <button
                            type="button"
                            onClick={(e) => eliminarCliente(e, c)}
                            title="Enviar a papelera"
                            className="p-2 rounded-xl bg-[#121212] hover:bg-rose-950/60 border border-white/10 text-gray-400 hover:text-rose-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PIE DE PAGINACIÓN */}
        <div className="flex flex-wrap justify-between items-center gap-3 pt-3 border-t border-white/10 text-xs text-gray-400">
          <div className="flex items-center gap-2">
            <span>
              Mostrando{' '}
              <strong className="text-white">
                {clientesFiltrados.length === 0 ? 0 : inicioIdx + 1}–
                {Math.min(inicioIdx + filasPorPagina, clientesFiltrados.length)}
              </strong>{' '}
              de <strong className="text-white">{clientesFiltrados.length}</strong>
            </span>
            <span>·</span>
            <span>Filas por página:</span>
            <select
              value={filasPorPagina}
              onChange={(e) => {
                setFilasPorPagina(Number(e.target.value));
                setPagina(1);
              }}
              className="bg-[#121212] border border-white/10 rounded-lg px-2 py-1 text-xs font-bold text-white cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={paginaSegura <= 1}
              onClick={() => setPagina((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-xl bg-[#121212] border border-white/10 text-xs font-semibold text-gray-300 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Anterior
            </button>
            <span className="px-3.5 py-1.5 rounded-xl bg-[#D4EE36] text-black text-xs font-extrabold">
              Página {paginaSegura}
            </span>
            <button
              type="button"
              disabled={paginaSegura >= totalPaginas}
              onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
              className="px-3 py-1.5 rounded-xl bg-[#121212] border border-white/10 text-xs font-semibold text-gray-300 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              Siguiente <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* BOTÓN FLOTANTE + NUEVO CLIENTE EN MÓVIL (ENCIMA DEL DOCK INFERIOR) */}
      <button
        type="button"
        onClick={abrirModalNuevo}
        className="md:hidden fixed bottom-24 right-4 z-40 bg-[#D4EE36] text-black px-4 py-3 rounded-2xl font-extrabold text-xs inline-flex items-center gap-1.5 shadow-2xl cursor-pointer"
      >
        <Plus className="w-4 h-4 stroke-[2.5]" /> Nuevo cliente
      </button>

      {/* MODAL NUEVO / EDITAR CLIENTE */}
      {modalAbierto &&
        montado &&
        createPortal(
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4 backdrop-blur-sm">
            <div className="bg-[#1A1A1A] border border-gray-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto">
              <div className="flex justify-between items-center">
                <h2 className="text-base font-extrabold text-white">
                  {clienteEditando ? 'Editar Cliente' : 'Nuevo Cliente'}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalAbierto(false)}
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={guardarCliente} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">Código</label>
                    <input
                      type="text"
                      value={codigo}
                      onChange={(e) => setCodigo(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white font-bold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Nombre o Razón Social *
                    </label>
                    <input
                      type="text"
                      required
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      placeholder="Ej. Juan Iacono / Desarrollos Sur SA"
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Tipo de Comitente
                    </label>
                    <select
                      value={tipo}
                      onChange={(e) => setTipo(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white"
                    >
                      <option value="Comitente Particular">Comitente Particular</option>
                      <option value="Empresa Desarrolladora">Empresa Desarrolladora</option>
                      <option value="Fideicomiso">Fideicomiso</option>
                      <option value="Comercio / Corporativo">Comercio / Corporativo</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">Estado</label>
                    <select
                      value={estado}
                      onChange={(e) => setEstado(e.target.value)}
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white"
                    >
                      <option value="Prospecto">Prospecto</option>
                      <option value="Activo">Activo</option>
                      <option value="Inactivo">Inactivo</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      CUIT / DNI
                    </label>
                    <input
                      type="text"
                      value={cuitDni}
                      onChange={(e) => setCuitDni(e.target.value)}
                      placeholder="20-XXXXXXXX-X"
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">
                      Teléfono
                    </label>
                    <input
                      type="text"
                      value={telefono}
                      onChange={(e) => setTelefono(e.target.value)}
                      placeholder="+54 9 11 ..."
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="correo@ejemplo.com"
                      className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">
                    Dirección / Localidad
                  </label>
                  <input
                    type="text"
                    value={direccion}
                    onChange={(e) => setDireccion(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">Notas</label>
                  <textarea
                    rows={2}
                    value={notas}
                    onChange={(e) => setNotas(e.target.value)}
                    className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white resize-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-gray-800">
                  <button
                    type="button"
                    onClick={() => setModalAbierto(false)}
                    className="px-4 py-2 rounded-lg text-xs text-gray-300 hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardando}
                    className="bg-[#D4EE36] hover:bg-[#c3de28] text-black px-5 py-2 rounded-lg text-xs font-extrabold cursor-pointer"
                  >
                    {guardando ? 'Guardando...' : 'Guardar Cliente'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {toast &&
        montado &&
        createPortal(
          <div className="fixed bottom-24 xl:bottom-8 left-1/2 -translate-x-1/2 bg-[#161616] border border-gray-700/80 shadow-2xl rounded-xl px-5 py-3.5 flex items-center gap-3 z-[9999]">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span className="text-sm font-semibold text-white">{toast}</span>
          </div>,
          document.body
        )}
    </div>
  );
}