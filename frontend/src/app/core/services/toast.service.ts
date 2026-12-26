import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { ToastMessage, ToastType } from '../models/toast.model';

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly toasts = signal<ToastMessage[]>([]);
  private nextId = 1;
  private readonly recentMessages = new Map<string, number>();
  private readonly lastSessionExpiration = { at: 0 };

  readonly messages = this.toasts.asReadonly();

  show(type: ToastType, message: string, duration?: number): void {
    const cleanMessage = String(message || '').trim();
    if (!cleanMessage) return;

    const key = `${type}:${cleanMessage}`;
    const now = Date.now();
    if (this.recentMessages.has(key) && now - (this.recentMessages.get(key) ?? 0) < 1500) {
      return;
    }
    this.recentMessages.set(key, now);

    const resolvedDuration = duration ?? this.defaultDuration(type);
    const toast: ToastMessage = {
      id: this.nextId++,
      type,
      message: cleanMessage,
      duration: resolvedDuration,
      remaining: resolvedDuration,
      startedAt: now,
    };

    this.toasts.update((items) => [...items, toast].slice(-4));
    this.startTimer(toast);
  }

  success(message: string, duration?: number): void {
    this.show('success', message, duration);
  }

  error(message: string, duration?: number): void {
    this.show('error', message, duration);
  }

  warning(message: string, duration?: number): void {
    this.show('warning', message, duration);
  }

  info(message: string, duration?: number): void {
    this.show('info', message, duration);
  }

  dismiss(id: number): void {
    const toast = this.toasts().find((item) => item.id === id);
    if (toast?.timerId) clearTimeout(toast.timerId);
    this.toasts.update((items) => items.filter((item) => item.id !== id));
  }

  pause(id: number): void {
    const toast = this.toasts().find((item) => item.id === id);
    if (!toast?.timerId) return;
    clearTimeout(toast.timerId);
    toast.timerId = undefined;
    toast.remaining = Math.max(0, toast.remaining - (Date.now() - toast.startedAt));
  }

  resume(id: number): void {
    const toast = this.toasts().find((item) => item.id === id);
    if (!toast || toast.remaining <= 0) return;
    toast.startedAt = Date.now();
    this.startTimer(toast);
  }

  sessionExpired(): void {
    const now = Date.now();
    if (now - this.lastSessionExpiration.at < 5000) return;
    this.lastSessionExpiration.at = now;
    this.error('Your session has expired. Please log in again.');
  }

  fromHttpError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
    if (!(error instanceof HttpErrorResponse)) return fallback;
    const body = error.error;
    const statusFallback = this.statusFallback(error.status);
    if (typeof body === 'string' && body.trim()) {
      return this.sanitizeMessage(body.trim(), statusFallback);
    }
    if (body && typeof body === 'object') {
      const message = (body as { message?: unknown }).message;
      if (typeof message === 'string' && message.trim()) {
        return this.sanitizeMessage(message.trim(), statusFallback);
      }
      const errorMessage = (body as { error?: unknown }).error;
      if (typeof errorMessage === 'string' && errorMessage.trim()) {
        return this.sanitizeMessage(errorMessage.trim(), statusFallback);
      }
    }
    return statusFallback;
  }

  private statusFallback(status: number): string {
    if (status === 0) return 'Network connection error. Check your internet connection.';
    if (status === 400) return 'Please check the submitted information.';
    if (status === 401) return 'You are not authorized. Please log in again.';
    if (status === 403) return 'You are not authorized to perform this action.';
    if (status === 404) return 'The requested information could not be found.';
    if (status === 409) return 'This request conflicts with existing data.';
    if (status === 422) return 'The information provided is invalid.';
    if (status === 429) return 'Too many requests. Please wait and try again.';
    if (status >= 500) return 'The server is temporarily unavailable. Please try again.';
    return 'Something went wrong. Please try again.';
  }

  private sanitizeMessage(message: string, fallback: string): string {
    if (/<(?:html|!doctype)|stack|sqlstate|sql|er_[a-z0-9_]+|enoent|econn(?:refused|reset)|enotfound|at\s+\w+\s*\(|[A-Za-z]:\\|\/(?:src|app)\//i.test(message)) {
      return fallback;
    }
    return message;
  }

  private defaultDuration(type: ToastType): number {
    if (type === 'success') return 3000;
    if (type === 'info') return 4000;
    return 5500;
  }

  private startTimer(toast: ToastMessage): void {
    toast.timerId = setTimeout(() => this.dismiss(toast.id), toast.remaining);
  }
}
