import { Component, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../../../auth/services/auth.service';
import { CategoryDrawerComponent } from
  '../category-drawer/category-drawer';
import { CustomerCartService } from '../../../cart/services/customer-cart.service';

@Component({
  selector: 'app-customer-header',
  standalone: true,
  imports: [
    RouterLink,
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
          summary: { total_items: 0, subtotal: 0 },
        });
      }
    });
  }

  submitSearch(event: SubmitEvent): void {
    event.preventDefault();
    const query = this.searchTerm().trim();

    void this.router.navigate(['/customer/search'], {
      queryParams: { q: query || null },
    });
  }

  updateSearch(event: Event): void {
    this.searchTerm.set(
      (event.target as HTMLInputElement).value
    );
  }
}