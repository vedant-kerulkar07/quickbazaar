export interface Category {
  id: number;
  category_name: string;
  slug: string;
  description: string | null;
  image: string | null;
  created_at: string;
}

export interface CategoryPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CategoryResponse {
  success: boolean;
  message: string;
  data: Category[];
  pagination: CategoryPagination;
}