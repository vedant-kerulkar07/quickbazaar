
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
  selector: 'app-shop-owner-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    QbTabPillDirective,
  ],
  templateUrl: './shop-owner-layout.html',
})
export class ShopOwnerLayoutComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly isSidebarOpen = signal(false);

  readonly navigationItems = [
    { route: '/owner/dashboard', label: 'Dashboard', icon: '▦' },
    { route: '/owner/shop', label: 'Shop Profile', icon: '▣' },
    { route: '/owner/business-hours', label: 'Business Hours', icon: '◷' },
    { route: '/owner/holidays', label: 'Holidays', icon: '▤' },
    { route: '/owner/delivery-slots', label: 'Delivery Slots', icon: '◴' },
    { route: '/owner/products', label: 'Products', icon: '◫' },
    { route: '/owner/inventory', label: 'Inventory', icon: '▥' },
    { route: '/owner/reports', label: 'Reports', icon: '▧' },
    { route: '/owner/notifications', label: 'Notifications', icon: '◉' },
    { route: '/owner/orders', label: 'Orders', icon: '▢' },
  ];

  toggleSidebar(): void {
    this.isSidebarOpen.update(open => !open);
  }

  closeSidebar(): void {
    this.isSidebarOpen.set(false);
  }

  logout(): void {
    this.closeSidebar();

    this.auth.logout().subscribe({
      complete: () => {
        this.router.navigate(['/login']);
      },
    });
  }
}
