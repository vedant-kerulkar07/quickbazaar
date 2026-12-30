import { DatePipe } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize, switchMap } from 'rxjs';
import { getApiAssetUrl } from '../../../../core/config/api.config';
import { ToastService } from '../../../../core/services/toast.service';
import { Category, Product, ProductRequest, Shop } from '../../models/shop-owner.model';
import { ShopOwnerService } from '../../services/shop-owner.service';

@Component({
  standalone: true,
  imports: [DatePipe, FormsModule],
  templateUrl: './products.html',
})
export class ShopOwnerProductsComponent implements OnInit, OnDestroy {
  private readonly owner = inject(ShopOwnerService);
  private readonly toast = inject(ToastService);

  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly error = signal('');
  readonly message = signal('');

  readonly products = signal<Product[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly shops = signal<Shop[]>([]);

  readonly pagination = signal({
    total: 0,
    page: 1,
    limit: 12,
    totalPages: 0,
  });

  readonly search = signal('');
  readonly shopFilter = signal('');
  readonly categoryFilter = signal('');
  readonly statusFilter = signal('');

  readonly isFormOpen = signal(false);
  readonly imagePreview = signal('');
  readonly editingId = signal<number | null>(null);
  readonly editingVerificationStatus = signal<Product['verification_status']>(null);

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

  private readonly allowedImageTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
  ];

  private readonly allowedImageExtensions = [
    '.jpg',
    '.jpeg',
    '.jfif',
    '.png',
    '.webp',
  ];

  private readonly maxImageSize = 4 * 1024 * 1024;

  ngOnInit(): void {
    this.owner.getMyShops().subscribe({
      next: ({ shops }) => {
        this.shops.set(shops);

        if (!shops.length) {
          this.error.set('Create a shop before adding products.');
          this.isLoading.set(false);
          return;
        }

        this.formShopId = shops[0].id;
        this.loadCategories();
        this.load();
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load shops.'));
        this.error.set(error.error?.message || 'Unable to load shops.');
        this.isLoading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    this.clearPreview();
  }

  loadCategories(): void {
    this.owner.getCategories().subscribe({
      next: ({ data }) => {
        this.categories.set(data);

        if (!this.category_id) {
          this.category_id = data[0]?.id || 0;
        }
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load product categories.'));
        this.error.set(
          error.error?.message || 'Unable to load product categories.',
        );
      },
    });
  }

  load(page = 1): void {
    this.isLoading.set(true);
    this.error.set('');

    const category_id = this.categoryFilter()
      ? Number(this.categoryFilter())
      : undefined;

    const status = this.statusFilter() || undefined;

    this.owner.getProducts({
      search: this.search().trim(),
      category_id,
      status,
      shop_id: this.shopFilter()
        ? Number(this.shopFilter())
        : undefined,
      page,
      limit: 12,
    }).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (response) => {
        this.products.set(response.data.products);
        this.pagination.set(response.data.pagination);
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load products.'));
        this.error.set(error.error?.message || 'Unable to load products.');
      },
    });
  }

  openCreate(): void {
    if (!this.shops().length) {
      this.error.set('Create a shop before adding products.');
      this.toast.warning('Create a shop before adding products.');
      return;
    }

    this.resetForm();
    this.formShopId = this.shops()[0].id;
    this.isFormOpen.set(true);
  }

  edit(product: Product): void {
    if (product.verification_status === 'ADMIN_REJECTED') {
      const message = 'This product was rejected and cannot be resubmitted. Contact support for assistance. You can still manage its stock from Inventory.';
      this.error.set(message);
      this.toast.warning(message);
      return;
    }

    this.clearPreview();

    this.editingId.set(product.id);
    this.editingVerificationStatus.set(product.verification_status);
    this.formShopId = product.shop_id;
    this.product_name = product.product_name;
    this.category_id = product.category_id;
    this.description = product.description || '';
    this.price = Number(product.price);

    this.discount_price = product.discount_price === null
      ? null
      : Number(product.discount_price);

    this.stock_quantity = Number(product.stock_quantity);
    this.unit = product.unit || 'piece';
    this.product_image = product.product_image || '';

    this.imagePreview.set(getApiAssetUrl(product.product_image));
    this.isFormOpen.set(true);
  }

  resetForm(): void {
    this.clearPreview();

    this.editingId.set(null);
    this.editingVerificationStatus.set(null);
    this.product_name = '';
    this.category_id = this.categories()[0]?.id || 0;
    this.description = '';
    this.price = null;
    this.discount_price = null;
    this.stock_quantity = 0;
    this.unit = 'piece';
    this.product_image = '';
    this.formShopId = this.shops()[0]?.id || 0;
  }

  closeForm(): void {
    this.isFormOpen.set(false);
    this.resetForm();
  }

  selectImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) return;

    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (
      !this.allowedImageTypes.includes(file.type) ||
      !this.allowedImageExtensions.includes(extension)
    ) {
      this.error.set('Choose a JPG, JPEG, JFIF, PNG or WebP image.');
      this.toast.warning('Choose a JPG, JPEG, JFIF, PNG or WebP image.');
      input.value = '';
      return;
    }

    if (file.size > this.maxImageSize) {
      this.error.set('Image size must not exceed 4 MB.');
      this.toast.warning('Image size must not exceed 4 MB.');
      input.value = '';
      return;
    }

    this.error.set('');
    this.clearPreview();

    this.imageFile = file;
    this.imagePreview.set(URL.createObjectURL(file));
  }

  removeSelectedImage(): void {
    this.clearPreview();
    this.product_image = '';
  }

  clearPreview(): void {
    const preview = this.imagePreview();

    if (preview.startsWith('blob:')) {
      URL.revokeObjectURL(preview);
    }

    this.imagePreview.set('');
    this.imageFile = null;
  }

  save(): void {
    const shopId = Number(this.formShopId);
    const productName = this.product_name.trim();
    const price = Number(this.price);
    const stock = Number(this.stock_quantity);
    const discount = this.discount_price === null
      ? null
      : Number(this.discount_price);

    const validShop = this.shops().some((shop) => shop.id === shopId);

    if (
      !validShop ||
      productName.length < 2 ||
      productName.length > 150 ||
      !this.category_id ||
      this.price === null ||
      !Number.isFinite(price) ||
      price <= 0 ||
      (discount !== null &&
        (!Number.isFinite(discount) || discount <= 0 || discount >= price)) ||
      !Number.isInteger(stock) ||
      stock < 0 ||
      !this.unit.trim()
    ) {
      this.error.set(
        'Check the product name, category, price, discount, stock and unit.',
      );
      return;
    }

    this.error.set('');
    this.message.set('');
    this.isSaving.set(true);

    const payload: ProductRequest = {
      shop_id: shopId,
      category_id: Number(this.category_id),
      product_name: productName,
      slug: this.slugify(productName),
      description: this.description.trim() || null,
      price,
      discount_price: discount,
      stock_quantity: stock,
      unit: this.unit.trim(),
      product_image: this.product_image.trim() || null,
    };

    const saveProduct = (imageUrl: string | null) => {
      const requestPayload = {
        ...payload,
        product_image: imageUrl,
      };

      return this.editingId()
        ? this.owner.updateProduct(this.editingId()!, requestPayload)
        : this.owner.createProduct(requestPayload);
    };

    const request = this.imageFile
      ? this.owner.uploadProductImage(shopId, this.imageFile).pipe(
          switchMap(({ data }) => saveProduct(data.image_url)),
        )
      : saveProduct(payload.product_image);

    request.pipe(
      finalize(() => this.isSaving.set(false)),
    ).subscribe({
      next: (response) => {
        if (!response.success) {
          this.error.set(response.message || 'Unable to save product.');
          return;
        }
        const wasCorrectionRequested =
          this.editingVerificationStatus() === 'CORRECTION_REQUESTED';
        const verificationRestarted = response.data?.verification_restarted === true;
        const correctionResubmitted = response.data?.correction_resubmitted === true;
        if (correctionResubmitted) {
          const message = 'Corrections submitted. The updated product is pending verification and remains hidden from customers.';
          this.message.set(message);
          this.toast.info(message);
        } else if (wasCorrectionRequested && !verificationRestarted) {
          const message = 'No verification-related changes were detected. Update the requested product information before resubmitting.';
          this.message.set(message);
          this.toast.warning(message);
        } else if (verificationRestarted) {
          const message = 'Product updated and queued for verification. It remains hidden until approved.';
          this.message.set(message);
          this.toast.info(message);
        } else {
          const message = this.editingId()
            ? 'Product updated successfully.'
            : 'Product created and queued for verification. It remains hidden until approved.';
          this.message.set(message);
          if (this.editingId()) this.toast.success(message);
          else this.toast.info(message);
        }

        this.closeForm();
        this.load(this.pagination().page);
      },
      error: (error) => {
        this.error.set(error.error?.message || 'Unable to save product.');
      },
    });
  }

  changeStatus(product: Product): void {
    if (product.status === 'out_of_stock') {
      this.toast.warning('Restock this product before making it available.');
      return;
    }

    const next = product.status === 'active' ? 'inactive' : 'active';

    this.error.set('');
    this.message.set('');

    this.owner.updateProductStatus(product.id, next).subscribe({
      next: () => {
        this.message.set('Product availability updated.');
        this.load(this.pagination().page);
      },
      error: (error) => {
        this.error.set(
          error.error?.message || 'Unable to update product availability.',
        );
      },
    });
  }

  remove(product: Product): void {
    if (!window.confirm(
      `Delete "${product.product_name}"? This cannot be undone.`,
    )) {
      return;
    }

    this.error.set('');
    this.message.set('');

    this.owner.deleteProduct(product.id).subscribe({
      next: () => {
        this.message.set('Product deleted successfully.');

        const currentPage = this.pagination().page;
        const nextPage = this.products().length === 1 && currentPage > 1
          ? currentPage - 1
          : currentPage;

        this.load(nextPage);
      },
      error: (error) => {
        this.error.set(error.error?.message || 'Unable to delete product.');
      },
    });
  }

  pageChange(page: number): void {
    if (page >= 1 && page <= this.pagination().totalPages) {
      this.load(page);
    }
  }

  private slugify(name: string): string {
    return name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'product';
  }

  assetUrl(path: string | null): string {
    return getApiAssetUrl(path);
  }

  verificationLabel(status: Product['verification_status']): string {
    const labels: Record<NonNullable<Product['verification_status']>, string> = {
      PENDING_AI: 'Pending AI verification',
      AI_PROCESSING: 'AI is checking the product',
      AUTO_APPROVED: 'Automatically approved',
      NEEDS_ADMIN_REVIEW: 'Waiting for Admin review',
      ADMIN_APPROVED: 'Approved by Admin',
      ADMIN_REJECTED: 'Rejected by Admin',
      CORRECTION_REQUESTED: 'Correction required',
      AI_FAILED: 'Verification failed',
    };
    return status ? labels[status] : 'Verification unavailable';
  }

  verificationBadgeClass(status: Product['verification_status']): string {
    switch (status) {
      case 'AUTO_APPROVED':
      case 'ADMIN_APPROVED':
        return 'border-emerald-200 bg-emerald-50 text-emerald-800';
      case 'ADMIN_REJECTED':
      case 'AI_FAILED':
        return 'border-rose-200 bg-rose-50 text-rose-800';
      case 'CORRECTION_REQUESTED':
        return 'border-amber-200 bg-amber-50 text-amber-900';
      case 'NEEDS_ADMIN_REVIEW':
        return 'border-violet-200 bg-violet-50 text-violet-800';
      case 'AI_PROCESSING':
        return 'border-sky-200 bg-sky-50 text-sky-800';
      case 'PENDING_AI':
        return 'border-slate-200 bg-slate-50 text-slate-700';
      default:
        return 'border-gray-200 bg-gray-50 text-gray-700';
    }
  }

  verificationReasons(product: Product): string[] {
    return Array.isArray(product.verification_reasons)
      ? product.verification_reasons
      : [];
  }

  verificationWarnings(product: Product): string[] {
    return Array.isArray(product.verification_warnings)
      ? product.verification_warnings
      : [];
  }

  verificationSuggestions(product: Product): Array<{ label: string; value: string }> {
    const suggestions = product.verification_suggestions;
    if (!suggestions) return [];
    const fields: Array<[keyof NonNullable<Product['verification_suggestions']>, string]> = [
      ['name_suggestion', 'Suggested product name'],
      ['description_suggestion', 'Suggested description'],
      ['suggested_category_id', 'Suggested category ID'],
    ];
    return fields.flatMap(([key, label]) => {
      const value = suggestions[key];
      if (value === undefined || value === null || value === '') return [];
      return [{ label, value: String(value) }];
    });
  }

  verificationMarketplaceMessage(product: Product): string {
    if (product.marketplace_eligible) {
      return 'Verification is approved for the current revision. Customer visibility also depends on inventory and shop availability.';
    }
    return 'Hidden from customers until the current product revision is approved.';
  }

  editingProductCorrections(): Product['verification_corrections'] {
    const productId = this.editingId();
    const product = this.products().find((item) => item.id === productId);
    return product?.verification_corrections ?? [];
  }

  verificationActionMessage(product: Product): string {
    switch (product.verification_status) {
      case 'PENDING_AI':
        return 'Verification is queued. No action is needed.';
      case 'AI_PROCESSING':
        return 'Verification is in progress. No action is needed.';
      case 'NEEDS_ADMIN_REVIEW':
        return 'An Admin will review this product. Shop Owners cannot approve it.';
      case 'AI_FAILED':
        return 'AI verification could not complete. Admin review or retry is required; Shop Owner retry is not available.';
      case 'ADMIN_REJECTED':
        return 'This rejection is final for this product. Ordinary resubmission is not available.';
      case 'CORRECTION_REQUESTED':
        return 'Update the requested product information, then save to create a new verification revision.';
      case 'AUTO_APPROVED':
      case 'ADMIN_APPROVED':
        return 'This product revision passed verification.';
      default:
        return 'Verification information is not available.';
    }
  }
}