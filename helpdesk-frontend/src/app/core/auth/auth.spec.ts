import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from './auth';
import { environment } from '../../../environments/environment';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let router: Router;
  let memoryLocal: Storage;
  let memorySession: Storage;

  beforeEach(() => {
    memoryLocal = createMemoryStorage();
    memorySession = createMemoryStorage();
    vi.stubGlobal('localStorage', memoryLocal);
    vi.stubGlobal('sessionStorage', memorySession);

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpMock?.verify();
    vi.unstubAllGlobals();
  });

  it('stores tokens and user metadata on login', () => {
    service.login({ username: 'agente', password: 'secret' }, true).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login/`);
    expect(req.request.method).toBe('POST');
    req.flush({
      access: 'acc-123',
      refresh: 'ref-456',
      user: { id: 7, username: 'agente', role: 'agent' },
    });

    expect(service.isAuthenticated()).toBe(true);
    expect(service.getToken()).toBe('acc-123');
    expect(service.getUserRole()).toBe('agent');
    expect(service.getUsername()).toBe('agente');
    expect(service.getUserId()).toBe(7);
  });

  it('clears storage and navigates to /login on logout', () => {
    memoryLocal.setItem('access_token', 'tok');
    memorySession.setItem('refresh_token', 'ref');
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    service.logout();

    expect(service.isAuthenticated()).toBe(false);
    expect(memoryLocal.getItem('access_token')).toBeNull();
    expect(memorySession.getItem('refresh_token')).toBeNull();
    expect(navSpy).toHaveBeenCalledWith(['/login']);
  });
});
