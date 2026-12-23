import { inject, Injectable } from '@angular/core';
import {
  HttpClient,
  HttpParams,
} from '@angular/common/http';

import { Observable } from 'rxjs';

import { API_CONFIG } from '../../../../core/config/api.config';

import {
  Category,
  CategoryListResponse,
  CategoryDetailsResponse,
  CategoryActionResponse,
  CreateCategoryRequest,
  UpdateCategoryRequest,
  UpdateCategoryStatusRequest,
  CategoryQueryParams,
} from '../models/category.model';

@Injectable({
  providedIn: 'root',
})
export class CategoryService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl =
    `${API_CONFIG.baseUrl}/admin/categories`;

  // GET ALL CATEGORIES
  getCategories(
    filters: CategoryQueryParams = {},
  ): Observable<CategoryListResponse> {
    let params = new HttpParams();

    if (filters.search?.trim()) {
      params = params.set('search', filters.search.trim());
    }

    if (filters.status) {
      params = params.set('status', filters.status);
    }

    return this.http.get<CategoryListResponse>(
      this.apiUrl,
      { params },
    );
  }

  // GET CATEGORY DETAILS
  getCategoryById(
    id: number,
  ): Observable<CategoryDetailsResponse> {
    return this.http.get<CategoryDetailsResponse>(
      `${this.apiUrl}/${id}`,
    );
  }

  // CREATE CATEGORY
  createCategory(
    data: CreateCategoryRequest,
  ): Observable<CategoryActionResponse> {
    return this.http.post<CategoryActionResponse>(
      this.apiUrl,
      data,
    );
  }

  // UPDATE CATEGORY
  updateCategory(
    id: number,
    data: UpdateCategoryRequest,
  ): Observable<CategoryActionResponse> {
    return this.http.put<CategoryActionResponse>(
      `${this.apiUrl}/${id}`,
      data,
    );
  }

  // CHANGE CATEGORY STATUS
  updateCategoryStatus(
    id: number,
    data: UpdateCategoryStatusRequest,
  ): Observable<CategoryActionResponse> {
    return this.http.patch<CategoryActionResponse>(
      `${this.apiUrl}/${id}/status`,
      data,
    );
  }

  // DELETE CATEGORY
  deleteCategory(
    id: number,
  ): Observable<CategoryActionResponse> {
    return this.http.delete<CategoryActionResponse>(
      `${this.apiUrl}/${id}`,
    );
  }
}