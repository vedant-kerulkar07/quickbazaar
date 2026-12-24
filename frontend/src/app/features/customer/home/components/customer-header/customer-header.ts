
import { Component, effect, inject, signal } from '@angular/core';
import {
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../../../auth/services/auth.service';
import { CategoryDrawerComponent } from '../category-drawer/category-drawer';
import { CustomerCartService } from '../../../cart/services/customer-cart.service';

@Component({
  selector: 'app-customer-header',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    CategoryDrawerComponent,
  ],
  templateUrl: './customer-header.html',
  styleUrl: './customer-header.css',
})
export class CustomerHeaderComponent {
  readonly user = inject(AuthService).user;
  readonly searchTerm = signal('');

  private readonly authService = inject(AuthService);
  private readonly cartService = inject(CustomerCartService);

  readonly cartItemCount = this.cartService.itemCount;
  readonly isLoggingOut = signal(false);
  readonly logoutError = signal('');
  readonly isMobileAccountOpen = signal(false);

  private readonly router = inject(Router);

  constructor() {
    effect(() => {
      const user = this.authService.user();

      if (user?.role === 'customer') {
        this.cartService.refreshCart();
      } else {
        this.cartService.setCart({
          cart_id: 0,
          customer_id: 0,
          items: [],
          summary: {
            total_items: 0,
            subtotal: 0,
          },
        });
      }
    });
  }

  submitSearch(event: SubmitEvent): void {
    event.preventDefault();

    const query = this.searchTerm().trim();

    void this.router.navigate(['/customer/search'], {
      queryParams: {
        q: query || null,
      },
    });
  }

  updateSearch(event: Event): void {
    this.searchTerm.set(
      (event.target as HTMLInputElement).value,
    );
  }

  toggleMobileAccount(): void {
    this.isMobileAccountOpen.update((open) => !open);
  }

  closeMobileAccount(): void {
    this.isMobileAccountOpen.set(false);
  }

  logout(): void {
    if (this.isLoggingOut()) {
      return;
    }

    this.isLoggingOut.set(true);
    this.logoutError.set('');

    this.authService.logout()
      .pipe(finalize(() => this.isLoggingOut.set(false)))
      .subscribe({
        next: (response) => {
          if (!response.success) {
            this.logoutError.set(
              response.message || 'Unable to log out. Please try again.',
            );
            return;
          }

          this.closeMobileAccount();
          void this.router.navigate(['/customer/home']);
        },
        error: (error) => {
          this.logoutError.set(
            error.error?.message || 'Unable to log out. Please try again.',
          );
        },
      });
  }
}
