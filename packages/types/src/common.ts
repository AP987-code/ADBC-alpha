import type { ErrorCode } from './errors.js';

// ── Standard API error envelope ───────────────────────────────────────────
export interface ApiError {
  error: {
    code: ErrorCode;
    message: string;
    status: number;
    trace_id: string;
  };
}

// ── Pagination ────────────────────────────────────────────────────────────
export interface PaginationParams {
  page?: number;
  limit?: number;
  cursor?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    has_more: boolean;
    next_cursor?: string;
  };
}
