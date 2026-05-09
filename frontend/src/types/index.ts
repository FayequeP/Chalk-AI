import type { LucideIcon } from "lucide-react";

export type UserRole = "teacher" | "student";

export type ConfidenceLevel = "high" | "medium" | "low";

export type NavigationItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  description?: string;
};

export type ApiMeta = {
  request_id: string;
  timestamp: string;
};

export type ApiError = {
  code: string;
  message: string;
  details?: Record<string, unknown> | null;
};

export type ApiResponse<T> = {
  data: T;
  meta: ApiMeta;
  error: ApiError | null;
};

export type EmptyStateAction = {
  label: string;
  href?: string;
};
