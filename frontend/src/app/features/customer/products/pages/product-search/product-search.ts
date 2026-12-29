import {
  Component,
  DestroyRef,
  OnInit,
  effect,
  inject,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  EMPTY,
  Subject,
  catchError,
  finalize,
  switchMap,
  tap,
} from 'rxjs';

import { AuthService } from '../../../../auth/services/auth.service';
import { CustomerAddressService } from '../../../addresses/services/customer-address.service';
import { CategoryService } from '../../../home/services/category.service';
import { Category } from '../../../home/models/category.model';
import { ProductService } from '../../services/product.service';
import {
  Product,
  ProductFilters,
  ProductPagination,
} from '../../models/product.model';

import { ErrorStateComponent } from '../../../shared/components/error-state/error-state';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state';
import { ProductGridComponent } from '../../../shared/components/product-grid/product-grid';
import { ShopDiscoveryComponent } from '../../../home/components/shop-discovery/shop-discovery';
import { ToastService } from '../../../../../core/services/toast.service';

interface ProductSearchRequest {
  filters: ProductFilters;
  requestId: number;
}

@Component({
  selector: 'app-product-search',
  standalone: true,
  imports: [
    RouterLink,
    ErrorStateComponent,
    LoadingStateComponent,
    ProductGridComponent,
    ShopDiscoveryComponent,
  ],
  templateUrl: './product-search.html',
})
export class ProductSearchComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly addressService = inject(CustomerAddressService);
  private readonly categoryService = inject(CategoryService);
  private readonly productService = inject(ProductService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productRequests = new Subject<ProductSearchRequest>();

  readonly categories = signal<Category[]>([]);
  readonly categoriesLoading = signal(true);
  readonly categoriesError = signal('');
  readonly selectedCategoryId = signal<number | null>(null);
  readonly products = signal<Product[]>([]);
  readonly pagination = signal<ProductPagination | null>(null);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly searchTerm = signal('');
  readonly activeSearch = signal('');
  readonly sortBy = signal<NonNullable<ProductFilters['sort']>>('newest');
  readonly currentPage = signal(1);
  readonly pageSize = 12;

  private addressContextReady = false;
  private lastAddressId = this.addressService.selectedAddress()?.id ?? null;
  private requestId = 0;
  private ignoreNextAddressChange = false;

  constructor() {
    this.productRequests
      .pipe(
        switchMap(({ filters, requestId }) => {
          this.isLoading.set(true);
          this.errorMessage.set('');
          this.pagination.set(null);

          return this.productService.getProducts(filters).pipe(
            tap((response) => {
              if (!this.isCurrentRequest(requestId)) {
                return;
              }
              if (response.success) {
                this.products.set(response.data);
                this.pagination.set(response.pagination);
              } else {
                this.products.set([]);
                this.errorMessage.set(
                  response.message || 'Unable to load products.'
                );
                this.toast.error(
                  response.message || 'Unable to load products.'
                );
              }
            }),
            catchError((error: HttpErrorResponse) => {
              if (!this.isCurrentRequest(requestId)) {
                return EMPTY;
              }
              this.products.set([]);
              const message = this.productErrorMessage(error);
              this.errorMessage.set(message);
              this.toast.error(
                this.toast.fromHttpError(
                  error,
                  'Unable to load products. Please try again.'
                )
              );
              if (
                error.error?.message === 'Address not found.' &&
                filters.addressId
              ) {
                this.invalidateUnavailableAddress(filters.addressId);
              }
              return EMPTY;
            }),
            finalize(() => {
              if (this.isCurrentRequest(requestId)) {
                this.isLoading.set(false);
              }
            })
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();

    effect(() => {
      const addressId = this.addressService.selectedAddress()?.id ?? null;
      if (addressId === this.lastAddressId) {
        return;
      }

      this.lastAddressId = addressId;
      if (this.ignoreNextAddressChange) {
        this.ignoreNextAddressChange = false;
        return;
      }

      if (this.addressContextReady) {
        this.currentPage.set(1);
        this.loadProducts();
      }
    });
  }

  ngOnInit(): void {
    this.loadCategories();

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
      const query = params.get('q')?.trim() ?? '';
      const categoryId = Number(params.get('categoryId'));

      this.searchTerm.set(query);
      this.activeSearch.set(query);
      this.selectedCategoryId.set(
        Number.isSafeInteger(categoryId) && categoryId > 0
          ? categoryId
          : null
      );
      this.currentPage.set(1);
      if (this.addressContextReady) {
        this.loadProducts();
      }
    });

    this.loadAddressContext();
  }

  loadCategories(): void {
    this.categoriesLoading.set(true);
    this.categoriesError.set('');

    this.categoryService
      .getCategories(1, 50)
      .pipe(finalize(() => this.categoriesLoading.set(false)))
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.categories.set(response.data);
          } else {
            this.categoriesError.set(
              response.message || 'Unable to load categories.'
            );
            this.toast.error(response.message || 'Unable to load categories.');
          }
        },
        error: (error) => {
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load categories. Please try again.'));
          this.categoriesError.set(
            error.error?.message ||
              'Unable to load categories. Please try again.'
          );
        },
      });
  }

  loadProducts(): void {
    if (!this.addressContextReady) {
      return;
    }

    const filters: ProductFilters = {
      page: this.currentPage(),
      limit: this.pageSize,
      search: this.activeSearch(),
      sort: this.sortBy(),
    };
    const addressId = this.addressService.selectedAddress()?.id;
    if (addressId !== undefined) {
      filters.addressId = addressId;
    }
    const categoryId = this.selectedCategoryId();

    if (categoryId !== null) {
      filters.categoryId = categoryId;
    }

    this.productRequests.next({
      filters,
      requestId: ++this.requestId,
    });
  }

  applySearch(): void {
    const query = this.searchTerm().trim();

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: query || null,
        page: null,
      },
      queryParamsHandling: 'merge',
    });
  }

  updateSearch(event: Event): void {
    this.searchTerm.set(
      (event.target as HTMLInputElement).value
    );
  }

  updateCategory(event: Event): void {
    const categoryId = Number(
      (event.target as HTMLSelectElement).value
    );

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        categoryId:
          Number.isSafeInteger(categoryId) && categoryId > 0
            ? categoryId
            : null,
        page: null,
      },
      queryParamsHandling: 'merge',
    });
  }

  updateSort(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const allowedSorts: NonNullable<ProductFilters['sort']>[] = [
      'newest',
      'oldest',
      'price_low',
      'price_high',
      'name_asc',
      'name_desc',
    ];

    const sort = allowedSorts.find((allowedSort) => allowedSort === value);

    if (!sort) {
      return;
    }

    this.sortBy.set(sort);
    this.currentPage.set(1);
    this.loadProducts();
  }

  clearFilters(): void {
    this.searchTerm.set('');
    this.activeSearch.set('');
    this.selectedCategoryId.set(null);
    this.sortBy.set('newest');
    this.currentPage.set(1);

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: null,
        categoryId: null,
        page: null,
      },
      queryParamsHandling: 'merge',
    });
  }

  goToPage(page: number): void {
    const totalPages = this.pagination()?.totalPages ?? 0;

    if (
      page < 1 ||
      page > totalPages ||
      page === this.currentPage()
    ) {
      return;
    }

    this.currentPage.set(page);
    this.loadProducts();
  }

  previousPage(): void {
    this.goToPage(this.currentPage() - 1);
  }

  nextPage(): void {
    this.goToPage(this.currentPage() + 1);
  }

  private loadAddressContext(): void {
    if (this.auth.user()?.role !== 'customer') {
      this.addressContextReady = true;
      this.loadProducts();
      return;
    }

    this.addressService
      .ensureAddressesLoaded()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.lastAddressId =
            this.addressService.selectedAddress()?.id ?? null;
          this.addressContextReady = true;
          this.loadProducts();
        },
        error: () => {
          this.addressContextReady = true;
          this.loadProducts();
        },
      });
  }

  private isCurrentRequest(requestId: number): boolean {
    return requestId === this.requestId;
  }

  private productErrorMessage(error: HttpErrorResponse): string {
    const message = error.error?.message;
    if (
      message === 'A valid addressId is required.' ||
      message === 'An authenticated customer is required.'
    ) {
      return 'Select a saved delivery address to see products available for delivery.';
    }
    if (message === 'Address not found.') {
      return 'The selected delivery address is no longer available. Choose another address and retry.';
    }
    return message || 'Unable to load products. Please try again.';
  }

  private invalidateUnavailableAddress(addressId: number): void {
    if (this.addressService.selectedAddress()?.id !== addressId) {
      return;
    }
    this.ignoreNextAddressChange = true;
    this.addressService.invalidateSelectedAddress(addressId);
  }
}
