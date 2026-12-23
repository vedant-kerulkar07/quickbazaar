export type CategoryStatus = 'active' | 'inactive';

export interface Category {
  id: number;
  category_name: string;
  slug: string;
  description: string | null;
  image: string | null;
  status: CategoryStatus;
  created_at: string | null;
  updated_at: string | null;
}

export interface CreateCategoryRequest {
  category_name: string;
  description?: string;
}

export interface UpdateCategoryRequest {
  category_name: string;
  description?: string;
}

export interface UpdateCategoryStatusRequest {
  status: CategoryStatus;
}

export interface CategoryListResponse {
  success: boolean;
  count: number;
  categories: Category[];
}

export interface CategoryDetailsResponse {
  success: boolean;
  category: Category;
}

export interface CategoryActionResponse {
  success: boolean;
  message: string;
  category_id?: number;
}

export interface CategoryQueryParams {
  search?: string;
  status?: CategoryStatus | '';
}