import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../services/auth.service';

const passwordsMatch: ValidatorFn = (
  control: AbstractControl
): ValidationErrors | null => {
  const newPassword = control.get('newPassword')?.value;
  const confirmPassword = control.get('confirmPassword')?.value;
  return !newPassword || !confirmPassword || newPassword === confirmPassword
    ? null
    : { passwordMismatch: true };
};

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './reset-password.html',
})
export class ResetPasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  private token = this.route.snapshot.paramMap.get('token') ?? '';

  readonly isSubmitting = signal(false);
  readonly isComplete = signal(false);
  readonly errorMessage = signal('');

  readonly form = this.fb.nonNullable.group(
    {
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch }
  );

  submit(): void {
    this.errorMessage.set('');
    if (!this.token) {
      this.errorMessage.set('This password reset link is invalid or expired.');
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.isSubmitting()) {
      return;
    }

    const value = this.form.getRawValue();
    this.isSubmitting.set(true);
    this.authService
      .resetPassword({
        token: this.token,
        newPassword: value.newPassword,
        confirmPassword: value.confirmPassword,
      })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (response) => {
          if (!response.success) {
            this.errorMessage.set(
              response.message || 'Unable to reset your password.'
            );
            return;
          }
          this.token = '';
          this.form.reset();
          this.isComplete.set(true);
        },
        error: (error: unknown) => {
          this.errorMessage.set(
            error instanceof HttpErrorResponse &&
              typeof error.error?.message === 'string'
              ? error.error.message
              : 'Unable to reset your password. The link may be invalid or expired.'
          );
        },
      });
  }
}
