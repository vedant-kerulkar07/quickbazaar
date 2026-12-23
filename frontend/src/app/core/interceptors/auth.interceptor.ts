import {
  HttpInterceptorFn,
} from '@angular/common/http';

export const authInterceptor: HttpInterceptorFn = (
  request,
  next
) => {
  const authenticatedRequest = request.clone({
    withCredentials: true,
  });

  return next(authenticatedRequest);
};