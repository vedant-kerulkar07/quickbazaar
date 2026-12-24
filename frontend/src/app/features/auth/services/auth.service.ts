import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  Observable,
  tap,
  catchError,
  of,
  finalize,
  map,
} from 'rxjs';

import {
  AuthMessageResponse,
  AuthUser,
  ChangePasswordRequest,
  LoginRequest,
  LoginResponse,
  PasswordResetRequest,
  ProfileApiResponse,
  ProfileUpdateRequest,
  RegisterRequest,
  RegisterResponse,
} from '../models/auth.model';
import { API_CONFIG } from '../../../core/config/api.config';

export interface EmailVerificationResponse {
  success: boolean;
  message: string;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl = `${API_CONFIG.baseUrl}/auth`;

  private readonly currentUser = signal<AuthUser | null>(null);
  private readonly loading = signal(true);

  readonly user = this.currentUser.asReadonly();
  readonly isLoading = this.loading.asReadonly();

  /**
   * Register a new customer.
   */
  register(data: RegisterRequest): Observable<RegisterResponse> {
    return this.http.post<RegisterResponse>(
      `${this.apiUrl}/register`,
      data
    );
  }

  /**
   * Login an existing user.
   * Backend manages the HTTP-only authentication cookie.
   */
  login(data: LoginRequest): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(`${this.apiUrl}/login`, data)
      .pipe(
        tap((response) => {
          this.currentUser.set(response.user);
        })
      );
  }

  /**
   * Verify email using the token from the verification link.
   */
  verifyEmail(token: string): Observable<EmailVerificationResponse> {
    return this.http.get<EmailVerificationResponse>(
      `${this.apiUrl}/verify-email/${encodeURIComponent(token)}`
    );
  }

  /**
   * Resend verification email without requiring login.
   */
  resendVerificationEmail(
    email: string
  ): Observable<EmailVerificationResponse> {
    return this.http.post<EmailVerificationResponse>(
      `${this.apiUrl}/resend-verification-public`,
      {
        email: email.trim().toLowerCase(),
      }
    );
  }

  getProfile(): Observable<ProfileApiResponse> {
    return this.http.get<ProfileApiResponse>(`${this.apiUrl}/profile`);
  }

  updateProfile(
    data: ProfileUpdateRequest
  ): Observable<ProfileApiResponse> {
    return this.http
      .put<ProfileApiResponse>(`${this.apiUrl}/profile`, data)
      .pipe(
        tap((response) => {
          if (response.success) {
            this.currentUser.set(response.user);
          }
        })
      );
  }

  changePassword(
    data: ChangePasswordRequest
  ): Observable<AuthMessageResponse> {
    return this.http
      .put<AuthMessageResponse>(`${this.apiUrl}/change-password`, data)
      .pipe(
        tap((response) => {
          if (response.success) {
            this.clearSession();
          }
        })
      );
  }

  forgotPassword(email: string): Observable<AuthMessageResponse> {
    return this.http.post<AuthMessageResponse>(
      `${this.apiUrl}/forgot-password`,
      { email: email.trim().toLowerCase() }
    );
  }

  resetPassword(
    data: PasswordResetRequest
  ): Observable<AuthMessageResponse> {
    return this.http.post<AuthMessageResponse>(
      `${this.apiUrl}/reset-password`,
      data
    );
  }

  setupDeliveryPartnerPassword(
    token: string,
    password: string,
    confirmPassword: string
  ): Observable<EmailVerificationResponse> {
    return this.http.post<EmailVerificationResponse>(
      `${this.apiUrl}/delivery-partner/setup-password`,
      { token, password, confirmPassword }
    );
  }

  setupShopOwnerPassword(
    token: string,
    password: string,
    confirmPassword: string
  ): Observable<EmailVerificationResponse> {
    return this.http.post<EmailVerificationResponse>(
      `${this.apiUrl}/shop-owner/setup-password`,
      { token, password, confirmPassword }
    );
  }

  /**
   * Restore the authenticated user from the backend.
   */
  restoreSession(): Observable<AuthUser | null> {
    this.loading.set(true);

    return this.http
      .get<ProfileApiResponse>(`${this.apiUrl}/profile`)
      .pipe(
        map((response) => response.user),
        tap((user) => {
          this.currentUser.set(user);
        }),
        catchError(() => {
          this.currentUser.set(null);
          return of(null);
        }),
        finalize(() => {
          this.loading.set(false);
        })
      );
  }

  /**
   * Get currently logged-in user.
   */
  getCurrentUser(): AuthUser | null {
    return this.currentUser();
  }

  /**
   * Check whether the user is logged in.
   */
  isAuthenticated(): boolean {
    return this.currentUser() !== null;
  }

  /**
   * Logout the current user.
   */
  logout(): Observable<{ success: boolean; message: string }> {
    return this.http
      .post<{ success: boolean; message: string }>(
        `${this.apiUrl}/logout`,
        {}
      )
      .pipe(
        tap((response) => {
          if (response.success) {
            this.currentUser.set(null);
          }
        })
      );
  }

  /**
   * Clear local session information.
   */
  clearSession(): void {
    this.currentUser.set(null);
  }
}