import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ShopOwnerService } from '../../services/shop-owner.service';

@Component({
  standalone: true,
  imports: [FormsModule],
  templateUrl: './products.html',
})
export class ShopOwnerProductsComponent implements OnInit {
  private readonly owner = inject(ShopOwnerService);
  readonly isLoading = signal(true);
  readonly error = signal('');
  readonly products = signal<any[]>([]);
  readonly search = signal('');

  ngOnInit(): void { this.load(); }
  load(): void {
    this.isLoading.set(true);
    this.owner.getProducts({ search: this.search(), page: 1, limit: 50 }).subscribe({
      next: (response) => { this.products.set(response.data?.products || []); this.isLoading.set(false); },
      error: (error) => { this.error.set(error.error?.message || 'Unable to load products.'); this.isLoading.set(false); }
    });
  }
  updateStatus(product: any): void {
    const status = product.status === 'active' ? 'inactive' : 'active';
    this.owner.updateProductStatus(product.id, status).subscribe({
      next: () => this.load(),
      error: (error) => this.error.set(error.error?.message || 'Unable to update product.')
    });
  }
}
