import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './verify-email.html',
  styleUrl: './verify-email.css',
})
export class VerifyEmailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly isLoading = signal(true);
  readonly isVerified = signal(false);
  readonly message = signal('Verifying your email address...');

  constructor() {
    const token = this.route.snapshot.paramMap.get('token');

    if (!token) {
      this.isLoading.set(false);
      this.message.set('The verification link is invalid.');
      this.toast.warning('The verification link is invalid.');
      return;
    }

    this.authService.verifyEmail(token).subscribe({
      next: (response) => {
        this.isLoading.set(false);
        this.isVerified.set(true);
        this.message.set(
          response.message || 'Your email has been verified successfully.'
        );
        this.toast.success(response.message || 'Your email has been verified successfully.');
      },
      error: (error) => {
        this.isLoading.set(false);
        const message = this.toast.fromHttpError(error, 'This verification link is invalid or has expired.');
        this.message.set(message);
        this.toast.error(message);
      },
    });
  }
}