import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AuthService } from '../auth/auth';
import { Comment } from '../models/comment';
import { Ticket } from '../models/ticket';
import { connectAuthWebSocket } from '../utils/ws-connect';

export type TicketWsEvent =
  | { type: 'comment.created'; comment: Comment }
  | { type: 'ticket.updated'; ticket: Ticket };

@Injectable({ providedIn: 'root' })
export class TicketWsService {
  private auth = inject(AuthService);

  connect(ticketId: number, onStatusChange?: (connected: boolean) => void): Observable<TicketWsEvent> {
    return connectAuthWebSocket<TicketWsEvent>(`/ws/tickets/${ticketId}/`, this.auth, onStatusChange);
  }
}
