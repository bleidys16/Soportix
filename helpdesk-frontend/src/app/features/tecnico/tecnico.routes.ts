import { Routes } from '@angular/router';

export default [
  { path: '', redirectTo: '/tickets', pathMatch: 'full' },
  { path: ':id', redirectTo: '/tickets/:id', pathMatch: 'full' },
] as Routes;
