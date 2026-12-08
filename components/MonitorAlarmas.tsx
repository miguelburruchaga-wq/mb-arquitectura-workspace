"use client";

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  Bell,
  X,
  Volume2,
  ArrowRight,
  Store,
  VolumeX,
  MessageSquare,
} from 'lucide-react';

// Instancia única de AudioContext desbloqueada con la interacción del usuario
let audioCtxGlobal: AudioContext | null = null;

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

function reproducirSirenaAlarma(volumenPct = 85, esAlarmaFuerte = true) {
  try {
    if (volumenPct <= 0) return;
    const ctx = obtenerAudioContext();
    if (!ctx) return;

    const gananciaMax = Math.min(0.95, Math.max(0.05, (volumenPct / 100) * 0.75));
    const ahora = ctx.currentTime;

    if (esAlarmaFuerte) {
      // Patrón de sirena de alarma de 4 pulsos bien audibles
      const secuencia = [
        { freq: 960, inicio: 0.0, dur: 0.16 },
        { freq: 1280, inicio: 0.18, dur: 0.16 },
        { freq: 960, inicio: 0.36, dur: 0.16 },
        { freq: 1440, inicio: 0.54, dur: 0.28 },
      ];

      secuencia.forEach((paso) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(paso.freq, ahora + paso.inicio);

        gain.gain.setValueAtTime(0.001, ahora + paso.inicio);
        gain.gain.exponentialRampToValueAtTime(gananciaMax, ahora + paso.inicio + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, ahora + paso.inicio + paso.dur);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(ahora + paso.inicio);
        osc.stop(ahora + paso.inicio + paso.dur + 0.01);
      });
    } else {
      const notas = [880, 1108.73, 1318.51];
      notas.forEach((frecuencia, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(frecuencia, ahora + i * 0.16);
        gain.gain.setValueAtTime(0.001, ahora + i * 0.16);
        gain.gain.exponentialRampToValueAtTime(gananciaMax * 0.6, ahora + i * 0.16 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, ahora + i * 0.16 + 0.32);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ahora + i * 0.16);
        osc.stop(ahora + i * 0.16 + 0.34);
      });
    }
  } catch {
    // Silencioso
  }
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
  } | null>(null);

  // Control de sonido y volumen de alarma para Comercios
  const [esComercioActivo, setEsComercioActivo] = useState(false);
  const [sonidoHabilitado, setSonidoHabilitado] = useState(true);
  const [volumenAlarma, setVolumenAlarma] = useState(85);
  const [panelVolumenAbierto, setPanelVolumenAbierto] = useState(false);

  const sonidoHabilitadoRef = useRef(true);
  const volumenAlarmaRef = useRef(85);
  const alertaActivaRef = useRef<any | null>(null);
  const intervaloSonidoRef = useRef<NodeJS.Timeout | null>(null);
  const intervaloAlarmaCompulsaRef = useRef<NodeJS.Timeout | null>(null);
  const idsNotificadosRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    alertaActivaRef.current = alertaActiva;
  }, [alertaActiva]);

  useEffect(() => {
    sonidoHabilitadoRef.current = sonidoHabilitado;
  }, [sonidoHabilitado]);

  useEffect(() => {
    volumenAlarmaRef.current = volumenAlarma;
  }, [volumenAlarma]);

  // Cargar preferencias de volumen y desbloquear AudioContext en el primer clic
  useEffect(() => {
    try {
      const savedSonido = localStorage.getItem('obraclick_alarma_sonido');
      if (savedSonido === '0') setSonidoHabilitado(false);
      const savedVol = localStorage.getItem('obraclick_alarma_volumen');
      if (savedVol !== null) setVolumenAlarma(Number(savedVol));

      const userRaw = localStorage.getItem('mb_sesion_usuario');
      const user = userRaw ? JSON.parse(userRaw) : null;
      setEsComercioActivo(user?.rol_b2b === 'comercio');
    } catch {}

    const desbloquearAudio = () => {
      obtenerAudioContext();
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    };

    window.addEventListener('pointerdown', desbloquearAudio, { passive: true });
    window.addEventListener('keydown', desbloquearAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', desbloquearAudio);
      window.removeEventListener('keydown', desbloquearAudio);
    };
  }, []);

  const alternarSilencioAlarma = () => {
    const next = !sonidoHabilitado;
    setSonidoHabilitado(next);
    localStorage.setItem('obraclick_alarma_sonido', next ? '1' : '0');
    if (next) {
      reproducirSirenaAlarma(volumenAlarma, true);
    } else {
      if (intervaloAlarmaCompulsaRef.current) {
        clearInterval(intervaloAlarmaCompulsaRef.current);
        intervaloAlarmaCompulsaRef.current = null;
      }
    }
  };

  const cambiarVolumenAlarma = (nuevoVol: number) => {
    setVolumenAlarma(nuevoVol);
    localStorage.setItem('obraclick_alarma_volumen', String(nuevoVol));
    if (nuevoVol > 0 && !sonidoHabilitado) {
      setSonidoHabilitado(true);
      localStorage.setItem('obraclick_alarma_sonido', '1');
    }
  };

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
    if (nuevaCompulsaAlerta?.id) {
      sessionStorage.setItem(`compulsa_vista_${nuevaCompulsaAlerta.id}`, '1');
    }
    setNuevaCompulsaAlerta(null);
  };

  const dispararAlarmaContinuaCompulsa = (sol: any) => {
    if (!sol?.id) return;
    const keyVista = `compulsa_vista_${sol.id}`;
    if (sessionStorage.getItem(keyVista) || idsNotificadosRef.current.has(keyVista)) return;
    idsNotificadosRef.current.add(keyVista);

    setNuevaCompulsaAlerta(sol);
    window.dispatchEvent(new Event('obraclick_actualizar_compulsas'));

    if (sonidoHabilitadoRef.current && volumenAlarmaRef.current > 0) {
      reproducirSirenaAlarma(volumenAlarmaRef.current, true);
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([500, 200, 500, 200, 700]);
    }

    if (intervaloAlarmaCompulsaRef.current) {
      clearInterval(intervaloAlarmaCompulsaRef.current);
    }
    intervaloAlarmaCompulsaRef.current = setInterval(() => {
      if (sonidoHabilitadoRef.current && volumenAlarmaRef.current > 0) {
        reproducirSirenaAlarma(volumenAlarmaRef.current, true);
      }
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([500, 200, 500]);
      }
    }, 1800);

    const cantItems = Array.isArray(sol.items) ? sol.items.length : 0;
    mostrarNotificacionNativa(
      `NUEVO PEDIDO DE COTIZACIÓN (${sol.rubro})`,
      `Entrega: ${sol.zona_entrega} · ${cantItems} materiales listos para cotizar.`,
      `rfq-${sol.id}`
    );
  };

  const dispararAlertaEmpresaB2B = (
    uniqueKey: string,
    tipo: 'consulta' | 'cotizacion',
    titulo: string,
    detalle: string
  ) => {
    if (sessionStorage.getItem(uniqueKey) || idsNotificadosRef.current.has(uniqueKey)) return;
    idsNotificadosRef.current.add(uniqueKey);
    sessionStorage.setItem(uniqueKey, '1');

    setAlertaEmpresaB2B({ id: uniqueKey, tipo, titulo, detalle });
    window.dispatchEvent(new Event('obraclick_actualizar_compulsas'));

    reproducirSirenaAlarma(85, true);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([400, 150, 400]);
    }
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
    router.push('/compras');
    window.dispatchEvent(new Event('obraclick_actualizar_compulsas'));
  };

  useEffect(() => {
    const chequearNovedadesB2B = async () => {
      try {
        const saved = localStorage.getItem('mb_sesion_usuario');
        const user = saved ? JSON.parse(saved) : null;
        if (!user) return;

        setEsComercioActivo(user.rol_b2b === 'comercio');

        if (user.rol_b2b === 'comercio') {
          const { data: abiertas } = await supabase
            .from('solicitudes_cotizacion')
            .select('*')
            .eq('estado', 'Abierta')
            .order('created_at', { ascending: false })
            .limit(5);

          for (const sol of abiertas || []) {
            if (!sessionStorage.getItem(`compulsa_vista_${sol.id}`)) {
              dispararAlarmaContinuaCompulsa(sol);
              break;
            }
          }
          return;
        }

        const { data: misSols } = await supabase
          .from('solicitudes_cotizacion')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(10);

        const filtradas = (misSols || []).filter((s: any) => {
          if (user.rol_b2b === 'super_admin') return true;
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
                `Un comercio preguntó: "${acl.pregunta}"`
              );
            }
          }
        }

        if (filtradas.length > 0) {
          const idsMias = filtradas.map((s: any) => s.id);
          const { data: cots } = await supabase
            .from('cotizaciones_proveedores')
            .select('*')
            .in('solicitud_id', idsMias)
            .order('created_at', { ascending: false })
            .limit(5);

          for (const cot of cots || []) {
            if (!cot.adjudicada) {
              dispararAlertaEmpresaB2B(
                `cot_notificada_${cot.id}`,
                'cotizacion',
                `Nueva cotización recibida de ${cot.comercio_nombre}`,
                `Oferta por ${cot.moneda} $${Number(cot.total || 0).toLocaleString('es-AR')} (${cot.plazo_entrega})`
              );
            }
          }
        }
      } catch {}
    };

    chequearNovedadesB2B();
    const intB2B = setInterval(chequearNovedadesB2B, 4000);

    const canalRealtime = supabase
      .channel('obraclick-b2b-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'solicitudes_cotizacion' },
        () => {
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
    };
  }, []);

  useEffect(() => {
    const chequearAlarmas = async () => {
      const { data: visitas } = await supabase
        .from('visitas')
        .select('*')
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

          reproducirSirenaAlarma(75, false);
          let repeticiones = 0;
          detenerSonido();
          intervaloSonidoRef.current = setInterval(() => {
            repeticiones += 1;
            if (repeticiones >= 3) {
              detenerSonido();
              return;
            }
            reproducirSirenaAlarma(75, false);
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
    const intervalo = setInterval(chequearAlarmas, 15000);

    return () => {
      clearInterval(intervalo);
      detenerSonido();
    };
  }, []);

  return (
    <>
      {/* CONTROL FLOTANTE DE SONIDO Y VOLUMEN DE ALARMA PARA EL COMERCIO */}
      {esComercioActivo && (
        <div className="fixed bottom-24 xl:bottom-6 left-4 xl:left-72 z-[9000] flex items-center gap-2">
          <div className="bg-[#181818] border border-white/15 shadow-xl rounded-full px-3 py-1.5 flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={alternarSilencioAlarma}
              title={sonidoHabilitado ? 'Silenciar alarma de pedidos' : 'Activar alarma de pedidos'}
              className={`inline-flex items-center gap-1.5 font-extrabold cursor-pointer ${
                sonidoHabilitado && volumenAlarma > 0 ? 'text-[#D4EE36]' : 'text-rose-400'
              }`}
            >
              {sonidoHabilitado && volumenAlarma > 0 ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
              <span>
                {sonidoHabilitado && volumenAlarma > 0
                  ? `Alarma (${volumenAlarma}%)`
                  : 'Alarma Silenciada'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPanelVolumenAbierto((prev) => !prev)}
              className="text-[11px] text-gray-300 hover:text-white underline cursor-pointer pl-1"
            >
              Volumen
            </button>

            {panelVolumenAbierto && (
              <div className="flex items-center gap-2 pl-2 border-l border-white/10">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={sonidoHabilitado ? volumenAlarma : 0}
                  onChange={(e) => cambiarVolumenAlarma(Number(e.target.value))}
                  className="w-24 accent-[#D4EE36] cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => reproducirSirenaAlarma(volumenAlarma || 85, true)}
                  className="px-2 py-0.5 rounded bg-[#D4EE36] text-black text-[10px] font-extrabold cursor-pointer"
                >
                  Probar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 1. ALERTA SONORA CONTINUA PARA COMERCIOS POR NUEVO PEDIDO DE COTIZACIÓN */}
      {nuevaCompulsaAlerta && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-[10099] p-4">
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
                Entrega: <strong className="text-[#D4EE36]">{nuevaCompulsaAlerta.zona_entrega}</strong> ·{' '}
                {(nuevaCompulsaAlerta.items || []).length} materiales solicitados.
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

      {/* 2. ALERTA EN VIVO PARA EMPRESAS POR CONSULTA O COTIZACIÓN DE COMERCIO */}
      {alertaEmpresaB2B && (
        <div
          onClick={() => {
            setAlertaEmpresaB2B(null);
            router.push('/compras');
            window.dispatchEvent(new Event('obraclick_actualizar_compulsas'));
          }}
          className="fixed top-6 right-6 bg-[#181818] hover:bg-[#222222] border-2 border-[#D4EE36] shadow-2xl rounded-2xl p-4 flex items-start gap-3.5 z-[10095] max-w-sm animate-bounce cursor-pointer"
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
              setAlertaEmpresaB2B(null);
            }}
            className="text-gray-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 3. RECORDATORIO DE AGENDA */}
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