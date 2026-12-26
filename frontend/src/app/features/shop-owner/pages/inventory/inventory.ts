import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { InventoryProduct, InventorySummary, Product } from '../../models/shop-owner.model';
import { ShopOwnerService } from '../../services/shop-owner.service';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [FormsModule],
  templateUrl: './inventory.html',
})
export class ShopOwnerInventoryComponent implements OnInit {
  private readonly owner = inject(ShopOwnerService);
  private readonly toast = inject(ToastService);
  private loadFailureNotified = false;
  private lowStockWarningShown = false;
  readonly isLoading = signal(true);
  readonly isAdjusting = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly summary = signal<InventorySummary | null>(null);
  readonly products = signal<Product[]>([]);
  readonly lowStock = signal<InventoryProduct[]>([]);
  readonly outOfStock = signal<InventoryProduct[]>([]);
  readonly search = signal('');
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly pageSize = 100;
  adjustId = 0;
  quantityChange: number | null = null;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.error.set('');
    this.loadFailureNotified = false;
    let remaining = 4;
    const finished = () => {
      remaining -= 1;
      if (remaining === 0) this.isLoading.set(false);
    };
    this.owner.getInventorySummary().subscribe({
      next: ({ data }) => this.summary.set(data),
      error: (error) => this.handleLoadError(error, 'Unable to load inventory summary.'),
      complete: finished,
    });
    this.owner.getLowStock().subscribe({
      next: ({ data }) => {
        this.lowStock.set(data);
        if (data.length && !this.lowStockWarningShown) {
          this.toast.warning(`${data.length} product${data.length === 1 ? ' is' : 's are'} running low on stock.`);
          this.lowStockWarningShown = true;
        } else if (!data.length) {
          this.lowStockWarningShown = false;
        }
      },
      error: (error) => this.handleLoadError(error, 'Unable to load low-stock products.'),
      complete: finished,
    });
    this.owner.getOutOfStock().subscribe({
      next: ({ data }) => this.outOfStock.set(data),
      error: (error) => this.handleLoadError(error, 'Unable to load out-of-stock products.'),
      complete: finished,
    });
    this.loadProducts(this.page(), finished);
  }

  loadProducts(page: number, done?: () => void): void {
    this.owner.getProducts({ page, limit: this.pageSize }).subscribe({
      next: ({ data }) => {
        this.products.set(data.products);
        this.totalPages.set(Math.max(data.pagination.totalPages, 1));
      },
      error: (error) => this.handleLoadError(error, 'Unable to load products.'),
      complete: () => done?.(),
    });
  }

  filteredProducts(): Product[] {
    const query = this.search().trim().toLowerCase();
    return this.products().filter((product) =>
      !query || product.product_name.toLowerCase().includes(query),
    );
  }

  startAdjustment(product: Product): void {
    this.adjustId = product.id;
    this.quantityChange = null;
    this.message.set('');
  }

  adjust(): void {
    if (!this.adjustId || !Number.isInteger(Number(this.quantityChange)) ||
      Number(this.quantityChange) === 0) {
      this.error.set('Enter a non-zero whole number for the stock change.');
      return;
    }
    if (!window.confirm(`Apply stock change of ${this.quantityChange} units?`)) return;
    this.error.set('');
    this.isAdjusting.set(true);
    this.owner.adjustStock(this.adjustId, Number(this.quantityChange)).pipe(finalize(() => this.isAdjusting.set(false))).subscribe({
      next: ({ message }) => {
        this.message.set(message);
        this.adjustId = 0;
        this.quantityChange = null;
        this.load();
      },
      error: (error) => this.error.set(error.error?.message || 'Unable to adjust stock.'),
    });
  }

  pageChange(page: number): void {
    if (page < 1 || page > this.totalPages()) return;
    this.page.set(page);
    this.loadFailureNotified = false;
    this.loadProducts(page);
  }

  private handleLoadError(error: unknown, fallback: string): void {
    const message = this.toast.fromHttpError(error, fallback);
    this.error.set(message);
    if (!this.loadFailureNotified) {
      this.toast.error(message);
      this.loadFailureNotified = true;
    }
  }
}
