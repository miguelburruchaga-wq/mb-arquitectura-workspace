"use client";

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { usePreferencias, Idioma, Paleta } from '@/components/PreferenciasProvider';
import { reproducirAlarmaPotente, TipoTonoAlarma } from '@/components/MonitorAlarmas';
import {
  X,
  UserCheck,
  Globe,
  Languages,
  Sun,
  Moon,
  Type,
  Layers,
  Trash2,
  Building2,
  Shield,
  Download,
  Upload,
  Save,
  CheckCircle2,
  Palette,
  KeyRound,
  RotateCcw,
  CreditCard,
  MapPin,
  ChevronDown,
  Bell,
  Volume2,
  VolumeX,
} from 'lucide-react';

const MONEDAS_DISPONIBLES = [
  { codigo: 'ARS', nombre: 'Peso argentino' },
  { codigo: 'USD', nombre: 'Dólar estadounidense' },
  { codigo: 'EUR', nombre: 'Euro' },
  { codigo: 'UYU', nombre: 'Peso uruguayo' },
  { codigo: 'CLP', nombre: 'Peso chileno' },
  { codigo: 'MXN', nombre: 'Peso mexicano' },
  { codigo: 'BRL', nombre: 'Real brasileño' },
];

const PAISES_DISPONIBLES = ['Argentina', 'Uruguay', 'Chile', 'España', 'México', 'Brasil'];

const TONOS_ALARMA_DISPONIBLES: { id: TipoTonoAlarma; nombre: string }[] = [
  { id: 'cristal', nombre: 'Acorde Cristal (Notificación Moderna)' },
  { id: 'marimba', nombre: 'Marimba Ejecutiva (2 notas cálidas)' },
  { id: 'campana', nombre: 'Campana de Recepción (Ding-Dong)' },
  { id: 'radar', nombre: 'Pulso Radar Digital' },
  { id: 'chime', nombre: 'Chime Armónico (3 Notas)' },
  { id: 'urgente', nombre: 'Alerta Urgente Suave' },
];

export const ETAPAS_PROYECTO_REALES = [
  'Relevamiento y Concepto',
  'Anteproyecto y Diseño',
  'Presupuesto',
  'Proyecto Ejecutivo y Detalles',
  'Compras',
  'Dirección y Ejecución de Obra',
  'Entrega Final',
];

export const TIPOLOGIAS_PROYECTO_DEFAULT = [
  'Vivienda Unifamiliar',
  'Diseño de Interiores e Interiorismo',
  'Paisajismo y Diseño de Exteriores',
  'Reforma y Remodelación',
  'Local Comercial y Oficinas',
  'Edificio Residencial',
  'Mobiliario y Equipamiento',
  'Estación de Servicio',
];

export const FORMAS_PAGO_DEFAULT = [
  'Contado / Transferencia inmediata',
  'Transferencia 7 días',
  'Transferencia 15 días',
  'Cuenta Corriente 30 días',
  'Cuenta Corriente 60 días',
  '50% Anticipo / 50% contra entrega',
  'Cheque / E-Cheq 30-60 días',
  'Otra condición acordada',
];

const PALETAS_SISTEMA: {
  id: Paleta;
  nombre: string;
  desc: string;
  circulos: string[];
}[] = [
  {
    id: 'volt',
    nombre: 'Volt & Ébano',
    desc: 'Ébano #141513, volt lima #D5FF40, piedra #C0C2B8 y blanco #FFFFFF.',
    circulos: ['#141513', '#D5FF40', '#C0C2B8', '#FFFFFF'],
  },
  {
    id: 'claridad',
    nombre: 'Claridad y Acción',
    desc: 'Carbón #202020, grafito #333533, amarillo #FFD100 y gris #D6D6D6.',
    circulos: ['#202020', '#333533', '#FFD100', '#D6D6D6'],
  },
  {
    id: 'esmeralda',
    nombre: 'Esmeralda & Oro',
    desc: 'Ámbar dorado #EBAE29, esmeralda #589C80, petróleo #132228 y marfil #F5EED2.',
    circulos: ['#EBAE29', '#589C80', '#132228', '#F5EED2'],
  },
  {
    id: 'borgona',
    nombre: 'Borgoña & Coral',
    desc: 'Borgoña #4C1D3D, rubí #A33757, coral #DC586D y durazno #FFBB94.',
    circulos: ['#4C1D3D', '#A33757', '#DC586D', '#FFBB94'],
  },
  {
    id: 'hormigon',
    nombre: 'Hormigón & Cobre',
    desc: 'Hormigón #1F2124, cobre #C86D44, acero #8E959E y arena #F4EFEA.',
    circulos: ['#1F2124', '#C86D44', '#8E959E', '#F4EFEA'],
  },
  {
    id: 'azulplano',
    nombre: 'Azul Plano & Terracota',
    desc: 'Azul noche #16202C, terracota #D96B43, pizarra #475569 y papel #F1F4F8.',
    circulos: ['#16202C', '#D96B43', '#475569', '#F1F4F8'],
  },
];

const TEXTOS: Record<Idioma, Record<string, string>> = {
  ES: {
    pref: 'PREFERENCIAS DE LA CUENTA',
    tituloEmpresa: 'Configuración de Empresa',
    tituloComercio: 'Configuración del Comercio',
    s1: '1. Datos e identidad de la empresa',
    nombreEstudio: 'Nombre de la empresa / comercio',
    titular: 'Titular / Responsable',
    matricula: 'Matrícula / Ingresos Brutos',
    ubicacionEmpresa: 'Ubicación / Enlace Google Maps de Mi Empresa (Local / Depósito)',
    s2: '2. Idioma, país y moneda a utilizar',
    idiomaSis: 'Idioma del sistema',
    idiomaSub: 'Se aplica al instante y se sincroniza en tus dispositivos',
    pais: 'País',
    monedaAgregar: 'Moneda a utilizar (seleccionar para agregar)',
    s3: '3. Apariencia y lectura',
    modoPantalla: 'Modo de pantalla',
    claro: 'Modo Claro',
    oscuro: 'Modo Oscuro',
    tamanoLetra: 'Tamaño de letra',
    letraStd: 'Letra Estándar',
    letraGrande: 'Letra Amplia de Lectura',
    paleta: 'Paleta del sistema',
    enVivo: 'Aplicación en vivo',
    activa: '✓ Activa',
    s4: '4. Etapas, tipologías y formas de pago',
    s4Comercio: '4. Formas de pago acordadas',
    etapasTitulo: 'Etapas de proyecto y obra',
    tipologiasTitulo: 'Tipologías de obra',
    formasPagoTitulo: 'Formas de pago acordadas',
    anadir: '+ Añadir',
    s5: '5. Respaldo y blindaje de datos (Copia de seguridad)',
    cerrar: 'Cerrar',
    guardar: 'Guardar ajustes',
  },
  EN: {
    pref: 'ACCOUNT PREFERENCES',
    tituloEmpresa: 'Company Settings',
    tituloComercio: 'Store Settings',
    s1: '1. Company identity & details',
    nombreEstudio: 'Company / Store name',
    titular: 'Owner / Lead',
    matricula: 'License / Tax ID',
    ubicacionEmpresa: 'Company Location / Google Maps Link (Store / Warehouse)',
    s2: '2. Language, country & currency',
    idiomaSis: 'System language',
    idiomaSub: 'Applies instantly and syncs across your devices',
    pais: 'Country',
    monedaAgregar: 'Currency to use (select to add)',
    s3: '3. Appearance & readability',
    modoPantalla: 'Display mode',
    claro: 'Light Mode',
    oscuro: 'Dark Mode',
    tamanoLetra: 'Font size',
    letraStd: 'Standard Font',
    letraGrande: 'Large Reading Font',
    paleta: 'System color palette',
    enVivo: 'Live preview',
    activa: '✓ Active',
    s4: '4. Project stages, building types & payment terms',
    s4Comercio: '4. Agreed payment terms',
    etapasTitulo: 'Project & construction stages',
    tipologiasTitulo: 'Project typologies',
    formasPagoTitulo: 'Agreed payment methods',
    anadir: '+ Add',
    s5: '5. Data backup & security',
    cerrar: 'Close',
    guardar: 'Save settings',
  },
  PT: {
    pref: 'PREFERÊNCIAS DA CONTA',
    tituloEmpresa: 'Configuração da Empresa',
    tituloComercio: 'Configuração do Comércio',
    s1: '1. Dados e identidade da empresa',
    nombreEstudio: 'Nome da empresa / comércio',
    titular: 'Titular / Responsável',
    matricula: 'Registro / Inscrição',
    ubicacionEmpresa: 'Localização / Link Google Maps da Minha Empresa',
    s2: '2. Idioma, país e moeda',
    idiomaSis: 'Idioma do sistema',
    idiomaSub: 'Aplica-se instantaneamente e sincroniza nos seus dispositivos',
    pais: 'País',
    monedaAgregar: 'Moeda a utilizar (selecione para adicionar)',
    s3: '3. Aparência e leitura',
    modoPantalla: 'Modo de tela',
    claro: 'Modo Claro',
    oscuro: 'Modo Escuro',
    tamanoLetra: 'Tamanho da fonte',
    letraStd: 'Fonte Padrão',
    letraGrande: 'Fonte Ampla de Leitura',
    paleta: 'Paleta do sistema',
    enVivo: 'Aplicação ao vivo',
    activa: '✓ Ativa',
    s4: '4. Etapas, tipologias e formas de pagamento',
    s4Comercio: '4. Formas de pagamento acordadas',
    etapasTitulo: 'Etapas de projeto e obra',
    tipologiasTitulo: 'Tipologias de obra',
    formasPagoTitulo: 'Formas de pagamento acordadas',
    anadir: '+ Adicionar',
    s5: '5. Backup e segurança de dados',
    cerrar: 'Fechar',
    guardar: 'Salvar ajustes',
  },
};

export default function ModalAjustesEstudio({
  abierto,
  onClose,
}: {
  abierto: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const {
    idioma,
    modoPantalla,
    tamanoLetra,
    paleta,
    setIdioma,
    setModoPantalla,
    setTamanoLetra,
    setPaleta,
  } = usePreferencias();

  const t = TEXTOS[idioma];
  const [montado, setMontado] = useState(false);

  const [esComercio, setEsComercio] = useState(false);
  const [nombreEstudio, setNombreEstudio] = useState('');
  const [titular, setTitular] = useState('');
  const [matricula, setMatricula] = useState('');
  const [ubicacionEmpresa, setUbicacionEmpresa] = useState('');
  const [pais, setPais] = useState('Argentina');
  const [monedasActivas, setMonedasActivas] = useState<string[]>(['USD', 'ARS']);
  const [monedaPrincipal, setMonedaPrincipal] = useState('ARS');
  const [etapas, setEtapas] = useState<string[]>(ETAPAS_PROYECTO_REALES);
  const [nuevaEtapa, setNuevaEtapa] = useState('');
  const [tipologias, setTipologias] = useState<string[]>(TIPOLOGIAS_PROYECTO_DEFAULT);
  const [nuevaTipologia, setNuevaTipologia] = useState('');
  const [formasPago, setFormasPago] = useState<string[]>(FORMAS_PAGO_DEFAULT);
  const [nuevaFormaPago, setNuevaFormaPago] = useState('');
  const [descargando, setDescargando] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [dropAbierto, setDropAbierto] = useState<null | 'pais' | 'moneda' | 'tono'>(null);
  const refContenedor = useRef<HTMLDivElement>(null);

  // Seguridad PIN Finanzas + Facturación Electrónica
  const [esTitularSesion, setEsTitularSesion] = useState(true);
  const [cuitEstudio, setCuitEstudio] = useState('');
  const [cbuEstudio, setCbuEstudio] = useState('');
  const [aliasEstudio, setAliasEstudio] = useState('');
  const [inicioActividades, setInicioActividades] = useState('');
  const [pinFinanzas, setPinFinanzas] = useState('');

  // 7. Notificaciones / Recordatorios y Alarma Sonora
  const [sonidoAlarmaActivo, setSonidoAlarmaActivo] = useState(true);
  const [volumenAlarma, setVolumenAlarma] = useState(100);
  const [tonoAlarma, setTonoAlarma] = useState<TipoTonoAlarma>('cristal');

  useEffect(() => {
    setMontado(true);
  }, []);

  useEffect(() => {
    const cerrarDrop = (e: MouseEvent) => {
      if (refContenedor.current && !refContenedor.current.contains(e.target as Node)) {
        setDropAbierto(null);
      }
    };
    document.addEventListener('mousedown', cerrarDrop);
    return () => document.removeEventListener('mousedown', cerrarDrop);
  }, []);

  const obtenerClaveAjustes = () => {
    try {
      const sesionRaw = localStorage.getItem('mb_sesion_usuario');
      const sesion = sesionRaw ? JSON.parse(sesionRaw) : null;
      return sesion?.empresa_id ? `mb_ajustes_estudio_${sesion.empresa_id}` : 'mb_ajustes_estudio';
    } catch {
      return 'mb_ajustes_estudio';
    }
  };

  useEffect(() => {
    if (!abierto) return;
    setDropAbierto(null);
    try {
      const sesionRaw = localStorage.getItem('mb_sesion_usuario');
      const sesion = sesionRaw ? JSON.parse(sesionRaw) : null;

      setEsComercio(sesion?.rol_b2b === 'comercio');

      if (sesion) {
        const rolSis = String(sesion?.rol_sistema || 'Titular').toLowerCase();
        setEsTitularSesion(
          Boolean(sesion?.es_titular_empresa) ||
            sesion?.rol_b2b === 'super_admin' ||
            rolSis.includes('titular')
        );
      } else {
        setEsTitularSesion(true);
      }

      const savedSonido = localStorage.getItem('obraclick_alarma_sonido');
      setSonidoAlarmaActivo(savedSonido !== '0');
      const savedVol = localStorage.getItem('obraclick_alarma_volumen');
      setVolumenAlarma(savedVol !== null ? Number(savedVol) : 100);
      const savedTono = localStorage.getItem('obraclick_alarma_tono') as TipoTonoAlarma | null;
      if (savedTono && TONOS_ALARMA_DISPONIBLES.some((tn) => tn.id === savedTono)) {
        setTonoAlarma(savedTono);
      } else {
        setTonoAlarma('cristal');
      }

      const claveStorage = obtenerClaveAjustes();
      const guardado = localStorage.getItem(claveStorage);

      if (guardado) {
        const parsed = JSON.parse(guardado);
        setNombreEstudio(parsed.nombreEstudio || sesion?.empresa_nombre || '');
        setTitular(parsed.titular || sesion?.nombre || '');
        setMatricula(parsed.matricula || '');
        setUbicacionEmpresa(parsed.ubicacionEmpresa || '');
        if (parsed.pais) setPais(parsed.pais);
        if (Array.isArray(parsed.monedasActivas)) setMonedasActivas(parsed.monedasActivas);
        if (parsed.monedaPrincipal) setMonedaPrincipal(parsed.monedaPrincipal);

        if (Array.isArray(parsed.etapas) && parsed.etapas.length > 0) {
          setEtapas(parsed.etapas);
        } else {
          setEtapas(ETAPAS_PROYECTO_REALES);
        }

        if (Array.isArray(parsed.tipologias) && parsed.tipologias.length > 0) {
          setTipologias(parsed.tipologias);
        }
        if (Array.isArray(parsed.formasPago) && parsed.formasPago.length > 0) {
          setFormasPago(parsed.formasPago);
        } else {
          setFormasPago(FORMAS_PAGO_DEFAULT);
        }
        setCuitEstudio(parsed.cuitEstudio || '');
        setCbuEstudio(parsed.cbuEstudio || '');
        setAliasEstudio(parsed.aliasEstudio || '');
        setInicioActividades(parsed.inicioActividades || '');
        setPinFinanzas(parsed.pinFinanzas || '');
      } else {
        setNombreEstudio(sesion?.empresa_nombre || '');
        setTitular(sesion?.nombre || '');
        setMatricula('');
        setUbicacionEmpresa('');
        setCuitEstudio('');
        setCbuEstudio('');
        setAliasEstudio('');
        setInicioActividades('');
        setPinFinanzas('');
      }
    } catch {}
  }, [abierto]);

  if (!abierto || !montado) return null;

  const mostrarToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const sincronizarLocalStorage = (
    nuevasEtapas: string[],
    nuevasTipologias: string[],
    nuevasFormasPago: string[]
  ) => {
    try {
      const claveStorage = obtenerClaveAjustes();
      const actual = JSON.parse(localStorage.getItem(claveStorage) || '{}');
      localStorage.setItem(
        claveStorage,
        JSON.stringify({
          ...actual,
          etapas: nuevasEtapas,
          tipologias: nuevasTipologias,
          formasPago: nuevasFormasPago,
        })
      );
      window.dispatchEvent(new Event('mb_ajustes_actualizados'));
    } catch {}
  };

  const agregarMoneda = (codigo: string) => {
    if (!monedasActivas.includes(codigo)) {
      setMonedasActivas([...monedasActivas, codigo]);
    }
  };

  const quitarMoneda = (codigo: string) => {
    if (monedasActivas.length <= 1) return;
    const restantes = monedasActivas.filter((m) => m !== codigo);
    setMonedasActivas(restantes);
    if (monedaPrincipal === codigo) setMonedaPrincipal(restantes[0]);
  };

  const agregarEtapa = () => {
    const val = nuevaEtapa.trim();
    if (!val || etapas.includes(val)) return;
    const actualizadas = [...etapas, val];
    setEtapas(actualizadas);
    setNuevaEtapa('');
    sincronizarLocalStorage(actualizadas, tipologias, formasPago);
    mostrarToast(`Etapa "${val}" agregada`);
  };

  const eliminarEtapa = (et: string) => {
    if (etapas.length <= 1) return;
    const actualizadas = etapas.filter((item) => item !== et);
    setEtapas(actualizadas);
    sincronizarLocalStorage(actualizadas, tipologias, formasPago);
  };

  const restablecerEtapasReales = () => {
    setEtapas(ETAPAS_PROYECTO_REALES);
    sincronizarLocalStorage(ETAPAS_PROYECTO_REALES, tipologias, formasPago);
    mostrarToast('Etapas reales de Proyectos restablecidas');
  };

  const agregarTipologia = () => {
    const val = nuevaTipologia.trim();
    if (!val || tipologias.includes(val)) return;
    const actualizadas = [...tipologias, val];
    setTipologias(actualizadas);
    setNuevaTipologia('');
    sincronizarLocalStorage(etapas, actualizadas, formasPago);
    mostrarToast(`Tipología "${val}" agregada`);
  };

  const eliminarTipologia = (tip: string) => {
    if (tipologias.length <= 1) return;
    const actualizadas = tipologias.filter((x) => x !== tip);
    setTipologias(actualizadas);
    sincronizarLocalStorage(etapas, actualizadas, formasPago);
  };

  const agregarFormaPago = () => {
    const val = nuevaFormaPago.trim();
    if (!val || formasPago.includes(val)) return;
    const actualizadas = [...formasPago, val];
    setFormasPago(actualizadas);
    setNuevaFormaPago('');
    sincronizarLocalStorage(etapas, tipologias, actualizadas);
    mostrarToast(`Forma de pago "${val}" agregada`);
  };

  const eliminarFormaPago = (fp: string) => {
    if (formasPago.length <= 1) return;
    const actualizadas = formasPago.filter((x) => x !== fp);
    setFormasPago(actualizadas);
    sincronizarLocalStorage(etapas, tipologias, actualizadas);
  };

  const restablecerFormasPago = () => {
    setFormasPago(FORMAS_PAGO_DEFAULT);
    sincronizarLocalStorage(etapas, tipologias, FORMAS_PAGO_DEFAULT);
    mostrarToast('Formas de pago restablecidas');
  };

  const descargarRespaldo = async () => {
    setDescargando(true);
    try {
      const [
        { data: proyectos },
        { data: clientes },
        { data: tareas },
        { data: visitas },
        { data: movimientos },
        { data: compras },
        { data: documentos },
        { data: equipo },
      ] = await Promise.all([
        supabase.from('proyectos').select('*'),
        supabase.from('clientes').select('*'),
        supabase.from('tareas').select('*'),
        supabase.from('visitas').select('*'),
        supabase.from('movimientos').select('*'),
        supabase.from('compras').select('*'),
        supabase.from('documentos').select('*'),
        supabase.from('equipo').select('*'),
      ]);

      const respaldo = {
        estudio: nombreEstudio || 'ObraClick',
        fecha: new Date().toISOString(),
        proyectos: proyectos || [],
        clientes: clientes || [],
        tareas: tareas || [],
        visitas: visitas || [],
        movimientos: movimientos || [],
        compras: compras || [],
        documentos: documentos || [],
        equipo: equipo || [],
      };

      const blob = new Blob([JSON.stringify(respaldo, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `respaldo_${(nombreEstudio || 'ObraClick').replace(/\s+/g, '_')}_${
        new Date().toISOString().split('T')[0]
      }.json`;
      a.click();
      URL.revokeObjectURL(url);
      mostrarToast('Respaldo .JSON descargado');
    } catch {
      mostrarToast('No se pudo generar el respaldo');
    } finally {
      setDescargando(false);
    }
  };

  const restaurarRespaldo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        JSON.parse(String(reader.result || '{}'));
        mostrarToast(`Archivo ${file.name} validado`);
      } catch {
        mostrarToast('El archivo seleccionado no es un JSON válido');
      }
    };
    reader.readAsText(file);
  };

  const guardarAjustes = async () => {
    const titularLimpio = titular.trim();
    const estudioLimpio = nombreEstudio.trim();

    const payload = {
      nombreEstudio: estudioLimpio,
      titular: titularLimpio,
      matricula,
      ubicacionEmpresa: ubicacionEmpresa.trim(),
      idioma,
      pais,
      monedasActivas,
      monedaPrincipal,
      modoPantalla,
      tamanoLetra,
      paleta,
      etapas,
      tipologias,
      formasPago,
      cuitEstudio: cuitEstudio.trim(),
      cbuEstudio: cbuEstudio.trim(),
      aliasEstudio: aliasEstudio.trim(),
      inicioActividades: inicioActividades.trim(),
      pinFinanzas: pinFinanzas.replace(/\D/g, '').slice(0, 4),
    };

    try {
      const claveStorage = obtenerClaveAjustes();
      localStorage.setItem(claveStorage, JSON.stringify(payload));
      if (estudioLimpio) localStorage.setItem('mb_estudio_nombre', estudioLimpio);

      localStorage.setItem('obraclick_alarma_sonido', sonidoAlarmaActivo ? '1' : '0');
      localStorage.setItem('obraclick_alarma_volumen', String(volumenAlarma));
      localStorage.setItem('obraclick_alarma_tono', tonoAlarma);

      const sesionRaw = localStorage.getItem('mb_sesion_usuario');
      if (sesionRaw) {
        const sesion = JSON.parse(sesionRaw);
        const actualizado = {
          ...sesion,
          ...(titularLimpio ? { nombre: titularLimpio } : {}),
          ...(estudioLimpio ? { empresa_nombre: estudioLimpio } : {}),
        };
        localStorage.setItem('mb_sesion_usuario', JSON.stringify(actualizado));
        if (sesion.id && titularLimpio) {
          await supabase.from('equipo').update({ nombre: titularLimpio }).eq('id', sesion.id);
        }
        if (sesion.empresa_id && estudioLimpio) {
          await supabase
            .from('empresas')
            .update({
              nombre: estudioLimpio,
              ...(titularLimpio ? { titular_nombre: titularLimpio } : {}),
              ...(cuitEstudio.trim() ? { cuit: cuitEstudio.trim() } : {}),
            })
            .eq('id', sesion.empresa_id);
        }
      }

      window.dispatchEvent(new Event('mb_ajustes_actualizados'));
    } catch {}

    mostrarToast('Ajustes guardados correctamente');
    router.refresh();
    setTimeout(() => onClose(), 550);
  };

  const monedaPrincipalInfo = MONEDAS_DISPONIBLES.find((m) => m.codigo === monedaPrincipal);
  const tonoActualInfo = TONOS_ALARMA_DISPONIBLES.find((tn) => tn.id === tonoAlarma);

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4 backdrop-blur-sm"
    >
      <div
        ref={refContenedor}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#141414] border border-gray-800 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* CABECERA */}
        <div className="px-6 py-5 bg-[#10141B] border-b border-gray-800/80 flex justify-between items-start">
          <div>
            <div className="text-[10px] font-extrabold tracking-widest uppercase text-[#EAB308]">
              {t.pref}
            </div>
            <h2 className="text-xl font-extrabold text-white mt-0.5">
              {esComercio ? t.tituloComercio : t.tituloEmpresa}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-white cursor-pointer p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* CONTENIDO (CON PADDING INFERIOR AMPLIO PARA DESPLEGABLES) */}
        <div className="p-6 pb-24 overflow-y-auto space-y-7">
          {/* 1. DATOS E IDENTIDAD */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 pb-2 border-b border-gray-800/80">
              <UserCheck className="w-4 h-4 text-[#EAB308]" /> {t.s1}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                  {t.nombreEstudio}
                </label>
                <input
                  type="text"
                  value={nombreEstudio}
                  onChange={(e) => setNombreEstudio(e.target.value)}
                  placeholder="Nombre comercial"
                  className="w-full bg-[#1A1A1A] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                  {t.titular}
                </label>
                <input
                  type="text"
                  value={titular}
                  onChange={(e) => setTitular(e.target.value)}
                  placeholder="Nombre y apellido"
                  className="w-full bg-[#1A1A1A] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                  {t.matricula}
                </label>
                <input
                  type="text"
                  value={matricula}
                  onChange={(e) => setMatricula(e.target.value)}
                  placeholder={esComercio ? 'N° Ingresos Brutos / Habilitación' : 'Ej. CPAU / CAPBA XX.XXX'}
                  className="w-full bg-[#1A1A1A] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#D4EE36] mb-1.5 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                {t.ubicacionEmpresa}
              </label>
              <input
                type="text"
                value={ubicacionEmpresa}
                onChange={(e) => setUbicacionEmpresa(e.target.value)}
                placeholder="Dirección o enlace de Google Maps de tu local / depósito"
                className="w-full bg-[#1A1A1A] border border-[#D4EE36]/40 focus:border-[#D4EE36] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 outline-none"
              />
            </div>
          </section>

          {/* 2. IDIOMA, PAÍS Y MONEDA */}
          <section className="space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 pb-2 border-b border-gray-800/80">
              <Globe className="w-4 h-4 text-[#EAB308]" /> {t.s2}
            </h3>

            <div className="bg-[#1A1A1A] border border-gray-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <span className="text-xs font-bold text-white flex items-center gap-2">
                  <Languages className="w-4 h-4 text-[#EAB308]" /> {t.idiomaSis}
                </span>
                <span className="text-[11px] text-gray-400">{t.idiomaSub}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: 'ES' as Idioma, title: 'Español', sub: 'Español (LATAM / España)' },
                  { id: 'EN' as Idioma, title: 'English', sub: 'English (International)' },
                  { id: 'PT' as Idioma, title: 'Português', sub: 'Português (Brasil / Portugal)' },
                ].map((lang) => {
                  const activo = idioma === lang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => setIdioma(lang.id)}
                      className={`p-3.5 rounded-xl border text-left flex justify-between items-center cursor-pointer transition-all ${
                        activo
                          ? 'bg-[#EAB308]/10 border-[#EAB308]'
                          : 'bg-[#141414] border-gray-800 hover:border-gray-700'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{lang.title}</div>
                        <div className="text-[11px] text-gray-400 mt-0.5">{lang.sub}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                          activo ? 'bg-[#EAB308] text-black' : 'bg-gray-800 text-gray-300'
                        }`}
                      >
                        {lang.id}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className={`relative ${dropAbierto === 'pais' ? 'z-[200]' : 'z-30'}`}>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">{t.pais}</label>
                <button
                  type="button"
                  onClick={() => setDropAbierto((prev) => (prev === 'pais' ? null : 'pais'))}
                  className="w-full bg-[#1C1C1C] border border-gray-700 hover:border-gray-600 rounded-2xl px-4 py-2.5 text-sm font-bold text-white flex items-center justify-between cursor-pointer"
                >
                  <span>{pais}</span>
                  <ChevronDown className="w-4 h-4 text-gray-400" />
                </button>
                {dropAbierto === 'pais' && (
                  <div className="absolute left-0 right-0 mt-1.5 bg-[#1C1C1C] border border-gray-700 rounded-2xl shadow-2xl py-2 z-[210]">
                    {PAISES_DISPONIBLES.map((pItem) => (
                      <button
                        key={pItem}
                        type="button"
                        onClick={() => {
                          setPais(pItem);
                          setDropAbierto(null);
                        }}
                        className={`w-full px-4 py-2 text-left text-xs font-extrabold hover:bg-white/5 cursor-pointer ${
                          pais === pItem ? 'text-[#D4EE36]' : 'text-white'
                        }`}
                      >
                        {pItem}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className={`relative ${dropAbierto === 'moneda' ? 'z-[200]' : 'z-20'}`}>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                  {t.monedaAgregar}
                </label>
                <button
                  type="button"
                  onClick={() => setDropAbierto((prev) => (prev === 'moneda' ? null : 'moneda'))}
                  className="w-full bg-[#1C1C1C] border border-gray-700 hover:border-gray-600 rounded-2xl px-4 py-2.5 text-sm font-bold text-white flex items-center justify-between cursor-pointer"
                >
                  <span>
                    {monedaPrincipal} — {monedaPrincipalInfo?.nombre || monedaPrincipal}
                  </span>
                  <ChevronDown className="w-4 h-4 text-gray-400" />
                </button>
                {dropAbierto === 'moneda' && (
                  <div className="absolute left-0 right-0 mt-1.5 bg-[#1C1C1C] border border-gray-700 rounded-2xl shadow-2xl py-2 z-[210] max-h-56 overflow-y-auto">
                    {MONEDAS_DISPONIBLES.map((m) => (
                      <button
                        key={m.codigo}
                        type="button"
                        onClick={() => {
                          agregarMoneda(m.codigo);
                          setMonedaPrincipal(m.codigo);
                          setDropAbierto(null);
                        }}
                        className={`w-full px-4 py-2 text-left text-xs font-extrabold hover:bg-white/5 cursor-pointer ${
                          monedaPrincipal === m.codigo ? 'text-[#D4EE36]' : 'text-white'
                        }`}
                      >
                        {m.codigo} — {m.nombre}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-[#1A1A1A] border border-gray-800 rounded-xl p-4 space-y-2.5">
              <div className="text-xs font-bold text-white">Monedas a utilizar en el sistema:</div>
              <div className="flex flex-wrap gap-2 pt-1">
                {monedasActivas.map((cod) => {
                  const info = MONEDAS_DISPONIBLES.find((m) => m.codigo === cod);
                  const esPrincipal = monedaPrincipal === cod;
                  return (
                    <div
                      key={cod}
                      onClick={() => setMonedaPrincipal(cod)}
                      className={`px-3 py-1.5 rounded-xl border text-xs inline-flex items-center gap-2 cursor-pointer ${
                        esPrincipal
                          ? 'bg-[#EAB308]/10 border-[#EAB308] text-[#EAB308]'
                          : 'bg-[#141414] border-gray-700 text-gray-200'
                      }`}
                    >
                      <span className="font-bold">{cod}</span>
                      <span className="text-gray-400">— {info?.nombre || cod}</span>
                      {esPrincipal && (
                        <span className="bg-[#EAB308] text-black px-1.5 py-0.5 rounded text-[10px] font-extrabold">
                          Principal
                        </span>
                      )}
                      {monedasActivas.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            quitarMoneda(cod);
                          }}
                          className="text-gray-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 3. APARIENCIA Y LECTURA */}
          <section className="space-y-4">
            <h3 className="text-sm font-bold text-white pb-2 border-b border-gray-800/80">
              {t.s3}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                  {t.modoPantalla}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setModoPantalla('claro')}
                    className={`py-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                      modoPantalla === 'claro'
                        ? 'bg-[#EAB308]/15 border-[#EAB308] text-white'
                        : 'bg-[#1A1A1A] border-gray-800 text-gray-400'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" /> {t.claro}
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoPantalla('oscuro')}
                    className={`py-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                      modoPantalla === 'oscuro'
                        ? 'bg-[#EAB308]/15 border-[#EAB308] text-white'
                        : 'bg-[#1A1A1A] border-gray-800 text-gray-400'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" /> {t.oscuro}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                  {t.tamanoLetra}
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setTamanoLetra(tamanoLetra === 'estandar' ? 'grande' : 'estandar')
                  }
                  className={`w-full py-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    tamanoLetra === 'grande'
                      ? 'bg-[#EAB308]/15 border-[#EAB308] text-white'
                      : 'bg-[#1A1A1A] border-gray-800 text-white hover:border-gray-700'
                  }`}
                >
                  <Type className="w-3.5 h-3.5 text-[#EAB308]" />
                  {tamanoLetra === 'estandar' ? t.letraStd : t.letraGrande}
                </button>
              </div>
            </div>

            <div className="bg-[#1A1A1A] border border-gray-800 rounded-2xl p-4 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-white flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#EAB308]" /> {t.paleta}
                </span>
                <span className="text-[11px] font-semibold text-gray-400">{t.enVivo}</span>
              </div>

              <div className="space-y-2.5">
                {PALETAS_SISTEMA.map((p) => {
                  const activa = paleta === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPaleta(p.id)}
                      className={`w-full p-4 rounded-2xl border text-left cursor-pointer transition-all flex items-center justify-between gap-4 ${
                        activa
                          ? 'bg-[#EAB308]/15 border-[#EAB308] shadow-md'
                          : 'bg-[#141414] border-gray-800 hover:border-gray-700'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span
                            className={`text-sm font-extrabold ${
                              activa ? 'text-[#EAB308]' : 'text-white'
                            }`}
                          >
                            {p.nombre}
                          </span>
                          {activa && (
                            <span className="bg-[#EAB308] text-black px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold">
                              {t.activa}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-gray-400 mt-1">{p.desc}</div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {p.circulos.map((hex, idx) => (
                          <span
                            key={idx}
                            style={{ backgroundColor: hex }}
                            className="w-6 h-6 rounded-full border border-white/25 shadow-sm"
                          />
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 4. FORMAS DE PAGO (PARA COMERCIO SOLO MUESTRA FORMAS DE PAGO ACORDADAS) */}
          <section className="space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 pb-2 border-b border-gray-800/80">
              <Layers className="w-4 h-4 text-[#EAB308]" /> {esComercio ? t.s4Comercio : t.s4}
            </h3>

            {!esComercio && (
              <>
                <div className="bg-[#1A1A1A] border border-gray-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <span className="text-xs font-bold text-white">{t.etapasTitulo}</span>
                    <button
                      type="button"
                      onClick={restablecerEtapasReales}
                      className="text-[11px] font-bold text-gray-400 hover:text-[#EAB308] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Restablecer etapas originales (7)
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {etapas.map((et, idx) => (
                      <div
                        key={et}
                        className="bg-[#141414] border border-gray-800 rounded-xl px-3 py-2 text-xs inline-flex items-center gap-2"
                      >
                        <span className="text-[#EAB308] font-bold">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <span className="text-white font-semibold">{et}</span>
                        {etapas.length > 1 && (
                          <button
                            type="button"
                            onClick={() => eliminarEtapa(et)}
                            className="text-gray-500 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={nuevaEtapa}
                      onChange={(e) => setNuevaEtapa(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          agregarEtapa();
                        }
                      }}
                      placeholder="Nueva etapa (ej. Interiorismo y Mobiliario)"
                      className="flex-1 bg-[#141414] border border-gray-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-gray-500"
                    />
                    <button
                      type="button"
                      onClick={agregarEtapa}
                      className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      {t.anadir}
                    </button>
                  </div>
                </div>

                <div className="bg-[#1A1A1A] border border-gray-800 rounded-xl p-4 space-y-3">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#EAB308]" /> {t.tipologiasTitulo}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {tipologias.map((tip) => (
                      <span
                        key={tip}
                        className="bg-[#141414] border border-gray-800 rounded-xl px-3 py-1.5 text-xs text-gray-200 inline-flex items-center gap-2"
                      >
                        {tip}
                        {tipologias.length > 1 && (
                          <button
                            type="button"
                            onClick={() => eliminarTipologia(tip)}
                            className="text-gray-500 hover:text-rose-400 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={nuevaTipologia}
                      onChange={(e) => setNuevaTipologia(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          agregarTipologia();
                        }
                      }}
                      placeholder="Nueva tipología (ej. Diseño de Exteriores)"
                      className="flex-1 bg-[#141414] border border-gray-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-gray-500"
                    />
                    <button
                      type="button"
                      onClick={agregarTipologia}
                      className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      {t.anadir}
                    </button>
                  </div>
                </div>
              </>
            )}

            <div className="bg-[#1A1A1A] border border-gray-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-[#EAB308]" /> {t.formasPagoTitulo}
                </span>
                <button
                  type="button"
                  onClick={restablecerFormasPago}
                  className="text-[11px] font-bold text-gray-400 hover:text-[#EAB308] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Restablecer formas de pago
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {formasPago.map((fp) => (
                  <span
                    key={fp}
                    className="bg-[#141414] border border-gray-800 rounded-xl px-3 py-1.5 text-xs text-gray-200 inline-flex items-center gap-2"
                  >
                    {fp}
                    {formasPago.length > 1 && (
                      <button
                        type="button"
                        onClick={() => eliminarFormaPago(fp)}
                        className="text-gray-500 hover:text-rose-400 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={nuevaFormaPago}
                  onChange={(e) => setNuevaFormaPago(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      agregarFormaPago();
                    }
                  }}
                  placeholder="Nueva forma de pago (ej. Transferencia 45 días / E-Cheq)"
                  className="flex-1 bg-[#141414] border border-gray-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-gray-500"
                />
                <button
                  type="button"
                  onClick={agregarFormaPago}
                  className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  {t.anadir}
                </button>
              </div>
            </div>
          </section>

          {/* 5. RESPALDO */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 pb-2 border-b border-gray-800/80">
              <Shield className="w-4 h-4 text-[#EAB308]" /> {t.s5}
            </h3>

            <div className="bg-[#1A1A1A] border border-gray-800 rounded-xl p-4 flex flex-wrap justify-between items-center gap-4">
              <div className="max-w-md text-xs text-gray-400">
                Descargá una copia completa en formato .JSON con todos los datos de tu cuenta.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={descargando}
                  onClick={descargarRespaldo}
                  className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {descargando ? 'Generando...' : 'Descargar respaldo (.JSON)'}
                </button>
                <label className="border border-[#EAB308]/50 hover:bg-[#EAB308]/10 text-[#EAB308] px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Restaurar respaldo
                  <input type="file" accept=".json" onChange={restaurarRespaldo} className="hidden" />
                </label>
              </div>
            </div>
          </section>

          {/* 6. SEGURIDAD PIN DE FINANZAS Y FACTURACIÓN ELECTRÓNICA */}
          {esTitularSesion && (
            <section className="space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2 pb-2 border-b border-gray-800/80">
                <KeyRound className="w-4 h-4 text-[#EAB308]" /> 6. Seguridad de Finanzas (PIN) y Facturación Electrónica
              </h3>

              <div className="bg-[#1A1A1A] border border-gray-800 rounded-xl p-4 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#EAB308] mb-1.5">
                      PIN acceso a Finanzas (4 dígitos)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={pinFinanzas}
                      onChange={(e) =>
                        setPinFinanzas(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder="Ej. 1234 (vacío = libre)"
                      className="w-full bg-[#141414] border border-[#EAB308]/40 rounded-xl px-3.5 py-2.5 text-sm font-extrabold tracking-widest text-white placeholder-gray-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      CUIT (Emisor)
                    </label>
                    <input
                      type="text"
                      value={cuitEstudio}
                      onChange={(e) => setCuitEstudio(e.target.value)}
                      placeholder="30-XXXXXXXX-X"
                      className="w-full bg-[#141414] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Inicio de Actividades
                    </label>
                    <input
                      type="text"
                      value={inicioActividades}
                      onChange={(e) => setInicioActividades(e.target.value)}
                      placeholder="DD/MM/AAAA"
                      className="w-full bg-[#141414] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      CBU Bancario (Obligatorio para FCE MiPyME)
                    </label>
                    <input
                      type="text"
                      maxLength={22}
                      value={cbuEstudio}
                      onChange={(e) =>
                        setCbuEstudio(e.target.value.replace(/\D/g, '').slice(0, 22))
                      }
                      placeholder="22 dígitos del CBU bancario"
                      className="w-full bg-[#141414] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm text-white font-mono placeholder-gray-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Alias CBU (Opcional)
                    </label>
                    <input
                      type="text"
                      value={aliasEstudio}
                      onChange={(e) => setAliasEstudio(e.target.value)}
                      placeholder="Alias bancario"
                      className="w-full bg-[#141414] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500"
                    />
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 7. NOTIFICACIONES / RECORDATORIOS (SONIDO Y VOLUMEN DE ALARMA) */}
          <section className="space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 pb-2 border-b border-gray-800/80">
              <Bell className="w-4 h-4 text-[#D4EE36]" /> 7. Notificaciones / Recordatorios y Alarma Sonora
            </h3>

            <div className="bg-[#1A1A1A] border border-gray-800 rounded-xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-white">
                    Alarma sonora continua al recibir nuevos pedidos o consultas
                  </div>
                  <div className="text-[11px] text-gray-400 mt-0.5">
                    Suena de forma repetida hasta que detengas la alerta o ingreses a responder
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const next = !sonidoAlarmaActivo;
                    setSonidoAlarmaActivo(next);
                    if (next) reproducirAlarmaPotente(volumenAlarma || 100, tonoAlarma);
                  }}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                    sonidoAlarmaActivo
                      ? 'bg-[#D4EE36] border-[#D4EE36] text-black'
                      : 'bg-[#141414] border-gray-700 text-rose-400'
                  }`}
                >
                  {sonidoAlarmaActivo ? (
                    <>
                      <Volume2 className="w-4 h-4" /> Sonido Activado
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-4 h-4" /> Silenciado
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-800">
                {/* Selector de sonido uniforme para Empresa y Comercio */}
                <div className={`relative ${dropAbierto === 'tono' ? 'z-[200]' : 'z-30'}`}>
                  <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                    Tipo de sonido de alarma
                  </label>
                  <button
                    type="button"
                    onClick={() => setDropAbierto((prev) => (prev === 'tono' ? null : 'tono'))}
                    className="w-full bg-[#1C1C1C] border border-gray-700 hover:border-gray-600 rounded-2xl px-4 py-2.5 text-xs font-bold text-white flex items-center justify-between cursor-pointer"
                  >
                    <span className="truncate">{tonoActualInfo?.nombre}</span>
                    <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  </button>
                  {dropAbierto === 'tono' && (
                    <div className="absolute left-0 right-0 bottom-full mb-1.5 bg-[#1C1C1C] border border-gray-700 rounded-2xl shadow-2xl py-2 z-[210]">
                      {TONOS_ALARMA_DISPONIBLES.map((tn) => (
                        <button
                          key={tn.id}
                          type="button"
                          onClick={() => {
                            setTonoAlarma(tn.id);
                            setDropAbierto(null);
                            reproducirAlarmaPotente(volumenAlarma || 100, tn.id);
                          }}
                          className={`w-full px-4 py-2 text-left text-xs font-extrabold hover:bg-white/5 cursor-pointer ${
                            tonoAlarma === tn.id ? 'text-[#D4EE36]' : 'text-white'
                          }`}
                        >
                          {tn.nombre}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Control de volumen + Botón Probar */}
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-xs font-semibold text-gray-300">
                      Volumen de alarma: <strong className="text-[#D4EE36]">{volumenAlarma}%</strong>
                    </label>
                    <button
                      type="button"
                      onClick={() => reproducirAlarmaPotente(volumenAlarma || 100, tonoAlarma)}
                      className="px-2.5 py-1 rounded-lg bg-[#EAB308] hover:bg-[#CA9A04] text-black text-[11px] font-extrabold cursor-pointer"
                    >
                      Probar sonido ahora
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={sonidoAlarmaActivo ? volumenAlarma : 0}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setVolumenAlarma(val);
                      if (val > 0 && !sonidoAlarmaActivo) setSonidoAlarmaActivo(true);
                    }}
                    className="w-full accent-[#D4EE36] cursor-pointer mt-2"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* PIE FIJO */}
        <div className="px-6 py-4 bg-[#101010] border-t border-gray-800 flex justify-between items-center">
          <div>
            {toast && (
              <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> {toast}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-gray-700 hover:bg-gray-800 text-xs font-semibold text-gray-200 cursor-pointer"
            >
              {t.cerrar}
            </button>
            <button
              type="button"
              onClick={guardarAjustes}
              className="bg-[#EAB308] hover:bg-[#CA9A04] text-black px-5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> {t.guardar}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}