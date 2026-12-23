import {
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';

import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { getApiAssetUrl } from '../../../../../core/config/api.config';

import { ProductService } from
  '../../services/product.service';

import {
  ProductDetails,
} from '../../models/product.model';

@Component({
  selector: 'app-product-details',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './product-details.html',
  styleUrl: './product-details.css',
})
export class ProductDetailsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly productService = inject(ProductService);

  readonly product = signal<ProductDetails | null>(null);
  readonly selectedImage = signal('');
  readonly quantity = signal(1);

  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const productId = Number(params.get('id'));

      if (!Number.isInteger(productId) || productId <= 0) {
        this.errorMessage.set('Invalid product.');
        this.isLoading.set(false);
        return;
      }

      this.loadProduct(productId);
    });
  }

  private loadProduct(productId: number): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.product.set(null);
    this.selectedImage.set('');
    this.quantity.set(1);

    this.productService
      .getProductById(productId)
      .pipe(
        finalize(() => this.isLoading.set(false))
      )
      .subscribe({
        next: (response) => {
          if (response.success && response.data) {
            const product = {
              ...response.data,
              product_image: getApiAssetUrl(response.data.product_image),
              images: response.data.images.map((image) => ({
                ...image,
                image_url: getApiAssetUrl(image.image_url),
              })),
            };
            this.product.set(product);

            const primaryImage = product.images?.find(
              (image) => Boolean(image.is_primary)
            );

            this.selectedImage.set(
              primaryImage?.image_url ||
              product.images?.[0]?.image_url ||
              product.product_image ||
              ''
            );
          } else {
            this.errorMessage.set(
              response.message || 'Unable to load product.'
            );
          }
        },
        error: (error) => {
          this.errorMessage.set(
            error.error?.message ||
            'Unable to load product. Please try again.'
          );
        },
      });
  }

  selectImage(imageUrl: string): void {
    this.selectedImage.set(imageUrl);
  }

  increaseQuantity(): void {
    const product = this.product();

    if (
      product &&
      this.quantity() < product.stock_quantity
    ) {
      this.quantity.update((value) => value + 1);
    }
  }

  decreaseQuantity(): void {
    this.quantity.update((value) =>
      Math.max(1, value - 1)
    );
  }
}