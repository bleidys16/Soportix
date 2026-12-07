import { AfterViewInit, Component, ElementRef, HostListener, OnInit, ViewChild, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/auth/auth';
import { LogoComponent } from '../../core/components/logo/logo';
import { TileFieldComponent } from '../../core/components/tile-field/tile-field.component';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-landing-page',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule, LogoComponent, TileFieldComponent],
  templateUrl: './landing-page.html',
  styleUrl: './landing-page.scss',
})
export class LandingPage implements OnInit, AfterViewInit {
  @ViewChild('featuresGrid') featuresGrid?: ElementRef<HTMLElement>;

  demoLoading = signal(false);
  demoSlowStart = signal(false);
  demoError = signal<string | null>(null);
  mobileMenuOpen = signal(false);
  legalModal = signal<'privacy' | 'terms' | 'security' | null>(null);
  private slowStartTimer?: ReturnType<typeof setTimeout>;

  trustItems = [
    'Gestión de tickets',
    '3 roles de acceso',
    'Dashboard y reportes',
    'Respuestas predefinidas',
    'CSAT',
    'Adjuntos',
  ];

  steps = [
    {
      title: 'Creas el ticket',
      text: 'Describes el problema, eliges la categoría y adjuntas capturas si hace falta.',
    },
    {
      title: 'El agente responde',
      text: 'Un agente toma el caso, comenta el avance y actualiza el estado mientras lo resuelve.',
    },
    {
      title: 'Calificas el cierre',
      text: 'Cuando el agente lo cierra, calificas la atención recibida con estrellas.',
    },
  ];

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

  features = [
    {
      icon: 'confirmation_number',
      image: '/features/tickets.webp',
      title: 'Gestión de tickets',
      text: 'Crea, prioriza y da seguimiento a cada ticket desde su apertura hasta su cierre.',
    },
    {
      icon: 'dashboard',
      image: '/features/dashboard.webp',
      title: 'Dashboard y reportes',
      text: 'Visualiza el estado del equipo, tiempos de resolución y volumen de tickets en tiempo real.',
    },
    {
      icon: 'category',
      image: '/features/categorias.webp',
      title: 'Categorías',
      text: 'Organiza los tickets por categoría para encontrar y priorizar más rápido.',
    },
    {
      icon: 'quickreply',
      image: '/features/respuestas.webp',
      title: 'Respuestas predefinidas',
      text: 'Los agentes responden en segundos con plantillas reutilizables para casos frecuentes.',
    },
    {
      icon: 'star',
      image: '/features/csat.webp',
      title: 'Satisfacción (CSAT)',
      text: 'Cada ticket cerrado pide una calificación para medir la calidad del soporte.',
    },
    {
      icon: 'attach_file',
      image: '/features/adjuntos.webp',
      title: 'Adjuntar archivos',
      text: 'Capturas, documentos y evidencias directamente en la conversación del ticket.',
    },
  ];

  constructor(
    private auth: AuthService,
    private router: Router,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    // Ping de calentamiento: despierta el servidor Render antes de que el usuario
    // pulse "Probar demo", reduciendo el cold start de ~15 s a < 3 s.
    this.http.get(`${environment.apiUrl}/health/`, { responseType: 'json' }).subscribe({ error: () => {} });
    // Precargar el chunk lazy del dashboard para que la navegación sea inmediata.
    import('../dashboard/dashboard.routes').catch(() => {});
  }

  ngAfterViewInit(): void {
    const cards = this.featuresGrid?.nativeElement.querySelectorAll('.feature-row');
    if (!cards?.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );

    cards.forEach((card) => observer.observe(card));
  }

  tryDemo(): void {
    this.closeMobileMenu();
    this.demoError.set(null);
    this.demoSlowStart.set(false);
    this.demoLoading.set(true);
    this.slowStartTimer = setTimeout(() => this.demoSlowStart.set(true), 3000);
    this.auth.login({ username: 'demo', password: 'Demo123456' }, false).subscribe({
      next: () => {
        clearTimeout(this.slowStartTimer);
        this.router.navigate(['/dashboard']);
      },
      error: () => {
        clearTimeout(this.slowStartTimer);
        this.demoLoading.set(false);
        this.demoSlowStart.set(false);
        this.demoError.set('No se pudo iniciar la demo. Intenta de nuevo.');
      },
    });
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update((open) => !open);
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  scrollToSection(sectionId: string): void {
    this.closeMobileMenu();
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  openLegalModal(type: 'privacy' | 'terms' | 'security'): void {
    this.closeMobileMenu();
    this.legalModal.set(type);
    document.body.style.overflow = 'hidden';
  }

  closeLegalModal(): void {
    this.legalModal.set(null);
    document.body.style.overflow = '';
  }

  @HostListener('window:keydown.escape')
  onEscape(): void {
    if (this.legalModal()) {
      this.closeLegalModal();
    }
  }
}
