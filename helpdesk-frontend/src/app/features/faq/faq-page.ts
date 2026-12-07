import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { LogoComponent } from '../../core/components/logo/logo';

@Component({
  selector: 'app-faq-page',
  standalone: true,
  imports: [RouterLink, MatIconModule, LogoComponent],
  templateUrl: './faq-page.html',
  styleUrl: './faq-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FaqPage implements OnInit {
  faqs = [
    {
      question: '¿Necesito tarjeta o registrarme para probarlo?',
      answer: 'No. El botón "Probar demo" te da acceso inmediato con una cuenta de solo lectura, sin formularios.',
    },
    {
      question: '¿La demo puede dañar los datos de ejemplo?',
      answer: 'No. La cuenta demo puede navegar toda la app, pero tiene bloqueada cualquier escritura: no crea, edita ni borra nada.',
    },
    {
      question: '¿Cuántos agentes, usuarios o categorías puedo tener?',
      answer: 'Los que tu equipo necesite. El administrador crea usuarios, asigna roles y define categorías sin límite desde su panel.',
    },
    {
      question: '¿Cualquiera puede ver mis tickets?',
      answer: 'No. Cada usuario ve solo los tickets que creó; los agentes ven los que tienen asignados y el administrador tiene la vista completa.',
    },
  ];

  ngOnInit(): void {
    // Al llegar desde el pie de la landing, el router conserva el scroll anterior.
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}
