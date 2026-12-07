import { Component, OnInit, inject, signal, computed, effect, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { AuthService } from '../../../core/auth/auth';
import { DashboardService, DashboardStats, CategoryCount } from '../../../core/services/dashboard.service';
import { TicketService } from '../../../core/services/ticket.service';
import { Ticket } from '../../../core/models/ticket';
import { StatusBadgeComponent } from '../../../core/components/status-badge/status-badge';
import { PriorityTagComponent } from '../../../core/components/priority-tag/priority-tag';

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, DatePipe, DecimalPipe, FormsModule, MatIconModule, MatButtonModule,
    MatMenuModule, MatTooltipModule, MatSelectModule, MatFormFieldModule,
    StatusBadgeComponent, PriorityTagComponent,
  ],
  template: `
    <!-- Top Toolbar & Breadcrumb -->
    <div class="dash-top-bar">
      <div class="dash-breadcrumb">
        <span class="crumb-current">Inicio / Tickets</span>
      </div>

      <div class="dash-actions">
        <button mat-button class="action-btn export-btn" (click)="exportTicketsCSV()">
          <mat-icon>file_upload</mat-icon> Exportar
        </button>
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="filter-select-field">
          <mat-select [value]="selectedCategory()" (selectionChange)="selectedCategory.set($event.value)">
            <mat-option value="all">Todas las Categorías</mat-option>
            @for (c of topCategories(); track c.id) {
              <mat-option [value]="c.name">{{ c.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        @if (auth.getUserRole() !== 'admin') {
          <a class="create-ticket-link-btn" routerLink="/tickets/new">
            <mat-icon>add</mat-icon> Crear Nuevo Ticket
          </a>
        }
      </div>
    </div>

    <!-- Main Dashboard Grid Layout (2-Column) -->
    <div class="dashboard-main-grid">
      <!-- LEFT COLUMN: Ticket List Panel -->
      <section class="tickets-section">
        <div class="tickets-header">
          <h2>Tickets ({{ filteredTickets().length }})</h2>
          <div class="tickets-header-controls">
            <!-- View Mode Toggle -->
            <div class="view-toggle">
              <button class="toggle-btn" [class.active]="viewMode() === 'grid'" (click)="viewMode.set('grid')" title="Vista en tarjetas">
                <mat-icon>grid_view</mat-icon>
              </button>
              <button class="toggle-btn" [class.active]="viewMode() === 'table'" (click)="viewMode.set('table')" title="Vista en tabla">
                <mat-icon>view_list</mat-icon>
              </button>
            </div>

            <!-- Date Range Filter -->
            <div class="date-range-filter">
              <div class="date-field">
                <mat-icon class="date-field-icon">calendar_today</mat-icon>
                <input type="date" class="date-input" [value]="startDate()" (change)="startDate.set($any($event.target).value)" />
              </div>
              <span class="filter-dash">—</span>
              <div class="date-field">
                <mat-icon class="date-field-icon">calendar_today</mat-icon>
                <input type="date" class="date-input" [value]="endDate()" (change)="endDate.set($any($event.target).value)" />
              </div>
              @if (startDate() || endDate()) {
                <button class="clear-date-btn" (click)="clearDates()" title="Limpiar fechas">
                  <mat-icon>close</mat-icon>
                </button>
              }
            </div>

            <!-- Status Filter -->
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="filter-select-field">
              <mat-select [value]="selectedStatus()" (selectionChange)="selectedStatus.set($event.value)">
                <mat-option value="all">Todos los Tickets</mat-option>
                <mat-option value="pending">Pendientes</mat-option>
                <mat-option value="open">Abiertos</mat-option>
                <mat-option value="in_progress">En Proceso</mat-option>
                <mat-option value="closed">Cerrados</mat-option>
              </mat-select>
            </mat-form-field>
          </div>
        </div>

        <!-- GRID VIEW (Cards) -->
        @if (viewMode() === 'grid') {
          <div class="ticket-cards-list">
            @for (t of displayedTickets(); track t.id) {
              <div class="ticket-card" [routerLink]="['/tickets', t.id]">
                <div class="ticket-card-thumb" [class]="'ticket-card-thumb thumb-' + (t.priority || 'low')">
                  <mat-icon class="thumb-icon">{{ t.status === 'closed' ? 'check_circle' : t.status === 'in_progress' ? 'work' : 'inbox' }}</mat-icon>
                </div>
                <div class="ticket-card-content">
                  <div class="ticket-card-top">
                    <div class="creator-info">
                      <div class="creator-avatar">{{ (t.created_by_username || 'U').slice(0, 2).toUpperCase() }}</div>
                      <div>
                        <div class="creator-name-row">
                          <span class="creator-name">{{ t.created_by_username || 'Usuario' }}</span>
                          <span class="ticket-code">{{ ticketCode(t.id) }}</span>
                          <app-priority-tag [priority]="t.priority" />
                        </div>
                        <span class="ticket-date">{{ t.created_at | date:'E, dd MMM hh:mm a' }}</span>
                      </div>
                    </div>
                    <button mat-icon-button class="more-options-btn" [matMenuTriggerFor]="cardMenu" (click)="$event.stopPropagation()">
                      <mat-icon>more_vert</mat-icon>
                    </button>
                    <mat-menu #cardMenu="matMenu" xPosition="before">
                      <a mat-menu-item [routerLink]="['/tickets', t.id]">
                        <mat-icon>open_in_new</mat-icon>
                        <span>Ver detalle</span>
                      </a>
                      <button mat-menu-item (click)="copyTicketCode(t.id)">
                        <mat-icon>content_copy</mat-icon>
                        <span>Copiar código</span>
                      </button>
                    </mat-menu>
                  </div>

                  <div class="ticket-subject">
                    <strong>Asunto:</strong> {{ t.title }}
                  </div>

                  <div class="ticket-card-meta">
                    <div class="meta-item">
                      <span class="meta-label">Asignado a</span>
                      <div class="assignee-val">
                        <div class="mini-avatar">{{ (t.assigned_to_username || 'A').slice(0, 1).toUpperCase() }}</div>
                        <span>{{ t.assigned_to_username || 'Sin asignar' }}</span>
                      </div>
                    </div>
                    <div class="meta-item">
                      <span class="meta-label">Estado</span>
                      <app-status-badge [status]="t.status" />
                    </div>
                    <div class="meta-item">
                      <span class="meta-label">Actualizado</span>
                      <div class="date-val">
                        <mat-icon class="date-icon">event</mat-icon>
                        <span>{{ t.updated_at | date:'dd-MM-yyyy' }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            } @empty {
              <div class="empty-tickets">
                @if (ticketsLoading()) {
                  <mat-icon class="empty-icon">hourglass_empty</mat-icon>
                  <p>Cargando tickets...</p>
                } @else if (ticketsError()) {
                  <mat-icon class="empty-icon">error_outline</mat-icon>
                  <p>No se pudieron cargar los tickets. Intenta recargar la página.</p>
                } @else {
                  <mat-icon class="empty-icon">confirmation_number</mat-icon>
                  <p>No hay tickets que coincidan con los filtros seleccionados.</p>
                }
              </div>
            }
          </div>
        }

        <!-- TABLE VIEW (List) -->
        @if (viewMode() === 'table') {
          <div class="ticket-table-container">
            <table class="ticket-data-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Asunto</th>
                  <th>Solicitante</th>
                  <th>Categoría</th>
                  <th>Prioridad</th>
                  <th>Estado</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                @for (t of displayedTickets(); track t.id) {
                  <tr [routerLink]="['/tickets', t.id]">
                    <td class="td-code">{{ ticketCode(t.id) }}</td>
                    <td class="td-title"><strong>{{ t.title }}</strong></td>
                    <td class="td-user">{{ t.created_by_username || 'Usuario' }}</td>
                    <td class="td-cat">{{ t.category_name || 'General' }}</td>
                    <td><app-priority-tag [priority]="t.priority" /></td>
                    <td><app-status-badge [status]="t.status" /></td>
                    <td>
                      <a [routerLink]="['/tickets', t.id]" class="view-btn">Ver</a>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="7" class="empty-table-td">
                      @if (ticketsLoading()) { Cargando tickets... }
                      @else if (ticketsError()) { Error al cargar tickets. Recarga la página. }
                      @else { No se encontraron tickets con los filtros aplicados. }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }

        <!-- Pagination Footer -->
        @if (filteredTickets().length > pageSize) {
          <div class="tickets-pagination">
            <div class="nav-btn-group">
              <button class="pag-btn" [disabled]="currentPage() === 1" (click)="changePage(-1)">Anterior</button>
              <button class="pag-btn active" [disabled]="currentPage() * pageSize >= filteredTickets().length" (click)="changePage(1)">Siguiente</button>
            </div>
            <div class="page-numbers">
              <span class="pag-nav-arrow" (click)="setPage(1)">&laquo;</span>
              @for (p of totalPagesArray(); track p) {
                <span class="pag-num" [class.active]="currentPage() === p" (click)="setPage(p)">{{ p }}</span>
              }
              <span class="pag-nav-arrow" (click)="setPage(totalPagesArray().length)">&raquo;</span>
            </div>
          </div>
        }
      </section>

      <!-- RIGHT COLUMN: KPI Stat Cards & Widgets -->
      <section class="widgets-section">
        <!-- 4 Stat Cards 2x2 Grid -->
        <div class="kpi-cards-grid">
          <!-- All Tickets Card -->
          <div class="kpi-card card-all" (click)="selectedStatus.set('all')">
            <div class="kpi-card-header">
              <mat-icon class="kpi-icon-bare">confirmation_number</mat-icon>
            </div>
            <div class="kpi-card-body">
              <span class="kpi-label">Todos los Tickets</span>
              <div class="kpi-value">@if (statsLoading()) { <span class="kpi-skel"></span> } @else { {{ stats().total }} }</div>
            </div>
            <div class="kpi-card-footer">
              <div class="stacked-avatars">
                @for (a of cardAvatars().all; track a.name) {
                  <div class="avatar-circle" [title]="a.name">{{ a.initials }}</div>
                }
              </div>
            </div>
          </div>

          <!-- Pending Tickets Card -->
          <div class="kpi-card card-pending" (click)="selectedStatus.set('pending')">
            <div class="kpi-card-header">
              <mat-icon class="kpi-icon-bare">hourglass_top</mat-icon>
            </div>
            <div class="kpi-card-body">
              <span class="kpi-label">Tickets Pendientes</span>
              <div class="kpi-value">@if (statsLoading()) { <span class="kpi-skel"></span> } @else { {{ stats().open + stats().in_progress }} }</div>
            </div>
            <div class="kpi-card-footer">
              <div class="stacked-avatars">
                @for (a of cardAvatars().pending; track a.name) {
                  <div class="avatar-circle" [title]="a.name">{{ a.initials }}</div>
                }
              </div>
            </div>
          </div>

          <!-- Completed Tickets Card -->
          <div class="kpi-card card-completed" (click)="selectedStatus.set('closed')">
            <div class="kpi-card-header">
              <mat-icon class="kpi-icon-bare">verified</mat-icon>
            </div>
            <div class="kpi-card-body">
              <span class="kpi-label">Tickets Completados</span>
              <div class="kpi-value">@if (statsLoading()) { <span class="kpi-skel"></span> } @else { {{ stats().closed }} }</div>
            </div>
            <div class="kpi-card-footer">
              <div class="stacked-avatars">
                @for (a of cardAvatars().closed; track a.name) {
                  <div class="avatar-circle" [title]="a.name">{{ a.initials }}</div>
                }
              </div>
            </div>
          </div>

          <!-- Open Tickets Card -->
          <div class="kpi-card card-cancelled" (click)="selectedStatus.set('open')">
            <div class="kpi-card-header">
              <mat-icon class="kpi-icon-bare">inbox</mat-icon>
            </div>
            <div class="kpi-card-body">
              <span class="kpi-label">Tickets Abiertos</span>
              <div class="kpi-value">@if (statsLoading()) { <span class="kpi-skel"></span> } @else { {{ stats().open }} }</div>
            </div>
          </div>
        </div>

        <!-- Top Categories Widget -->
        <div class="top-categories-widget">
          <div class="widget-header">
            <h3>Top Categorías</h3>
            <div class="widget-controls">
              @if (auth.getUserRole() === 'admin') {
                <a routerLink="/admin/categorias" class="view-all-link">Ver todas</a>
              }
            </div>
          </div>
          <div class="category-pills-list">
            <div class="category-pill" [class.selected]="selectedCategory() === 'all'" (click)="selectedCategory.set('all')">
              <span class="cat-name">Todas</span>
              <span class="cat-badge">{{ stats().total }}</span>
            </div>
            @for (cat of topCategories(); track cat.id) {
              <div class="category-pill" [class.selected]="selectedCategory() === cat.name" (click)="selectedCategory.set(cat.name)">
                <span class="cat-name">{{ cat.name }}</span>
                <span class="cat-badge">{{ cat.count | number:'2.0-0' }}</span>
              </div>
            }
          </div>
        </div>

        <!-- Create Ticket Quick Action Banner -->
        <div class="promo-banner-widget">
          <div class="banner-content">
            <p class="banner-subtext">Mesa de ayuda Soportix</p>
            <h4 class="banner-title">¿Necesitas ayuda con algún incidente o consulta?</h4>
            @if (auth.getUserRole() !== 'admin') {
              <a class="banner-cta-btn" routerLink="/tickets/new">Crear Ticket</a>
            }
          </div>
          <div class="banner-illustration">
            <img src="/hero-agente.webp" alt="Agente Soportix" />
          </div>
        </div>
      </section>
    </div>
  `,
  styles: [`
    // ─── Top Toolbar & Breadcrumb ─────────────────────────────────────────────
    .dash-top-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1.5rem;
      flex-wrap: wrap;
      gap: 1rem;
    }

    .dash-breadcrumb {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.875rem;

      .back-link {
        display: inline-flex;
        align-items: center;
        color: var(--sx-creeping-death);
        font-weight: 700;
        text-decoration: none;
        background: #ffffff;
        padding: 4px 12px 4px 6px;
        border-radius: 16px;
        box-shadow: 0 2px 6px rgba(8, 20, 84, 0.05);

        mat-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
        }
      }

      .crumb-separator {
        color: var(--sx-text-muted);
      }

      .crumb-current {
        color: var(--sx-text-muted);
        font-weight: 500;
      }
    }

    .dash-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .action-btn {
      background: #ffffff;
      border: 1px solid var(--sx-border);
      border-radius: 8px;
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--sx-creeping-death);
      height: 36px;
      padding: 0 12px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
    }

    .import-btn {
      background: var(--sx-creeping-death) !important;
      color: #ffffff !important;
      border: none;
    }

    .export-btn {
      background: var(--sx-reef-waters) !important;
      color: #ffffff !important;
      border: none;
    }

    .filter-select-field {
      font-size: 0.8125rem;

      .mat-mdc-text-field-wrapper {
        height: 36px;
        padding: 0 4px;
      }

      .mat-mdc-form-field-infix {
        padding-top: 6px;
        padding-bottom: 6px;
        min-height: 36px;
      }

      .mdc-notched-outline__leading,
      .mdc-notched-outline__trailing,
      .mdc-notched-outline__notch {
        border-color: var(--sx-border);
      }

      &:hover .mdc-notched-outline__leading,
      &:hover .mdc-notched-outline__trailing,
      &:hover .mdc-notched-outline__notch {
        border-color: var(--sx-grand-rapids);
      }
    }

    .create-ticket-link-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--sx-incubi-darkness);
      font-weight: 700;
      font-size: 0.875rem;
      text-decoration: underline;
      cursor: pointer;

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
    }

    // ─── Main 2-Column Grid Layout ────────────────────────────────────────────
    .dashboard-main-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 400px);
      gap: 1.5rem;
      align-items: start;
      width: 100%;
    }

    // ─── LEFT COLUMN: Tickets Section ─────────────────────────────────────────
    .tickets-section {
      background: transparent;
    }

    .tickets-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1.25rem;
      flex-wrap: wrap;
      gap: 1rem;

      h2 {
        margin: 0;
        font-size: 1.5rem;
        font-weight: 800;
        color: var(--sx-creeping-death);
      }
    }

    .tickets-header-controls {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .view-toggle {
      display: flex;
      background: #ffffff;
      border-radius: 8px;
      padding: 2px;
      border: 1px solid var(--sx-border);

      .toggle-btn {
        background: transparent;
        border: none;
        padding: 4px;
        border-radius: 6px;
        cursor: pointer;
        color: var(--sx-text-muted);
        display: flex;
        align-items: center;

        mat-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
        }

        &.active {
          background: var(--sx-incubi-darkness);
          color: #ffffff;
        }
      }
    }

    .date-range-filter {
      display: flex;
      align-items: center;
      gap: 6px;

      .date-field {
        display: flex;
        align-items: center;
        gap: 4px;
        border: 1px solid var(--sx-border);
        border-radius: 6px;
        padding: 5px 10px;
        background: #ffffff;
        transition: border-color 0.2s;

        &:focus-within {
          border-color: var(--sx-grand-rapids);
        }

        .date-field-icon {
          font-size: 14px;
          width: 14px;
          height: 14px;
          color: var(--sx-text-muted);
          flex-shrink: 0;
        }

        .date-input {
          border: none;
          outline: none;
          font-size: 0.75rem;
          color: var(--sx-creeping-death);
          background: transparent;
          font-family: inherit;
        }
      }

      .filter-dash {
        color: var(--sx-text-muted);
        font-size: 0.85rem;
      }

      .clear-date-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        background: transparent;
        border: none;
        color: #c62828;
        cursor: pointer;
        padding: 4px;
        border-radius: 50%;

        mat-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
        }

        &:hover {
          background: rgba(198, 40, 40, 0.1);
        }
      }
    }


    // ─── Ticket Cards ─────────────────────────────────────────────────────────
    .ticket-cards-list {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .ticket-card {
      background: #ffffff;
      border-radius: 16px;
      padding: 1.25rem;
      box-shadow: 0 4px 20px rgba(8, 20, 84, 0.04);
      border: 1px solid rgba(8, 20, 84, 0.06);
      display: flex;
      gap: 1.25rem;
      cursor: pointer;
      transition: transform 0.15s ease, box-shadow 0.15s ease;

      &:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 24px rgba(8, 20, 84, 0.08);
      }
    }

    .ticket-card-thumb {
      width: 120px;
      height: 100px;
      border-radius: 12px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;

      &.thumb-high {
        background: linear-gradient(135deg, var(--sx-coral) 0%, #c0392b 100%);
      }
      &.thumb-medium {
        background: linear-gradient(135deg, var(--sx-reef-waters) 0%, var(--sx-grand-rapids) 100%);
      }
      &.thumb-low {
        background: linear-gradient(135deg, var(--sx-grand-rapids) 0%, var(--sx-incubi-darkness) 100%);
      }

      .thumb-icon {
        font-size: 40px;
        width: 40px;
        height: 40px;
        color: rgba(255, 255, 255, 0.85);
      }
    }

    .ticket-card-content {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-width: 0;
    }

    .ticket-card-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }

    .creator-info {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .creator-avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: var(--sx-incubi-darkness);
      color: #ffffff;
      font-weight: 700;
      font-size: 0.8125rem;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .creator-name-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;

      .creator-name {
        font-weight: 700;
        font-size: 0.9375rem;
        color: var(--sx-creeping-death);
      }

      .ticket-code {
        font-size: 0.8125rem;
        color: var(--sx-text-muted);
        font-weight: 600;
      }
    }

    .ticket-date {
      font-size: 0.75rem;
      color: var(--sx-text-muted);
      display: block;
      margin-top: 2px;
    }

    .more-options-btn {
      color: var(--sx-text-muted);
    }

    .ticket-subject {
      margin: 8px 0;
      font-size: 0.875rem;
      color: var(--sx-text-primary);
      line-height: 1.4;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .ticket-card-meta {
      display: flex;
      align-items: center;
      gap: 1.5rem;
      padding-top: 8px;
      border-top: 1px solid var(--sx-border);
      flex-wrap: wrap;
    }

    .meta-item {
      display: flex;
      flex-direction: column;
      gap: 2px;

      .meta-label {
        font-size: 0.6875rem;
        color: var(--sx-text-muted);
      }
    }

    .assignee-val {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--sx-creeping-death);

      .mini-avatar {
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: var(--sx-grand-rapids);
        color: #ffffff;
        font-size: 10px;
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
      }
    }

    .date-val {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 0.8125rem;
      color: var(--sx-creeping-death);
      font-weight: 500;

      .date-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        color: var(--sx-text-muted);
      }
    }

    // ─── Table View ───────────────────────────────────────────────────────────
    .ticket-table-container {
      background: #ffffff;
      border-radius: 16px;
      overflow-x: auto;
      box-shadow: 0 4px 20px rgba(8, 20, 84, 0.04);
      border: 1px solid var(--sx-border);
    }

    .ticket-data-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.875rem;

      th {
        background: #f8fafc;
        color: var(--sx-creeping-death);
        font-weight: 700;
        text-align: left;
        padding: 12px 16px;
        border-bottom: 1px solid var(--sx-border);
      }

      td {
        padding: 12px 16px;
        border-bottom: 1px solid var(--sx-border);
        color: var(--sx-text-primary);
      }

      tr {
        cursor: pointer;
        transition: background-color 0.15s ease;

        &:hover {
          background: #f0f3ff;
        }

        &:last-child td {
          border-bottom: none;
        }
      }

      .td-code {
        font-weight: 700;
        color: var(--sx-incubi-darkness);
      }

      .view-btn {
        color: var(--sx-incubi-darkness);
        font-weight: 700;
        text-decoration: underline;
      }

      .empty-table-td {
        text-align: center;
        padding: 2rem;
        color: var(--sx-text-muted);
      }
    }

    .empty-tickets {
      text-align: center;
      padding: 3rem 1.5rem;
      background: #ffffff;
      border-radius: 16px;
      border: 1px dashed var(--sx-border);

      .empty-icon {
        font-size: 48px;
        width: 48px;
        height: 48px;
        color: var(--sx-text-muted);
        margin-bottom: 0.5rem;
      }

      p {
        color: var(--sx-text-muted);
        margin-bottom: 1rem;
      }
    }

    // ─── Pagination ───────────────────────────────────────────────────────────
    .tickets-pagination {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 1.5rem;
    }

    .nav-btn-group {
      display: flex;
      gap: 8px;
    }

    .pag-btn {
      padding: 6px 16px;
      border-radius: 8px;
      border: none;
      font-weight: 600;
      font-size: 0.8125rem;
      cursor: pointer;
      background: #ffffff;
      color: var(--sx-creeping-death);
      box-shadow: 0 2px 6px rgba(8, 20, 84, 0.05);

      &.active {
        background: var(--sx-reef-waters);
        color: #ffffff;
      }

      &:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
    }

    .page-numbers {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.875rem;

      .pag-nav-arrow {
        color: var(--sx-text-muted);
        cursor: pointer;
        padding: 0 4px;
      }

      .pag-num {
        width: 28px;
        height: 28px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 6px;
        cursor: pointer;
        color: var(--sx-text-muted);

        &.active {
          background: #ffffff;
          color: var(--sx-incubi-darkness);
          font-weight: 700;
          box-shadow: 0 2px 6px rgba(8, 20, 84, 0.08);
        }
      }
    }

    // ─── RIGHT COLUMN: KPI Cards Grid (Soportix Color Scheme) ────────────────
    .widgets-section {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .kpi-cards-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
    }

    .kpi-card {
      border-radius: 20px;
      padding: 1.25rem;
      color: #ffffff;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: 140px;
      box-shadow: 0 6px 20px rgba(8, 20, 84, 0.12);
      position: relative;
      overflow: hidden;
      cursor: pointer;
      transition: transform 0.15s ease;

      &:hover {
        transform: translateY(-2px);
      }

      &::after {
        content: '';
        position: absolute;
        right: -20px;
        bottom: -20px;
        width: 100px;
        height: 100px;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.1);
        pointer-events: none;
      }

      &.card-all {
        background: linear-gradient(135deg, var(--sx-incubi-darkness) 0%, var(--sx-creeping-death) 100%);
      }

      // Coral accent: tarjeta de pendientes con toque coral
      &.card-pending {
        background: linear-gradient(135deg, var(--sx-coral) 0%, #c0392b 100%);
      }

      &.card-completed {
        background: linear-gradient(135deg, var(--sx-grand-rapids) 0%, var(--sx-incubi-darkness) 100%);
      }

      // Lavanda → púrpura: tarjeta abiertos usa paleta fría para diferenciarse del coral
      &.card-cancelled {
        background: linear-gradient(135deg, var(--sx-reef-waters) 0%, var(--sx-grand-rapids) 100%);
        color: #ffffff;

        .stacked-avatars .avatar-circle {
          color: var(--sx-coral);
          border-color: rgba(255, 111, 97, 0.3);
        }
      }
    }

    .kpi-card-header {
      display: flex;
      align-items: center;
    }

    // Ícono sin caja transparente
    .kpi-icon-bare {
      font-size: 28px;
      width: 28px;
      height: 28px;
      opacity: 0.9;
    }

    .kpi-card-body {
      margin-top: 0.75rem;

      .kpi-label {
        font-size: 0.8125rem;
        opacity: 0.9;
        font-weight: 500;
      }

      .kpi-value {
        font-size: 2.25rem;
        font-weight: 800;
        line-height: 1.1;
        margin-top: 4px;
      }
    }

    .kpi-card-footer {
      display: flex;
      justify-content: flex-end;
    }

    .stacked-avatars {
      display: flex;

      .avatar-circle {
        width: 26px;
        height: 26px;
        border-radius: 50%;
        background: #ffffff;
        color: var(--sx-creeping-death);
        font-size: 9px;
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
        margin-left: -8px;
        border: 2px solid rgba(255, 255, 255, 0.4);

        &:first-child {
          margin-left: 0;
        }
      }
    }

    // ─── Top Categories Widget ────────────────────────────────────────────────
    .top-categories-widget {
      background: #ffffff;
      border-radius: 20px;
      padding: 1.25rem;
      box-shadow: 0 4px 20px rgba(8, 20, 84, 0.04);
      border: 1px solid var(--sx-border);
    }

    .widget-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1rem;

      h3 {
        margin: 0;
        font-size: 1rem;
        font-weight: 700;
        color: var(--sx-creeping-death);
      }
    }

    .category-pills-list {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }

    .category-pill {
      display: flex;
      align-items: center;
      gap: 8px;
      background: var(--sx-page-bg);
      border: 1px solid var(--sx-border);
      padding: 6px 12px;
      border-radius: 12px;
      cursor: pointer;
      transition: all 0.15s ease;

      &:hover, &.selected {
        background: var(--sx-incubi-darkness);

        .cat-name, .cat-badge {
          color: #ffffff;
        }

        .cat-badge {
          background: rgba(255, 255, 255, 0.25);
        }
      }

      .cat-name {
        font-size: 0.8125rem;
        font-weight: 600;
        color: var(--sx-creeping-death);
      }

      .cat-badge {
        background: var(--sx-incubi-darkness);
        color: #ffffff;
        font-size: 0.6875rem;
        font-weight: 700;
        padding: 2px 6px;
        border-radius: 6px;
      }
    }

    // ─── Promo Banner Widget ──────────────────────────────────────────────────
    .promo-banner-widget {
      background: linear-gradient(135deg, #ffffff 0%, #f0f3ff 100%);
      border-radius: 20px;
      padding: 1.25rem 1.5rem;
      border: 1px solid var(--sx-ocean-eyes);
      display: flex;
      align-items: center;
      justify-content: space-between;
      box-shadow: 0 4px 20px rgba(8, 20, 84, 0.04);
      gap: 1rem;
    }

    .banner-content {
      flex: 1;

      .banner-subtext {
        font-size: 0.75rem;
        color: var(--sx-text-muted);
        margin: 0;
      }

      .banner-title {
        margin: 4px 0 12px;
        font-size: 0.9375rem;
        font-weight: 700;
        color: var(--sx-creeping-death);
        line-height: 1.3;
      }

      .banner-cta-btn {
        display: inline-block;
        background: var(--sx-incubi-darkness);
        color: #ffffff;
        padding: 8px 16px;
        border-radius: 10px;
        font-size: 0.8125rem;
        font-weight: 700;
        text-decoration: none;
        box-shadow: 0 4px 12px rgba(14, 33, 160, 0.25);
        transition: transform 0.15s ease;

        &:hover {
          transform: translateY(-1px);
        }
      }
    }

    .banner-illustration {
      width: 110px;
      height: 110px;
      flex-shrink: 0;

      img {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
    }

    // ─── Loading Skeleton ─────────────────────────────────────────────────────
    @keyframes shimmer {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }

    .kpi-skel {
      display: inline-block;
      width: 48px;
      height: 32px;
      border-radius: 6px;
      background: linear-gradient(90deg, rgba(255,255,255,0.15) 25%, rgba(255,255,255,0.35) 50%, rgba(255,255,255,0.15) 75%);
      background-size: 200% 100%;
      animation: shimmer 1.4s infinite;
      vertical-align: middle;
    }

    @media (max-width: 1100px) {
      .dashboard-main-grid {
        grid-template-columns: 1fr;
      }

      .kpi-cards-grid {
        grid-template-columns: repeat(4, 1fr);
      }
    }

    @media (max-width: 700px) {
      .kpi-cards-grid {
        grid-template-columns: 1fr 1fr;
      }

      .ticket-card {
        flex-direction: column;
        gap: 0.75rem;

        .ticket-card-thumb {
          width: 100%;
          height: 100px;
        }
      }

      .tickets-header {
        flex-direction: column;
        align-items: flex-start;
      }

      .tickets-header-controls {
        width: 100%;
        justify-content: flex-start;

        .date-range-filter {
          flex-wrap: wrap;
        }
      }

      .ticket-card-meta {
        flex-wrap: wrap;
        gap: 0.75rem;
      }
    }
  `]
})
export class DashboardPage implements OnInit {
  protected auth = inject(AuthService);
  private dashboardService = inject(DashboardService);
  private ticketService = inject(TicketService);
  private router = inject(Router);
  private snackBar = inject(MatSnackBar);

  stats = signal<DashboardStats>({ total: 0, open: 0, in_progress: 0, closed: 0, avg_close_days: null });
  topCategories = signal<CategoryCount[]>([]);
  allTickets = signal<Ticket[]>([]);
  statsLoading = signal(true);
  ticketsLoading = signal(true);
  ticketsError = signal(false);

  // Interactive Signals
  viewMode = signal<'grid' | 'table'>('grid');
  selectedStatus = signal<string>('all');
  selectedCategory = signal<string>('all');
  startDate = signal<string>('');
  endDate = signal<string>('');
  currentPage = signal<number>(1);
  pageSize = 8;


  // Computed signal that dynamically filters tickets based on all interactive controls
  filteredTickets = computed(() => {
    let list = this.allTickets();

    // 1. Status Filter
    const st = this.selectedStatus();
    if (st === 'pending') {
      list = list.filter((t) => t.status !== 'closed');
    } else if (st !== 'all') {
      list = list.filter((t) => t.status === st);
    }

    // 2. Category Filter
    const cat = this.selectedCategory();
    if (cat !== 'all') {
      list = list.filter((t) => (t.category_name || '').toLowerCase() === cat.toLowerCase());
    }

    // 3. Start Date Filter
    const start = this.startDate();
    if (start) {
      list = list.filter((t) => new Date(t.created_at) >= new Date(start));
    }

    // 4. End Date Filter
    const end = this.endDate();
    if (end) {
      const endDay = new Date(end);
      endDay.setHours(23, 59, 59, 999);
      list = list.filter((t) => new Date(t.created_at) <= endDay);
    }

    return list;
  });

  // Iniciales de quienes crearon los tickets de cada tarjeta (máximo 3).
  cardAvatars = computed(() => {
    const initials = (matches: (t: Ticket) => boolean) =>
      [...new Set(this.allTickets().filter(matches).map((t) => t.created_by_username).filter((name) => !!name))]
        .slice(0, 3)
        .map((name) => ({ name, initials: name!.slice(0, 2).toUpperCase() }));
    return {
      all: initials(() => true),
      pending: initials((t) => t.status !== 'closed'),
      closed: initials((t) => t.status === 'closed'),
    };
  });

  private readonly _filterResetEffect = effect(() => {
    this.selectedStatus();
    this.selectedCategory();
    this.startDate();
    this.endDate();
    this.currentPage.set(1);
  });

  // Displayed tickets for current page
  displayedTickets = computed(() => {
    const list = this.filteredTickets();
    const page = this.currentPage();
    const start = (page - 1) * this.pageSize;
    return list.slice(start, start + this.pageSize);
  });

  // Total pages array for pagination UI
  totalPagesArray = computed(() => {
    const total = this.filteredTickets().length;
    const count = Math.ceil(total / this.pageSize) || 1;
    return Array.from({ length: count }, (_, i) => i + 1);
  });

  ngOnInit() {
    this.dashboardService.getStats().subscribe({
      next: (s) => {
        this.stats.set(s);
        this.statsLoading.set(false);
      },
      error: () => {
        this.statsLoading.set(false);
        this.snackBar.open('No se pudieron cargar las estadísticas.', 'OK', { duration: 4000 });
      },
    });

    this.dashboardService.getByCategory().subscribe({
      next: (cats) => this.topCategories.set(cats),
      error: () => {},
    });

    this.ticketService.getAll({ pageSize: 500 }).subscribe({
      next: (page: any) => {
        this.allTickets.set(Array.isArray(page) ? page : (page.results ?? []));
        this.ticketsLoading.set(false);
      },
      error: () => {
        this.ticketsError.set(true);
        this.ticketsLoading.set(false);
      },
    });
  }

  ticketCode(id: number): string {
    return `#${String(id).padStart(5, '0')}`;
  }

  copyTicketCode(id: number): void {
    navigator.clipboard.writeText(this.ticketCode(id)).catch(() => {});
  }

  clearDates() {
    this.startDate.set('');
    this.endDate.set('');
  }

  setPage(page: number) {
    this.currentPage.set(page);
  }

  changePage(delta: number) {
    const maxPage = this.totalPagesArray().length;
    const next = Math.min(Math.max(1, this.currentPage() + delta), maxPage);
    this.currentPage.set(next);
  }

  // Export Filtered Tickets to CSV File
  exportTicketsCSV() {
    const tickets = this.filteredTickets();
    if (!tickets.length) {
      this.snackBar.open('No hay tickets para exportar con los filtros actuales.', 'OK', { duration: 4000 });
      return;
    }

    const headers = ['ID', 'Titulo', 'Estado', 'Prioridad', 'Solicitante', 'Asignado', 'Fecha Creacion'];
    const rows = tickets.map((t) => [
      this.ticketCode(t.id),
      `"${(t.title || '').replace(/"/g, '""')}"`,
      t.status,
      t.priority,
      `"${t.created_by_username || ''}"`,
      `"${t.assigned_to_username || 'Sin asignar'}"`,
      t.created_at,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `tickets_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

}


