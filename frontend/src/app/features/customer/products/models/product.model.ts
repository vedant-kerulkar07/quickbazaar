export interface Product {
  product_id: number;
  shop_id: number;
  shop_name: string;
  shop_slug: string;

  category_id: number;
  category_name: string;

  product_name: string;
  slug: string;
  description: string | null;

  price: number;
  discount_price: number | null;
  selling_price: number;

  stock_quantity: number;
  unit: string;

  product_image: string | null;
  created_at: string;
}

export interface ProductImage {
  id: number;
  image_url: string;
  is_primary: number | boolean;
  sort_order: number;
}

export interface ProductDetails extends Product {
  city: string;
  state: string;
  images: ProductImage[];
}

export interface ProductPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ProductResponse {
  success: boolean;
  message: string;
  data: Product[];
  pagination: ProductPagination;
}

export interface ProductDetailsResponse {
  success: boolean;
  message: string;
  data: ProductDetails;
}

export interface ProductFilters {
  shopId?: number;
  categoryId?: number;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?:
    | 'newest'
    | 'oldest'
    | 'price_low'
    | 'price_high'
    | 'name_asc'
    | 'name_desc';
  page?: number;
  limit?: number;
  addressId?: number;
}