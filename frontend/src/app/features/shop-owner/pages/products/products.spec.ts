import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, Subject, throwError } from 'rxjs';

import {
  Product,
  ProductListResponse,
} from '../../models/shop-owner.model';
import { ShopOwnerService } from '../../services/shop-owner.service';
import { ShopOwnerProductsComponent } from './products';

describe('ShopOwnerProductsComponent verification integration', () => {
  let fixture: ComponentFixture<ShopOwnerProductsComponent>;
  let component: ShopOwnerProductsComponent;
  let ownerService: {
    getMyShops: ReturnType<typeof vi.fn>;
    getCategories: ReturnType<typeof vi.fn>;
    getProducts: ReturnType<typeof vi.fn>;
    createProduct: ReturnType<typeof vi.fn>;
    updateProduct: ReturnType<typeof vi.fn>;
    uploadProductImage: ReturnType<typeof vi.fn>;
    updateProductStatus: ReturnType<typeof vi.fn>;
    deleteProduct: ReturnType<typeof vi.fn>;
  };
  let listedProduct: Product;

  const productWithStatus = (
    status: Product['verification_status'],
    overrides: Partial<Product> = {},
  ): Product => ({
    id: 31,
    shop_id: 8,
    category_id: 9,
    category_name: 'Pantry',
    product_name: 'Basmati Rice',
    slug: 'basmati-rice',
    description: 'Premium rice.',
    price: 120,
    discount_price: null,
    stock_quantity: 3,
    unit: 'kg',
    product_image: '/uploads/products/rice.jpg',
    status: 'active',
    verification_status: status,
    verification_updated_at: '2026-12-25T10:00:00.000Z',
    verification_reasons: ['Package size is unclear.'],
    verification_warnings: ['Check the product label.'],
    verification_suggestions: {
      name_suggestion: 'Basmati rice',
      description_suggestion: 'Premium rice with net weight.',
      suggested_category_id: 9,
    },
    verification_instructions: null,
    verification_corrections: [],
    marketplace_eligible: false,
    ...overrides,
  });

  const productResponse = (products: Product[] = [listedProduct]): ProductListResponse => ({
    success: true,
    data: {
      products,
      pagination: { total: products.length, page: 1, limit: 12, totalPages: products.length ? 1 : 0 },
    },
  });

  beforeEach(async () => {
    listedProduct = productWithStatus('CORRECTION_REQUESTED', {
      verification_instructions: null,
      verification_corrections: [{
        field: 'Product image',
        instruction: 'Your uploaded image does not match this product. Please upload a clear image of the correct product.',
      }],
    });
    ownerService = {
      getMyShops: vi.fn().mockReturnValue(of({
        success: true,
        shops: [{
          id: 8,
          shop_name: 'Local market',
          description: null,
          phone: null,
          email: null,
          address_line: '1 Market Road',
          city: 'Pune',
          state: 'Maharashtra',
          postal_code: '411001',
          availability_mode: 'automatic',
          accepting_orders: true,
          status: 'active',
        }],
      })),
      getCategories: vi.fn().mockReturnValue(of({
        success: true,
        data: [{ id: 9, category_name: 'Pantry', slug: 'pantry' }],
      })),
      getProducts: vi.fn().mockImplementation(() => of(productResponse())),
      createProduct: vi.fn().mockReturnValue(of({ success: true, message: 'Created.' })),
      updateProduct: vi.fn().mockReturnValue(of({
        success: true,
        message: 'Product corrections submitted for verification.',
        data: { verification_restarted: true, correction_resubmitted: true },
      })),
      uploadProductImage: vi.fn(),
      updateProductStatus: vi.fn().mockReturnValue(of({ success: true, message: 'Updated.' })),
      deleteProduct: vi.fn().mockReturnValue(of({ success: true, message: 'Deleted.' })),
    };

    await TestBed.configureTestingModule({
      imports: [ShopOwnerProductsComponent],
      providers: [{ provide: ShopOwnerService, useValue: ownerService }],
    }).compileComponents();

    fixture = TestBed.createComponent(ShopOwnerProductsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('labels every verification status and uses distinct states from inventory', () => {
    const expected: Array<[NonNullable<Product['verification_status']>, string]> = [
      ['PENDING_AI', 'Pending AI verification'],
      ['AI_PROCESSING', 'AI is checking the product'],
      ['AUTO_APPROVED', 'Automatically approved'],
      ['NEEDS_ADMIN_REVIEW', 'Waiting for Admin review'],
      ['ADMIN_APPROVED', 'Approved by Admin'],
      ['ADMIN_REJECTED', 'Rejected by Admin'],
      ['CORRECTION_REQUESTED', 'Correction required'],
      ['AI_FAILED', 'Verification failed'],
    ];
    for (const [status, label] of expected) {
      expect(component.verificationLabel(status)).toBe(label);
      expect(component.verificationBadgeClass(status)).toContain('bg-');
    }

    expect(listedProduct.status).toBe('active');
    expect(component.verificationMarketplaceMessage(listedProduct)).toContain('Hidden from customers');
    expect(component.verificationMarketplaceMessage(productWithStatus('ADMIN_APPROVED', {
      marketplace_eligible: true,
    }))).toContain('Verification is approved');
  });

  it('shows correction instructions without identifying the source as AI or Admin', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Correction required');
    expect(text).toContain('Product image');
    expect(text).toContain('Inventory: active');
    expect(text).toContain('Your uploaded image does not match this product. Please upload a clear image of the correct product.');
    expect(text).not.toContain('AI reasons');
    expect(text).not.toContain('AI warnings');
    expect(text).not.toContain('Admin correction instructions');
    expect(text).not.toContain('AI generated');
    expect(text).not.toContain('confidence');
    expect(text).not.toContain('test-model');
    expect(text).not.toContain('ai_result_json');
    expect(text).not.toContain('GROQ_API_KEY');
  });

  it('renders every supported correction field and numbers multiple instructions', () => {
    listedProduct = productWithStatus('CORRECTION_REQUESTED', {
      verification_corrections: [
        { field: 'Product image', instruction: 'Please upload a clearer image.' },
        { field: 'Category', instruction: 'Please select the matching category.' },
        { field: 'Description', instruction: 'Please add a short description.' },
        { field: 'Quantity', instruction: 'Please correct the quantity.' },
      ],
    });
    ownerService.getProducts.mockReturnValue(of(productResponse([listedProduct])));
    component.load();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Correction required');
    expect(root.querySelectorAll('ol li')).toHaveLength(4);
    for (const field of ['Product image', 'Category', 'Description', 'Quantity']) {
      expect(root.textContent).toContain(field);
    }
    for (const instruction of [
      'Please upload a clearer image.',
      'Please select the matching category.',
      'Please add a short description.',
      'Please correct the quantity.',
    ]) {
      expect(root.textContent).toContain(instruction);
    }
  });

  it('uses the same correction presentation for an Admin-issued instruction', () => {
    listedProduct = productWithStatus('CORRECTION_REQUESTED', {
      verification_instructions: 'Please add the package net weight to the description.',
      verification_corrections: [{
        field: 'Product details',
        instruction: 'Please add the package net weight to the description.',
      }],
    });
    ownerService.getProducts.mockReturnValue(of(productResponse([listedProduct])));
    component.load();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Correction required');
    expect(root.textContent).toContain('Product details');
    expect(root.textContent).toContain('Please add the package net weight to the description.');
    expect(root.textContent).not.toContain('requested by Admin');
    expect(root.textContent).not.toContain('AI generated');
  });

  it('shows rejection reasons and prevents the ordinary rejected-product edit path', () => {
    listedProduct = productWithStatus('ADMIN_REJECTED', {
      verification_instructions: 'The label does not match the product.',
    });
    ownerService.getProducts.mockReturnValue(of(productResponse([listedProduct])));
    component.load();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('The label does not match the product.');
    expect(text).toContain('Ordinary resubmission is not available');
    const disabledEditButton = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((button) => button.textContent?.includes('Resubmission unavailable'));
    expect(disabledEditButton?.hasAttribute('disabled')).toBe(true);
  });

  it('explains terminal AI failure without offering a Shop Owner retry action', () => {
    listedProduct = productWithStatus('AI_FAILED');
    ownerService.getProducts.mockReturnValue(of(productResponse([listedProduct])));
    component.load();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Verification failed');
    expect(text).toContain('Admin review or retry is required');
    expect(text).toContain('Shop Owner retry is not available');
    expect(text).not.toContain('Retry AI verification');
  });

  it('prepares the requested correction and submits a new verification revision', async () => {
    component.edit(listedProduct);
    fixture.detectChanges();
    expect(component.editingVerificationStatus()).toBe('CORRECTION_REQUESTED');
    expect((fixture.nativeElement as HTMLElement).textContent)
      .toContain('Your uploaded image does not match this product.');

    component.product_name = 'Basmati Rice 1 kg';
    component.description = 'Premium rice, net weight 1 kg.';
    component.save();
    await fixture.whenStable();

    expect(ownerService.updateProduct).toHaveBeenCalledTimes(1);
    const submittedPayload = ownerService.updateProduct.mock.calls[0][1] as Record<string, unknown>;
    expect(submittedPayload['product_name']).toBe('Basmati Rice 1 kg');
    expect(submittedPayload).not.toHaveProperty('verification_status');
    expect(submittedPayload).not.toHaveProperty('ai_score');
    expect(submittedPayload).not.toHaveProperty('admin_id');
    expect(component.message()).toContain('Corrections submitted');
  });

  it('does not claim resubmission when only stock changes on a correction-requested product', () => {
    ownerService.updateProduct.mockReturnValue(of({
      success: true,
      message: 'Product updated successfully.',
      data: { verification_restarted: false, correction_resubmitted: false },
    }));
    component.edit(listedProduct);
    component.stock_quantity = 9;
    component.save();

    expect(component.message()).toContain('No verification-related changes were detected');
    expect(ownerService.updateProduct).toHaveBeenCalledTimes(1);
  });

  it('keeps existing inventory availability operations working', () => {
    component.changeStatus(listedProduct);
    expect(ownerService.updateProductStatus).toHaveBeenCalledWith(31, 'inactive');
  });

  it('accepts and previews a JFIF image, then uploads it when creating a product', async () => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:jfif-preview'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
    try {
      const file = new File(['jfif image data'], 'product.jfif', {
        type: 'image/jpeg',
      });
      const event = {
        target: { files: [file], value: '' },
      } as unknown as Event;

      ownerService.uploadProductImage.mockReturnValue(of({
        success: true,
        data: {
          image_url: 'https://res.cloudinary.com/test-cloud/image/upload/v1234567890/quickbazaar/products/00000000-0000-4000-8000-000000000001.jpg',
        },
      }));
      ownerService.createProduct.mockReturnValue(of({
        success: true,
        message: 'Created.',
      }));

      component.openCreate();
      component.selectImage(event);
      fixture.detectChanges();

      expect(component.error()).toBe('');
      expect((fixture.nativeElement as HTMLElement)
        .querySelector<HTMLImageElement>('img[alt="Product image preview"]')?.src)
        .toContain('blob:jfif-preview');

      component.product_name = 'Basmati Rice';
      component.price = 120;
      component.stock_quantity = 3;
      component.unit = 'kg';
      component.save();
      await fixture.whenStable();

      expect(ownerService.uploadProductImage).toHaveBeenCalledWith(8, file);
      expect(ownerService.createProduct).toHaveBeenCalledWith(
        expect.objectContaining({
          product_image: 'https://res.cloudinary.com/test-cloud/image/upload/v1234567890/quickbazaar/products/00000000-0000-4000-8000-000000000001.jpg',
        }),
      );
    } finally {
      if (originalCreateObjectURL) {
        Object.defineProperty(URL, 'createObjectURL', {
          configurable: true,
          value: originalCreateObjectURL,
        });
      } else {
        delete (URL as { createObjectURL?: typeof URL.createObjectURL }).createObjectURL;
      }
      if (originalRevokeObjectURL) {
        Object.defineProperty(URL, 'revokeObjectURL', {
          configurable: true,
          value: originalRevokeObjectURL,
        });
      } else {
        delete (URL as { revokeObjectURL?: typeof URL.revokeObjectURL }).revokeObjectURL;
      }
    }
  });

  it('rejects unsupported image extensions with a helpful message', () => {
    const input = { files: [new File(['data'], 'product.gif', { type: 'image/gif' })], value: '' };
    component.selectImage({ target: input } as unknown as Event);

    expect(component.error()).toBe('Choose a JPG, JPEG, JFIF, PNG or WebP image.');
    expect(input.value).toBe('');
  });

  it('rejects product images larger than 4 MB', () => {
    const input = {
      files: [new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'large.jpg', {
        type: 'image/jpeg',
      })],
      value: '',
    };
    component.selectImage({ target: input } as unknown as Event);

    expect(component.error()).toBe('Image size must not exceed 4 MB.');
    expect(input.value).toBe('');
  });

  it('continues to show the existing product image while editing', () => {
    component.edit(listedProduct);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement)
      .querySelector<HTMLImageElement>('img[alt="Product image preview"]')?.src)
      .toContain('/uploads/products/rice.jpg');
  });

  it('renders loading, empty, and error states', async () => {
    const pending = new Subject<ProductListResponse>();
    ownerService.getProducts.mockReturnValue(pending);
    component.load();
    expect(component.isLoading()).toBe(true);
    pending.next(productResponse([]));
    pending.complete();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No products found');

    ownerService.getProducts.mockReturnValue(throwError(() =>
      new HttpErrorResponse({ status: 503, error: { message: 'Products are unavailable.' } })
    ));
    component.load();
    fixture.detectChanges();
    expect(component.error()).toBe('Products are unavailable.');
  });
});
