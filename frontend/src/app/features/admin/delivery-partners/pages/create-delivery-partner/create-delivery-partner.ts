import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AdminService } from '../../../services/admin.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './create-delivery-partner.html',
})
export class CreateDeliveryPartnerComponent {
  private readonly fb = inject(FormBuilder);
  private readonly adminService = inject(AdminService);

  readonly isLoading = signal(false);
  readonly successMessage = signal('');
  readonly errorMessage = signal('');

  readonly form = this.fb.nonNullable.group({
    full_name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required]],
    vehicle_type: ['bike' as 'bike' | 'bicycle' | 'scooter' | 'other', Validators.required],
    vehicle_number: [''],
    driving_license_number: [''],
  });

  submit(): void {
    this.successMessage.set('');
    this.errorMessage.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.isLoading.set(true);
    this.adminService.createDeliveryPartner(this.form.getRawValue()).pipe(
      finalize(() => this.isLoading.set(false))
    ).subscribe({
      next: (response) => {
        this.successMessage.set(response.message);
        this.form.reset({ full_name: '', email: '', phone: '', vehicle_type: 'bike', vehicle_number: '', driving_license_number: '' });
      },
      error: (error) => this.errorMessage.set(error.error?.message || 'Unable to create account.'),
    });
  }
}
