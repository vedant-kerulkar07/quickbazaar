import { Component, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly isLoading = signal(false);
  readonly isResending = signal(false);
  readonly errorMessage = signal('');
  readonly noticeMessage = signal('');
  readonly resendMessage = signal('');
  readonly showResendVerification = signal(false);

  readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  constructor() {
    const queryParams = this.route.snapshot.queryParamMap;

    const registered = queryParams.get('registered');
    const email = queryParams.get('email');

    if (email) {
      this.email.setValue(email.trim().toLowerCase());
    }

    if (registered === 'success') {
      this.noticeMessage.set(
        'Your account has been created. Please check your email and verify your email address before signing in.'
      );
    }

    if (queryParams.get('passwordChanged') === 'success') {
      this.noticeMessage.set(
        'Your password was changed. Sign in with your new password.'
      );
    }
  }

  get email() {
    return this.loginForm.controls.email;
  }

  get password() {
    return this.loginForm.controls.password;
  }

  onSubmit(): void {
    this.errorMessage.set('');
    this.resendMessage.set('');
    this.showResendVerification.set(false);

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);

    this.authService
      .login({
        email: this.email.value.trim().toLowerCase(),
        password: this.password.value,
      })
      .pipe(
        finalize(() => this.isLoading.set(false))
      )
      .subscribe({
        next: (response) => {
          if (!response.success) {
            this.errorMessage.set(
              response.message || 'Login failed. Please try again.'
            );
            return;
          }

          switch (response.user.role) {
            case 'admin':
              this.router.navigate(['/admin/dashboard']);
              break;

            case 'shop_owner':
              this.router.navigate(['/owner/dashboard']);
              break;

            case 'delivery_boy':
              this.router.navigate(['/delivery/dashboard']);
              break;

            case 'customer':
              this.navigateCustomer();
              break;

            default:
              this.errorMessage.set('Invalid user role.');
          }
        },

        error: (error) => {
          const message =
            error.error?.message ||
            'Unable to login. Please check your details and try again.';

          this.errorMessage.set(message);

          if (
            error.status === 403 &&
            message.toLowerCase().includes('verify')
          ) {
            this.showResendVerification.set(true);
          }
        },
      });
  }

  private navigateCustomer(): void {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');

    if (returnUrl) {
      const returnTree = this.router.parseUrl(returnUrl);
      const primarySegments = returnTree.root.children['primary']?.segments;

      if (primarySegments?.[0]?.path === 'customer') {
        void this.router.navigateByUrl(returnTree);
        return;
      }
    }

    void this.router.navigate(['/customer/home']);
  }

  resendVerificationEmail(): void {
    this.resendMessage.set('');

    if (this.email.invalid) {
      this.email.markAsTouched();
      this.resendMessage.set(
        'Please enter a valid email address first.'
      );
      return;
    }

    this.isResending.set(true);

    this.authService
      .resendVerificationEmail(
        this.email.value.trim().toLowerCase()
      )
      .pipe(
        finalize(() => this.isResending.set(false))
      )
      .subscribe({
        next: (response) => {
          this.resendMessage.set(
            response.message ||
              'If your account needs verification, a new verification email will be sent.'
          );
        },

        error: (error) => {
          this.resendMessage.set(
            error.error?.message ||
              'Unable to resend the verification email. Please try again later.'
          );
        },
      });
  }
}