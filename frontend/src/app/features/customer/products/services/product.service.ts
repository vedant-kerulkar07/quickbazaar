import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import {
  API_CONFIG,
  getApiAssetUrl,
} from '../../../../core/config/api.config';

import {
  ProductResponse,
  ProductDetailsResponse,
  ProductFilters,
} from '../models/product.model';

@Injectable({
  providedIn: 'root',
})
export class ProductService {
  private readonly http = inject(HttpClient);

  private readonly productUrl =
    `${API_CONFIG.baseUrl}/products`;

  private readonly categoryUrl =
    `${API_CONFIG.baseUrl}/categories`;

  // Build query parameters
  private buildParams(filters: ProductFilters): HttpParams {
    let params = new HttpParams();

    if (filters.shopId !== undefined) {
      params = params.set('shopId', filters.shopId);
    }

    if (filters.categoryId !== undefined) {
      params = params.set('categoryId', filters.categoryId);
    }

    if (filters.addressId !== undefined) {
      params = params.set('addressId', filters.addressId);
    }

    if (filters.search?.trim()) {
      params = params.set('search', filters.search.trim());
    }

    if (filters.minPrice !== undefined) {
      params = params.set('minPrice', filters.minPrice);
    }

    if (filters.maxPrice !== undefined) {
      params = params.set('maxPrice', filters.maxPrice);
    }

    if (filters.sort) {
      params = params.set('sort', filters.sort);
    }

    params = params
      .set('page', filters.page ?? 1)
      .set('limit', filters.limit ?? 10);

    return params;
  }

  // Get all customer products
  getProducts(
    filters: ProductFilters = {}
  ): Observable<ProductResponse> {
    return this.http
      .get<ProductResponse>(this.productUrl, {
        params: this.buildParams(filters),
      })
      .pipe(map((response) => this.normalizeProductResponse(response)));
  }

  // Get products belonging to a category
  getProductsByCategory(
    categoryId: number,
    filters: ProductFilters = {}
  ): Observable<ProductResponse> {
    return this.http
      .get<ProductResponse>(
        `${this.categoryUrl}/${categoryId}/products`,
        {
          params: this.buildParams(filters),
        }
      )
      .pipe(map((response) => this.normalizeProductResponse(response)));
  }

  // Get individual product details
  getProductById(
    productId: number,
    addressId?: number
  ): Observable<ProductDetailsResponse> {
    let params = new HttpParams();
    if (addressId !== undefined) {
      params = params.set('addressId', addressId);
    }

    return this.http
      .get<ProductDetailsResponse>(`${this.productUrl}/${productId}`, {
        params,
      })
      .pipe(
        map((response) => ({
          ...response,
          data: {
            ...response.data,
            product_image: response.data.product_image
              ? getApiAssetUrl(response.data.product_image)
              : null,
            images: response.data.images.map((image) => ({
              ...image,
              image_url: getApiAssetUrl(image.image_url),
            })),
          },
        }))
      );
  }

  private normalizeProductResponse(
    response: ProductResponse
  ): ProductResponse {
    return {
      ...response,
      data: response.data.map((product) => ({
        ...product,
        product_image: product.product_image
          ? getApiAssetUrl(product.product_image)
          : null,
      })),
    };
  }
}