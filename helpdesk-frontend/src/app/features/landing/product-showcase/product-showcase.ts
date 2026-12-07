import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { LogoComponent } from '../../../core/components/logo/logo';

@Component({
  selector: 'app-product-showcase',
  standalone: true,
  imports: [MatIconModule, LogoComponent],
  templateUrl: './product-showcase.html',
  styleUrl: './product-showcase.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductShowcase {
  tickets = [
    { priority: 'high', label: 'Alta', title: 'No puedo acceder al correo corporativo' },
    { priority: 'medium', label: 'Media', title: 'La VPN se desconecta cada 10 minutos' },
    { priority: 'low', label: 'Baja', title: 'Instalar licencia en equipo nuevo' },
    { priority: 'medium', label: 'Media', title: 'Impresora del piso 2 sin conexión' },
  ];

  categories = [
    { name: 'Software', open: 22, progress: 24, closed: 54 },
    { name: 'Hardware', open: 30, progress: 16, closed: 54 },
    { name: 'Redes', open: 16, progress: 30, closed: 54 },
  ];

  closeDays = [62, 80, 54, 70, 44, 52, 36];
}
