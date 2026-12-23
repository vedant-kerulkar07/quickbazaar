import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import {
  Category,
  CategoryResponse,
} from '../models/category.model';

import {
  API_CONFIG,
  getApiAssetUrl,
} from '../../../../core/config/api.config';

interface CategoryDetailsResponse {
  success: boolean;
  message: string;
  data: Category;
}

@Injectable({
  providedIn: 'root',
})
export class CategoryService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl =
    `${API_CONFIG.baseUrl}/categories`;

  // Get all active categories
  getCategories(
    page = 1,
    limit = 50,
    search = ''
  ): Observable<CategoryResponse> {
    let params = new HttpParams()
      .set('page', page)
      .set('limit', limit);

    if (search.trim()) {
      params = params.set('search', search.trim());
    }

    return this.http
      .get<CategoryResponse>(this.apiUrl, { params })
      .pipe(
        map((response) => ({
          ...response,
          data: response.data.map((category) => ({
            ...category,
            image: category.image
              ? getApiAssetUrl(category.image)
              : null,
          })),
        }))
      );
  }

  // Get category details using its slug
  getCategoryBySlug(
    slug: string
  ): Observable<CategoryDetailsResponse> {
    return this.http
      .get<CategoryDetailsResponse>(
        `${this.apiUrl}/slug/${encodeURIComponent(slug)}`
      )
      .pipe(
        map((response) => ({
          ...response,
          data: {
            ...response.data,
            image: response.data.image
              ? getApiAssetUrl(response.data.image)
              : null,
          },
        }))
      );
  }
}