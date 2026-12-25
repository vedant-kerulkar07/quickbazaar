export type AdminProductVerificationQueue = 'review' | 'failed' | 'history';

export type AdminProductVerificationStatus =
  | 'PENDING_AI'
  | 'AI_PROCESSING'
  | 'AUTO_APPROVED'
  | 'NEEDS_ADMIN_REVIEW'
  | 'ADMIN_APPROVED'
  | 'ADMIN_REJECTED'
  | 'CORRECTION_REQUESTED'
  | 'AI_FAILED';

export interface AdminProductVerificationQuery {
  queue?: AdminProductVerificationQueue;
  status?: AdminProductVerificationStatus | '';
  search?: string;
  page?: number;
  limit?: number;
}

export interface AdminProductVerificationPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminProductSnapshot {
  product_name?: string | null;
  slug?: string | null;
  description?: string | null;
  category_id?: number;
  price?: string | number | null;
  discount_price?: string | number | null;
  unit?: string | null;
  product_image?: string | null;
}

export interface AdminProductAiResult {
  overall_score: number;
  mandatory_checks: Record<string, boolean>;
  name_suggestion: string;
  description_suggestion: string;
  suggested_category_id: number;
  category_match: boolean;
  image_assessment: {
    relevant: boolean;
    clear: boolean;
    uncertain: boolean;
    details: string;
  };
  quantity_assessment: {
    consistent: boolean;
    uncertain: boolean;
    details: string;
  };
  reasons: string[];
  warnings: string[];
  uncertainties: string[];
  recommendation: 'AUTO_APPROVE' | 'NEEDS_REVIEW' | 'AI_FAILED';
}

export interface AdminProductVerificationListItem {
  product_id: number;
  product_name: string;
  product_image: string | null;
  category_id: number;
  category_name: string;
  price: number;
  discount_price: number | null;
  unit: string;
  stock_quantity: number;
  product_status: string;
  product_revision_number: number;
  shop_id: number;
  shop_name: string;
  shop_slug: string;
  shop_owner_id: number;
  shop_owner_name: string;
  shop_owner_email: string;
  verification_id: number;
  verification_status: AdminProductVerificationStatus;
  revision_number: number;
  ai_score: number | null;
  model_name: string | null;
  reasons_json: string[] | null;
  warnings_json: string[] | null;
  suggestions_json: Record<string, unknown> | string[] | null;
  admin_decision: string | null;
  updated_at: string;
  is_current_revision: boolean | number;
}

export interface AdminProductVerificationHistoryEntry {
  id: number;
  revision_number: number;
  revision_hash: string;
  event_type: string;
  event_status: string;
  attempt_number: number | null;
  ai_score: number | null;
  model_name: string | null;
  original_snapshot_json: AdminProductSnapshot | null;
  ai_result_json: AdminProductAiResult | null;
  reasons_json: string[] | null;
  warnings_json: string[] | null;
  suggestions_json: Record<string, unknown> | string[] | null;
  admin_id: number | null;
  admin_decision: string | null;
  admin_note: string | null;
  error_code: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface AdminProductVerificationDetails extends AdminProductVerificationListItem {
  product_slug: string;
  description: string | null;
  revision_hash: string;
  product_revision_hash: string;
  product_created_at: string;
  product_updated_at: string;
  shop_owner_phone: string | null;
  attempt_count: number;
  mandatory_checks_passed: boolean | number;
  ai_result_json: AdminProductAiResult | null;
  admin_id: number | null;
  admin_note: string | null;
  decided_at: string | null;
  last_error_code: string | null;
  submitted_at: string;
  verification_updated_at: string;
  history: AdminProductVerificationHistoryEntry[];
}

export interface AdminProductVerificationListResponse {
  success: boolean;
  message: string;
  data: AdminProductVerificationListItem[];
  pagination: AdminProductVerificationPagination;
  queue: AdminProductVerificationQueue;
}

export interface AdminProductVerificationDetailsResponse {
  success: boolean;
  message: string;
  data: AdminProductVerificationDetails;
}

export interface AdminProductVerificationActionResponse {
  success: boolean;
  message: string;
  data: {
    product_id: number;
    verification_status: AdminProductVerificationStatus;
    admin_decision?: string;
    admin_id?: number;
    admin_note?: string | null;
    job_status?: string;
    revision_number?: number;
  };
}
