import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { ShopOwnerService } from '../../services/shop-owner.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './shop.html',
})
export class ShopOwnerShopComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly owner = inject(ShopOwnerService);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly shopId = signal<number | null>(null);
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
    this.owner.getMyShops().pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => {
        const shop = (response.shops || [])[0];
        if (!shop) { this.error.set('Create or obtain a shop before managing your profile.'); return; }
        this.shopId.set(shop.id);
        this.form.patchValue(shop);
      },
      error: (error) => this.error.set(error.error?.message || 'Unable to load shop.')
    });
  }

  save(): void {
    if (!this.shopId() || this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.isSaving.set(true);
    this.message.set('');
    this.error.set('');
    this.owner.updateShop(this.shopId()!, this.form.getRawValue()).pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: (response) => this.message.set(response.message || 'Shop profile updated successfully.'),
      error: (error) => this.error.set(error.error?.message || 'Unable to update shop.')
    });
  }
}
