import {
  HttpInterceptorFn,
} from '@angular/common/http';

export const authInterceptor: HttpInterceptorFn = (
  request,
  next
) => {
  const isStateChanging = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(
    request.method.toUpperCase()
  );
  const authenticatedRequest = request.clone({
    withCredentials: true,
    setHeaders: isStateChanging
      ? { 'X-Requested-With': 'XMLHttpRequest' }
      : {},
  });

  return next(authenticatedRequest);
};