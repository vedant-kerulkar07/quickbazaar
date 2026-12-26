import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthUser } from '../../../../auth/models/auth.model';
import { AuthService } from '../../../../auth/services/auth.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state';
import { ToastService } from '../../../../../core/services/toast.service';

const passwordsMatch: ValidatorFn = (
  control: AbstractControl
): ValidationErrors | null => {
  const currentPassword = control.get('currentPassword')?.value;
  const newPassword = control.get('newPassword')?.value;
  const confirmPassword = control.get('confirmPassword')?.value;
  const errors: ValidationErrors = {};
  if (newPassword && confirmPassword && newPassword !== confirmPassword) {
    errors['passwordMismatch'] = true;
  }
  if (currentPassword && newPassword && currentPassword === newPassword) {
    errors['sameAsCurrent'] = true;
  }
  return Object.keys(errors).length > 0 ? errors : null;
};

@Component({
  selector: 'app-customer-profile',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ErrorStateComponent,
    LoadingStateComponent,
  ],
  templateUrl: './profile.html',
})
export class CustomerProfileComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly profile = signal<AuthUser | null>(null);
  readonly isLoading = signal(true);
  readonly isSavingProfile = signal(false);
  readonly isChangingPassword = signal(false);
  readonly profileError = signal('');
  readonly profileMessage = signal('');
  readonly passwordError = signal('');

  readonly profileForm = this.fb.nonNullable.group({
    full_name: [
      '',
      [Validators.required, Validators.minLength(3), Validators.maxLength(100)],
    ],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, Validators.maxLength(15)]],
  });

  readonly passwordForm = this.fb.nonNullable.group(
    {
      currentPassword: ['', Validators.required],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch }
  );

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.isLoading.set(true);
    this.profileError.set('');
    this.authService
      .getProfile()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (response) => {
          if (!response.success || !response.user) {
            this.profileError.set(
              response.message || 'Unable to load your profile.'
            );
            this.toast.error(response.message || 'Unable to load your profile.');
            return;
          }
          this.setProfile(response.user);
        },
        error: (error: unknown) => {
          if (this.redirectToLogin(error)) {
            return;
          }
          const message = this.getErrorMessage(error, 'Unable to load your profile. Please try again.');
          this.profileError.set(message);
          this.toast.error(this.toast.fromHttpError(error, message));
        },
      });
  }

  saveProfile(): void {
    this.profileMessage.set('');
    this.profileError.set('');

    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    const currentProfile = this.profile();
    if (!currentProfile || this.isSavingProfile()) {
      return;
    }

    const value = this.profileForm.getRawValue();
    this.isSavingProfile.set(true);
    this.authService
      .updateProfile({
        full_name: value.full_name.trim(),
        email: currentProfile.email,
        phone: value.phone.trim(),
      })
      .pipe(finalize(() => this.isSavingProfile.set(false)))
      .subscribe({
        next: (response) => {
          if (!response.success || !response.user) {
            this.profileError.set(
              response.message || 'Unable to save your profile.'
            );
            return;
          }
          this.setProfile(response.user);
          this.profileMessage.set(response.message);
        },
        error: (error: unknown) => {
          if (this.redirectToLogin(error)) {
            return;
          }
          this.profileError.set(
            this.getErrorMessage(
              error,
              'Unable to save your profile. Please try again.'
            )
          );
        },
      });
  }

  changePassword(): void {
    this.passwordError.set('');
    if (this.passwordForm.hasError('sameAsCurrent')) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    const value = this.passwordForm.getRawValue();
    if (this.isChangingPassword()) {
      return;
    }

    this.isChangingPassword.set(true);
    this.authService
      .changePassword({
        currentPassword: value.currentPassword,
        newPassword: value.newPassword,
      })
      .pipe(finalize(() => this.isChangingPassword.set(false)))
      .subscribe({
        next: (response) => {
          if (!response.success) {
            this.passwordError.set(
              response.message || 'Unable to change your password.'
            );
            return;
          }
          this.passwordForm.reset();
          void this.router.navigate(['/login'], {
            queryParams: { passwordChanged: 'success' },
          });
        },
        error: (error: unknown) => {
          if (error instanceof HttpErrorResponse && error.status === 401) {
            this.passwordError.set(
              this.getErrorMessage(
                error,
                'Your current password was not accepted.'
              )
            );
            return;
          }
          this.passwordError.set(
            this.getErrorMessage(
              error,
              'Unable to change your password. Please try again.'
            )
          );
        },
      });
  }

  private setProfile(user: AuthUser): void {
    this.profile.set(user);
    this.profileForm.setValue({
      full_name: user.full_name,
      email: user.email,
      phone: user.phone,
    });
  }

  private redirectToLogin(error: unknown): boolean {
    if (!(error instanceof HttpErrorResponse) || ![401, 403].includes(error.status)) {
      return false;
    }

    void this.router.navigate(['/login'], {
      queryParams: { returnUrl: this.router.url },
    });
    return true;
  }

  private getErrorMessage(error: unknown, fallback: string): string {
    if (
      error instanceof HttpErrorResponse &&
      typeof error.error?.message === 'string'
    ) {
      return error.error.message;
    }
    return fallback;
  }
}
