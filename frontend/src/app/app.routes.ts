import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { shopOwnerGuard } from './core/guards/shop-owner.guard';
import { deliveryPartnerGuard } from './core/guards/delivery-partner.guard';
import { customerGuard } from './core/guards/customer.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'customer/home',
    pathMatch: 'full',
  },

  // Authentication
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/pages/login/login')
        .then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./features/auth/pages/register/register')
        .then((m) => m.RegisterComponent),
  },
  {
    path: 'forgot-password',
    loadComponent: () =>
      import('./features/auth/pages/forgot-password/forgot-password')
        .then((m) => m.ForgotPasswordComponent),
  },
  {
    path: 'reset-password/:token',
    loadComponent: () =>
      import('./features/auth/pages/reset-password/reset-password')
        .then((m) => m.ResetPasswordComponent),
  },
  {
    path: 'verify-email/:token',
    loadComponent: () =>
      import('./features/auth/pages/verify-email/verify-email')
        .then((m) => m.VerifyEmailComponent),
  },
  {
    path: 'delivery-partner/setup-password/:token',
    loadComponent: () =>
      import('./features/auth/pages/setup-delivery-password/setup-delivery-password')
        .then((m) => m.SetupDeliveryPasswordComponent),
  },
  {
    path: 'shop-owner/setup-password/:token',
    loadComponent: () =>
      import('./features/auth/pages/setup-shop-owner-password/setup-shop-owner-password')
        .then((m) => m.SetupShopOwnerPasswordComponent),
  },
  {
    path: 'delivery',
    canActivate: [deliveryPartnerGuard],
    loadComponent: () =>
      import('./layouts/delivery-partner-layout/delivery-partner-layout')
        .then((m) => m.DeliveryPartnerLayoutComponent),
    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('./features/delivery/pages/delivery-dashboard/delivery-dashboard').then(m => m.DeliveryDashboardComponent),
      },
      {
        path: 'profile',
        loadComponent: () => import('./features/delivery/pages/delivery-profile/delivery-profile').then(m => m.DeliveryProfileComponent),
      },
      {
        path: 'deliveries',
        loadComponent: () => import('./features/delivery/pages/delivery-list/delivery-list').then(m => m.DeliveryListComponent),
      },
      {
        path: 'active',
        loadComponent: () => import('./features/delivery/pages/active-delivery/active-delivery').then(m => m.ActiveDeliveryComponent),
      },
      {
        path: 'active/:orderId',
        loadComponent: () => import('./features/delivery/pages/active-delivery/active-delivery').then(m => m.ActiveDeliveryComponent),
      },
      {
        path: 'history',
        loadComponent: () => import('./features/delivery/pages/delivery-history/delivery-history').then(m => m.DeliveryHistoryComponent),
      },
      {
        path: 'earnings',
        loadComponent: () => import('./features/delivery/pages/delivery-earnings/delivery-earnings').then(m => m.DeliveryEarningsComponent),
      },
      {
        path: 'notifications',
        loadComponent: () => import('./features/delivery/pages/delivery-notifications/delivery-notifications').then(m => m.DeliveryNotificationsComponent),
      },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    ],
  },

  // Shop Owner section
  {
    path: 'owner',
    canActivate: [shopOwnerGuard],
    loadComponent: () =>
      import('./layouts/shop-owner-layout/shop-owner-layout')
        .then((m) => m.ShopOwnerLayoutComponent),
    children: [
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/shop-owner/pages/dashboard/dashboard')
            .then((m) => m.ShopOwnerDashboardComponent),
      },
      {
        path: 'shop',
        loadComponent: () =>
          import('./features/shop-owner/pages/shop/shop')
            .then((m) => m.ShopOwnerShopComponent),
      },
      {
        path: 'business-hours',
        loadComponent: () =>
          import('./features/shop-owner/pages/business-hours/business-hours')
            .then((m) => m.ShopOwnerBusinessHoursComponent),
      },
      {
        path: 'holidays',
        loadComponent: () =>
          import('./features/shop-owner/pages/holidays/holidays')
            .then((m) => m.ShopOwnerHolidaysComponent),
      },
      {
        path: 'delivery-slots',
        loadComponent: () =>
          import('./features/shop-owner/pages/delivery-slots/delivery-slots')
            .then((m) => m.ShopOwnerDeliverySlotsComponent),
      },
      {
        path: 'products',
        loadComponent: () =>
          import('./features/shop-owner/pages/products/products')
            .then((m) => m.ShopOwnerProductsComponent),
      },
      {
        path: 'inventory',
        loadComponent: () =>
          import('./features/shop-owner/pages/inventory/inventory')
            .then((m) => m.ShopOwnerInventoryComponent),
      },
      {
        path: 'reports',
        loadComponent: () =>
          import('./features/shop-owner/pages/reports/reports')
            .then((m) => m.ShopOwnerReportsComponent),
      },
      {
        path: 'notifications',
        loadComponent: () =>
          import('./features/shop-owner/pages/notifications/notifications')
            .then((m) => m.ShopOwnerNotificationsComponent),
      },
      {
        path: 'orders',
        loadComponent: () =>
          import('./features/shop-owner/pages/orders/orders')
            .then((m) => m.ShopOwnerOrdersComponent),
      },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    ],
  },

  // Admin section
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./layouts/admin-layout/admin-layout')
        .then((m) => m.AdminLayoutComponent),
    children: [
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/admin/dashboard/pages/dashboard/dashboard')
            .then((m) => m.DashboardComponent),
      },
      {
        path: 'product-verification',
        loadComponent: () =>
          import('./features/admin/product-verification/pages/product-verification/product-verification')
            .then((m) => m.AdminProductVerificationComponent),
      },
      {
        path: 'users',
        loadComponent: () =>
          import('./features/admin/users/pages/users/users')
            .then((m) => m.UsersComponent),
      },
      {
        path: 'shop-owners',
        loadComponent: () =>
          import('./features/admin/shop-owners/pages/shop-owners/shop-owners')
            .then((m) => m.ShopOwnersComponent),
      },
      {
        path: 'shops',
        loadComponent: () =>
          import('./features/admin/shops/pages/shops/shops')
            .then((m) => m.ShopsComponent),
      },
      {
        path: 'categories',
        loadComponent: () =>
          import('./features/admin/categories/pages/categories/categories')
            .then((m) => m.CategoriesComponent),
      },
      {
        path: 'delivery-partners',
        loadComponent: () =>
          import('./features/admin/delivery-partners/pages/delivery-partners/delivery-partners')
            .then((m) => m.DeliveryPartnersComponent),
      },
      {
        path: 'delivery-partners/create',
        loadComponent: () =>
          import('./features/admin/delivery-partners/pages/create-delivery-partner/create-delivery-partner')
            .then((m) => m.CreateDeliveryPartnerComponent),
      },
      {
        path: 'orders',
        loadComponent: () =>
          import('./features/admin/orders/pages/orders/orders')
            .then((m) => m.AdminOrdersComponent),
      },
      {
        path: 'orders/:id',
        loadComponent: () =>
          import('./features/admin/orders/pages/order-details/order-details')
            .then((m) => m.AdminOrderDetailsComponent),
      },
      {
        path: 'reports',
        loadComponent: () =>
          import('./features/admin/reports/pages/reports/reports')
            .then((m) => m.AdminReportsComponent),
      },
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full',
      },
    ],
  },

  // Customer section
  {
    path: 'customer',
    // Authenticated customer-only children opt in with requiresCustomerAuth: true.
    canActivateChild: [customerGuard],
    loadComponent: () =>
      import('./layouts/customer-layout/customer-layout')
        .then((m) => m.CustomerLayoutComponent),
    children: [
      {
        path: 'home',
        loadComponent: () =>
          import('./features/customer/home/pages/home/home')
            .then((m) => m.HomeComponent),
      },
      {
        path: 'search',
        loadComponent: () =>
          import('./features/customer/products/pages/product-search/product-search')
            .then((m) => m.ProductSearchComponent),
      },
      {
        path: 'cart',
        data: { requiresCustomerAuth: true },
        loadComponent: () =>
          import('./features/customer/cart/pages/cart/cart')
            .then((m) => m.CustomerCartComponent),
      },
      {
        path: 'addresses',
        data: { requiresCustomerAuth: true },
        loadComponent: () =>
          import('./features/customer/addresses/pages/address-book/address-book')
            .then((m) => m.AddressBookComponent),
      },
      {
        path: 'profile',
        data: { requiresCustomerAuth: true },
        loadComponent: () =>
          import('./features/customer/account/pages/profile/profile')
            .then((m) => m.CustomerProfileComponent),
      },
      {
        path: 'refunds',
        data: { requiresCustomerAuth: true },
        loadComponent: () =>
          import('./features/customer/account/pages/refunds/refunds')
            .then((m) => m.CustomerRefundsComponent),
      },
      {
        path: 'refunds/:refundId',
        data: { requiresCustomerAuth: true },
        loadComponent: () =>
          import('./features/customer/account/pages/refunds/refunds')
            .then((m) => m.CustomerRefundsComponent),
      },
      {
        path: 'notifications',
        data: { requiresCustomerAuth: true },
        loadComponent: () =>
          import('./features/customer/account/pages/notifications/notifications')
            .then((m) => m.CustomerNotificationsComponent),
      },
      {
        path: 'delivery-tracking/:shopOrderId',
        data: { requiresCustomerAuth: true },
        loadComponent: () =>
          import('./features/customer/tracking/pages/delivery-tracking/delivery-tracking')
            .then((m) => m.CustomerDeliveryTrackingComponent),
      },
      {
        path: 'checkout',
        data: { requiresCustomerAuth: true },
        loadComponent: () =>
          import('./features/customer/checkout/pages/checkout/checkout')
            .then((m) => m.CustomerCheckoutComponent),
      },
      {
        path: 'order-confirmation/:orderId',
        data: { requiresCustomerAuth: true },
        loadComponent: () =>
          import('./features/customer/checkout/pages/order-confirmation/order-confirmation')
            .then((m) => m.CustomerOrderConfirmationComponent),
      },
      {
        path: 'orders',
        data: { requiresCustomerAuth: true },
        loadComponent: () =>
          import('./features/customer/orders/pages/order-history/order-history')
            .then((m) => m.CustomerOrderHistoryComponent),
      },
      {
        path: 'orders/:orderId',
        data: { requiresCustomerAuth: true, detailsView: true },
        loadComponent: () =>
          import('./features/customer/checkout/pages/order-confirmation/order-confirmation')
            .then((m) => m.CustomerOrderConfirmationComponent),
      },
      {
        path: 'category/:slug',
        loadComponent: () =>
          import('./features/customer/products/pages/category-products/category-products')
            .then((m) => m.CategoryProductsComponent),
      },
      {
        path: 'categories',
        redirectTo: 'home',
        pathMatch: 'full',
      },
      {
        path: 'product/:id',
        loadComponent: () =>
          import('./features/customer/products/pages/product-details/product-details')
            .then((m) => m.ProductDetailsComponent),
      },
      {
        path: '',
        redirectTo: 'home',
        pathMatch: 'full',
      },
    ],
  },

  // Fallback
  {
    path: '**',
    redirectTo: 'login',
  },
];