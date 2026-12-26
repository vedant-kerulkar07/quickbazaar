import {
  HttpContextToken,
  HttpErrorResponse,
  HttpResponse,
  HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, tap, throwError } from 'rxjs';
import { ToastService } from '../services/toast.service';

export const SUPPRESS_API_TOAST = new HttpContextToken<boolean>(() => false);
export const API_SUCCESS_TOAST = new HttpContextToken<boolean>(() => false);
export const API_ERROR_TOAST = new HttpContextToken<boolean>(() => false);
export const API_SUPPRESS_SUCCESS_TOAST = new HttpContextToken<boolean>(() => false);

export const authInterceptor: HttpInterceptorFn = (
  request,
  next
) => {
  const toast = inject(ToastService);
  const suppressToast = request.context.get(SUPPRESS_API_TOAST);
  const stateChanging = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method.toUpperCase());
  const authenticatedRequest = request.clone({
    withCredentials: true,
    setHeaders: stateChanging
      ? { 'X-Requested-With': 'XMLHttpRequest' }
      : {},
  });

  return next(authenticatedRequest).pipe(
    tap((event) => {
      if (suppressToast || !(event instanceof HttpResponse)) return;

      const body = event.body as {
        success?: boolean;
        message?: unknown;
      } | null;
      if (body?.success === false) {
        if (stateChanging || request.context.get(API_ERROR_TOAST)) {
          toast.error(toast.fromHttpError(
            new HttpErrorResponse({ status: event.status, error: body })
          ), 5500);
        }
        return;
      }
      if (
        request.context.get(API_SUPPRESS_SUCCESS_TOAST) ||
        (!stateChanging && !request.context.get(API_SUCCESS_TOAST))
      ) return;
      if (typeof body?.message === 'string' && body.message.trim()) {
        toast.success(body.message.trim());
      } else if (request.context.get(API_SUCCESS_TOAST) || stateChanging) {
        toast.success('Operation completed successfully.');
      }
    }),
    catchError((error: unknown) => {
      if (
        !suppressToast &&
        (stateChanging || request.context.get(API_ERROR_TOAST))
      ) {
        if (error instanceof HttpErrorResponse) {
          if (error.status === 401) {
            if (/\/auth\/(login|register|change-password|reset-password|delivery-partner\/setup-password|shop-owner\/setup-password)(?:\/|$)/i.test(request.url)) {
              toast.error(toast.fromHttpError(error, 'Invalid credentials. Please try again.'), 5500);
            } else {
              toast.sessionExpired();
            }
          } else {
            toast.error(toast.fromHttpError(error), 5500);
          }
        } else {
          toast.error('Something went wrong. Please try again.', 5500);
        }
      }
      return throwError(() => error);
    })
  );
};