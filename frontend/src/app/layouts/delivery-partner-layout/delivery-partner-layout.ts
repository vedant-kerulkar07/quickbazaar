import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../features/auth/services/auth.service';

@Component({
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './delivery-partner-layout.html',
})
export class DeliveryPartnerLayoutComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly isSidebarOpen = signal(false);
  readonly navigationItems = [
    { route: '/delivery/dashboard', label: 'Dashboard', icon: '▦' },
    { route: '/delivery/profile', label: 'My Profile', icon: '♙' },
    { route: '/delivery/deliveries', label: 'Deliveries', icon: '▢' },
    { route: '/delivery/active', label: 'Active Delivery', icon: '⇢' },
    { route: '/delivery/history', label: 'Delivery History', icon: '◷' },
    { route: '/delivery/earnings', label: 'Earnings', icon: '₹' },
    { route: '/delivery/notifications', label: 'Notifications', icon: '◉' },
  ];
  readonly user = this.auth.user;

  toggleSidebar(): void {
    this.isSidebarOpen.update(value => !value);
  }
  closeSidebar(): void {
    this.isSidebarOpen.set(false);
  }
  logout(): void {
    this.auth.logout().subscribe({
      next: () => this.router.navigate(['/login']),
      error: () => this.router.navigate(['/login']),
    });
  }
}
