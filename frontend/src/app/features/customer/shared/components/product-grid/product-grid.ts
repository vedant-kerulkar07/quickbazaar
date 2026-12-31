import { Component, Input } from '@angular/core';

import { Product } from '../../../products/models/product.model';
import { ProductCardComponent } from '../product-card/product-card';

@Component({
  selector: 'app-product-grid',
  standalone: true,
  imports: [ProductCardComponent],
  template: `
    <div class="qb-content-enter grid min-w-0 grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
      @for (product of products; track product.product_id) {
        <app-product-card [product]="product" />
      }
    </div>
  `,
})
export class ProductGridComponent {
  @Input() products: Product[] = [];
}
