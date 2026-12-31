
import { Component, OnDestroy, inject, signal } from '@angular/core';
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';

import { AuthService } from '../../features/auth/services/auth.service';
import { DeliveryGpsService } from '../../features/delivery/services/delivery-gps.service';
import { QbTabPillDirective } from '../../shared/directives/qb-tab-pill.directive';

@Component({
  selector: 'app-delivery-partner-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    QbTabPillDirective,
  ],
  templateUrl: './delivery-partner-layout.html',
})
export class DeliveryPartnerLayoutComponent implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly gps = inject(DeliveryGpsService);

  readonly isSidebarOpen = signal(false);
  readonly user = this.auth.user;

  readonly navigationItems = [
    { route: '/delivery/dashboard', label: 'Dashboard', icon: '▦' },
    { route: '/delivery/profile', label: 'My Profile', icon: '♙' },
    { route: '/delivery/deliveries', label: 'Deliveries', icon: '▢' },
    { route: '/delivery/active', label: 'Active Delivery', icon: '⇢' },
    { route: '/delivery/history', label: 'Delivery History', icon: '◷' },
    { route: '/delivery/earnings', label: 'Earnings', icon: '₹' },
    { route: '/delivery/notifications', label: 'Notifications', icon: '◉' },
  ];

  toggleSidebar(): void {
    this.isSidebarOpen.update(open => !open);
  }

  closeSidebar(): void {
    this.isSidebarOpen.set(false);
  }

  ngOnDestroy(): void {
    this.gps.destroy();
  }

  logout(): void {
    this.closeSidebar();
    this.gps.destroy();

    this.auth.logout().subscribe({
      next: () => this.router.navigate(['/login']),
      error: () => this.router.navigate(['/login']),
    });
  }
}
