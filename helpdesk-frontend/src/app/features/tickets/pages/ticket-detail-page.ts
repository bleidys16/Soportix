import { Component, ElementRef, OnInit, inject, signal, computed, DestroyRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Subscription, catchError, combineLatest, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { SILENT_ERRORS } from '../../../core/auth/error-interceptor';
import { apiErrorMessage } from '../../../core/utils/api-error-message';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDividerModule } from '@angular/material/divider';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TicketService } from '../../../core/services/ticket.service';
import { TicketWsService } from '../../../core/services/ticket-ws.service';
import { CommentService } from '../../../core/services/comment.service';
import { CannedResponseService } from '../../../core/services/canned-response.service';
import { AttachmentService } from '../../../core/services/attachment.service';
import { Ticket, TicketStatus } from '../../../core/models/ticket';
import { Comment } from '../../../core/models/comment';
import { CannedResponse } from '../../../core/models/canned-response';
import { Attachment } from '../../../core/models/attachment';
import { AuthService } from '../../../core/auth/auth';
import { StatusBadgeComponent } from '../../../core/components/status-badge/status-badge';
import { PriorityTagComponent } from '../../../core/components/priority-tag/priority-tag';

@Component({
  selector: 'app-ticket-detail-page',
  standalone: true,
  imports: [
    DatePipe, FormsModule, RouterLink,
    MatCardModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatDividerModule,
    MatProgressSpinnerModule, StatusBadgeComponent, PriorityTagComponent,
  ],
  templateUrl: './ticket-detail-page.html',
  styles: [`
    .container { max-width: 1100px; margin: 0 auto; }
    .back-link { margin-bottom: 1rem; }
    .sx-card { background: var(--sx-card-bg); border-radius: var(--sx-radius-card); box-shadow: var(--sx-shadow-card); padding: 1.25rem; box-sizing: border-box; }
    .detail-grid { display: grid; grid-template-columns: 1fr 320px; gap: 1.25rem; align-items: start; }
    @media (max-width: 800px) { .detail-grid { grid-template-columns: 1fr; } }
    .main-column, .side-column { display: flex; flex-direction: column; gap: 1.25rem; }

    .ticket-header { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; }
    .ticket-header h1 { margin: 0; font-size: 1.25rem; font-weight: 500; color: var(--sx-text-primary); }
    .description { white-space: pre-wrap; color: var(--sx-text-primary); line-height: 1.6; margin: 0; }

    .resolution-card { margin-top: 1rem; padding: 1rem; background: var(--sx-status-open-bg); border-radius: 10px; }
    .resolution-card h3 { display: flex; align-items: center; gap: 0.375rem; margin: 0 0 0.5rem; color: var(--sx-status-open-fg); font-size: 1rem; }
    .resolution-card p { margin: 0; white-space: pre-wrap; color: var(--sx-text-primary); }

    /* Chat / Comments Card */
    .comments-card { padding: 0 !important; overflow: hidden; }
    .chat-header { padding: 1rem 1.25rem 0.75rem; border-bottom: 1px solid var(--sx-border); display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
    .chat-header h2 { margin: 0; font-size: 0.9375rem; font-weight: 500; color: var(--sx-text-primary); display: flex; align-items: center; gap: 8px; }
    .chat-count { background: var(--sx-page-bg); color: var(--sx-text-secondary); font-size: 0.75rem; font-weight: 400; padding: 2px 8px; border-radius: 10px; }
    .chat-live-badge { display: inline-flex; align-items: center; gap: 6px; font-size: 0.75rem; color: var(--sx-text-muted); padding: 2px 10px; border-radius: 12px; background: var(--sx-page-bg); }
    .chat-live-badge.connected { background: var(--sx-status-open-bg); color: var(--sx-status-open-fg); }
    .live-dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }

    @keyframes bubbleIn {
      from { opacity: 0; transform: translateY(10px) scale(0.96); }
      to   { opacity: 1; transform: translateY(0)   scale(1); }
    }
    @keyframes avatarPop {
      0%   { transform: scale(0.6); opacity: 0; }
      70%  { transform: scale(1.15); }
      100% { transform: scale(1);   opacity: 1; }
    }
    @keyframes sendPulse {
      0%   { transform: scale(1); }
      40%  { transform: scale(0.82); }
      100% { transform: scale(1); }
    }

    .chat-messages { padding: 1rem 1.25rem; display: flex; flex-direction: column; gap: 14px; max-height: 420px; overflow-y: auto; scroll-behavior: smooth; }

    .chat-row { display: flex; align-items: flex-end; gap: 8px; animation: bubbleIn 0.25s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .chat-row.is-mine { flex-direction: row-reverse; }

    .bubble-avatar { width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 0.6875rem; font-weight: 600; color: #fff; flex-shrink: 0; background: var(--sx-grand-rapids); animation: avatarPop 0.3s cubic-bezier(0.16, 1, 0.3, 1) both 0.08s; }
    .bubble-avatar.avatar-agent { background: var(--sx-incubi-darkness); }
    .bubble-avatar.avatar-mine { background: var(--sx-reef-waters); }

    .bubble-wrap { max-width: 72%; display: flex; flex-direction: column; gap: 3px; }
    .chat-row.is-mine .bubble-wrap { align-items: flex-end; }

    .bubble-meta-top { display: flex; align-items: center; gap: 6px; padding: 0 4px; }
    .bubble-meta-top strong { font-size: 0.8125rem; font-weight: 500; color: var(--sx-text-primary); }
    .role-chip { font-size: 0.6875rem; color: var(--sx-text-secondary); background: var(--sx-page-bg); border: 1px solid var(--sx-border); padding: 1px 8px; border-radius: 10px; }

    .bubble { padding: 10px 14px; border-radius: 18px; font-size: 0.875rem; line-height: 1.5; white-space: pre-wrap; word-break: break-word; transition: box-shadow 0.15s ease; }
    .bubble:hover { box-shadow: 0 2px 8px rgba(0,0,0,0.10); }
    .bubble-mine { background: var(--sx-grand-rapids); color: #fff; border-bottom-right-radius: 4px; }
    .bubble-other { background: var(--sx-page-bg); color: var(--sx-text-primary); border: 1px solid var(--sx-border); border-bottom-left-radius: 4px; }
    .bubble-other.agent-bubble { background: #f0edfb; border-color: #d4cef0; }

    .bubble-date { font-size: 0.6875rem; color: var(--sx-text-muted); padding: 0 4px; }

    .empty-chat { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 2rem; color: var(--sx-text-muted); text-align: center; }
    .empty-chat mat-icon { font-size: 36px; width: 36px; height: 36px; }
    .empty-chat p { margin: 0; font-size: 0.875rem; }

    .canned-select { padding: 0 1.25rem 0.75rem; }

    .chat-input-area { padding: 0.75rem 1.25rem; border-top: 1px solid var(--sx-border); display: flex; align-items: flex-end; gap: 10px; background: var(--sx-card-bg); }
    .chat-input-avatar { width: 32px; height: 32px; border-radius: 50%; background: var(--sx-reef-waters); color: #fff; font-size: 0.6875rem; font-weight: 600; display: flex; align-items: center; justify-content: center; flex-shrink: 0; margin-bottom: 2px; }
    .chat-input-field { flex: 1; display: flex; align-items: flex-end; gap: 8px; background: var(--sx-page-bg); border: 1px solid var(--sx-border); border-radius: 22px; padding: 8px 8px 8px 16px; transition: border-color 0.2s ease, box-shadow 0.2s ease; }
    .chat-input-field:focus-within { border-color: var(--sx-grand-rapids); box-shadow: 0 0 0 3px rgba(77,47,178,0.1); }
    .chat-textarea { flex: 1; border: none; outline: none; background: transparent; resize: none; font-size: 0.875rem; color: var(--sx-text-primary); font-family: inherit; max-height: 120px; overflow-y: auto; line-height: 1.5; }
    .chat-textarea::placeholder { color: var(--sx-text-muted); }
    .send-fab { background: var(--sx-grand-rapids); color: #fff; border: none; border-radius: 50%; width: 32px; height: 32px; min-width: 32px; cursor: pointer; display: flex; align-items: center; justify-content: center; flex-shrink: 0; transition: background 0.2s ease, transform 0.15s ease; }
    .send-fab mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .send-fab:hover:not(:disabled) { background: var(--sx-incubi-darkness); transform: scale(1.08); }
    .send-fab:active:not(:disabled) { animation: sendPulse 0.25s ease forwards; }
    .send-fab:disabled { background: var(--sx-border); color: var(--sx-text-muted); cursor: not-allowed; }

    .details-card h3 { margin: 0 0 1rem; font-size: 0.9375rem; font-weight: 500; color: var(--sx-text-primary); }
    .details-card .full-width { width: 100%; margin-bottom: 0.75rem; }
    .close-ticket-form { margin-top: -0.25rem; margin-bottom: 0.75rem; padding: 0.875rem; background: var(--sx-page-bg); border-radius: 10px; }
    .close-ticket-form .full-width { width: 100%; }
    .close-actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 0.5rem; }
    .error-message { color: var(--mat-sys-error, #b3261e); font-size: 0.8125rem; margin: 0.5rem 0 0; }

    .detail-list { margin: 0; }
    .detail-list > div { display: flex; justify-content: space-between; gap: 0.5rem; padding: 0.5rem 0; border-top: 1px solid var(--sx-border); font-size: 0.8125rem; }
    .detail-list > div:first-child { border-top: none; }
    .detail-list dt { color: var(--sx-text-secondary); margin: 0; }
    .detail-list dd { color: var(--sx-text-primary); margin: 0; text-align: right; }
    .assign-btn { margin-top: -0.5rem; margin-bottom: 0.75rem; width: 100%; border-radius: var(--sx-radius-control); }

    .csat-card h3 { margin: 0 0 0.5rem; font-size: 0.9375rem; font-weight: 500; color: var(--sx-text-primary); }
    .csat-hint { margin: 0 0 0.75rem; font-size: 0.8125rem; color: var(--sx-text-secondary); }
    .csat-stars { display: flex; gap: 4px; margin-bottom: 0.75rem; }
    .csat-star { background: none; border: none; padding: 0; cursor: pointer; color: var(--sx-text-muted); line-height: 1; }
    .csat-star mat-icon { font-size: 28px; width: 28px; height: 28px; }
    .csat-star.filled { color: #f59e0b; }
    .csat-submit-btn { background: var(--sx-primary) !important; color: #fff !important; border-radius: var(--sx-radius-control); width: 100%; }
    .csat-done { display: flex; align-items: center; gap: 8px; color: var(--sx-text-secondary); font-size: 0.875rem; }
    .csat-done .csat-star mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .csat-done .csat-star { pointer-events: none; }

    .attachments-section { margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--sx-border); }
    .attachments-section h3 { margin: 0 0 0.5rem; font-size: 0.875rem; font-weight: 500; color: var(--sx-text-primary); }

    .attachment-gallery { display: flex; flex-wrap: wrap; gap: 10px; margin: 0 0 0.75rem; }
    .gallery-item { position: relative; width: 220px; max-width: 100%; height: 165px; border-radius: 10px; overflow: hidden; background: var(--sx-page-bg); }
    .gallery-link { display: block; width: 100%; height: 100%; }
    .gallery-image { width: 100%; height: 100%; object-fit: cover; display: block; }
    .gallery-delete-btn { position: absolute; top: 6px; right: 6px; width: 28px; height: 28px; padding: 0; border: none; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; background: rgba(0, 0, 0, 0.55); color: #fff; transition: background-color 0.15s ease; }
    .gallery-delete-btn mat-icon { font-size: 16px; width: 16px; height: 16px; line-height: 16px; }
    .gallery-delete-btn:hover { background: rgba(0, 0, 0, 0.78); }

    .attachment-list { list-style: none; margin: 0 0 0.75rem; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .attachment-item { display: flex; align-items: center; gap: 8px; font-size: 0.8125rem; }
    .attachment-item a { color: var(--sx-primary); text-decoration: none; display: flex; align-items: center; gap: 6px; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .attachment-item a:hover { text-decoration: underline; }
    .attachment-item mat-icon { font-size: 18px; width: 18px; height: 18px; flex-shrink: 0; }
    .attachment-item .delete-attachment-btn { width: 28px; height: 28px; padding: 0; border: none; border-radius: 50%; background: transparent; color: var(--sx-text-muted); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; transition: background-color 0.15s ease, color 0.15s ease; }
    .attachment-item .delete-attachment-btn:hover { background: rgba(0, 0, 0, 0.06); color: var(--sx-text-primary); }
    .attachment-item .delete-attachment-btn mat-icon { font-size: 16px; width: 16px; height: 16px; line-height: 16px; }
    .attach-btn { border-radius: var(--sx-radius-control); }
    .attachment-error { color: var(--mat-sys-error, #b3261e); font-size: 0.8125rem; margin: 0.375rem 0 0; }

    .spinner { display: flex; justify-content: center; padding: 3rem; }
  `]
})
export class TicketDetailPage implements OnInit {
  private route = inject(ActivatedRoute);
  private ticketService = inject(TicketService);
  private ticketWs = inject(TicketWsService);
  private commentService = inject(CommentService);
  private chatMessagesRef = viewChild<ElementRef<HTMLElement>>('chatMessages');
  private cannedResponseService = inject(CannedResponseService);
  private attachmentService = inject(AttachmentService);

  protected auth = inject(AuthService);
  // Se memorizan: el rol/usuario no cambian durante la vida de esta página,
  // así se evita releer localStorage en cada ciclo de detección de cambios.
  protected userRole = computed(() => this.auth.getUserRole());
  protected userId = computed(() => this.auth.getUserId());
  protected username = computed(() => this.auth.getUsername());

  ticket = signal<Ticket | null>(null);
  comments = signal<Comment[]>([]);
  loading = signal(true);
  loadError = signal<string | null>(null);
  private currentId: number | null = null;
  private wsSub: Subscription | null = null;
  wsConnected = signal(false);
  private destroyRef = inject(DestroyRef);
  newCommentBody = '';
  statuses: TicketStatus[] = ['open', 'in_progress', 'closed'];
  visibleStatuses = computed<TicketStatus[]>(() =>
    this.userRole() === 'agent' ? this.statuses : this.statuses.filter((s) => s !== 'closed')
  );
  cannedResponses = signal<CannedResponse[]>([]);

  attachments = signal<Attachment[]>([]);
  uploadingFile = signal(false);
  attachmentError: string | null = null;

  closingTicket = signal(false);
  resolutionNotes = '';
  closeError = signal<string | null>(null);

  selectedRating = signal(0);
  hoverRating = signal(0);
  csatComment = '';
  csatError: string | null = null;
  csatSubmitting = signal(false);

  ngOnInit() {
    // Se escucha la ruta (no solo se lee una vez) porque una notificación puede llevar a otro
    // ticket, o refrescar este, sin que Angular vuelva a crear la página.
    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(
        map(([params]) => Number(params.get('id'))),
        tap((id) => this.prepareFor(id)),
        switchMap((id) =>
          forkJoin({
            // El fallo se explica en la propia página, sin aviso flotante.
            ticket: this.ticketService.getById(id, new HttpContext().set(SILENT_ERRORS, true)),
            comments: this.commentService.getAll(id).pipe(catchError(() => of([] as Comment[]))),
          }).pipe(catchError((error: HttpErrorResponse) => of({ error })))
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((result) => {
        if ('error' in result) {
          this.ticket.set(null);
          this.loadError.set(
            result.error.status === 404
              ? 'Este ticket no existe o no tienes acceso a él.'
              : apiErrorMessage(result.error)
          );
        } else {
          this.ticket.set(result.ticket);
          this.attachments.set(result.ticket.attachments ?? []);
          this.comments.set(this.sortCommentsChronologically(result.comments));
          this.connectRealtime(result.ticket.id);
          this.scrollChatToBottom();
        }
        this.loading.set(false);
      });

    if (this.userRole() === 'agent' || this.userRole() === 'admin') {
      this.cannedResponseService.getAll().subscribe((rs) => this.cannedResponses.set(rs));
    }
  }

  /** Al pasar a otro ticket se descarta lo del anterior; al refrescar el mismo se conserva lo escrito. */
  private prepareFor(id: number) {
    this.loadError.set(null);
    if (id === this.currentId) return;
    this.currentId = id;
    this.wsSub?.unsubscribe();
    this.wsSub = null;
    this.wsConnected.set(false);

    this.loading.set(true);
    this.ticket.set(null);
    this.comments.set([]);
    this.attachments.set([]);
    this.brokenThumbs.set(new Set());
    this.newCommentBody = '';
    this.attachmentError = null;
    this.closingTicket.set(false);
    this.resolutionNotes = '';
    this.closeError.set(null);
    this.selectedRating.set(0);
    this.hoverRating.set(0);
    this.csatComment = '';
    this.csatError = null;
  }

  insertCannedResponse(response: CannedResponse) {
    this.newCommentBody = this.newCommentBody.trim()
      ? `${this.newCommentBody}\n${response.body}`
      : response.body;
  }

  onFileSelected(event: Event) {
    const t = this.ticket();
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!t || !file) return;

    this.attachmentError = null;
    this.uploadingFile.set(true);
    this.attachmentService.upload(t.id, file).subscribe({
      next: (a) => {
        this.attachments.update((list) => [...list, a]);
        this.uploadingFile.set(false);
        input.value = '';
      },
      error: (err) => {
        this.attachmentError = err?.error?.file?.[0] || 'No se pudo subir el archivo.';
        this.uploadingFile.set(false);
        input.value = '';
      },
    });
  }

  private readonly imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'];
  brokenThumbs = signal<Set<number>>(new Set());

  imageAttachments = computed(() =>
    this.attachments().filter((a) => this.isImage(a.file_name) && !this.brokenThumbs().has(a.id))
  );
  fileAttachments = computed(() =>
    this.attachments().filter((a) => !this.isImage(a.file_name) || this.brokenThumbs().has(a.id))
  );

  isImage(fileName: string): boolean {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
    return this.imageExtensions.includes(ext);
  }

  markThumbBroken(attachmentId: number) {
    this.brokenThumbs.update((s) => new Set(s).add(attachmentId));
  }

  deleteAttachment(a: Attachment) {
    const t = this.ticket();
    if (!t) return;
    this.attachmentService.delete(t.id, a.id).subscribe(() => {
      this.attachments.update((list) => list.filter((x) => x.id !== a.id));
    });
  }

  submitRating() {
    const t = this.ticket();
    if (!t || this.selectedRating() < 1) return;

    this.csatError = null;
    this.csatSubmitting.set(true);
    this.ticketService
      .update(t.id, { csat_rating: this.selectedRating(), csat_comment: this.csatComment.trim() || null })
      .subscribe({
        next: (updated) => {
          this.ticket.set(updated);
          this.csatSubmitting.set(false);
        },
        error: () => {
          this.csatError = 'No se pudo enviar tu calificación. Intenta nuevamente.';
          this.csatSubmitting.set(false);
        },
      });
  }

  changeStatus(status: TicketStatus) {
    const t = this.ticket();
    if (!t) return;

    if (status === 'closed') {
      this.resolutionNotes = t.resolution_notes ?? '';
      this.closeError.set(null);
      this.closingTicket.set(true);
      return;
    }

    this.ticketService.update(t.id, { status }).subscribe((updated) => {
      this.ticket.set(updated);
    });
  }

  confirmClose() {
    const t = this.ticket();
    if (!t) return;

    this.closeError.set(null);
    const notes = this.resolutionNotes.trim()
      ? this.resolutionNotes.trim()
      : 'El agente confirmó que el problema fue resuelto.';

    this.ticketService.update(t.id, { status: 'closed', resolution_notes: notes }).subscribe({
      next: (updated) => {
        this.ticket.set(updated);
        this.closingTicket.set(false);
      },
      error: () => {
        this.closeError.set('No se pudo cerrar el ticket. Intenta nuevamente.');
      },
    });
  }

  cancelClose() {
    this.closingTicket.set(false);
    this.closeError.set(null);
  }

  assignToMe() {
    const t = this.ticket();
    const userId = this.userId();
    if (!t || !userId) return;
    this.ticketService.update(t.id, { assigned_to: userId }).subscribe((updated) => {
      this.ticket.set(updated);
    });
  }

  addComment() {
    const t = this.ticket();
    if (!t || !this.newCommentBody.trim()) return;
    this.commentService.create(t.id, { body: this.newCommentBody }).subscribe((c) => {
      this.appendComment(c);
      this.newCommentBody = '';
    });
  }

  private connectRealtime(ticketId: number) {
    if (this.wsSub && !this.wsSub.closed) return;
    this.wsSub = this.ticketWs
      .connect(ticketId, (connected) => this.wsConnected.set(connected))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        if (event.type === 'comment.created') {
          this.appendComment(event.comment);
        } else if (event.type === 'ticket.updated') {
          this.ticket.set(event.ticket);
          if (event.ticket.attachments) {
            this.attachments.set(event.ticket.attachments);
          }
        }
      });
  }

  private appendComment(comment: Comment) {
    this.comments.update((cs) => {
      if (cs.some((x) => x.id === comment.id)) return cs;
      return this.sortCommentsChronologically([...cs, comment]);
    });
    this.scrollChatToBottom();
  }

  private scrollChatToBottom() {
    requestAnimationFrame(() => {
      const el = this.chatMessagesRef()?.nativeElement;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    });
  }

  private sortCommentsChronologically(comments: Comment[]): Comment[] {
    return [...comments].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id - b.id
    );
  }

  onChatKeydown(event: Event) {
    const ke = event as KeyboardEvent;
    if (ke.key === 'Enter' && !ke.shiftKey) {
      ke.preventDefault();
      this.addComment();
    }
  }

  protected readonly statusLabel: Record<TicketStatus, string> = {
    open: 'Abierto',
    in_progress: 'En Proceso',
    closed: 'Cerrado',
  };

  protected readonly roleLabel: Record<string, string> = {
    user: 'Usuario final',
    agent: 'Agente de soporte',
    admin: 'Administrador',
  };
}
