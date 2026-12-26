import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { DeliveryService } from '../../services/delivery.service';
import { DeliveryProfile } from '../../models/delivery.model';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './delivery-profile.html',
})
export class DeliveryProfileComponent implements OnInit {
  private readonly delivery = inject(DeliveryService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly profile = signal<DeliveryProfile | null>(null);

  readonly form = this.fb.nonNullable.group({
    full_name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(100)]],
    phone: ['', [Validators.required, Validators.maxLength(15)]],
    vehicle_type: ['bike', Validators.required],
    vehicle_number: [''],
    driving_license_number: [''],
  });

  ngOnInit(): void { this.load(); }
  load(): void {
    this.isLoading.set(true);
    this.delivery.getProfile().pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => {
        const profile = response.data;
        this.profile.set(profile);
        this.form.patchValue({
          full_name: profile.full_name,
          phone: profile.phone,
          vehicle_type: profile.vehicle_type || 'bike',
          vehicle_number: profile.vehicle_number || '',
          driving_license_number: profile.driving_license_number || '',
        });
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load profile.'));
        this.errorMessage.set(error.error?.message || 'Unable to load profile.');
      },
    });
  }
  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.isSaving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.delivery.updateProfile(this.form.getRawValue()).pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: (response) => {
        this.profile.set(response.data);
        this.successMessage.set(response.message || 'Profile updated successfully.');
      },
      error: (error) => this.errorMessage.set(error.error?.message || 'Unable to update profile.'),
    });
  }
  verified(profile: DeliveryProfile): boolean {
    return profile.email_verified === true || Number(profile.email_verified) === 1;
  }
}
