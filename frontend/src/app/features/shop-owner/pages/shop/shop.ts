
import { Component, inject, OnInit, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { finalize } from 'rxjs';

import { ShopOwnerService } from '../../services/shop-owner.service';
import { Shop } from '../../models/shop-owner.model';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './shop.html',
})
export class ShopOwnerShopComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly owner = inject(ShopOwnerService);
  private readonly toast = inject(ToastService);

  readonly isLoading = signal(true);
  readonly isSaving = signal(false);

  readonly message = signal('');
  readonly error = signal('');

  readonly shopId = signal<number | null>(null);
  readonly shops = signal<Shop[]>([]);
  readonly selectedShop = signal<Shop | null>(null);

  readonly form = this.fb.nonNullable.group({
    shop_name: ['', [Validators.required, Validators.maxLength(150)]],
    description: [''],
    phone: [''],
    email: ['', Validators.email],
    address_line: ['', Validators.required],
    city: ['', Validators.required],
    state: ['', Validators.required],
    postal_code: ['', Validators.required],
  });

  ngOnInit(): void {
    this.owner
      .getMyShops()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (response) => {
          const shops = response.shops || [];

          this.shops.set(shops);

          const firstShop = shops[0];

          if (!firstShop) {
            this.error.set(
              'Create or obtain a shop before managing your profile.',
            );
            return;
          }

          this.selectShop(firstShop.id);
        },
        error: (error) => {
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load shop.'));
          this.error.set(error.error?.message || 'Unable to load shop.');
        },
      });
  }

  selectShop(shopId: number): void {
    const shop = this.shops().find(
      (item) => item.id === Number(shopId),
    );

    if (!shop) {
      return;
    }

    this.selectedShop.set(shop);
    this.shopId.set(shop.id);

    this.form.patchValue({
      shop_name: shop.shop_name,
      description: shop.description || '',
      phone: shop.phone || '',
      email: shop.email || '',
      address_line: shop.address_line,
      city: shop.city,
      state: shop.state,
      postal_code: shop.postal_code,
    });

    this.message.set('');
    this.error.set('');
  }

  save(): void {
    const currentShop = this.selectedShop();

    if (!currentShop || !this.shopId() || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSaving.set(true);
    this.message.set('');
    this.error.set('');

    this.owner
      .updateShop(this.shopId()!, this.form.getRawValue())
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: (response) => {
          const updatedShop: Shop = {
            ...currentShop,
            ...this.form.getRawValue(),
          };

          this.selectedShop.set(updatedShop);

          this.shops.update((items) =>
            items.map((item) =>
              item.id === updatedShop.id ? updatedShop : item,
            ),
          );

          this.message.set(
            response.message || 'Shop profile updated successfully.',
          );
        },
        error: (error) => {
          this.error.set(
            error.error?.message || 'Unable to update shop.',
          );
        },
      });
  }

  toggleAvailability(): void {
    const shop = this.selectedShop();

    if (!shop) {
      return;
    }

    const shouldOpen = shop.availability_mode === 'force_closed';

    const nextMode: Shop['availability_mode'] = shouldOpen
      ? 'force_open'
      : 'force_closed';

    this.message.set('');
    this.error.set('');

    this.owner
      .updateAvailability(shop.id, {
        availability_mode: nextMode,
        accepting_orders: shouldOpen,
      })
      .subscribe({
        next: (response) => {
          const updatedShop: Shop = {
            ...shop,
            availability_mode: nextMode,
            accepting_orders: shouldOpen,
          };

          this.selectedShop.set(updatedShop);

          this.shops.update((items) =>
            items.map((item) =>
              item.id === shop.id ? updatedShop : item,
            ),
          );

          this.message.set(
            response.message || 'Shop availability updated successfully.',
          );
        },
        error: (error) => {
          this.error.set(
            error.error?.message || 'Unable to update shop availability.',
          );
        },
      });
  }
}
