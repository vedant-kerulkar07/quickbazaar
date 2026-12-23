
import {
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';

import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { ProductService } from
  '../../services/product.service';
import { getApiAssetUrl } from '../../../../../core/config/api.config';

import {
  Product,
  ProductFilters,
  ProductPagination,
} from '../../models/product.model';

import { CategoryService } from
  '../../../home/services/category.service';

import { Category } from
  '../../../home/models/category.model';

@Component({
  selector: 'app-category-products',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './category-products.html',
  styleUrl: './category-products.css',
})
export class CategoryProductsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly productService = inject(ProductService);
  private readonly categoryService = inject(CategoryService);

  readonly category = signal<Category | null>(null);
  readonly categories = signal<Category[]>([]);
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

  ngOnInit(): void {
    this.loadCategories();

    this.route.paramMap.subscribe((params) => {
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
  }

  private loadCategories(): void {
    this.categoryService.getCategories(1, 50).subscribe({
      next: (response) => {
        if (response.success) {
          this.categories.set(response.data);
        }
      },
      error: (error) => {
        console.error('Unable to load categories:', error);
      },
    });
  }

  private loadCategory(slug: string): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.category.set(null);
    this.products.set([]);

    this.categoryService
      .getCategoryBySlug(slug)
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.category.set(response.data);
            this.loadProducts(response.data.id);
          } else {
            this.isLoading.set(false);
            this.errorMessage.set(
              response.message || 'Unable to load category.'
            );
          }
        },
        error: (error) => {
          this.isLoading.set(false);
          this.errorMessage.set(
            error.error?.message || 'Category not found.'
          );
        },
      });
  }

  loadProducts(categoryId: number): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.productService
      .getProductsByCategory(categoryId, {
        page: this.currentPage(),
        limit: this.pageSize,
        search: this.activeSearch(),
        sort: this.sortBy(),
      })
      .pipe(
        finalize(() => this.isLoading.set(false))
      )
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.products.set(response.data.map((product) => ({
              ...product,
              product_image: getApiAssetUrl(product.product_image),
            })));
            this.pagination.set(response.pagination);
          } else {
            this.products.set([]);
            this.pagination.set(null);
            this.errorMessage.set(
              response.message || 'Unable to load products.'
            );
          }
        },
        error: (error) => {
          this.products.set([]);
          this.pagination.set(null);
          this.errorMessage.set(
            error.error?.message ||
              'Unable to load products. Please try again.'
          );
        },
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
}
