import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../services/auth.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './setup-delivery-password.html',
})
export class SetupDeliveryPasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);

  readonly token = this.route.snapshot.paramMap.get('token') || '';
  readonly isLoading = signal(false);
  readonly showPassword = signal(false);
  readonly successMessage = signal('');
  readonly errorMessage = signal('');

  readonly form = this.fb.nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', [Validators.required]],
  });

  get password() { return this.form.controls.password; }
  get confirmPassword() { return this.form.controls.confirmPassword; }

  submit(): void {
    this.successMessage.set('');
    this.errorMessage.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.password.value !== this.confirmPassword.value) {
      this.errorMessage.set('Passwords do not match.');
      return;
    }

    this.isLoading.set(true);
    this.authService.setupDeliveryPartnerPassword(
      this.token,
      this.password.value,
      this.confirmPassword.value
    ).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => this.successMessage.set(
        response.message || 'Email verified. Your account is awaiting administrator approval.'
      ),
      error: (error) => this.errorMessage.set(
        error.error?.message || 'This invitation is invalid or expired.'
      ),
    });
  }
}
