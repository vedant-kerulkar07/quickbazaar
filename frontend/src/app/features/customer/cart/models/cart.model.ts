export interface CartApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
}

export interface CartItem {
  cart_item_id: number;
  cart_id: number;
  product_id: number;
  quantity: number;
  product_name: string;
  slug: string;
  description: string | null;
  price: number | string;
  discount_price: number | string | null;
  stock_quantity: number;
  unit: string;
  product_image: string | null;
  product_status: string;
  is_available: boolean | number;
  availability_message: string | null;
  shop_id: number;
  shop_name: string;
  shop_status: string;
  unit_price: number | string;
  item_total: number | string;
}

export interface CustomerCart {
  cart_id: number;
  customer_id: number;
  items: CartItem[];
  summary: {
    total_items: number;
    subtotal: number | string;
  };
}

export interface CartAddResponse {
  success: boolean;
  message: string;
  data: {
    cartId: number;
    productId: number;
    quantity: number;
  };
}

export type CartQuantityResponse = CartApiResponse<{
  cartItemId: number;
  quantity: number;
}>;

export type CartClearResponse = CartApiResponse<{
  deletedItems: number;
}>;
