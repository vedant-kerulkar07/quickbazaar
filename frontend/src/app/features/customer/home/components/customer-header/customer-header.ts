
import { Component, ElementRef, HostListener, OnDestroy, ViewChild, effect, inject, signal } from '@angular/core';
import {
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../../../auth/services/auth.service';
import { CategoryDrawerComponent } from '../category-drawer/category-drawer';
import { CustomerCartService } from '../../../cart/services/customer-cart.service';
import { QbMagneticDirective } from '../../../../../shared/directives/qb-magnetic.directive';

@Component({
  selector: 'app-customer-header',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    CategoryDrawerComponent,
    QbMagneticDirective,
  ],
  templateUrl: './customer-header.html',
  styleUrl: './customer-header.css',
})
export class CustomerHeaderComponent implements OnDestroy {
  readonly user = inject(AuthService).user;
  readonly searchTerm = signal('');
  @ViewChild('accountMenuTrigger') private accountMenuTrigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('accountMenu') private accountMenu?: ElementRef<HTMLElement>;

  private readonly authService = inject(AuthService);
  private readonly cartService = inject(CustomerCartService);

  readonly cartItemCount = this.cartService.itemCount;
  readonly isLoggingOut = signal(false);
  readonly logoutError = signal('');
  readonly isMobileAccountOpen = signal(false);

  private readonly router = inject(Router);
  private focusMenuTimer?: number;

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
    if (this.isMobileAccountOpen()) {
      this.closeMobileAccount(true);
      return;
    }

    this.isMobileAccountOpen.set(true);
    if (this.focusMenuTimer !== undefined) {
      window.clearTimeout(this.focusMenuTimer);
    }
    this.focusMenuTimer = window.setTimeout(() => {
      this.focusMenuTimer = undefined;
      this.accountMenu?.nativeElement
        .querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')
        ?.focus();
    }, 0);
  }

  closeMobileAccount(restoreFocus = false): void {
    if (this.focusMenuTimer !== undefined) {
      window.clearTimeout(this.focusMenuTimer);
      this.focusMenuTimer = undefined;
    }
    this.isMobileAccountOpen.set(false);
    if (restoreFocus) {
      Promise.resolve().then(() => this.accountMenuTrigger?.nativeElement.focus());
    }
  }

  ngOnDestroy(): void {
    if (this.focusMenuTimer !== undefined) {
      window.clearTimeout(this.focusMenuTimer);
      this.focusMenuTimer = undefined;
    }
  }

  @HostListener('document:keydown.escape')
  closeAccountMenuWithEscape(): void {
    if (this.isMobileAccountOpen()) {
      this.closeMobileAccount(true);
    }
  }

  onMenuKeydown(event: KeyboardEvent): void {
    if (!this.accountMenu) {
      return;
    }

    const items = Array.from(
      this.accountMenu.nativeElement.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not(:disabled)',
      ),
    );
    if (!items.length) {
      return;
    }

    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    let nextIndex: number | null = null;

    switch (event.key) {
      case 'ArrowDown':
        nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
        break;
      case 'ArrowUp':
        nextIndex = currentIndex < 0 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = items.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    items[nextIndex].focus();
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
