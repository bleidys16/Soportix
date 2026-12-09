import { Observable, Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth';

/** Open an authenticated WebSocket with automatic JWT refresh and exponential backoff reconnect. */
export function connectAuthWebSocket<T>(
  path: string,
  auth: AuthService,
  onStatusChange?: (connected: boolean) => void
): Observable<T> {
  return new Observable<T>((observer) => {
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let refreshSub: Subscription | null = null;
    let closedByClient = false;
    let attempt = 0;

    const clearTimers = () => {
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      refreshSub?.unsubscribe();
      refreshSub = null;
    };

    const scheduleReconnect = () => {
      if (closedByClient) return;
      const delay = Math.min(15000, 1000 * 2 ** attempt);
      attempt += 1;
      reconnectTimer = setTimeout(openSocket, delay);
    };

    const openSocket = () => {
      if (closedByClient) return;
      const token = auth.getToken();
      if (!token) {
        onStatusChange?.(false);
        observer.complete();
        return;
      }

      const apiUrl = new URL(environment.apiUrl, window.location.origin);
      const protocol = apiUrl.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${apiUrl.host}${path}?token=${encodeURIComponent(token)}`;
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        attempt = 0;
        onStatusChange?.(true);
      };

      socket.onmessage = (msg) => {
        try {
          observer.next(JSON.parse(msg.data) as T);
        } catch {
          // Ignora mensajes no JSON
        }
      };

      socket.onerror = () => {
        socket?.close();
      };

      socket.onclose = (event) => {
        socket = null;
        onStatusChange?.(false);
        if (closedByClient) return;

        if (event.code === 4003 || event.code === 4004) {
          observer.complete();
          return;
        }

        if (event.code === 4001) {
          refreshSub = auth.refreshAccessToken().subscribe({
            next: () => openSocket(),
            error: () => observer.complete(),
          });
          return;
        }

        scheduleReconnect();
      };
    };

    openSocket();

    return () => {
      closedByClient = true;
      onStatusChange?.(false);
      clearTimers();
      socket?.close();
    };
  });
}
