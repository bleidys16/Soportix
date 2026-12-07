import { HttpErrorResponse } from '@angular/common/http';

const FIELD_LABELS: Record<string, string> = {
  title: 'Título',
  description: 'Descripción',
  category: 'Categoría',
  name: 'Nombre',
  color: 'Color',
  body: 'Contenido',
  email: 'Correo',
  password: 'Contraseña',
  file: 'Archivo',
};

/** Convierte un error de la API en un mensaje en español que se pueda mostrar tal cual. */
export function apiErrorMessage(error: HttpErrorResponse): string {
  if (error.status === 0) return 'No se pudo conectar con el servidor. Revisa tu conexión.';
  if (error.status === 404) return 'No encontramos lo que buscabas.';
  if (error.status >= 500) return 'El servidor tuvo un problema. Intenta de nuevo en un momento.';

  const body = error.error;
  if (body && typeof body === 'object') {
    if (typeof body.detail === 'string') return body.detail;

    // Errores de validación de DRF: { campo: ['mensaje', ...] }
    const [field, value] = Object.entries(body)[0] ?? [];
    const message = Array.isArray(value) ? value[0] : value;
    if (field && typeof message === 'string') {
      // Los mensajes genéricos ("...este campo...") no dicen cuál es el campo.
      const label = FIELD_LABELS[field];
      return label && /este campo/i.test(message) ? `${label}: ${message}` : message;
    }
  }

  return 'No se pudo completar la acción.';
}
