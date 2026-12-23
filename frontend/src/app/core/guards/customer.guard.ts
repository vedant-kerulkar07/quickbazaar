import { inject } from '@angular/core';
import {
  CanActivateChildFn,
  Router,
} from '@angular/router';

import { AuthService } from '../../features/auth/services/auth.service';

export const customerGuard: CanActivateChildFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const user = authService.getCurrentUser();
  const requiresCustomerAuth = route.data['requiresCustomerAuth'] === true;

  if (!user) {
    return requiresCustomerAuth
      ? router.createUrlTree(['/login'], {
          queryParams: { returnUrl: state.url },
        })
      : true;
  }

  switch (user.role) {
    case 'customer':
      return true;
    case 'admin':
      return router.createUrlTree(['/admin/dashboard']);
    case 'shop_owner':
      return router.createUrlTree(['/owner/dashboard']);
    case 'delivery_boy':
      return router.createUrlTree(['/delivery/dashboard']);
    default:
      return router.createUrlTree(['/login']);
  }
};
