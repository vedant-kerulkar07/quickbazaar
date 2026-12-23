import { Component, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { finalize } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { CreatedShopOwner } from '../../../models/admin-shop-owner.model';

@Component({
  selector: 'app-admin-shop-owners',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './shop-owners.html',
  styleUrl: './shop-owners.css',
})
export class ShopOwnersComponent {
  private readonly fb = inject(FormBuilder);
  private readonly adminService = inject(AdminService);

  readonly isLoading = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly createdOwner = signal<CreatedShopOwner | null>(null);
  readonly owners = signal<CreatedShopOwner[]>([]);
  readonly ownersLoading = signal(false);

  readonly ownerForm = this.fb.nonNullable.group({
    full_name: ['', [
      Validators.required,
      Validators.minLength(2),
      Validators.maxLength(100),
    ]],
    email: ['', [
      Validators.required,
      Validators.email,
    ]],
    phone: ['', [
      Validators.required,
      Validators.pattern(/^[0-9]{10,15}$/),
    ]],
  });

  get fullName() {
    return this.ownerForm.controls.full_name;
  }

  get email() {
    return this.ownerForm.controls.email;
  }

  get phone() {
    return this.ownerForm.controls.phone;
  }

  createShopOwner(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    this.createdOwner.set(null);

    if (this.ownerForm.invalid) {
      this.ownerForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);

    this.adminService.createShopOwner(
      this.ownerForm.getRawValue()
    ).pipe(
      finalize(() => this.isLoading.set(false))
    ).subscribe({
      next: (response) => {
        if (!response.success) {
          this.errorMessage.set(
            response.message || 'Unable to create Shop Owner account.'
          );
          return;
        }

        this.createdOwner.set(response.shop_owner);
        this.successMessage.set(
          response.message || 'Invitation sent successfully.'
        );

        this.ownerForm.reset();
      },
      error: (error) => {
        this.errorMessage.set(
          error.error?.message ||
          'Unable to create Shop Owner account. Please try again.'
        );
      },
    });
  }

  dismissCreatedOwner(): void {
    this.createdOwner.set(null);
    this.successMessage.set('');
    this.errorMessage.set('');
  }
}