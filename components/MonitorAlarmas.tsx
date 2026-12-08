"use client";

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { determinarRolB2B } from '@/components/AuthGate';
import {
  Bell,
  X,
  Volume2,
  ArrowRight,
  Store,
  VolumeX,
  MessageSquare,
} from 'lucide-react';

export type TipoTonoAlarma =
  | 'cristal'
  | 'marimba'
  | 'campana'
  | 'radar'
  | 'chime'
  | 'urgente';

let audioCtxGlobal: AudioContext | null = null;
const wavCachePorTono: Partial<Record<TipoTonoAlarma, string>> = {};

function obtenerAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtxGlobal) {
    audioCtxGlobal = new AudioCtx();
  }
  if (audioCtxGlobal.state === 'suspended') {
    audioCtxGlobal.resume().catch(() => {});
  }
  return audioCtxGlobal;
}

interface NotaSinte {
  freq: number;
  inicio: number;
  dur: number;
  armonico2?: number;
  armonico3?: number;
}

const PARTITURAS_TONOS: Record<TipoTonoAlarma, NotaSinte[]> = {
  cristal: [
    { freq: 1046.5, inicio: 0.0, dur: 0.35, armonico2: 2093.0 },
    { freq: 1318.51, inicio: 0.11, dur: 0.4, armonico2: 2637.0 },
    { freq: 1567.98, inicio: 0.22, dur: 0.55, armonico2: 3135.96 },
  ],
  marimba: [
    { freq: 587.33, inicio: 0.0, dur: 0.24, armonico2: 2349.32 },
    { freq: 880.0, inicio: 0.16, dur: 0.38, armonico2: 3520.0 },
  ],
  campana: [
    { freq: 987.77, inicio: 0.0, dur: 0.45, armonico2: 1975.53, armonico3: 2963.3 },
    { freq: 783.99, inicio: 0.32, dur: 0.65, armonico2: 1567.98, armonico3: 2351.97 },
  ],
  radar: [
    { freq: 1174.66, inicio: 0.0, dur: 0.22, armonico2: 2349.32 },
    { freq: 1174.66, inicio: 0.26, dur: 0.36, armonico2: 2349.32 },
  ],
  chime: [
    { freq: 880.0, inicio: 0.0, dur: 0.3, armonico2: 1760.0 },
    { freq: 1108.73, inicio: 0.14, dur: 0.32, armonico2: 2217.46 },
    { freq: 1318.51, inicio: 0.28, dur: 0.5, armonico2: 2637.0 },
  ],
  urgente: [
    { freq: 880.0, inicio: 0.0, dur: 0.18, armonico2: 1760.0 },
    { freq: 1174.66, inicio: 0.2, dur: 0.22, armonico2: 2349.32 },
    { freq: 880.0, inicio: 0.46, dur: 0.18, armonico2: 1760.0 },
    { freq: 1318.51, inicio: 0.66, dur: 0.32, armonico2: 2637.0 },
  ],
};

function obtenerWavParaTono(tono: TipoTonoAlarma): string {
  if (wavCachePorTono[tono]) return wavCachePorTono[tono]!;
  if (typeof window === 'undefined') return '';

  const notas = PARTITURAS_TONOS[tono] || PARTITURAS_TONOS.cristal;
  const duracionTotal = Math.max(...notas.map((n) => n.inicio + n.dur)) + 0.05;
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * duracionTotal);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const escribirStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  escribirStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  escribirStr(8, 'WAVE');
  escribirStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  escribirStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let muestra = 0;

    for (const n of notas) {
      if (t >= n.inicio && t <= n.inicio + n.dur) {
        const dt = t - n.inicio;
        const ataque = Math.min(1, dt / 0.012);
        const decaimiento = Math.exp(-dt * (4.8 / n.dur));
        const env = ataque * decaimiento;

        let onda = Math.sin(2 * Math.PI * n.freq * dt) * 0.72;
        if (n.armonico2) {
          onda += Math.sin(2 * Math.PI * n.armonico2 * dt) * 0.22 * Math.exp(-dt * 8);
        }
        if (n.armonico3) {
          onda += Math.sin(2 * Math.PI * n.armonico3 * dt) * 0.1 * Math.exp(-dt * 12);
        }
        muestra += onda * env;
      }
    }

    const clamped = Math.max(-0.98, Math.min(0.98, muestra));
    view.setInt16(44 + i * 2, clamped * 32767, true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  wavCachePorTono[tono] = url;
  return url;
}

export function reproducirAlarmaPotente(
  volumenPct = 100,
  tono: TipoTonoAlarma = 'cristal'
) {
  try {
    if (volumenPct <= 0 || typeof window === 'undefined') return;
    const volNormalizado = Math.min(1.0, Math.max(0.08, volumenPct / 100));

    const wavUrl = obtenerWavParaTono(tono);
    if (wavUrl) {
      const audioEl = new Audio(wavUrl);
      audioEl.volume = volNormalizado;
      audioEl.play().catch(() => {
        const ctx = obtenerAudioContext();
        if (!ctx) return;
        const notas = PARTITURAS_TONOS[tono] || PARTITURAS_TONOS.cristal;
        const ahora = ctx.currentTime;
        notas.forEach((n) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(n.freq, ahora + n.inicio);
          gain.gain.setValueAtTime(0.001, ahora + n.inicio);
          gain.gain.linearRampToValueAtTime(volNormalizado * 0.85, ahora + n.inicio + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, ahora + n.inicio + n.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ahora + n.inicio);
          osc.stop(ahora + n.inicio + n.dur + 0.02);
        });
      });
    }
  } catch {}
}

function mostrarNotificacionNativa(titulo: string, cuerpo: string, tag: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const opciones: any = {
    body: cuerpo,
    icon: '/logo-mb.png',
    badge: '/logo-mb.png',
    tag,
    renotify: true,
    requireInteraction: true,
    vibrate: [500, 200, 500, 200, 700],
  };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then((reg) => reg.showNotification(titulo, opciones))
      .catch(() => new Notification(titulo, opciones));
  } else {
    new Notification(titulo, opciones);
  }
}

export default function MonitorAlarmas() {
  const router = useRouter();
  const [alertaActiva, setAlertaActiva] = useState<any | null>(null);
  const [nuevaCompulsaAlerta, setNuevaCompulsaAlerta] = useState<any | null>(null);
  const [alertaEmpresaB2B, setAlertaEmpresaB2B] = useState<{
    id: string;
    tipo: 'consulta' | 'cotizacion';
    titulo: string;
    detalle: string;
    solicitudId: string;
    aclaracionId?: string;
  } | null>(null);

  const sonidoHabilitadoRef = useRef(true);
  const volumenAlarmaRef = useRef(100);
  const tonoAlarmaRef = useRef<TipoTonoAlarma>('cristal');
  const alertaActivaRef = useRef<any | null>(null);
  const nuevaCompulsaAlertaRef = useRef<any | null>(null);
  const alertaEmpresaB2BRef = useRef<any | null>(null);
  const intervaloSonidoRef = useRef<NodeJS.Timeout | null>(null);
  const intervaloAlarmaCompulsaRef = useRef<NodeJS.Timeout | null>(null);
  const intervaloAlarmaEmpresaRef = useRef<NodeJS.Timeout | null>(null);
  const idsNotificadosRef = useRef<Set<string>>(new Set());
  const primeraCargaComercioRef = useRef(true);

  useEffect(() => {
    alertaActivaRef.current = alertaActiva;
  }, [alertaActiva]);

  useEffect(() => {
    nuevaCompulsaAlertaRef.current = nuevaCompulsaAlerta;
  }, [nuevaCompulsaAlerta]);

  useEffect(() => {
    alertaEmpresaB2BRef.current = alertaEmpresaB2B;
  }, [alertaEmpresaB2B]);

  const sincronizarConfigAlarma = () => {
    try {
      const savedSonido = localStorage.getItem('obraclick_alarma_sonido');
      sonidoHabilitadoRef.current = savedSonido !== '0';

      const savedVol = localStorage.getItem('obraclick_alarma_volumen');
      volumenAlarmaRef.current = savedVol !== null ? Number(savedVol) : 100;

      const savedTono = localStorage.getItem('obraclick_alarma_tono') as TipoTonoAlarma | null;
      if (savedTono && PARTITURAS_TONOS[savedTono]) {
        tonoAlarmaRef.current = savedTono;
      } else {
        tonoAlarmaRef.current = 'cristal';
      }
    } catch {}
  };

  useEffect(() => {
    sincronizarConfigAlarma();

    const desbloquearAudio = () => {
      obtenerAudioContext();
      obtenerWavParaTono(tonoAlarmaRef.current);
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
      if (
        (nuevaCompulsaAlertaRef.current || alertaEmpresaB2BRef.current) &&
        sonidoHabilitadoRef.current
      ) {
        reproducirAlarmaPotente(volumenAlarmaRef.current, tonoAlarmaRef.current);
      }
    };

    window.addEventListener('mb_ajustes_actualizados', sincronizarConfigAlarma);
    window.addEventListener('pointerdown', desbloquearAudio, { passive: true });
    window.addEventListener('keydown', desbloquearAudio, { passive: true });
    return () => {
      window.removeEventListener('mb_ajustes_actualizados', sincronizarConfigAlarma);
      window.removeEventListener('pointerdown', desbloquearAudio);
      window.removeEventListener('keydown', desbloquearAudio);
    };
  }, []);

  const formatearFecha = (fechaStr: string | null) => {
    if (!fechaStr) return '—';
    const partes = fechaStr.split('-');
    return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : fechaStr;
  };

  const detenerSonido = () => {
    if (intervaloSonidoRef.current) {
      clearInterval(intervaloSonidoRef.current);
      intervaloSonidoRef.current = null;
    }
  };

  const detenerAlarmaCompulsa = () => {
    if (intervaloAlarmaCompulsaRef.current) {
      clearInterval(intervaloAlarmaCompulsaRef.current);
      intervaloAlarmaCompulsaRef.current = null;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(0);
    }
    setNuevaCompulsaAlerta(null);
  };

  const detenerAlarmaEmpresaB2B = () => {
    if (intervaloAlarmaEmpresaRef.current) {
      clearInterval(intervaloAlarmaEmpresaRef.current);
      intervaloAlarmaEmpresaRef.current = null;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(0);
    }
    if (alertaEmpresaB2BRef.current?.id) {
      sessionStorage.setItem(alertaEmpresaB2BRef.current.id, '1');
    }
    setAlertaEmpresaB2B(null);
  };

  const dispararAlarmaContinuaCompulsa = (sol: any, firmaEvento: string) => {
    if (!sol?.id) return;
    if (idsNotificadosRef.current.has(firmaEvento)) return;
    idsNotificadosRef.current.add(firmaEvento);

    setNuevaCompulsaAlerta(sol);
    window.dispatchEvent(new Event('obraclick_actualizar_compulsas'));

    if (sonidoHabilitadoRef.current && volumenAlarmaRef.current > 0) {
      reproducirAlarmaPotente(volumenAlarmaRef.current, tonoAlarmaRef.current);
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([500, 200, 500, 200, 700]);
    }

    if (intervaloAlarmaCompulsaRef.current) {
      clearInterval(intervaloAlarmaCompulsaRef.current);
    }
    intervaloAlarmaCompulsaRef.current = setInterval(() => {
      if (sonidoHabilitadoRef.current && volumenAlarmaRef.current > 0) {
        reproducirAlarmaPotente(volumenAlarmaRef.current, tonoAlarmaRef.current);
      }
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([500, 200, 500]);
      }
    }, 2200);

    mostrarNotificacionNativa(
      `NUEVO PEDIDO DE COTIZACIÓN (${sol.rubro})`,
      `Entrega: ${sol.zona_entrega} · Listo para cotizar.`,
      firmaEvento
    );
  };

  const dispararAlertaEmpresaB2B = (
    uniqueKey: string,
    tipo: 'consulta' | 'cotizacion',
    titulo: string,
    detalle: string,
    solicitudId: string,
    aclaracionId?: string
  ) => {
    if (sessionStorage.getItem(uniqueKey) || idsNotificadosRef.current.has(uniqueKey)) return;
    idsNotificadosRef.current.add(uniqueKey);

    setAlertaEmpresaB2B({ id: uniqueKey, tipo, titulo, detalle, solicitudId, aclaracionId });
    window.dispatchEvent(new Event('obraclick_actualizar_compulsas'));

    if (sonidoHabilitadoRef.current && volumenAlarmaRef.current > 0) {
      reproducirAlarmaPotente(volumenAlarmaRef.current, tonoAlarmaRef.current);
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([400, 150, 400]);
    }

    if (intervaloAlarmaEmpresaRef.current) {
      clearInterval(intervaloAlarmaEmpresaRef.current);
    }
    intervaloAlarmaEmpresaRef.current = setInterval(() => {
      if (sonidoHabilitadoRef.current && volumenAlarmaRef.current > 0) {
        reproducirAlarmaPotente(volumenAlarmaRef.current, tonoAlarmaRef.current);
      }
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([400, 150, 400]);
      }
    }, 2400);

    mostrarNotificacionNativa(titulo, detalle, uniqueKey);
  };

  const silenciarYDesactivar = async (visita: any) => {
    detenerSonido();
    setAlertaActiva(null);
    if (visita?.id) {
      const key = `alarma_global_${visita.id}_${visita.alarma_fecha}_${visita.alarma_horario}`;
      localStorage.setItem(key, '1');
      await supabase.from('visitas').update({ alarma_activa: false }).eq('id', visita.id);
    }
  };

  const irALaVisitaEnAgenda = async () => {
    if (!alertaActiva) return;
    const visita = alertaActiva;
    await silenciarYDesactivar(visita);
    router.push(`/agenda?visitaId=${visita.id}`);
    window.dispatchEvent(new CustomEvent('abrir-visita-agenda', { detail: visita.id }));
  };

  const irACotizarCompulsa = () => {
    detenerAlarmaCompulsa();
    router.push('/compras?tab=compulsa');
    window.dispatchEvent(new Event('obraclick_actualizar_compulsas'));
  };

  const irAConsultaOCotizacionEmpresa = () => {
    const alerta = alertaEmpresaB2BRef.current;
    detenerAlarmaEmpresaB2B();
    if (!alerta) return;

    const params = new URLSearchParams();
    params.set('tab', 'compulsa');
    if (alerta.solicitudId) params.set('solId', String(alerta.solicitudId));
    if (alerta.aclaracionId) params.set('aclId', String(alerta.aclaracionId));

    router.push(`/compras?${params.toString()}`);

    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('obraclick_abrir_consulta_rfq', {
          detail: {
            solicitudId: alerta.solicitudId,
            aclaracionId: alerta.aclaracionId,
          },
        })
      );
    }, 150);
  };

  // OPTIMIZACIÓN EGRESS: Realtime instantáneo + respaldo liviano cada 30s (solo si la pestaña está visible)
  useEffect(() => {
    const chequearNovedadesB2B = async () => {
      try {
        if (typeof document !== 'undefined' && document.hidden) return;
        const saved = localStorage.getItem('mb_sesion_usuario');
        const user = saved ? JSON.parse(saved) : null;
        if (!user) return;

        const rolDetectado = user.rol_b2b || determinarRolB2B(user.email, user.tipo_acceso);

        if (rolDetectado === 'comercio') {
          const { data: abiertas } = await supabase
            .from('solicitudes_cotizacion')
            .select('id, rubro, zona_entrega, estado, created_at')
            .eq('estado', 'Abierta')
            .order('created_at', { ascending: false })
            .limit(5);

          const lista = abiertas || [];

          if (primeraCargaComercioRef.current) {
            primeraCargaComercioRef.current = false;
            lista.forEach((s: any) => {
              const firma = `sol_${s.id}_${s.rubro}_${s.zona_entrega}`;
              idsNotificadosRef.current.add(firma);
            });
            return;
          }

          for (const sol of lista) {
            const firma = `sol_${sol.id}_${sol.rubro}_${sol.zona_entrega}`;
            if (!idsNotificadosRef.current.has(firma)) {
              dispararAlarmaContinuaCompulsa(sol, firma);
              break;
            }
          }
          return;
        }

        const { data: misSols } = await supabase
          .from('solicitudes_cotizacion')
          .select('id, rubro, empresa_constructora_id, constructora_nombre, aclaraciones')
          .order('created_at', { ascending: false })
          .limit(8);

        const filtradas = (misSols || []).filter((s: any) => {
          if (rolDetectado === 'super_admin') return true;
          if (user.empresa_id && s.empresa_constructora_id) {
            return String(s.empresa_constructora_id) === String(user.empresa_id);
          }
          return (
            user.empresa_nombre &&
            String(s.constructora_nombre || '').toLowerCase() ===
              String(user.empresa_nombre).toLowerCase()
          );
        });

        for (const sol of filtradas) {
          const acls = Array.isArray(sol.aclaraciones) ? sol.aclaraciones : [];
          for (const acl of acls) {
            if (!acl.respuesta) {
              dispararAlertaEmpresaB2B(
                `acl_notificada_${acl.id}`,
                'consulta',
                `Consulta anónima en pedido (${sol.rubro})`,
                `Un comercio preguntó: "${acl.pregunta}"`,
                String(sol.id),
                String(acl.id)
              );
            }
          }
        }

        if (filtradas.length > 0) {
          const idsMias = filtradas.map((s: any) => s.id);
          const { data: cots } = await supabase
            .from('cotizaciones_proveedores')
            .select('id, solicitud_id, comercio_nombre, moneda, total, plazo_entrega, adjudicada')
            .in('solicitud_id', idsMias)
            .order('created_at', { ascending: false })
            .limit(5);

          for (const cot of cots || []) {
            if (!cot.adjudicada) {
              dispararAlertaEmpresaB2B(
                `cot_notificada_${cot.id}`,
                'cotizacion',
                `Nueva cotización recibida de ${cot.comercio_nombre}`,
                `Oferta por ${cot.moneda} $${Number(cot.total || 0).toLocaleString('es-AR')} (${cot.plazo_entrega})`,
                String(cot.solicitud_id)
              );
            }
          }
        }
      } catch {}
    };

    chequearNovedadesB2B();
    // Sondeo de respaldo cada 30 segundos (90% menos consumo que 3s)
    const intB2B = setInterval(chequearNovedadesB2B, 30000);

    const canalRealtime = supabase
      .channel('obraclick-b2b-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'solicitudes_cotizacion' },
        (payload) => {
          const nuevo: any = payload.new;
          if (nuevo?.id && nuevo?.estado === 'Abierta') {
            const saved = localStorage.getItem('mb_sesion_usuario');
            const user = saved ? JSON.parse(saved) : null;
            const rol = user ? user.rol_b2b || determinarRolB2B(user.email, user.tipo_acceso) : '';
            if (rol === 'comercio') {
              const firma = `sol_${nuevo.id}_${nuevo.rubro}_${nuevo.zona_entrega}`;
              dispararAlarmaContinuaCompulsa(nuevo, firma);
              return;
            }
          }
          chequearNovedadesB2B();
          window.dispatchEvent(new Event('obraclick_actualizar_compulsas'));
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'cotizaciones_proveedores' },
        () => {
          chequearNovedadesB2B();
          window.dispatchEvent(new Event('obraclick_actualizar_compulsas'));
        }
      )
      .subscribe();

    return () => {
      clearInterval(intB2B);
      supabase.removeChannel(canalRealtime);
      if (intervaloAlarmaCompulsaRef.current) {
        clearInterval(intervaloAlarmaCompulsaRef.current);
      }
      if (intervaloAlarmaEmpresaRef.current) {
        clearInterval(intervaloAlarmaEmpresaRef.current);
      }
    };
  }, []);

  // Monitor de alarmas de Agenda (cada 60s y solo columnas necesarias)
  useEffect(() => {
    const chequearAlarmas = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const { data: visitas } = await supabase
        .from('visitas')
        .select('id, titulo, proyecto_codigo, proyecto_nombre, fecha, horario, alarma_fecha, alarma_horario, alarma_activa, estado')
        .eq('alarma_activa', true)
        .eq('estado', 'Programada');

      const lista = visitas || [];

      if (alertaActivaRef.current) {
        const sigueVigente = lista.some((v) => v.id === alertaActivaRef.current.id);
        if (!sigueVigente) {
          detenerSonido();
          setAlertaActiva(null);
        }
        return;
      }

      const ahora = new Date();

      for (const v of lista) {
        if (!v.alarma_fecha || !v.alarma_horario) continue;

        const fechaAlarma = new Date(`${v.alarma_fecha}T${v.alarma_horario}:00`);
        const diffMin = (ahora.getTime() - fechaAlarma.getTime()) / 60000;
        const key = `alarma_global_${v.id}_${v.alarma_fecha}_${v.alarma_horario}`;

        if (diffMin >= 0 && diffMin <= 15 && !localStorage.getItem(key)) {
          localStorage.setItem(key, '1');
          setAlertaActiva(v);

          reproducirAlarmaPotente(volumenAlarmaRef.current, tonoAlarmaRef.current);
          let repeticiones = 0;
          detenerSonido();
          intervaloSonidoRef.current = setInterval(() => {
            repeticiones += 1;
            if (repeticiones >= 3) {
              detenerSonido();
              return;
            }
            reproducirAlarmaPotente(volumenAlarmaRef.current, tonoAlarmaRef.current);
          }, 4000);

          mostrarNotificacionNativa(
            `Recordatorio: ${v.titulo}`,
            `${v.proyecto_codigo || ''} · ${v.proyecto_nombre || ''} (${formatearFecha(v.fecha)} ${v.horario} hs)`,
            key
          );
          break;
        }
      }
    };

    chequearAlarmas();
    const intervalo = setInterval(chequearAlarmas, 60000);

    return () => {
      clearInterval(intervalo);
      detenerSonido();
    };
  }, []);

  return (
    <>
      {nuevaCompulsaAlerta && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-[10099] p-4">
          <div className="bg-[#181818] border-2 border-[#D4EE36] shadow-[0_0_50px_rgba(212,238,54,0.45)] rounded-3xl p-6 max-w-md w-full space-y-4 animate-pulse">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D4EE36] text-black text-xs font-extrabold uppercase">
                <Store className="w-4 h-4" /> Nuevo Pedido de Cotización
              </span>
              <button
                type="button"
                onClick={detenerAlarmaCompulsa}
                className="p-1.5 rounded-full bg-white/10 text-gray-300 hover:text-white cursor-pointer"
                title="Detener alarma"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3 className="text-lg font-extrabold text-white">
                Pedido en tu zona · {nuevaCompulsaAlerta.rubro}
              </h3>
              <p className="text-xs text-gray-300 mt-1">
                Entrega: <strong className="text-[#D4EE36]">{nuevaCompulsaAlerta.zona_entrega}</strong>
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={irACotizarCompulsa}
                className="flex-1 bg-[#D4EE36] hover:bg-[#c3de28] text-black py-3 px-4 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                Detener y Cotizar Ahora <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={detenerAlarmaCompulsa}
                className="px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <VolumeX className="w-4 h-4" /> Parar Alarma
              </button>
            </div>
          </div>
        </div>
      )}

      {alertaEmpresaB2B && (
        <div
          onClick={irAConsultaOCotizacionEmpresa}
          className="fixed top-6 right-6 bg-[#181818] hover:bg-[#222222] border-2 border-[#D4EE36] shadow-[0_0_35px_rgba(212,238,54,0.35)] rounded-2xl p-4 flex items-start gap-3.5 z-[10095] max-w-sm animate-bounce cursor-pointer"
        >
          <div className="w-10 h-10 rounded-full bg-[#D4EE36]/20 text-[#D4EE36] flex items-center justify-center flex-shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-extrabold uppercase text-[#D4EE36]">
              {alertaEmpresaB2B.tipo === 'consulta'
                ? 'Consulta técnica de Comercio'
                : 'Nueva Oferta Recibida'}
            </div>
            <div className="text-sm font-bold text-white mt-0.5">{alertaEmpresaB2B.titulo}</div>
            <div className="text-xs text-gray-300 mt-0.5">{alertaEmpresaB2B.detalle}</div>
            <div className="inline-flex items-center gap-1 mt-2 text-xs font-extrabold text-[#D4EE36]">
              Ver y responder ahora <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              detenerAlarmaEmpresaB2B();
            }}
            title="Silenciar alarma"
            className="text-gray-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {alertaActiva && (
        <div
          onClick={irALaVisitaEnAgenda}
          className="fixed top-6 right-6 bg-[#1A1A1A] hover:bg-[#222222] border border-[#EAB308] shadow-2xl rounded-2xl p-4 flex items-start gap-3.5 z-[100] max-w-sm animate-bounce cursor-pointer transition-colors"
        >
          <div className="w-10 h-10 rounded-full bg-[#EAB308]/20 text-[#EAB308] flex items-center justify-center flex-shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-[#EAB308]">
              <Volume2 className="w-3.5 h-3.5" /> Recordatorio de Visita
            </div>
            <div className="text-sm font-bold text-white mt-0.5 truncate">{alertaActiva.titulo}</div>
            <div className="text-xs text-gray-400 mt-0.5">
              {formatearFecha(alertaActiva.fecha)} · {alertaActiva.horario} hs
            </div>
            <div className="inline-flex items-center gap-1 mt-2 text-xs font-bold text-[#EAB308]">
              Ver visita en Agenda <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              silenciarYDesactivar(alertaActiva);
            }}
            className="text-gray-400 hover:text-white cursor-pointer"
            title="Silenciar y cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
}