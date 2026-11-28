"use client";

import { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { HelpCircle, Compass, Layers, Search, X, Check } from 'lucide-react';

interface PasoInstructivo {
  seccionEtiqueta: string;
  subtitulo: string;
  titulo: string;
  descripcion: string;
  nota: string;
  objetivo: 'sidebar' | 'topbar' | 'cabecera' | 'contenido' | 'inferior';
}

const GUIAS_POR_RUTA: Record<string, PasoInstructivo[]> = {
  '/': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: MENÚ LATERAL',
      subtitulo: 'Acceso directo a cada área de trabajo',
      titulo: 'Paso 1 de 3: Navegá por tu estudio',
      descripcion:
        'Desde este menú cambiás al instante entre Dashboard, Clientes, Presupuestos, Proyectos, Tareas, Visitas, Proveedores, Compras, Documentos, Finanzas y Equipo. También tenés a mano la Papelera y la Configuración.',
      nota: 'Si un módulo muestra un candado, podés protegerlo o desbloquearlo con un PIN de 4 dígitos.',
      objetivo: 'sidebar',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: RESUMEN, OBRAS Y NOTAS RÁPIDAS',
      subtitulo: 'Tu estudio de un vistazo',
      titulo: 'Paso 2 de 3: KPIs, Proyectos y Notas arriba',
      descripcion:
        'Personalizá la portada, revisá los 4 indicadores clave (donde Por cobrar ya integra automáticamente los honorarios pactados de cada proyecto), consultá Proyectos en Curso y tené siempre a la vista Notas rápidas y recordatorios.',
      nota: 'Tocá cualquiera de las 4 tarjetas superiores para saltar directo al módulo correspondiente.',
      objetivo: 'cabecera',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: GRÁFICOS, AGENDA Y TAREAS',
      subtitulo: 'Seguimiento financiero y operativo completo',
      titulo: 'Paso 3 de 3: Gráficos, Agenda y Tareas',
      descripcion:
        'Analizá la tendencia de los últimos 6 meses con el gráfico de líneas, compará cobrado, por cobrar y gastos en el gráfico de barras, revisá el gráfico de torta de proyectos y organizá tu semana entre visitas y tareas.',
      nota: 'Las Notas rápidas arriba de todo se guardan automáticamente y quedan visibles apenas abrís el Panel.',
      objetivo: 'inferior',
    },
  ],
  '/clientes': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: CABECERA DE CLIENTES',
      subtitulo: 'Centralizá toda tu cartera de clientes',
      titulo: 'Paso 1 de 3: Alta y filtros de comitentes',
      descripcion:
        'Registrá nuevos comitentes particulares, desarrolladoras o fideicomisos con "+ Nuevo cliente". Buscá por código (CLI-001), CUIT/DNI o correo, filtrá por estado, importá desde Excel o protegé la vista con PIN.',
      nota: 'Si ya tenés una planilla de clientes en Excel o CSV, usá Importar para cargarla en segundos.',
      objetivo: 'cabecera',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: DIRECTORIO DE CLIENTES',
      subtitulo: 'Historial de obras, cobros y documentos',
      titulo: 'Paso 2 de 3: Fichas completas por cliente',
      descripcion:
        'Hacé clic en cualquier cliente para abrir su ficha completa con pestañas: proyectos vinculados, cuenta corriente multimoneda, visitas realizadas y planos aprobados.',
      nota: 'Desde la ficha del cliente podés iniciar un nuevo proyecto o registrar un cobro ya vinculado.',
      objetivo: 'contenido',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: BARRA SUPERIOR',
      subtitulo: 'Encontrá cualquier registro desde cualquier pantalla',
      titulo: 'Paso 3 de 3: Búsqueda global y ayuda permanente',
      descripcion:
        'El buscador superior rastrea clientes, proyectos, tareas, visitas, proveedores y planos al instante. Cuando quieras repasar esta guía, tocá el botón "Instructivo" arriba a la derecha.',
      nota: 'Escribí el código CLI o el apellido del comitente en el buscador para abrirlo sin cambiar de pestaña.',
      objetivo: 'topbar',
    },
  ],
  '/presupuestos': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: CABECERA DE PRESUPUESTOS',
      subtitulo: 'Cotizaciones y honorarios profesionales',
      titulo: 'Paso 1 de 3: Armá presupuestos en ARS o USD',
      descripcion:
        'Creá nuevas propuestas comerciales con "+ Nuevo presupuesto", definí rubros, superficie, honorarios y condiciones de pago.',
      nota: 'Podés descargar o enviar el presupuesto en formato profesional directamente al cliente.',
      objetivo: 'cabecera',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: LISTADO DE PRESUPUESTOS',
      subtitulo: 'Seguimiento de propuestas enviadas y aprobadas',
      titulo: 'Paso 2 de 3: Control de estados y conversión a obra',
      descripcion:
        'Filtrá por estado (Borrador, Enviado, Aprobado, Rechazado) y abrí cualquier presupuesto para editar sus ítems o convertirlo en un proyecto activo.',
      nota: 'Al aprobarse un presupuesto podés vincular su monto directo al balance económico de la obra.',
      objetivo: 'contenido',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: NAVEGACIÓN ENTRE MÓDULOS',
      subtitulo: 'Integración con Clientes y Proyectos',
      titulo: 'Paso 3 de 3: Trazabilidad desde el primer contacto',
      descripcion:
        'Cada presupuesto queda asociado al cliente y al proyecto correspondiente para comparar lo cotizado contra lo ejecutado.',
      nota: 'Usá el buscador superior para localizar presupuestos por cliente o número.',
      objetivo: 'sidebar',
    },
  ],
  '/proyectos': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: CABECERA DE PROYECTOS',
      subtitulo: 'Lista, Tablero Kanban, Cronograma y Tarjetas',
      titulo: 'Paso 1 de 3: Creá obras y cambiá de vista',
      descripcion:
        'Iniciá un encargo desde "+ Nuevo proyecto" y elegí cómo visualizar tu cartera: Lista detallada, Tablero Kanban por las 7 etapas de avance, Cronograma de plazos o Tarjetas con portada.',
      nota: 'En el Tablero Kanban ves los m² totales y proyectos agrupados por cada una de las 7 etapas del estudio.',
      objetivo: 'cabecera',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: CARTERA DE PROYECTOS',
      subtitulo: 'Bitácora, compras, planos y honorarios en un lugar',
      titulo: 'Paso 2 de 3: Ficha integral de cada obra',
      descripcion:
        'Filtrá por estado, etapa, responsable o rango de fechas. Al abrir un proyecto accedés a su ficha técnica completa: bitácora de obra, aprobaciones, tareas, visitas, compras, documentos y finanzas vinculadas.',
      nota: 'Usá el lápiz en una fila para editar rápido la carátula o hacé clic en el proyecto para abrir toda su ficha.',
      objetivo: 'contenido',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: NAVEGACIÓN ENTRE MÓDULOS',
      subtitulo: 'Todo conectado con el estudio',
      titulo: 'Paso 3 de 3: Trazabilidad automática entre áreas',
      descripcion:
        'Cada tarea, visita, compra, plano o movimiento económico que cargues dentro de un proyecto también se refleja en su módulo global del menú lateral.',
      nota: 'Si archivás un proyecto por error, siempre podés recuperarlo desde la Papelera al pie del menú.',
      objetivo: 'sidebar',
    },
  ],
  '/tareas': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: CABECERA DE TAREAS',
      subtitulo: 'Organización operativa del equipo',
      titulo: 'Paso 1 de 3: Creá y asigná tareas por obra',
      descripcion:
        'Cargá entregables con "+ Nueva tarea", asigná responsable, fecha de vencimiento, prioridad y rubro.',
      nota: 'Podés alternar entre vista Lista, Tablero Kanban o Cronograma semanal.',
      objetivo: 'cabecera',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: PANEL DE TAREAS',
      subtitulo: 'Control de vencimientos y estados',
      titulo: 'Paso 2 de 3: Seguimiento de pendientes y atrasadas',
      descripcion:
        'Filtrá por responsable, obra o estado (Por realizar, En curso, Finalizado) y marcá tareas completadas con un clic.',
      nota: 'Las tareas vencidas aparecen destacadas en rojo tanto aquí como en el Panel de Control.',
      objetivo: 'contenido',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: MENÚ LATERAL',
      subtitulo: 'Sincronización con cada proyecto',
      titulo: 'Paso 3 de 3: Todo impacta en el avance de obra',
      descripcion:
        'El porcentaje de tareas completadas alimenta automáticamente el semáforo de avance de cada proyecto.',
      nota: 'También podés crear tareas directamente desde la pestaña Tareas dentro de cada obra.',
      objetivo: 'sidebar',
    },
  ],
  '/visitas': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: CABECERA DE VISITAS Y AGENDA',
      subtitulo: 'Reuniones, inspecciones de obra y bitácora',
      titulo: 'Paso 1 de 3: Agendá visitas y activá alarmas',
      descripcion:
        'Programá visitas a obra o reuniones con clientes desde "+ Agendar visita", definí horario, responsable y recordatorio con alarma.',
      nota: 'Podés activar o silenciar las alarmas sonoras desde el botón Recordatorios en la barra superior.',
      objetivo: 'cabecera',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: AGENDA Y BITÁCORA FOTOGRÁFICA',
      subtitulo: 'Registro visual del avance de obra',
      titulo: 'Paso 2 de 3: Cargá actas y fotos etiquetadas',
      descripcion:
        'En cada visita podés redactar el acta de obra y adjuntar fotografías clasificadas como Antes, En Obra o Final de Obra.',
      nota: 'Las fotos cargadas se suman automáticamente a la Bitácora Fotográfica del proyecto y al Reporte para el cliente.',
      objetivo: 'contenido',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: BARRA SUPERIOR',
      subtitulo: 'Avisos en tiempo real',
      titulo: 'Paso 3 de 3: Notificaciones y recordatorios',
      descripcion:
        'Cuando llega la hora programada de una visita, el sistema dispara un aviso visual y sonoro en pantalla.',
      nota: 'Tocá "Detener alarma" en el cartel emergente para confirmar el recordatorio.',
      objetivo: 'topbar',
    },
  ],
  '/agenda': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: CABECERA DE VISITAS Y AGENDA',
      subtitulo: 'Reuniones, inspecciones de obra y bitácora',
      titulo: 'Paso 1 de 3: Agendá visitas y activá alarmas',
      descripcion:
        'Programá visitas a obra o reuniones con clientes desde "+ Agendar visita", definí horario, responsable y recordatorio con alarma.',
      nota: 'Podés activar o silenciar las alarmas sonoras desde el botón Recordatorios en la barra superior.',
      objetivo: 'cabecera',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: AGENDA Y BITÁCORA FOTOGRÁFICA',
      subtitulo: 'Registro visual del avance de obra',
      titulo: 'Paso 2 de 3: Cargá actas y fotos etiquetadas',
      descripcion:
        'En cada visita podés redactar el acta de obra y adjuntar fotografías clasificadas como Antes, En Obra o Final de Obra.',
      nota: 'Las fotos cargadas se suman automáticamente a la Bitácora Fotográfica del proyecto y al Reporte para el cliente.',
      objetivo: 'contenido',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: BARRA SUPERIOR',
      subtitulo: 'Avisos en tiempo real',
      titulo: 'Paso 3 de 3: Notificaciones y recordatorios',
      descripcion:
        'Cuando llega la hora programada de una visita, el sistema dispara un aviso visual y sonoro en pantalla.',
      nota: 'Tocá "Detener alarma" en el cartel emergente para confirmar el recordatorio.',
      objetivo: 'topbar',
    },
  ],
  '/proveedores': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: CABECERA DE PROVEEDORES',
      subtitulo: 'Base de gremios, corralones y contratistas',
      titulo: 'Paso 1 de 3: Registrá proveedores y su CUIT',
      descripcion:
        'Cargá tus proveedores habituales con "+ Nuevo proveedor", rubro, teléfono, correo y CUIT.',
      nota: 'Al cargar el CUIT, cuando subas una factura PDF en Compras el sistema reconocerá al proveedor automáticamente.',
      objetivo: 'cabecera',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: DIRECTORIO DE PROVEEDORES',
      subtitulo: 'Historial de compras por gremio',
      titulo: 'Paso 2 de 3: Consultá datos y cuentas corrientes',
      descripcion:
        'Buscá proveedores por nombre, rubro o CUIT y accedé rápido a sus datos de contacto y facturación.',
      nota: 'Mantené los CUIT sin errores para que la lectura automática de facturas PDF funcione al instante.',
      objetivo: 'contenido',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: MENÚ LATERAL',
      subtitulo: 'Conexión directa con Compras y Finanzas',
      titulo: 'Paso 3 de 3: Integración con pedidos de obra',
      descripcion:
        'Todos los proveedores registrados aparecen en el desplegable al cargar una nueva compra o pedido.',
      nota: 'Desde Compras y Pedidos podés ver cuánto llevás invertido con cada proveedor.',
      objetivo: 'sidebar',
    },
  ],
  '/compras': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: CABECERA Y FILTROS DE COMPRAS',
      subtitulo: 'Control de materiales, facturas y notas de crédito',
      titulo: 'Paso 1 de 3: Cargá facturas con lectura automática',
      descripcion:
        'Tocá "+ Nueva compra / factura" para registrar pedidos. Al adjuntar una factura PDF, el sistema completa solo el número, fecha, CUIT, proveedor, subtotal y cotización Dólar BNA del día.',
      nota: 'Si elegís "Nota de Crédito" en Tipo de Comprobante, podés seleccionar la factura original y se registra como Ingreso en Finanzas.',
      objetivo: 'cabecera',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: LISTADO Y RESUMEN POR PROVEEDOR',
      subtitulo: 'Cambios rápidos de estado y análisis de gasto',
      titulo: 'Paso 2 de 3: Gestioná estados y desplegá por proveedor',
      descripcion:
        'Cambiá el estado (Encargado, En tránsito, Entregado, Pendiente de pago) directo desde la tabla, abrí el PDF al instante o pasá a "Resumen por Proveedor" para ver el gráfico circular y desplegar las compras de cada uno.',
      nota: 'El sistema detecta facturas duplicadas y te avisa antes de volver a cargarlas.',
      objetivo: 'contenido',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: MENÚ LATERAL',
      subtitulo: 'Impacto automático en Finanzas y Obras',
      titulo: 'Paso 3 de 3: Sincronización automática sin pasos extra',
      descripcion:
        'Cada compra o nota de crédito impacta al instante en el módulo Finanzas y en el balance financiero del proyecto correspondiente.',
      nota: 'Si eliminás una compra, va a la Papelera y se descuenta automáticamente de Finanzas.',
      objetivo: 'sidebar',
    },
  ],
  '/documentos': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: CABECERA DE DOCUMENTOS',
      subtitulo: 'Planos, láminas, renders y entregas',
      titulo: 'Paso 1 de 3: Subí planos o vinculá carpetas Drive',
      descripcion:
        'Registrá documentación técnica con "+ Nuevo documento", indicando código de lámina, revisión, escala y estado de aprobación.',
      nota: 'Podés adjuntar el PDF directamente o pegar el enlace de Google Drive / OneDrive.',
      objetivo: 'cabecera',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: REPOSITORIO DOCUMENTAL',
      subtitulo: 'Control de revisiones y aprobaciones',
      titulo: 'Paso 2 de 3: Visualizá planos y controlá revisiones',
      descripcion:
        'Filtrá por obra, categoría o estado (Borrador, En revisión, Listo / Aprobado) y abrí los archivos en el visor integrado.',
      nota: 'Cada proyecto muestra en su resumen cuántos planos están aprobados y cuántos faltan terminar.',
      objetivo: 'contenido',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: BARRA SUPERIOR',
      subtitulo: 'Búsqueda rápida por lámina o proyecto',
      titulo: 'Paso 3 de 3: Encontrá cualquier plano al instante',
      descripcion:
        'Usá el buscador superior para localizar láminas por código o nombre desde cualquier sección.',
      nota: 'Mantené actualizada la revisión (Rev. 01, Rev. 02) para evitar confusiones en obra.',
      objetivo: 'topbar',
    },
  ],
  '/finanzas': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: BALANCE Y SELECTOR USD / ARS',
      subtitulo: 'Control financiero integral del estudio',
      titulo: 'Paso 1 de 3: Alterná entre USD y ARS en un clic',
      descripcion:
        'Visualizá honorarios cobrados, pendientes de cobro y gastos totales en Dólares o Pesos. Registrá ingresos o egresos manuales desde "+ Registrar movimiento".',
      nota: 'Todas las compras y notas de crédito cargadas en Compras aparecen aquí automáticamente sin tener que sincronizar.',
      objetivo: 'cabecera',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: CURVA DE FLUJO Y MOVIMIENTOS',
      subtitulo: 'Evolución acumulada y edición rápida de estados',
      titulo: 'Paso 2 de 3: Analizá la curva y actualizá estados',
      descripcion:
        'Revisá la evolución mensual en el gráfico, filtrá por período o tipo y cambiá el estado (Abonado / Resta abonar) directo desde la lista.',
      nota: 'Podés ocultar los importes en pantalla con el botón "Restringir vista" cuando estés frente a terceros.',
      objetivo: 'contenido',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: MENÚ LATERAL',
      subtitulo: 'Balance individual por cada obra',
      titulo: 'Paso 3 de 3: Seguimiento económico por proyecto',
      descripcion:
        'Al vincular un movimiento o compra a un código de obra (ej. OBR-2026-04), también alimenta la Curva S y el Resultado Neto dentro de ese proyecto.',
      nota: 'Podés exportar cualquier vista filtrada a Excel/CSV con el botón Exportar.',
      objetivo: 'sidebar',
    },
  ],
  '/equipo': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: CABECERA DE EQUIPO',
      subtitulo: 'Arquitectos, proyectistas, sobrestantes e invitados',
      titulo: 'Paso 1 de 3: Gestioná integrantes y permisos',
      descripcion:
        'Sumá nuevos colaboradores con "+ Nuevo integrante", definí su rol en el estudio y su nivel de acceso.',
      nota: 'Los titulares pueden administrar todos los módulos, mientras que los colaboradores ven sus tareas y obras asignadas.',
      objetivo: 'cabecera',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: DIRECTORIO DEL EQUIPO',
      subtitulo: 'Asignación a proyectos y menciones',
      titulo: 'Paso 2 de 3: Menciones @Nombre y carga de trabajo',
      descripcion:
        'Cada integrante cargado puede ser asignado como responsable de proyectos, tareas y visitas, o etiquetado con @Nombre en los comentarios de obra.',
      nota: 'Cuando etiquetás a un integrante con @Nombre, recibe una notificación sonora y visual en la campanita superior.',
      objetivo: 'contenido',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: BARRA SUPERIOR',
      subtitulo: 'Indicador de usuarios conectados en tiempo real',
      titulo: 'Paso 3 de 3: Quién está en línea ahora',
      descripcion:
        'En el extremo derecho de la barra superior ves los avatares con punto verde únicamente de quienes tienen el sistema abierto en este momento.',
      nota: 'Pasá el cursor sobre cada avatar para ver el nombre del usuario conectado.',
      objetivo: 'topbar',
    },
  ],
  '/papelera': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: PAPELERA DE RECICLAJE',
      subtitulo: 'Respaldo de seguridad ante eliminaciones',
      titulo: 'Paso 1 de 2: Restaurá registros eliminados',
      descripcion:
        'Todo proyecto, compra, movimiento financiero, cliente o tarea que elimines se guarda aquí antes de borrarse definitivamente.',
      nota: 'Tocá "Restaurar" en cualquier elemento para devolverlo intacto a su módulo original.',
      objetivo: 'contenido',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: MENÚ LATERAL',
      subtitulo: 'Contador de elementos archivados',
      titulo: 'Paso 2 de 2: Control permanente desde el pie del menú',
      descripcion:
        'El globo rojo junto a Papelera te indica cuántos registros tenés disponibles para recuperar.',
      nota: 'Solo vaciá la papelera cuando estés seguro de que no necesitás recuperar esos datos.',
      objetivo: 'sidebar',
    },
  ],
  '/configuracion': [
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: CONFIGURACIÓN DEL ESTUDIO',
      subtitulo: 'Identidad visual, seguridad PIN y preferencias',
      titulo: 'Paso 1 de 2: Personalizá tema, paleta y seguridad',
      descripcion:
        'Configurá el nombre del estudio, el modo Claro/Oscuro, el tamaño de tipografía y el PIN de bloqueo para módulos sensibles como Finanzas o Clientes.',
      nota: 'Los cambios visuales se aplican en tiempo real en toda tu sesión.',
      objetivo: 'contenido',
    },
    {
      seccionEtiqueta: 'SECCIÓN RESALTADA: BARRA SUPERIOR',
      subtitulo: 'Acceso rápido a ajustes diarios',
      titulo: 'Paso 2 de 2: Atajos directos arriba a la derecha',
      descripcion:
        'Desde la barra superior podés cambiar entre modo Claro y Oscuro o activar/desactivar recordatorios sin entrar a Configuración.',
      nota: 'Cuando necesites volver a ver la guía de cualquier pantalla, tocá "Instructivo".',
      objetivo: 'topbar',
    },
  ],
};

function obtenerPasosParaRuta(pathname: string): PasoInstructivo[] {
  if (GUIAS_POR_RUTA[pathname]) return GUIAS_POR_RUTA[pathname];
  if (pathname.startsWith('/proyectos/')) {
    return [
      {
        seccionEtiqueta: 'SECCIÓN RESALTADA: CABECERA Y PESTAÑAS DE OBRA',
        subtitulo: 'Gestión integral del proyecto seleccionado',
        titulo: 'Paso 1 de 3: Navegá por las 7 pestañas de la obra',
        descripcion:
          'Cambiá el estado del proyecto, generá el Reporte ejecutivo para el cliente, actualizá la portada o movete entre Resumen General, Tareas, Visitas, Documentos, Compras, Finanzas y Comentarios.',
        nota: 'Tocá "Reporte para el cliente" para generar un informe limpio listo para imprimir o guardar en PDF.',
        objetivo: 'cabecera',
      },
      {
        seccionEtiqueta: 'SECCIÓN RESALTADA: PANEL DE GESTIÓN DE OBRA',
        subtitulo: '7 etapas de avance, semáforo y balance',
        titulo: 'Paso 2 de 3: Actualizá etapas y controlá costos',
        descripcion:
          'En Resumen General marcás en cuál de las 7 etapas está la obra; en Compras desplegás gastos por proveedor y en Finanzas visualizás la Curva S y el Resultado Neto en ARS o USD.',
        nota: 'Todas las compras y notas de crédito del proyecto se reflejan automáticamente en su pestaña Finanzas.',
        objetivo: 'contenido',
      },
      {
        seccionEtiqueta: 'SECCIÓN RESALTADA: MENÚ LATERAL',
        subtitulo: 'Regreso rápido a cualquier módulo',
        titulo: 'Paso 3 de 3: Todo sincronizado con el estudio',
        descripcion:
          'Volvé al listado general de Proyectos o saltá a Compras, Finanzas o Tareas desde el menú izquierdo.',
        nota: 'Podés volver a abrir este instructivo cuando quieras desde el botón superior.',
        objetivo: 'sidebar',
      },
    ];
  }
  return GUIAS_POR_RUTA['/'];
}

export default function InstructivoGuiado({ tr }: { tr: (k: string) => string }) {
  const pathname = usePathname() || '/';
  const [montado, setMontado] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [pasoIdx, setPasoIdx] = useState(0);
  const [rectResaltado, setRectResaltado] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    setMontado(true);
  }, []);

  const pasos = useMemo(() => obtenerPasosParaRuta(pathname), [pathname]);
  const pasoActual = pasos[pasoIdx] || pasos[0];

  // Bloquear completamente el scroll de la página mientras el instructivo está abierto
  useEffect(() => {
    if (!abierto || typeof document === 'undefined') return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyTouchAction = document.body.style.touchAction;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';

    const bloquearRueda = (e: WheelEvent | TouchEvent) => {
      e.preventDefault();
    };
    const bloquearTeclasScroll = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAbierto(false);
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) {
        e.preventDefault();
      }
    };

    window.addEventListener('wheel', bloquearRueda, { passive: false });
    window.addEventListener('touchmove', bloquearRueda, { passive: false });
    window.addEventListener('keydown', bloquearTeclasScroll);

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.touchAction = prevBodyTouchAction;
      window.removeEventListener('wheel', bloquearRueda);
      window.removeEventListener('touchmove', bloquearRueda);
      window.removeEventListener('keydown', bloquearTeclasScroll);
    };
  }, [abierto]);

  const calcularRectanguloSeccion = useCallback(() => {
    if (!abierto || typeof window === 'undefined') return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const asideEl = document.querySelector('aside');
    const headerEl = document.querySelector('header');
    const mainEl = document.querySelector('main');

    const asideRect = asideEl ? asideEl.getBoundingClientRect() : null;
    const sidebarVisible = Boolean(asideRect && asideRect.width > 40);
    const sidebarWidth = sidebarVisible && asideRect ? asideRect.width + 12 : 0;

    const headerRect = headerEl
      ? headerEl.getBoundingClientRect()
      : { top: 12, left: sidebarWidth + 12, width: vw - sidebarWidth - 24, height: 52 };

    // 1. Menú lateral (o dock inferior en móvil/ventana chica)
    if (pasoActual.objetivo === 'sidebar') {
      if (sidebarVisible && asideRect) {
        setRectResaltado({
          top: Math.max(4, asideRect.top + 4),
          left: Math.max(4, asideRect.left + 4),
          width: Math.max(180, asideRect.width - 8),
          height: Math.min(vh - 8, asideRect.height - 8),
        });
        return;
      }
      const dockEl = document.querySelector('nav.fixed');
      if (dockEl) {
        const dRect = dockEl.getBoundingClientRect();
        setRectResaltado({
          top: Math.max(4, dRect.top - 4),
          left: Math.max(4, dRect.left),
          width: Math.min(vw - 8, dRect.width),
          height: Math.max(56, dRect.height + 4),
        });
        return;
      }
    }

    // 2. Barra superior
    if (pasoActual.objetivo === 'topbar') {
      setRectResaltado({
        top: Math.max(4, headerRect.top),
        left: Math.max(8, headerRect.left),
        width: Math.min(vw - 16, headerRect.width),
        height: Math.max(44, headerRect.height),
      });
      return;
    }

    const contentLeft = sidebarVisible ? sidebarWidth + 16 : 12;
    const contentWidth = Math.max(280, vw - contentLeft - 12);
    const contentTop = headerRect.top + headerRect.height + 12;

    const contenedorBloques = mainEl?.firstElementChild as HTMLElement | null;
    const hijosVisibles = contenedorBloques
      ? Array.from(contenedorBloques.children).filter((el) => {
          const rect = el.getBoundingClientRect();
          return rect.height > 20;
        })
      : [];

    // 3. Cabecera / bloque superior de la pantalla
    if (pasoActual.objetivo === 'cabecera') {
      if (hijosVisibles.length > 0) {
        const ultimoIdxCabecera =
          pathname === '/'
            ? Math.min(1, hijosVisibles.length - 1)
            : Math.min(0, hijosVisibles.length - 1);
        const primero = hijosVisibles[0].getBoundingClientRect();
        const ultimo = hijosVisibles[ultimoIdxCabecera].getBoundingClientRect();
        const topReal = Math.max(contentTop, primero.top - 6);
        const bottomReal = Math.min(vh - 16, ultimo.bottom + 8);
        setRectResaltado({
          top: topReal,
          left: contentLeft,
          width: contentWidth,
          height: Math.max(160, bottomReal - topReal),
        });
        return;
      }

      setRectResaltado({
        top: contentTop,
        left: contentLeft,
        width: contentWidth,
        height: Math.min(vh - contentTop - 24, Math.max(200, vh * 0.42)),
      });
      return;
    }

    // 4. Sección inferior (gráficos, agenda, notas)
    if (pasoActual.objetivo === 'inferior') {
      if (hijosVisibles.length > 2) {
        const inicioInf = hijosVisibles[Math.min(2, hijosVisibles.length - 1)].getBoundingClientRect();
        const topInf = Math.max(contentTop, Math.min(vh - 340, inicioInf.top - 6));
        setRectResaltado({
          top: topInf,
          left: contentLeft,
          width: contentWidth,
          height: Math.max(240, vh - topInf - 16),
        });
        return;
      }
      const topInf = Math.min(vh - 320, contentTop + 210);
      setRectResaltado({
        top: Math.max(contentTop, topInf),
        left: contentLeft,
        width: contentWidth,
        height: Math.max(220, vh - Math.max(contentTop, topInf) - 16),
      });
      return;
    }

    // 5. Contenido principal / tabla / tablero
    if (hijosVisibles.length > 1) {
      const bloqueContenido = hijosVisibles[hijosVisibles.length - 1].getBoundingClientRect();
      const topCont = Math.max(contentTop, bloqueContenido.top - 6);
      const bottomCont = Math.min(vh - 16, Math.max(topCont + 220, bloqueContenido.bottom + 8));
      setRectResaltado({
        top: topCont,
        left: contentLeft,
        width: contentWidth,
        height: bottomCont - topCont,
      });
      return;
    }

    const mainRect = mainEl ? mainEl.getBoundingClientRect() : null;
    const topCont = contentTop + 140;
    setRectResaltado({
      top: topCont,
      left: contentLeft,
      width: contentWidth,
      height: Math.min(vh - topCont - 16, Math.max(240, (mainRect?.height || 520) - 160)),
    });
  }, [abierto, pasoActual, pathname]);

  // Posicionar el scroll de la página exactamente en la sección del paso activo antes de fijarlo
  useEffect(() => {
    if (!abierto || typeof window === 'undefined') return;

    const mainEl = document.querySelector('main');
    const contenedorBloques = mainEl?.firstElementChild as HTMLElement | null;
    const hijosVisibles = contenedorBloques
      ? Array.from(contenedorBloques.children).filter((el) => el.getBoundingClientRect().height > 20)
      : [];

    if (
      pasoActual.objetivo === 'sidebar' ||
      pasoActual.objetivo === 'topbar' ||
      pasoActual.objetivo === 'cabecera'
    ) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else if (pasoActual.objetivo === 'inferior' && hijosVisibles.length > 2) {
      const target = hijosVisibles[Math.min(2, hijosVisibles.length - 1)] as HTMLElement;
      const topDestino = Math.max(0, target.offsetTop - 88);
      window.scrollTo({ top: topDestino, behavior: 'auto' });
    } else if (pasoActual.objetivo === 'contenido' && hijosVisibles.length > 1) {
      const target = hijosVisibles[hijosVisibles.length - 1] as HTMLElement;
      const topDestino = Math.max(0, target.offsetTop - 88);
      window.scrollTo({ top: topDestino, behavior: 'auto' });
    }

    const timer = setTimeout(() => {
      calcularRectanguloSeccion();
    }, 30);

    window.addEventListener('resize', calcularRectanguloSeccion);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', calcularRectanguloSeccion);
    };
  }, [abierto, pasoIdx, pathname, pasoActual, calcularRectanguloSeccion]);

  const abrirInstructivo = () => {
    setPasoIdx(0);
    setAbierto(true);
  };

  const iconoPaso =
    pasoIdx === 0 ? (
      <Compass className="w-4 h-4 text-[#D4EE36]" />
    ) : pasoIdx === 1 ? (
      <Layers className="w-4 h-4 text-[#D4EE36]" />
    ) : (
      <Search className="w-4 h-4 text-[#D4EE36]" />
    );

  const estiloTarjeta = useMemo(() => {
    if (!rectResaltado || typeof window === 'undefined') {
      return { top: '120px', left: '16px' };
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (vw < 768) {
      if (pasoActual.objetivo === 'sidebar' || pasoActual.objetivo === 'inferior') {
        return {
          top: '84px',
          left: '16px',
          right: '16px',
        };
      }
      return {
        bottom: '24px',
        left: '16px',
        right: '16px',
      };
    }

    if (pasoActual.objetivo === 'sidebar') {
      return {
        top: '110px',
        left: `${Math.min(vw - 440, rectResaltado.left + rectResaltado.width + 20)}px`,
      };
    }
    if (pasoActual.objetivo === 'topbar') {
      return {
        top: `${rectResaltado.top + rectResaltado.height + 20}px`,
        right: '28px',
      };
    }
    if (pasoActual.objetivo === 'cabecera') {
      const espacioAbajo = vh - (rectResaltado.top + rectResaltado.height);
      if (espacioAbajo >= 330) {
        return {
          top: `${rectResaltado.top + rectResaltado.height + 16}px`,
          left: `${rectResaltado.left + 12}px`,
        };
      }
      return {
        bottom: '24px',
        right: '28px',
      };
    }
    if (pasoActual.objetivo === 'inferior') {
      return {
        bottom: '28px',
        right: '28px',
      };
    }
    const espacioAbajoCont = vh - (rectResaltado.top + rectResaltado.height);
    if (espacioAbajoCont >= 320) {
      return {
        top: `${rectResaltado.top + rectResaltado.height + 16}px`,
        left: `${rectResaltado.left + 12}px`,
      };
    }
    return {
      bottom: '28px',
      right: '36px',
    };
  }, [rectResaltado, pasoActual]);

  return (
    <>
      <button
        type="button"
        onClick={abrirInstructivo}
        title={tr('instructivo')}
        className="bg-[#25272E] hover:bg-white/10 border border-white/10 hover:border-[#D4EE36]/50 rounded-full p-2 sm:px-3 sm:py-1.5 text-xs font-bold text-gray-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
      >
        <HelpCircle className="w-3.5 h-3.5 text-gray-400" />
        <span className="hidden sm:inline">{tr('instructivo')}</span>
      </button>

      {abierto &&
        montado &&
        createPortal(
          <div className="fixed inset-0 z-[10050] pointer-events-auto select-none">
            {/* CAPA BLOQUEADORA DE INTERACCIÓN CON EL FONDO */}
            <div
              onClick={() => setAbierto(false)}
              className="fixed inset-0 bg-transparent cursor-default"
            />

            {/* MARCO LIMA CON RECORTE LUMINOSO */}
            {rectResaltado && (
              <div
                style={{
                  top: rectResaltado.top,
                  left: rectResaltado.left,
                  width: rectResaltado.width,
                  height: rectResaltado.height,
                }}
                className="fixed border-2 border-[#D4EE36] rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.78),0_0_28px_rgba(212,238,54,0.35)] pointer-events-none transition-all duration-300 z-[10051]"
              >
                <span className="-top-3.5 left-4 absolute bg-[#D4EE36] text-black px-3 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide uppercase shadow-md max-w-[calc(100%-2rem)] truncate">
                  {pasoActual.seccionEtiqueta}
                </span>
              </div>
            )}

            {/* TARJETA FLOTANTE DEL INSTRUCTIVO */}
            <div
              style={estiloTarjeta}
              className="fixed md:w-[410px] max-w-[calc(100vw-32px)] bg-[#14171D] border border-[#D4EE36]/50 rounded-2xl p-5 shadow-2xl z-[10052] space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-2 text-xs font-extrabold text-white">
                  <HelpCircle className="w-4 h-4 text-[#D4EE36]" />
                  <span>
                    Instructivo · Paso {pasoIdx + 1} de {pasos.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAbierto(false)}
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#252414] border border-[#D4EE36]/40 flex items-center justify-center flex-shrink-0 mt-0.5">
                  {iconoPaso}
                </div>
                <div>
                  <div className="text-[11px] text-gray-400">{pasoActual.subtitulo}</div>
                  <h3 className="text-sm font-extrabold text-white mt-0.5">
                    {pasoActual.titulo}
                  </h3>
                </div>
              </div>

              <p className="text-xs text-gray-200 leading-relaxed">{pasoActual.descripcion}</p>

              <div className="bg-[#211E12] border border-[#EAB308]/40 rounded-xl p-3 text-[11px] text-gray-200 leading-relaxed">
                <strong className="text-[#EAB308]">Nota:</strong> {pasoActual.nota}
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1.5">
                  {pasos.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setPasoIdx(i)}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        i === pasoIdx ? 'w-5 bg-[#D4EE36]' : 'w-1.5 bg-gray-600'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {pasoIdx > 0 && (
                    <button
                      type="button"
                      onClick={() => setPasoIdx((p) => p - 1)}
                      className="px-3.5 py-2 rounded-xl bg-[#22252D] hover:bg-white/10 border border-white/10 text-xs font-bold text-gray-200 cursor-pointer"
                    >
                      Anterior
                    </button>
                  )}

                  {pasoIdx < pasos.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setPasoIdx((p) => p + 1)}
                      className="px-4 py-2 rounded-xl bg-[#D4EE36] hover:bg-[#c3de28] text-black text-xs font-extrabold cursor-pointer"
                    >
                      Siguiente sección
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAbierto(false)}
                      className="px-4 py-2 rounded-xl bg-[#D4EE36] hover:bg-[#c3de28] text-black text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" /> Entendido
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}