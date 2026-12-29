
import {
  Component,
  DestroyRef,
  OnInit,
  effect,
  inject,
  signal,
} from '@angular/core';

import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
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
import { ProductService } from
  '../../services/product.service';

import {
  Product,
  ProductFilters,
  ProductPagination,
} from '../../models/product.model';

import { CategoryService } from
  '../../../home/services/category.service';

import { Category } from
  '../../../home/models/category.model';
  
import { ErrorStateComponent } from
  '../../../shared/components/error-state/error-state';
import { LoadingStateComponent } from
  '../../../shared/components/loading-state/loading-state';
import { ProductGridComponent } from
  '../../../shared/components/product-grid/product-grid';
import { ToastService } from
  '../../../../../core/services/toast.service';

interface CategoryProductRequest {
  categoryId: number;
  filters: ProductFilters;
  requestId: number;
}

@Component({
  selector: 'app-category-products',
  standalone: true,
  imports: [
    RouterLink,
    ErrorStateComponent,
    LoadingStateComponent,
    ProductGridComponent,
  ],
  templateUrl: './category-products.html',
  styleUrl: './category-products.css',
})
export class CategoryProductsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly addressService = inject(CustomerAddressService);
  private readonly productService = inject(ProductService);
  private readonly categoryService = inject(CategoryService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productRequests = new Subject<CategoryProductRequest>();

  readonly category = signal<Category | null>(null);
  readonly categories = signal<Category[]>([]);
  readonly categoriesLoading = signal(true);
  readonly categoriesError = signal('');
  readonly products = signal<Product[]>([]);

  readonly pagination = signal<ProductPagination | null>(null);

  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  readonly searchTerm = signal('');
  readonly activeSearch = signal('');

  readonly sortBy = signal<
    NonNullable<ProductFilters['sort']>
  >('newest');

  readonly currentPage = signal(1);
  readonly pageSize = 20;

  private addressContextReady = false;
  private lastAddressId = this.addressService.selectedAddress()?.id ?? null;
  private productRequestId = 0;
  private categoryRequestId = 0;
  private ignoreNextAddressChange = false;

  constructor() {
    this.productRequests
      .pipe(
        switchMap(({ categoryId, filters, requestId }) => {
          this.isLoading.set(true);
          this.errorMessage.set('');

          return this.productService
            .getProductsByCategory(categoryId, filters)
            .pipe(
              tap((response) => {
                if (!this.isCurrentProductRequest(requestId)) {
                  return;
                }
                if (response.success) {
                  this.products.set(response.data);
                  this.pagination.set(response.pagination);
                } else {
                  this.products.set([]);
                  this.pagination.set(null);
                  this.errorMessage.set(
                    response.message || 'Unable to load products.'
                  );
                  this.toast.error(
                    response.message || 'Unable to load products.'
                  );
                }
              }),
              catchError((error: HttpErrorResponse) => {
                if (!this.isCurrentProductRequest(requestId)) {
                  return EMPTY;
                }
                this.products.set([]);
                this.pagination.set(null);
                this.errorMessage.set(this.productErrorMessage(error));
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
                if (this.isCurrentProductRequest(requestId)) {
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

      const categoryId = this.category()?.id;
      if (this.addressContextReady && categoryId) {
        this.currentPage.set(1);
        this.loadProducts(categoryId);
      }
    });
  }

  ngOnInit(): void {
    this.loadCategories();

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
      const slug = params.get('slug');

      if (!slug) {
        this.errorMessage.set('Invalid category.');
        this.isLoading.set(false);
        return;
      }

      this.searchTerm.set('');
      this.activeSearch.set('');
      this.sortBy.set('newest');
      this.currentPage.set(1);
      this.pagination.set(null);

      this.loadCategory(slug);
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

  private loadCategory(slug: string): void {
    const requestId = ++this.categoryRequestId;
    this.productRequestId += 1;
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.category.set(null);
    this.products.set([]);

    this.categoryService
      .getCategoryBySlug(slug)
      .subscribe({
        next: (response) => {
          if (requestId !== this.categoryRequestId) {
            return;
          }
          if (response.success) {
            this.category.set(response.data);
            this.loadProducts(response.data.id);
          } else {
            this.isLoading.set(false);
            this.errorMessage.set(
              response.message || 'Unable to load category.'
            );
            this.toast.error(response.message || 'Unable to load category.');
          }
        },
        error: (error) => {
          if (requestId !== this.categoryRequestId) {
            return;
          }
          this.isLoading.set(false);
          this.errorMessage.set(
            error.error?.message || 'Category not found.'
          );
          this.toast.error(this.toast.fromHttpError(error, 'Category not found.'));
        },
      });
  }

  loadProducts(categoryId: number): void {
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

    this.productRequests.next({
      categoryId,
      filters,
      requestId: ++this.productRequestId,
    });
  }

  applySearch(): void {
    this.activeSearch.set(this.searchTerm().trim());
    this.currentPage.set(1);

    const categoryId = this.category()?.id;

    if (categoryId) {
      this.loadProducts(categoryId);
    }
  }

  clearSearch(): void {
    this.searchTerm.set('');
    this.activeSearch.set('');
    this.currentPage.set(1);

    const categoryId = this.category()?.id;

    if (categoryId) {
      this.loadProducts(categoryId);
    }
  }

  onSortChange(value: string): void {
    const allowedSorts: NonNullable<ProductFilters['sort']>[] = [
      'newest',
      'oldest',
      'price_low',
      'price_high',
      'name_asc',
      'name_desc',
    ];

    if (!allowedSorts.includes(
      value as NonNullable<ProductFilters['sort']>
    )) {
      return;
    }

    this.sortBy.set(
      value as NonNullable<ProductFilters['sort']>
    );

    this.currentPage.set(1);

    const categoryId = this.category()?.id;

    if (categoryId) {
      this.loadProducts(categoryId);
    }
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

    const categoryId = this.category()?.id;

    if (categoryId) {
      this.loadProducts(categoryId);
    }
  }

  previousPage(): void {
    this.goToPage(this.currentPage() - 1);
  }

  nextPage(): void {
    this.goToPage(this.currentPage() + 1);
  }

  retryLoad(): void {
    const slug = this.route.snapshot.paramMap.get('slug');

    if (slug) {
      this.loadCategory(slug);
    }
  }

  retryProducts(): void {
    const categoryId = this.category()?.id;
    if (categoryId) {
      this.loadProducts(categoryId);
    }
  }

  updateSearch(event: Event): void {
    this.searchTerm.set(
      (event.target as HTMLInputElement).value
    );
  }

  updateSort(event: Event): void {
    this.onSortChange(
      (event.target as HTMLSelectElement).value
    );
  }

  private loadAddressContext(): void {
    if (this.auth.user()?.role !== 'customer') {
      this.addressContextReady = true;
      const categoryId = this.category()?.id;
      if (categoryId) {
        this.loadProducts(categoryId);
      }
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
          const categoryId = this.category()?.id;
          if (categoryId) {
            this.loadProducts(categoryId);
          }
        },
        error: () => {
          this.addressContextReady = true;
          const categoryId = this.category()?.id;
          if (categoryId) {
            this.loadProducts(categoryId);
          }
        },
      });
  }

  private isCurrentProductRequest(requestId: number): boolean {
    return requestId === this.productRequestId;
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
