import { HttpContextToken, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, throwError } from 'rxjs';

export const SILENT_ERRORS = new HttpContextToken<boolean>(() => false);

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const snackBar = inject(MatSnackBar);

  return next(req).pipe(
    catchError((error) => {
      // Los 401 los maneja jwtInterceptor (refresco de token o logout); no duplicar el aviso aquí.
      if (error?.status !== 401 && !req.context.get(SILENT_ERRORS)) {
        const msg = error.error?.detail || error.error?.message || error.statusText || 'Error inesperado';
        snackBar.open(msg, 'Cerrar', { duration: 5000, panelClass: 'error-snackbar' });
      }
      return throwError(() => error);
    })
  );
};
