import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, throwError, of } from 'rxjs';
import { map, tap, catchError } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { DashboardService } from '../services/dashboard.service';

export interface LoginCredentials {
  username: string;
  password: string;
}

const KEYS = ['access_token', 'refresh_token', 'role', 'username', 'userId'];

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private apiUrl = environment.apiUrl;

  constructor(private http: HttpClient, private router: Router, private dashboardService: DashboardService) {}

  login(credentials: LoginCredentials, remember = true): Observable<any> {
    const storage = remember ? localStorage : sessionStorage;
    return this.http.post<{ access: string; refresh: string; user: { id: number; username: string; role: string } }>(
      `${this.apiUrl}/auth/login/`, credentials
    ).pipe(
      tap((response) => {
        storage.setItem('access_token', response.access);
        storage.setItem('refresh_token', response.refresh);
        if (response.user) {
          storage.setItem('role', response.user.role);
          storage.setItem('username', response.user.username);
          storage.setItem('userId', String(response.user.id));
        }
      })
    );
  }

  register(data: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/auth/register/`, data);
  }

  refreshAccessToken(): Observable<string> {
    const refresh = this.read('refresh_token');
    if (!refresh) {
      return throwError(() => new Error('No hay refresh token disponible.'));
    }
    const storage = localStorage.getItem('access_token') ? localStorage : sessionStorage;
    return this.http.post<{ access: string }>(`${this.apiUrl}/auth/token/refresh/`, { refresh }).pipe(
      tap((res) => storage.setItem('access_token', res.access)),
      map((res) => res.access)
    );
  }

  logout(): void {
    KEYS.forEach((k) => {
      localStorage.removeItem(k);
      sessionStorage.removeItem(k);
    });
    this.dashboardService.invalidate();
    this.router.navigate(['/login']);
  }

  private read(key: string): string | null {
    return localStorage.getItem(key) ?? sessionStorage.getItem(key);
  }

  getToken(): string | null {
    return this.read('access_token');
  }

  getUserRole(): string | null {
    const stored = this.read('role');
    if (stored) return stored;
    return this.decodeTokenField('role');
  }

  getUsername(): string | null {
    const stored = this.read('username');
    if (stored) return stored;
    return this.decodeTokenField('username');
  }

  getUserId(): number | null {
    const id = this.read('userId');
    if (id) return Number(id);
    const fromToken = this.decodeTokenField('user_id');
    return fromToken ? Number(fromToken) : null;
  }

  private decodeTokenField(field: string): string | null {
    try {
      const token = this.getToken();
      if (!token) return null;
      const payload = JSON.parse(atob(token.split('.')[1]));
      return payload[field] ?? null;
    } catch {
      return null;
    }
  }

  isAuthenticated(): boolean {
    return !!this.getToken();
  }

  /** Si el username no está en storage, lo fetcha del API y lo persiste. */
  resolveUsername(): Observable<string | null> {
    const stored = this.getUsername();
    if (stored) return of(stored);
    const id = this.getUserId();
    if (!id) return of(null);
    const storage = localStorage.getItem('access_token') ? localStorage : sessionStorage;
    return this.http.get<{ username: string }>(`${this.apiUrl}/users/${id}/`).pipe(
      tap((u) => storage.setItem('username', u.username)),
      map((u) => u.username),
      catchError(() => of(null)),
    );
  }
}
