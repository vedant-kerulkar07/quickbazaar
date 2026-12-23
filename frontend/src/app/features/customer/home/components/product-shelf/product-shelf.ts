import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { ProductService } from '../../../products/services/product.service';
import { Product } from '../../../products/models/product.model';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state';
import { ProductGridComponent } from '../../../shared/components/product-grid/product-grid';

@Component({
  selector: 'app-product-shelf',
  standalone: true,
  imports: [
    RouterLink,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingStateComponent,
    ProductGridComponent,
  ],
  templateUrl: './product-shelf.html',
})
export class ProductShelfComponent implements OnInit {
  private readonly productService = inject(ProductService);

  readonly products = signal<Product[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  ngOnInit(): void {
    this.loadProducts();
  }

  loadProducts(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.productService
      .getProducts({ page: 1, limit: 8, sort: 'newest' })
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.products.set(response.data);
          } else {
            this.errorMessage.set(
              response.message || 'Unable to load products.'
            );
          }
        },
        error: (error) => {
          this.errorMessage.set(
            error.error?.message ||
              'Unable to load products. Please try again.'
          );
        },
      });
  }
}
