
import { Component, inject, signal } from '@angular/core';
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';

import { AuthService } from '../../features/auth/services/auth.service';
import { QbTabPillDirective } from '../../shared/directives/qb-tab-pill.directive';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    QbTabPillDirective,
  ],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.css',
})
export class AdminLayoutComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly isSidebarOpen = signal(false);

  readonly navigationItems = [
    {
      label: 'Dashboard',
      icon: 'layout-dashboard',
      route: '/admin/dashboard',
    },
    {
      label: 'Product verification',
      icon: 'shield-check',
      route: '/admin/product-verification',
    },
    {
      label: 'Users',
      icon: 'users',
      route: '/admin/users',
    },
    {
      label: 'Shop Owners',
      icon: 'store',
      route: '/admin/shop-owners',
    },
    {
      label: 'Shops',
      icon: 'store',
      route: '/admin/shops',
    },
    {
      label: 'Categories',
      icon: 'layers',
      route: '/admin/categories',
    },
    {
      label: 'Delivery Partners',
      icon: 'truck',
      route: '/admin/delivery-partners',
    },
    {
      label: 'Orders',
      icon: 'shopping-bag',
      route: '/admin/orders',
    },
    {
      label: 'Reports',
      icon: 'chart-no-axes-combined',
      route: '/admin/reports',
    },
  ];

  toggleSidebar(): void {
    this.isSidebarOpen.update(open => !open);
  }

  closeSidebar(): void {
    this.isSidebarOpen.set(false);
  }

  logout(): void {
    this.closeSidebar();

    this.authService.logout().subscribe({
      next: () => this.router.navigate(['/login']),
      error: () => this.router.navigate(['/login']),
    });
  }
}
