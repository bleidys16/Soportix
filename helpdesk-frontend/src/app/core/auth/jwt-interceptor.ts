import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { BehaviorSubject, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { AuthService } from './auth';

const AUTH_ENDPOINTS = ['/auth/login/', '/auth/register/', '/auth/token/refresh/'];

// Module-level shared state: a single refresh can be in flight at a time.
// All concurrent 401s wait on refreshToken$ and retry once the token arrives.
let isRefreshing = false;
const refreshToken$ = new BehaviorSubject<string | null>(null);

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.getToken();
  const authReq = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  const isAuthEndpoint = AUTH_ENDPOINTS.some((path) => req.url.includes(path));

  return next(authReq).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || isAuthEndpoint) {
        return throwError(() => error);
      }

      if (isRefreshing) {
        // Another request already started the refresh; wait for it, then retry.
        return refreshToken$.pipe(
          filter((t): t is string => t !== null),
          take(1),
          switchMap((newToken) =>
            next(req.clone({ setHeaders: { Authorization: `Bearer ${newToken}` } }))
          )
        );
      }

      isRefreshing = true;
      refreshToken$.next(null);

      return auth.refreshAccessToken().pipe(
        switchMap((newToken) => {
          isRefreshing = false;
          refreshToken$.next(newToken);
          return next(req.clone({ setHeaders: { Authorization: `Bearer ${newToken}` } }));
        }),
        catchError((refreshError) => {
          isRefreshing = false;
          refreshToken$.next(null);
          auth.logout();
          return throwError(() => refreshError);
        })
      );
    })
  );
};
