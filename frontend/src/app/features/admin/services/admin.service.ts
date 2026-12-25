import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { API_CONFIG } from '../../../core/config/api.config';

import {
  AdminDashboardResponse,
} from '../models/admin-dashboard.model';

import {
  AdminUserResponse,
  AdminUsersQuery,
  AdminUsersResponse,
  UpdateAdminUserStatusRequest,
  UpdateAdminUserStatusResponse,
} from '../models/admin-user.model';

import {
  CreateShopOwnerRequest,
  CreateShopOwnerResponse,
  AdminShopOwnerDetailsResponse,
  AdminShopOwnerQuery,
  AdminShopOwnersResponse,
  EligibleAdminShopOwnersResponse,
} from '../models/admin-shop-owner.model';

import {
  AdminShopActionResponse,
  AdminShopFormData,
  AdminShopsQuery,
  AdminShopsResponse,
  AdminShopResponse,
  AssignAdminShopOwnerRequest,
  CreateAdminShopRequest,
  UpdateAdminShopStatusRequest,
  UpdateAdminShopStatusResponse,
} from '../models/admin-shop.model';
import {
  CreateDeliveryPartnerRequest,
  DeliveryPartnerActionResponse,
  DeliveryPartnerListResponse,
} from '../models/admin-delivery-partner.model';
import { AdminOrderDetails, AdminOrdersQuery, AdminOrderSummary } from '../models/admin-order.model';
import { AdminReportsData } from '../models/admin-report.model';
import {
  AdminProductVerificationActionResponse,
  AdminProductVerificationDetailsResponse,
  AdminProductVerificationListResponse,
  AdminProductVerificationQuery,
} from '../models/admin-product-verification.model';

@Injectable({
  providedIn: 'root',
})
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_CONFIG.baseUrl}/admin`;

  // ======================================
  // ADMIN DASHBOARD
  // ======================================

  getDashboardStats(): Observable<AdminDashboardResponse> {
    return this.http.get<AdminDashboardResponse>(
      `${this.baseUrl}/dashboard`
    );
  }

  // ======================================
  // USER MANAGEMENT
  // ======================================

  getUsers(query: AdminUsersQuery = {}): Observable<AdminUsersResponse> {
    let params = new HttpParams();

    if (query.search) {
      params = params.set('search', query.search);
    }

    if (query.role) {
      params = params.set('role', query.role);
    }

    if (query.status) {
      params = params.set('status', query.status);
    }

    if (query.page !== undefined) {
      params = params.set('page', query.page);
    }

    if (query.limit !== undefined) {
      params = params.set('limit', query.limit);
    }

    return this.http.get<AdminUsersResponse>(
      `${this.baseUrl}/users`,
      { params }
    );
  }

  getUserById(userId: number): Observable<AdminUserResponse> {
    return this.http.get<AdminUserResponse>(
      `${this.baseUrl}/users/${userId}`
    );
  }

  updateUserStatus(
    userId: number,
    data: UpdateAdminUserStatusRequest
  ): Observable<UpdateAdminUserStatusResponse> {
    return this.http.patch<UpdateAdminUserStatusResponse>(
      `${this.baseUrl}/users/${userId}/status`,
      data
    );
  }

  // ======================================
  // SHOP OWNER MANAGEMENT
  // ======================================

  getShopOwners(query: AdminShopOwnerQuery = {}): Observable<AdminShopOwnersResponse> {
    let params = new HttpParams();
    if (query.search) params = params.set('search', query.search);
    if (query.status) params = params.set('status', query.status);
    if (query.verification) params = params.set('verification', query.verification);
    if (query.assignment) params = params.set('assignment', query.assignment);
    if (query.page !== undefined) params = params.set('page', query.page);
    if (query.limit !== undefined) params = params.set('limit', query.limit);
    return this.http.get<AdminShopOwnersResponse>(
      `${this.baseUrl}/shop-owners`,
      { params }
    );
  }

  getEligibleShopOwners(search = '', page = 1, limit = 50): Observable<EligibleAdminShopOwnersResponse> {
    let params = new HttpParams()
      .set('page', page)
      .set('limit', limit);
    if (search) params = params.set('search', search);
    return this.http.get<EligibleAdminShopOwnersResponse>(
      `${this.baseUrl}/shop-owners/eligible`,
      { params }
    );
  }

  getShopOwnerById(shopOwnerId: number): Observable<AdminShopOwnerDetailsResponse> {
    return this.http.get<AdminShopOwnerDetailsResponse>(
      `${this.baseUrl}/shop-owners/${shopOwnerId}`
    );
  }

  createShopOwner(
    data: CreateShopOwnerRequest
  ): Observable<CreateShopOwnerResponse> {
    return this.http.post<CreateShopOwnerResponse>(
      `${this.baseUrl}/shop-owners`,
      data
    );
  }

  approveShopOwner(shopOwnerId: number): Observable<{ success: boolean; message: string }> {
    return this.http.patch<{ success: boolean; message: string }>(
      `${this.baseUrl}/shop-owners/${shopOwnerId}/approve`,
      {}
    );
  }

  resendShopOwnerInvitation(shopOwnerId: number): Observable<{ success: boolean; message: string }> {
    return this.http.post<{ success: boolean; message: string }>(
      `${this.baseUrl}/shop-owners/${shopOwnerId}/resend-invitation`,
      {}
    );
  }

  // ======================================
  // SHOP MANAGEMENT
  // ======================================

  createShop(data: CreateAdminShopRequest): Observable<AdminShopActionResponse> {
    return this.http.post<AdminShopActionResponse>(
      `${this.baseUrl}/shops`,
      data
    );
  }

  updateShop(shopId: number, data: AdminShopFormData): Observable<AdminShopActionResponse> {
    return this.http.put<AdminShopActionResponse>(
      `${this.baseUrl}/shops/${shopId}`,
      data
    );
  }

  assignShopOwner(shopId: number, data: AssignAdminShopOwnerRequest): Observable<AdminShopActionResponse> {
    return this.http.patch<AdminShopActionResponse>(
      `${this.baseUrl}/shops/${shopId}/owner`,
      data
    );
  }

  getShops(
    query: AdminShopsQuery = {}
  ): Observable<AdminShopsResponse> {
    let params = new HttpParams();

    if (query.search) {
      params = params.set('search', query.search);
    }

    if (query.status) {
      params = params.set('status', query.status);
    }

    if (query.page !== undefined) {
      params = params.set('page', query.page);
    }

    if (query.limit !== undefined) {
      params = params.set('limit', query.limit);
    }

    return this.http.get<AdminShopsResponse>(
      `${this.baseUrl}/shops`,
      { params }
    );
  }

  getShopById(shopId: number): Observable<AdminShopResponse> {
    return this.http.get<AdminShopResponse>(
      `${this.baseUrl}/shops/${shopId}`
    );
  }

  updateShopStatus(
    shopId: number,
    data: UpdateAdminShopStatusRequest
  ): Observable<UpdateAdminShopStatusResponse> {
    return this.http.patch<UpdateAdminShopStatusResponse>(
      `${this.baseUrl}/shops/${shopId}/status`,
      data
    );
  }

  // ======================================
  // DELIVERY PARTNER MANAGEMENT
  // ======================================

  createDeliveryPartner(
    data: CreateDeliveryPartnerRequest
  ): Observable<DeliveryPartnerActionResponse> {
    return this.http.post<DeliveryPartnerActionResponse>(
      `${this.baseUrl}/delivery-boys/accounts`,
      data
    );
  }

  getDeliveryPartners(
    status: string = '',
    search: string = '',
    page: number = 1,
    limit: number = 20
  ): Observable<DeliveryPartnerListResponse> {
    let params = new HttpParams()
      .set('page', page)
      .set('limit', limit);

    if (status) params = params.set('status', status);
    if (search) params = params.set('search', search);

    return this.http.get<DeliveryPartnerListResponse>(
      `${this.baseUrl}/delivery-boys`,
      { params }
    );
  }

  approveDeliveryPartner(
    deliveryBoyId: number
  ): Observable<DeliveryPartnerActionResponse> {
    return this.http.patch<DeliveryPartnerActionResponse>(
      `${this.baseUrl}/delivery-boys/${deliveryBoyId}/approve`,
      {}
    );
  }

  resendDeliveryPartnerInvitation(
    deliveryBoyId: number
  ): Observable<DeliveryPartnerActionResponse> {
    return this.http.post<DeliveryPartnerActionResponse>(
      `${this.baseUrl}/delivery-boys/${deliveryBoyId}/resend-invitation`,
      {}
    );
  }

  getOrders(query: AdminOrdersQuery = {}): Observable<{
    success: boolean;
    message: string;
    data: AdminOrderSummary[];
    pagination: { total: number; page: number; limit: number; totalPages: number };
  }> {
    let params = new HttpParams();
    if (query.search) params = params.set('search', query.search);
    if (query.status) params = params.set('status', query.status);
    if (query.payment_status) params = params.set('payment_status', query.payment_status);
    if (query.date_from) params = params.set('date_from', query.date_from);
    if (query.date_to) params = params.set('date_to', query.date_to);
    if (query.sort) params = params.set('sort', query.sort);
    if (query.page) params = params.set('page', query.page);
    if (query.limit) params = params.set('limit', query.limit);
    return this.http.get<{
      success: boolean;
      message: string;
      data: AdminOrderSummary[];
      pagination: { total: number; page: number; limit: number; totalPages: number };
    }>(`${this.baseUrl}/orders`, { params });
  }

  getOrderById(orderId: number): Observable<{ success: boolean; message: string; data: AdminOrderDetails }> {
    return this.http.get<{ success: boolean; message: string; data: AdminOrderDetails }>(
      `${this.baseUrl}/orders/${orderId}`
    );
  }

  cancelOrder(orderId: number, reason: string): Observable<{ success: boolean; message: string; data: unknown }> {
    return this.http.patch<{ success: boolean; message: string; data: unknown }>(
      `${this.baseUrl}/orders/${orderId}/cancel`,
      { reason }
    );
  }

  runAutomaticAssignment(): Observable<{ success: boolean; message: string; data: unknown }> {
    return this.http.post<{ success: boolean; message: string; data: unknown }>(
      `${API_CONFIG.baseUrl}/admin/delivery-assignments/run`,
      {}
    );
  }

  getReports(dateFrom = '', dateTo = ''): Observable<{ success: boolean; message: string; data: AdminReportsData }> {
    let params = new HttpParams();
    if (dateFrom) params = params.set('date_from', dateFrom);
    if (dateTo) params = params.set('date_to', dateTo);
    return this.http.get<{ success: boolean; message: string; data: AdminReportsData }>(
      `${this.baseUrl}/reports`,
      { params }
    );
  }

  processRefund(refundId: number): Observable<{ success: boolean; message: string; data: unknown }> {
    return this.http.post<{ success: boolean; message: string; data: unknown }>(
      `${this.baseUrl}/refunds/${refundId}/process`,
      {}
    );
  }

  exportReport(dateFrom = '', dateTo = ''): Observable<Blob> {
    let params = new HttpParams();
    if (dateFrom) params = params.set('date_from', dateFrom);
    if (dateTo) params = params.set('date_to', dateTo);
    return this.http.get(`${this.baseUrl}/reports/export`, {
      params,
      responseType: 'blob',
    });
  }

  getProductVerifications(
    query: AdminProductVerificationQuery = {}
  ): Observable<AdminProductVerificationListResponse> {
    let params = new HttpParams();
    if (query.queue) params = params.set('queue', query.queue);
    if (query.status) params = params.set('status', query.status);
    if (query.search) params = params.set('search', query.search);
    if (query.page !== undefined) params = params.set('page', query.page);
    if (query.limit !== undefined) params = params.set('limit', query.limit);
    return this.http.get<AdminProductVerificationListResponse>(
      `${this.baseUrl}/product-verifications`,
      { params }
    );
  }

  getProductVerificationById(
    productId: number
  ): Observable<AdminProductVerificationDetailsResponse> {
    return this.http.get<AdminProductVerificationDetailsResponse>(
      `${this.baseUrl}/product-verifications/${productId}`
    );
  }

  approveProductVerification(
    productId: number,
    note: string | null
  ): Observable<AdminProductVerificationActionResponse> {
    return this.http.post<AdminProductVerificationActionResponse>(
      `${this.baseUrl}/product-verifications/${productId}/approve`,
      { note }
    );
  }

  rejectProductVerification(
    productId: number,
    reason: string
  ): Observable<AdminProductVerificationActionResponse> {
    return this.http.post<AdminProductVerificationActionResponse>(
      `${this.baseUrl}/product-verifications/${productId}/reject`,
      { reason }
    );
  }

  requestProductCorrection(
    productId: number,
    instructions: string
  ): Observable<AdminProductVerificationActionResponse> {
    return this.http.post<AdminProductVerificationActionResponse>(
      `${this.baseUrl}/product-verifications/${productId}/correction`,
      { instructions }
    );
  }

  retryProductVerification(
    productId: number,
    note: string | null
  ): Observable<AdminProductVerificationActionResponse> {
    return this.http.post<AdminProductVerificationActionResponse>(
      `${this.baseUrl}/product-verifications/${productId}/retry`,
      { note }
    );
  }
}