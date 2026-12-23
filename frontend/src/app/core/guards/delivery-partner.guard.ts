import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../features/auth/services/auth.service';

export const deliveryPartnerGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const user = authService.getCurrentUser();

  if (!user) return router.createUrlTree(['/login']);
  if (user.role !== 'delivery_boy') {
    if (user.role === 'admin') return router.createUrlTree(['/admin/dashboard']);
    if (user.role === 'shop_owner') return router.createUrlTree(['/owner/dashboard']);
    if (user.role === 'customer') return router.createUrlTree(['/customer/home']);
    return router.createUrlTree(['/login']);
  }
  return true;
};
