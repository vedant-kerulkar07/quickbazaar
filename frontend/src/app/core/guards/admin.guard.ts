import { inject } from '@angular/core';
import {
  CanActivateFn,
  Router,
} from '@angular/router';

import { AuthService } from '../../features/auth/services/auth.service';

export const adminGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const user = authService.getCurrentUser();

  // Redirect unauthenticated users to login.
  if (!user) {
    return router.createUrlTree(['/login']);
  }

  // Allow only administrators.
  if (user.role !== 'admin') {
    switch (user.role) {
      case 'customer':
        return router.createUrlTree(['/customer/home']);

      case 'shop_owner':
        return router.createUrlTree(['/owner/dashboard']);

      case 'delivery_boy':
        return router.createUrlTree(['/delivery/dashboard']);

      default:
        return router.createUrlTree(['/login']);
    }
  }

  return true;
};