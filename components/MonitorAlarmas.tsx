"use client";

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Bell, X, Volume2, ArrowRight, Store, VolumeX } from 'lucide-react';

function reproducirSonidoAlarma(intenso = false) {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    const notas = intenso ? [987.77, 1318.51, 987.77, 1567.98] : [880, 1108.73, 1318.51];
    notas.forEach((frecuencia, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = intenso ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(frecuencia, ctx.currentTime + i * 0.16);

      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(intenso ? 0.35 : 0.25, ctx.currentTime + i * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.16 + 0.32);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime + i * 0.16);
      osc.stop(ctx.currentTime + i * 0.16 + 0.34);
    });
  } catch {
    // Silencioso si el navegador bloqueó audio antes de interacción
  }
}

export default function MonitorAlarmas() {
  const router = useRouter();
  const [alertaActiva, setAlertaActiva] = useState<any | null>(null);
  const [nuevaCompulsaAlerta, setNuevaCompulsaAlerta] = useState<any | null>(null);

  const alertaActivaRef = useRef<any | null>(null);
  const intervaloSonidoRef = useRef<NodeJS.Timeout | null>(null);
  const intervaloAlarmaCompulsaRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    alertaActivaRef.current = alertaActiva;
  }, [alertaActiva]);

  // Solicitar permiso de notificaciones flotantes del sistema operativo apenas entra
  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    }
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
    if (nuevaCompulsaAlerta?.id) {
      localStorage.setItem(`compulsa_vista_${nuevaCompulsaAlerta.id}`, '1');
    }
    setNuevaCompulsaAlerta(null);
  };

  const dispararAlarmaContinuaCompulsa = (sol: any) => {
    if (!sol?.id) return;
    const keyVista = `compulsa_vista_${sol.id}`;
    if (localStorage.getItem(keyVista)) return;

    setNuevaCompulsaAlerta(sol);

    // Sonido continuo y vibración cada 2.5 segundos hasta que el comercio la pare manualmente
    reproducirSonidoAlarma(true);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([400, 200, 400, 200, 600]);
    }

    if (intervaloAlarmaCompulsaRef.current) {
      clearInterval(intervaloAlarmaCompulsaRef.current);
    }
    intervaloAlarmaCompulsaRef.current = setInterval(() => {
      reproducirSonidoAlarma(true);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([400, 200, 400]);
      }
    }, 2500);

    // Notificación flotante del sistema (visible incluso con app minimizada o en segundo plano)
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      const cantItems = Array.isArray(sol.items) ? sol.items.length : 0;
      const tituloNotif = `🚨 NUEVO PEDIDO DE COTIZACIÓN (${sol.rubro})`;
      const opcionesNotif: any = {
        body: `Zona: ${sol.zona_entrega} · ${cantItems} materiales listos para cotizar. Tocá para abrir.`,
        icon: '/logo-mb.png',
        badge: '/logo-mb.png',
        tag: `rfq-${sol.id}`,
        renotify: true,
        requireInteraction: true,
        vibrate: [400, 200, 400, 200, 600],
      };

      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(tituloNotif, opcionesNotif))
          .catch(() => new Notification(tituloNotif, opcionesNotif));
      } else {
        new Notification(tituloNotif, opcionesNotif);
      }
    }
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
    router.push('/compras?tab=portal_comercio');
  };

  // Monitor de nuevas compulsas para comercios (Realtime + Polling de respaldo cada 10s)
  useEffect(() => {
    const chequearNuevasCompulsas = async () => {
      try {
        const saved = localStorage.getItem('mb_sesion_usuario');
        const user = saved ? JSON.parse(saved) : null;
        if (!user || user.rol_b2b !== 'comercio') return;

        const { data: abiertas } = await supabase
          .from('solicitudes_cotizacion')
          .select('*')
          .eq('estado', 'Abierta')
          .order('created_at', { ascending: false })
          .limit(3);

        for (const sol of abiertas || []) {
          if (!localStorage.getItem(`compulsa_vista_${sol.id}`)) {
            dispararAlarmaContinuaCompulsa(sol);
            break;
          }
        }
      } catch {
        // Silencioso
      }
    };

    chequearNuevasCompulsas();
    const intCompulsas = setInterval(chequearNuevasCompulsas, 10000);

    const canalRealtime = supabase
      .channel('nuevas-compulsas-b2b')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'solicitudes_cotizacion' },
        (payload) => {
          const saved = localStorage.getItem('mb_sesion_usuario');
          const user = saved ? JSON.parse(saved) : null;
          if (user?.rol_b2b === 'comercio' && payload.new) {
            dispararAlarmaContinuaCompulsa(payload.new);
          }
        }
      )
      .subscribe();

    return () => {
      clearInterval(intCompulsas);
      supabase.removeChannel(canalRealtime);
      if (intervaloAlarmaCompulsaRef.current) {
        clearInterval(intervaloAlarmaCompulsaRef.current);
      }
    };
  }, []);

  // Monitor de alarmas de Agenda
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

          reproducirSonidoAlarma(false);
          let repeticiones = 0;
          detenerSonido();
          intervaloSonidoRef.current = setInterval(() => {
            repeticiones += 1;
            if (repeticiones >= 3) {
              detenerSonido();
              return;
            }
            reproducirSonidoAlarma(false);
          }, 4000);

          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(`Recordatorio: ${v.titulo}`, {
              body: `${v.proyecto_codigo || ''} · ${v.proyecto_nombre || ''} (${formatearFecha(v.fecha)} ${v.horario} hs)`,
            });
          }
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
      {/* ALERTA FLOTANTE CONTINUA PARA COMERCIOS POR NUEVA COMPULSA DE PRECIOS */}
      {nuevaCompulsaAlerta && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-[10099] p-4">
          <div className="bg-[#181818] border-2 border-[#D4EE36] shadow-[0_0_50px_rgba(212,238,54,0.45)] rounded-3xl p-6 max-w-md w-full space-y-4 animate-pulse">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D4EE36] text-black text-xs font-extrabold uppercase">
                <Store className="w-4 h-4" /> Nueva Compulsa / Pedido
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
                Pedido de Cotización · {nuevaCompulsaAlerta.rubro}
              </h3>
              <p className="text-xs text-gray-300 mt-1">
                Zona de entrega: <strong className="text-[#D4EE36]">{nuevaCompulsaAlerta.zona_entrega}</strong> ·{' '}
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

      {/* RECORDATORIO DE AGENDA */}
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