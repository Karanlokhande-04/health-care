import { useEffect, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { wsService } from '@/api/websocket';
import { QUERY_KEYS } from '@/config';
import type {
  EmergencyDispatch,
  AppNotification,
  Appointment,
  VitalPoint,
} from '@/types/healthcare';

export function useRealTimeUpdates() {
  const qc = useQueryClient();

  useEffect(() => {
    const handleEvent = (event: {
      type: string;
      payload:
        | EmergencyDispatch
        | AppNotification
        | Appointment
        | VitalPoint
        | { labId: string; status: string; pdfUrl?: string }
        | { prescriptionId: string; status: string }
        | { appointmentId: string; type: string; sentAt: string }
        | { id: string; stage: EmergencyDispatch['stage']; etaMinutes: number; location?: { lat: number; lng: number } }
        | { locationId: string; waitMinutes: number }
        | { message: string; severity: 'info' | 'warning' | 'critical' }
        | { reason: string };
    }) => {
      switch (event.type) {
        case 'emergency_update': {
          qc.setQueryData(QUERY_KEYS.emergency, event.payload);
          qc.invalidateQueries({ queryKey: QUERY_KEYS.notifications });
          break;
        }
        case 'emergency_stage': {
          const { id, stage, etaMinutes, location } = event.payload;
          qc.setQueryData(QUERY_KEYS.emergency, (old: EmergencyDispatch | null) =>
            old && old.id === id ? { ...old, stage, etaMinutes, currentLocation: location } : old
          );
          break;
        }
        case 'notification': {
          qc.setQueryData(QUERY_KEYS.notifications, (old: { items: AppNotification[] } | undefined) => {
            if (!old) return { items: [event.payload], meta: { total: 1, page: 1, limit: 20, totalPages: 1 } };
            return {
              ...old,
              items: [event.payload, ...old.items].slice(0, 100),
              meta: { ...old.meta, total: old.meta.total + 1 },
            };
          });
          break;
        }
        case 'appointment_update': {
          qc.setQueryData(QUERY_KEYS.appointments, (old: { items: Appointment[] } | undefined) => {
            if (!old) return old;
            return {
              ...old,
              items: old.items.map((apt) => (apt.id === event.payload.id ? event.payload : apt)),
            };
          });
          qc.invalidateQueries({ queryKey: QUERY_KEYS.notifications });
          break;
        }
        case 'appointment_reminder': {
          qc.invalidateQueries({ queryKey: QUERY_KEYS.appointments });
          break;
        }
        case 'lab_result': {
          qc.invalidateQueries({ queryKey: QUERY_KEYS.labs });
          qc.invalidateQueries({ queryKey: QUERY_KEYS.notifications });
          break;
        }
        case 'prescription_update': {
          qc.invalidateQueries({ queryKey: QUERY_KEYS.prescriptions });
          qc.invalidateQueries({ queryKey: QUERY_KEYS.notifications });
          break;
        }
        case 'vitals_update': {
          qc.setQueryData(QUERY_KEYS.vitals, (old: { items: VitalPoint[] } | undefined) => {
            if (!old) return { items: [event.payload], meta: { total: 1, page: 1, limit: 20, totalPages: 1 } };
            const exists = old.items.some((v) => v.date === event.payload.date);
            if (exists) {
              return {
                ...old,
                items: old.items.map((v) => (v.date === event.payload.date ? event.payload : v)),
              };
            }
            return {
              ...old,
              items: [event.payload, ...old.items].slice(0, 100),
              meta: { ...old.meta, total: old.meta.total + 1 },
            };
          });
          break;
        }
        case 'wait_time_update': {
          qc.setQueryData(QUERY_KEYS.locations, (old: { items: { id: string; waitMinutes: number }[] } | undefined) => {
            if (!old) return old;
            return {
              ...old,
              items: old.items.map((loc) =>
                loc.id === event.payload.locationId ? { ...loc, waitMinutes: event.payload.waitMinutes } : loc
              ),
            };
          });
          break;
        }
        case 'system_alert': {
          qc.setQueryData(QUERY_KEYS.notifications, (old: { items: AppNotification[] } | undefined) => {
            if (!old) return { items: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } };
            return {
              ...old,
              items: [
                {
                  id: `alert-${Date.now()}`,
                  userId: 'system',
                  title: 'System Alert',
                  message: event.payload.message,
                  type: event.payload.severity === 'critical' ? 'urgent' : event.payload.severity === 'warning' ? 'warning' : 'info',
                  read: false,
                  createdAt: new Date().toISOString(),
                  priority: event.payload.severity === 'critical' ? 'urgent' : 'high',
                },
                ...old.items,
              ].slice(0, 100),
            };
          });
          break;
        }
        case 'auth_required': {
          console.warn('[WS] Auth required:', event.payload.reason);
          window.location.href = '/login';
          break;
        }
      }
    };

    const unsubscribe = wsService.subscribe(handleEvent);
    wsService.connect();

    return () => {
      unsubscribe();
      wsService.disconnect();
    };
  }, [qc]);

  const isConnected = wsService.isConnectedNow();

  const reconnect = useCallback(() => {
    wsService.disconnect();
    wsService.connect();
  }, []);

  const sendMessage = useCallback((data: unknown) => {
    wsService.send(data);
  }, []);

  return { isConnected, reconnect, sendMessage };
}