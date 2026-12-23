import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize, switchMap } from 'rxjs';
import { getApiAssetUrl } from '../../../../core/config/api.config';
import { Category, Product, ProductRequest, Shop } from '../../models/shop-owner.model';
import { ShopOwnerService } from '../../services/shop-owner.service';

@Component({
  standalone: true,
  imports: [FormsModule],
  templateUrl: './products.html',
})
export class ShopOwnerProductsComponent implements OnInit {
  private readonly owner = inject(ShopOwnerService);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly products = signal<Product[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly shops = signal<Shop[]>([]);
  readonly pagination = signal({ total: 0, page: 1, limit: 12, totalPages: 0 });
  readonly search = signal('');
  readonly shopFilter = signal('');
  readonly categoryFilter = signal('');
  readonly statusFilter = signal('');
  readonly isFormOpen = signal(false);
  readonly imagePreview = signal('');
  readonly editingId = signal<number | null>(null);

  formShopId = 0;
  product_name = '';
  category_id = 0;
  description = '';
  price: number | null = null;
  discount_price: number | null = null;
  stock_quantity = 0;
  unit = 'piece';
  product_image = '';
  private imageFile: File | null = null;

  ngOnInit(): void {
    this.owner.getMyShops().subscribe({
      next: ({ shops }) => {
        this.shops.set(shops);
        if (!shops.length) {
          this.error.set('Create a shop before adding products.');
          this.isLoading.set(false);
          return;
        }
        this.loadCategories();
        this.load();
      },
      error: (error) => {
        this.error.set(error.error?.message || 'Unable to load shops.');
        this.isLoading.set(false);
      },
    });
  }

  loadCategories(): void {
    this.owner.getCategories().subscribe({
      next: ({ data }) => {
        this.categories.set(data);
        if (!this.category_id) this.category_id = data[0]?.id || 0;
      },
      error: (error) => this.error.set(error.error?.message || 'Unable to load product categories.'),
    });
  }

  load(page = 1): void {
    this.isLoading.set(true);
    this.error.set('');
    const category_id = this.categoryFilter() ? Number(this.categoryFilter()) : undefined;
    const status = this.statusFilter() || undefined;
    this.owner.getProducts({
      search: this.search().trim(),
      category_id,
      status,
      shop_id: this.shopFilter() ? Number(this.shopFilter()) : undefined,
      page,
      limit: 12,
    }).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => {
        this.products.set(response.data.products);
        this.pagination.set(response.data.pagination);
      },
      error: (error) => this.error.set(error.error?.message || 'Unable to load products.'),
    });
  }

  openCreate(): void {
    this.resetForm();
    this.formShopId = this.shops()[0]?.id || 0;
    this.isFormOpen.set(true);
  }

  edit(product: Product): void {
    this.clearPreview();
    this.editingId.set(product.id);
    this.formShopId = product.shop_id;
    this.product_name = product.product_name;
    this.category_id = product.category_id;
    this.description = product.description || '';
    this.price = Number(product.price);
    this.discount_price = product.discount_price === null ? null : Number(product.discount_price);
    this.stock_quantity = Number(product.stock_quantity);
    this.unit = product.unit || 'piece';
    this.product_image = product.product_image || '';
    this.imageFile = null;
    this.imagePreview.set(getApiAssetUrl(product.product_image));
    this.isFormOpen.set(true);
  }

  resetForm(): void {
    this.clearPreview();
    this.editingId.set(null);
    this.product_name = '';
    this.category_id = this.categories()[0]?.id || 0;
    this.description = '';
    this.price = null;
    this.discount_price = null;
    this.stock_quantity = 0;
    this.unit = 'piece';
    this.product_image = '';
  }

  closeForm(): void {
    this.isFormOpen.set(false);
    this.resetForm();
  }

  selectImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    if (!file) return;
    this.clearPreview();
    this.imageFile = file;
    this.imagePreview.set(URL.createObjectURL(file));
  }

  clearPreview(): void {
    const preview = this.imagePreview();
    if (preview.startsWith('blob:')) URL.revokeObjectURL(preview);
    this.imagePreview.set('');
    this.imageFile = null;
  }

  save(): void {
    const shopId = Number(this.formShopId);
    if (!this.shops().some((shop) => shop.id === shopId) || !this.product_name.trim() || !this.category_id ||
      this.price === null || this.price <= 0 ||
      (this.discount_price !== null && (this.discount_price <= 0 || this.discount_price >= this.price)) ||
      !Number.isInteger(Number(this.stock_quantity)) || Number(this.stock_quantity) < 0 ||
      !this.unit.trim()) {
      this.error.set('Check the product name, category, price, discount, stock and unit.');
      return;
    }
    this.error.set('');
    this.message.set('');
    this.isSaving.set(true);
    const payload: ProductRequest = {
      shop_id: shopId,
      category_id: Number(this.category_id),
      product_name: this.product_name.trim(),
      slug: this.slugify(this.product_name),
      description: this.description.trim() || null,
      price: Number(this.price),
      discount_price: this.discount_price === null ? null : Number(this.discount_price),
      stock_quantity: Number(this.stock_quantity),
      unit: this.unit.trim(),
      product_image: this.product_image.trim() || null,
    };
    const saveProduct = (imageUrl: string | null) => {
      const requestPayload = { ...payload, product_image: imageUrl };
      return this.editingId()
        ? this.owner.updateProduct(this.editingId()!, requestPayload)
        : this.owner.createProduct(requestPayload);
    };
    const request = this.imageFile
      ? this.owner.uploadProductImage(shopId, this.imageFile).pipe(
        switchMap(({ data }) => saveProduct(data.image_url)),
      )
      : saveProduct(payload.product_image);
    request.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.message.set(this.editingId() ? 'Product updated.' : 'Product created.');
        this.closeForm();
        this.load(this.pagination().page);
      },
      error: (error) => this.error.set(error.error?.message || 'Unable to save product.'),
    });
  }

  changeStatus(product: Product): void {
    const next = product.status === 'active' ? 'inactive' : 'active';
    this.owner.updateProductStatus(product.id, next).subscribe({
      next: () => this.load(this.pagination().page),
      error: (error) => this.error.set(error.error?.message || 'Unable to update product availability.'),
    });
  }

  remove(product: Product): void {
    if (!window.confirm(`Delete "${product.product_name}"? This cannot be undone.`)) return;
    this.owner.deleteProduct(product.id).subscribe({
      next: () => {
        this.message.set('Product deleted.');
        this.load(this.pagination().page);
      },
      error: (error) => this.error.set(error.error?.message || 'Unable to delete product.'),
    });
  }

  pageChange(page: number): void {
    if (page >= 1 && page <= this.pagination().totalPages) this.load(page);
  }

  private slugify(name: string): string {
    return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product';
  }

  assetUrl(path: string | null): string {
    return getApiAssetUrl(path);
  }
}
