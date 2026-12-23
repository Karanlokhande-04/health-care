import { APP_CONFIG } from '@/config';
import type {
  EmergencyDispatch,
  AppNotification,
  Appointment,
  VitalPoint,
} from '@/types/healthcare';

type WebSocketEvent =
  | { type: 'emergency_update'; payload: EmergencyDispatch }
  | { type: 'emergency_stage'; payload: { id: string; stage: EmergencyDispatch['stage']; etaMinutes: number; location?: { lat: number; lng: number } } }
  | { type: 'notification'; payload: AppNotification }
  | { type: 'appointment_update'; payload: Appointment }
  | { type: 'appointment_reminder'; payload: { appointmentId: string; type: string; sentAt: string } }
  | { type: 'lab_result'; payload: { labId: string; status: string; pdfUrl?: string } }
  | { type: 'prescription_update'; payload: { prescriptionId: string; status: string } }
  | { type: 'vitals_update'; payload: VitalPoint }
  | { type: 'wait_time_update'; payload: { locationId: string; waitMinutes: number } }
  | { type: 'system_alert'; payload: { message: string; severity: 'info' | 'warning' | 'critical' } }
  | { type: 'auth_required'; payload: { reason: string } };

type EventHandler = (event: WebSocketEvent) => void;

class WebSocketService {
  private ws: WebSocket | null = null;
  private handlers: Set<EventHandler> = new Set();
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelay = 1000;
  private maxReconnectDelay = 30000;
  private url: string;
  private isIntentionalClose = false;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private messageQueue: string[] = [];
  private isConnected = false;
  private connectionListeners: Set<(connected: boolean) => void> = new Set();

  constructor() {
    this.url = APP_CONFIG.wsUrl;
  }

  connect(): void {
    if (this.ws?.readyState === WebSocket.OPEN) return;

    this.isIntentionalClose = false;

    try {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        console.log('[WS] Connected');
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.reconnectDelay = 1000;
        this.notifyConnectionChange(true);
        this.flushMessageQueue();
        this.startHeartbeat();
        this.authenticate();
      };

      this.ws.onmessage = (event) => {
        try {
          const data: WebSocketEvent = JSON.parse(event.data);
          this.handlers.forEach((handler) => {
            try {
              handler(data);
            } catch (error) {
              console.error('[WS] Handler error:', error);
            }
          });
        } catch (error) {
          console.error('[WS] Parse error:', error);
        }
      };

      this.ws.onclose = (event) => {
        console.log('[WS] Closed:', event.code, event.reason);
        this.isConnected = false;
        this.notifyConnectionChange(false);
        this.stopHeartbeat();
        if (!this.isIntentionalClose && this.reconnectAttempts < this.maxReconnectAttempts) {
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = (error) => {
        console.error('[WS] Error:', error);
      };
    } catch (error) {
      console.error('[WS] Connection failed:', error);
      this.scheduleReconnect();
    }
  }

  private authenticate(): void {
    const token = localStorage.getItem('vc_auth_token');
    if (token) {
      this.send({ type: 'auth', token });
    }
  }

  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.send({ type: 'ping', timestamp: Date.now() });
      }
    }, 30000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  private scheduleReconnect(): void {
    const delay = Math.min(this.reconnectDelay * Math.pow(1.5, this.reconnectAttempts), this.maxReconnectDelay);
    this.reconnectAttempts++;
    console.log(`[WS] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);
    setTimeout(() => {
      if (!this.isIntentionalClose) {
        this.connect();
      }
    }, delay);
  }

  private flushMessageQueue(): void {
    while (this.messageQueue.length > 0 && this.ws?.readyState === WebSocket.OPEN) {
      const message = this.messageQueue.shift();
      if (message) {
        this.ws.send(message);
      }
    }
  }

  disconnect(): void {
    this.isIntentionalClose = true;
    this.stopHeartbeat();
    this.ws?.close(1000, 'Intentional close');
    this.ws = null;
    this.isConnected = false;
    this.notifyConnectionChange(false);
  }

  send(data: unknown): void {
    const message = JSON.stringify(data);
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(message);
    } else {
      this.messageQueue.push(message);
      if (this.messageQueue.length > 100) {
        this.messageQueue.shift();
      }
    }
  }

  subscribe(handler: EventHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  onConnectionChange(listener: (connected: boolean) => void): () => void {
    this.connectionListeners.add(listener);
    listener(this.isConnected);
    return () => this.connectionListeners.delete(listener);
  }

  private notifyConnectionChange(connected: boolean): void {
    this.connectionListeners.forEach((listener) => {
      try {
        listener(connected);
      } catch (error) {
        console.error('[WS] Connection listener error:', error);
      }
    });
  }

  getReadyState(): number {
    return this.ws?.readyState ?? WebSocket.CLOSED;
  }

  isConnectedNow(): boolean {
    return this.isConnected;
  }

  getReconnectAttempts(): number {
    return this.reconnectAttempts;
  }
}

export const wsService = new WebSocketService();

export function useWebSocket() {
  return wsService;
}

export function useRealTimeUpdates() {
  return wsService;
}

export function createWebSocketEvent(type: WebSocketEvent['type'], payload: WebSocketEvent[keyof WebSocketEvent]): WebSocketEvent {
  return { type, payload } as WebSocketEvent;
}