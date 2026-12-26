import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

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
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  selector: 'app-product-search',
  standalone: true,
  imports: [
    RouterLink,
    ErrorStateComponent,
    LoadingStateComponent,
    ProductGridComponent,
  ],
  templateUrl: './product-search.html',
})
export class ProductSearchComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly categoryService = inject(CategoryService);
  private readonly productService = inject(ProductService);
  private readonly toast = inject(ToastService);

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

  ngOnInit(): void {
    this.loadCategories();

    this.route.queryParamMap.subscribe((params) => {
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
      this.loadProducts();
    });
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
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.pagination.set(null);

    const filters: ProductFilters = {
      page: this.currentPage(),
      limit: this.pageSize,
      search: this.activeSearch(),
      sort: this.sortBy(),
    };
    const categoryId = this.selectedCategoryId();

    if (categoryId !== null) {
      filters.categoryId = categoryId;
    }

    this.productService
      .getProducts(filters)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.products.set(response.data);
            this.pagination.set(response.pagination);
          } else {
            this.products.set([]);
            this.pagination.set(null);
            this.errorMessage.set(
              response.message || 'Unable to load products.'
            );
            this.toast.error(response.message || 'Unable to load products.');
          }
        },
        error: (error) => {
          this.products.set([]);
          this.pagination.set(null);
          this.errorMessage.set(
            error.error?.message ||
              'Unable to load products. Please try again.'
          );
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load products. Please try again.'));
        },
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
}
