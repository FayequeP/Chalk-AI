import type { ApiResponse } from "@/types";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

type JsonBody = BodyInit | null | undefined;

export class ApiError extends Error {
  code: string;
  details: Record<string, unknown> | null;
  statusCode: number;

  constructor(
    message: string,
    code: string,
    statusCode: number,
    details: Record<string, unknown> | null = null,
  ) {
    super(message);
    this.code = code;
    this.details = details;
    this.statusCode = statusCode;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);

  if (
    !headers.has("Content-Type") &&
    init.body &&
    !(typeof FormData !== "undefined" && init.body instanceof FormData)
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new Error(response.ok ? "Expected JSON response" : "Request failed");
  }

  const payload = (await response.json()) as ApiResponse<T>;

  if (!response.ok || payload.error) {
    throw new ApiError(
      payload.error?.message ?? "Request failed",
      payload.error?.code ?? "UNKNOWN_ERROR",
      response.status,
      payload.error?.details ?? null,
    );
  }

  return payload;
}

export async function apiDownload(path: string, init: RequestInit = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
  });
  if (!response.ok) {
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const payload = (await response.json()) as ApiResponse<unknown>;
      throw new ApiError(
        payload.error?.message ?? "Request failed",
        payload.error?.code ?? "UNKNOWN_ERROR",
        response.status,
        payload.error?.details ?? null,
      );
    }
    throw new ApiError("Request failed", "UNKNOWN_ERROR", response.status);
  }
  return response.blob();
}

export function jsonBody(payload: Record<string, unknown>): JsonBody {
  return JSON.stringify(payload);
}

export async function sendOtp(email: string) {
  return apiFetch<{ message: string }>("/api/auth/otp/send", {
    method: "POST",
    body: jsonBody({ email }),
  });
}

export async function verifyOtp(email: string, otp: string) {
  return apiFetch<{
    isNewUser: boolean;
    tempToken?: string;
    token?: string;
    user?: { id: string; email: string; role: string; name: string };
  }>("/api/auth/otp/verify", {
    method: "POST",
    body: jsonBody({ email, otp }),
  });
}

export async function registerUser(
  tempToken: string,
  role: string,
  name: string,
) {
  return apiFetch<{
    token: string;
    user: { id: string; email: string; role: string; name: string };
  }>("/api/auth/register", {
    method: "POST",
    body: jsonBody({ tempToken, role, name }),
  });
}

export async function getMe() {
  return apiFetch<{
    id: string;
    tenant_id: string;
    role: string;
    name?: string;
    email?: string;
    class_name?: string | null;
    section?: string | null;
  }>("/api/users/me", {
    method: "GET",
  });
}

export async function updateMe(payload: {
  name: string;
  class_name?: string | null;
  section?: string | null;
}) {
  return apiFetch<{
    id: string;
    tenant_id: string;
    role: string;
    name?: string;
    email?: string;
    class_name?: string | null;
    section?: string | null;
  }>("/api/users/me", {
    method: "PUT",
    body: jsonBody(payload),
  });
}

export async function createInvite() {
  return apiFetch<{
    id: string;
    token: string;
    expires_at: string;
    created_at: string;
    revoked_at: null;
  }>("/api/classes/invites", { method: "POST" });
}

export async function listInvites() {
  return apiFetch<
    Array<{
      id: string;
      token?: string;
      expires_at: string;
      created_at: string;
      revoked_at: string | null;
    }>
  >("/api/classes/invites", { method: "GET" });
}

export async function joinClass(token: string) {
  return apiFetch<{
    id: string;
    teacher_id: string;
    student_id: string;
    created_at: string;
  }>(`/api/classes/join/${token}`, { method: "POST" });
}

export async function getRoster() {
  return apiFetch<
    Array<{
      id: string;
      student_id: string;
      student_name: string;
      created_at: string;
    }>
  >("/api/classes/roster", { method: "GET" });
}

// Documents API
export type DocumentItem = {
  id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  extraction_status: string;
  board: string | null;
  subject: string | null;
  grade: string | null;
  chapter: string | null;
  chunk_count: number;
  page_count: number;
  created_at: string;
};

export async function getDocuments(params?: {
  search?: string;
  board?: string;
  subject?: string;
  grade?: string;
  chapter?: string;
  uploaded_after?: string;
  status?: string;
  limit?: number;
  offset?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.search) qs.set("search", params.search);
  if (params?.board) qs.set("board", params.board);
  if (params?.subject) qs.set("subject", params.subject);
  if (params?.grade) qs.set("grade", params.grade);
  if (params?.chapter) qs.set("chapter", params.chapter);
  if (params?.uploaded_after) qs.set("uploaded_after", params.uploaded_after);
  if (params?.status) qs.set("status", params.status);
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.offset) qs.set("offset", String(params.offset));
  const query = qs.toString();
  return apiFetch<{ items: DocumentItem[]; total: number }>(
    `/api/documents${query ? `?${query}` : ""}`,
    { method: "GET" },
  );
}

export async function getDocument(id: string) {
  return apiFetch<
    DocumentItem & {
      content_hash: string;
      storage_path: string;
      chunks?: Array<{
        id: string;
        page_number: number | null;
        section_title: string | null;
        text: string;
        chunk_index: number;
      }>;
    }
  >(`/api/documents/${id}`, { method: "GET" });
}

export async function updateDocumentMetadata(
  id: string,
  metadata: {
    board?: string | null;
    subject?: string | null;
    grade?: string | null;
    chapter?: string | null;
  },
) {
  return apiFetch<{
    id: string;
    filename: string;
    board: string | null;
    subject: string | null;
    grade: string | null;
    chapter: string | null;
  }>(`/api/documents/${id}/metadata`, {
    method: "PUT",
    body: jsonBody(metadata),
  });
}

export async function retryExtraction(id: string) {
  return apiFetch<{ id: string; extraction_status: string }>(
    `/api/documents/${id}/retry-extraction`,
    { method: "POST" },
  );
}

export async function getDocumentStats() {
  return apiFetch<{ total: number; recent: DocumentItem[] }>(
    "/api/documents/stats",
    { method: "GET" },
  );
}

export function uploadDocument(
  file: File,
  onProgress: (percent: number) => void,
  force: boolean = false,
): Promise<{
  id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  extraction_status: string;
  duplicate_warning?: boolean;
  duplicate_id?: string | null;
  duplicate_filename?: string | null;
}> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", file);

    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress(percent);
      }
    });

    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const response = JSON.parse(xhr.responseText);
        if (response.error) {
          reject(
            new ApiError(
              response.error.message,
              response.error.code,
              xhr.status,
              response.error.details ?? null,
            ),
          );
        } else {
          resolve(response.data);
        }
      } else {
        type UploadErrorResponse = {
          error?: {
            message?: string;
            code?: string;
            details?: unknown;
          };
        };

        let err: UploadErrorResponse;
        try {
          err = JSON.parse(xhr.responseText) as UploadErrorResponse;
        } catch {
          err = { error: { message: "Upload failed", code: "UPLOAD_ERROR" } };
        }
        const details = err.error?.details;
        const errorDetails =
          details && typeof details === "object" && !Array.isArray(details)
            ? (details as Record<string, unknown>)
            : null;
        reject(
          new ApiError(
            err.error?.message ?? "Upload failed",
            err.error?.code ?? "UPLOAD_ERROR",
            xhr.status,
            errorDetails,
          ),
        );
      }
    });

    xhr.addEventListener("error", () => {
      reject(new ApiError("Network error", "NETWORK_ERROR", 0));
    });

    const url = `${API_BASE_URL}/api/documents/upload${force ? "?force=true" : ""}`;
    xhr.open("POST", url);
    xhr.withCredentials = true;
    xhr.send(formData);
  });
}

export type RubricFormat =
  | "marks_based"
  | "percentage_based"
  | "competency_based";

export type RubricLevel = {
  label: string;
  marks: number;
  description: string;
};

export type RubricCriterion = {
  name: string;
  max_marks: number;
  per_question_marks?: number;
  levels: RubricLevel[];
};

export type RubricItem = {
  id: string;
  tenant_id: string;
  teacher_id: string;
  name: string;
  description: string | null;
  subject: string | null;
  format: RubricFormat;
  criteria: RubricCriterion[];
  is_template: boolean;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CitationItem = {
  source_document: string;
  page?: number | null;
  section?: string | null;
  text?: string;
  score?: number;
  verified?: boolean;
  document_id?: string | null;
  chunk_index?: number | null;
};

export type GradingCriterionFeedback = {
  criterion: string;
  score: number;
  max_score: number;
  feedback: string;
  citations?: CitationItem[];
};

export type GradingFeedback = {
  per_criteria_breakdown?: GradingCriterionFeedback[];
  total_score?: number;
  max_score?: number;
  confidence?: "high" | "medium" | "low";
  confidence_score?: number;
  feedback_text?: string;
  citations?: CitationItem[];
};

export type GradingSessionItem = {
  id: string;
  tenant_id: string;
  teacher_id: string;
  student_id: string | null;
  rubric_id: string;
  rubric_name: string | null;
  rubric_subject: string | null;
  status: "draft" | "pending_review" | "approved" | "edited" | "rejected";
  question: string;
  student_answer: string;
  ai_feedback: GradingFeedback | null;
  final_feedback: GradingFeedback | null;
  confidence: "high" | "medium" | "low" | null;
  confidence_score: number | null;
  total_score: number | null;
  max_score: number | null;
  rejection_notes: string | null;
  review_started_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AuditLogItem = {
  id: string;
  tenant_id: string;
  grading_session_id: string;
  pseudo_student_id: string;
  teacher_id: string;
  action: string;
  confidence: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
};

export type OcrReviewItem = {
  id: string;
  tenant_id: string;
  grading_session_id: string | null;
  image_url: string;
  extracted_text: string | null;
  confidence: number;
  status: "pending" | "reviewed" | "skipped";
  teacher_correction: string | null;
  created_at: string;
};

export type GradingStats = {
  papers_graded_today: number;
  avg_confidence: number | null;
  avg_review_seconds: number | null;
};

export type GradingActivityItem = {
  id: string;
  action: string;
  score: number | null;
  max_score: number | null;
  status: GradingSessionItem["status"];
  created_at: string;
  rubric_name: string | null;
  student_label: string;
};

export type GeneratedQuestion = {
  id: string;
  question: string;
  answer: string;
  options?: string[];
  correct_answer?: string;
  citations: CitationItem[];
  confidence: "high" | "medium" | "low";
  confidence_score: number;
  status?: "pending" | "approved" | "rejected";
};

export type GeneratedContent = {
  title: string;
  content_type: "quiz" | "summary" | "questions";
  subtype?: "mcq" | "short_answer" | "long_answer" | "summary";
  difficulty?: string;
  source_document_ids?: string[];
  summary?: string;
  questions?: GeneratedQuestion[];
  citations?: CitationItem[];
  confidence?: "high" | "medium" | "low";
  confidence_score?: number;
};

export type SavedContentItem = {
  id: string;
  tenant_id: string;
  teacher_id: string;
  content_type: "quiz" | "summary" | "questions";
  title: string;
  content: GeneratedContent;
  share_token: string | null;
  expires_at: string | null;
  shared_at: string | null;
  created_at: string;
  share_url?: string;
  regenerated?: boolean;
};

export async function generateContent(payload: {
  content_type: "mcq" | "short_answer" | "long_answer" | "summary";
  source_docs: string[];
  count: number;
  difficulty: "Easy" | "Medium" | "Hard";
}) {
  return apiFetch<GeneratedContent>("/api/content/generate", {
    method: "POST",
    body: jsonBody(payload),
  });
}

export async function listSavedContent(params?: {
  limit?: number;
  offset?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.offset) qs.set("offset", String(params.offset));
  const query = qs.toString();
  return apiFetch<{ items: SavedContentItem[] }>(
    `/api/content${query ? `?${query}` : ""}`,
    {
      method: "GET",
    },
  );
}

export async function listContent() {
  return listSavedContent();
}

export async function saveContent(payload: {
  content_type: "quiz" | "summary" | "questions";
  content: GeneratedContent;
}) {
  return apiFetch<SavedContentItem>("/api/content/save", {
    method: "POST",
    body: jsonBody(payload),
  });
}

export async function getContent(id: string) {
  return apiFetch<SavedContentItem>(`/api/content/${id}`, { method: "GET" });
}

export async function shareContent(id: string) {
  return apiFetch<SavedContentItem & { share_url: string }>(
    `/api/content/${id}/share`,
    { method: "POST" },
  );
}

export async function exportContentPdf(
  content: GeneratedContent,
  includeAnswerKey = true,
) {
  return apiDownload("/api/content/export-pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: jsonBody({ content, include_answer_key: includeAnswerKey }),
  });
}

export async function getStudentMaterials(params?: {
  limit?: number;
  offset?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.offset) qs.set("offset", String(params.offset));
  const query = qs.toString();
  return apiFetch<{ items: SavedContentItem[] }>(
    `/api/student/materials${query ? `?${query}` : ""}`,
    {
      method: "GET",
    },
  );
}

export async function getStudentMaterial(token: string) {
  return apiFetch<SavedContentItem>(`/api/student/materials/${token}`, {
    method: "GET",
  });
}

export async function exportStudentMaterialPdf(token: string) {
  return apiDownload(`/api/student/materials/${token}/export-pdf`, {
    method: "POST",
  });
}

export async function getRubrics(params?: {
  search?: string;
  subject?: string;
  include_templates?: boolean;
  limit?: number;
  offset?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.search) qs.set("search", params.search);
  if (params?.subject) qs.set("subject", params.subject);
  if (params?.include_templates !== undefined)
    qs.set("include_templates", String(params.include_templates));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.offset) qs.set("offset", String(params.offset));
  const query = qs.toString();
  return apiFetch<{ items: RubricItem[]; total: number }>(
    `/api/rubrics${query ? `?${query}` : ""}`,
    { method: "GET" },
  );
}

export async function createRubric(
  payload: Pick<
    RubricItem,
    "name" | "description" | "subject" | "format" | "criteria"
  >,
) {
  return apiFetch<RubricItem>("/api/rubrics", {
    method: "POST",
    body: jsonBody(payload),
  });
}

export async function updateRubric(
  id: string,
  payload: Pick<
    RubricItem,
    "name" | "description" | "subject" | "format" | "criteria"
  >,
) {
  return apiFetch<RubricItem>(`/api/rubrics/${id}`, {
    method: "PUT",
    body: jsonBody(payload),
  });
}

export async function duplicateRubric(id: string) {
  return apiFetch<RubricItem>(`/api/rubrics/${id}/duplicate`, {
    method: "POST",
  });
}

export async function deleteRubric(id: string) {
  return apiFetch<{ id: string; deleted: boolean }>(`/api/rubrics/${id}`, {
    method: "DELETE",
  });
}

export async function getGradingSession(id: string) {
  return apiFetch<GradingSessionItem>(`/api/grading/${id}`, { method: "GET" });
}

export async function submitGrading(payload: {
  rubric_id: string;
  question: string;
  student_answer: string;
  student_id?: string | null;
}) {
  return apiFetch<GradingSessionItem>("/api/grading/submit", {
    method: "POST",
    body: jsonBody(payload),
  });
}

export async function submitGradingUpload(payload: {
  rubric_id: string;
  question: string;
  file: File;
  student_id?: string | null;
}) {
  const formData = new FormData();
  formData.set("rubric_id", payload.rubric_id);
  formData.set("question", payload.question);
  formData.set("file", payload.file);
  if (payload.student_id) {
    formData.set("student_id", payload.student_id);
  }
  return apiFetch<GradingSessionItem>("/api/grading/submit-upload", {
    method: "POST",
    body: formData,
  });
}

export async function startReview(id: string) {
  return apiFetch<GradingSessionItem>(`/api/grading/${id}/start-review`, {
    method: "PATCH",
  });
}

export async function approveGrade(id: string) {
  return apiFetch<GradingSessionItem>(`/api/grading/${id}/approve`, {
    method: "PATCH",
  });
}

export async function editGrade(id: string, final_feedback: GradingFeedback) {
  return apiFetch<GradingSessionItem>(`/api/grading/${id}/edit`, {
    method: "PATCH",
    body: jsonBody({ final_feedback }),
  });
}

export async function rejectGrade(id: string, notes?: string) {
  return apiFetch<GradingSessionItem>(`/api/grading/${id}/reject`, {
    method: "PATCH",
    body: jsonBody({ notes: notes ?? null }),
  });
}

export async function getGradingAudit(id: string) {
  return apiFetch<{ items: AuditLogItem[] }>(`/api/grading/${id}/audit`, {
    method: "GET",
  });
}

export async function getGradingHistory(params?: {
  status?: string;
  rubric_id?: string;
  subject?: string;
  date_from?: string;
  date_to?: string;
  limit?: number;
  offset?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.rubric_id) qs.set("rubric_id", params.rubric_id);
  if (params?.subject) qs.set("subject", params.subject);
  if (params?.date_from) qs.set("date_from", params.date_from);
  if (params?.date_to) qs.set("date_to", params.date_to);
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.offset) qs.set("offset", String(params.offset));
  const query = qs.toString();
  return apiFetch<{ items: GradingSessionItem[]; total: number }>(
    `/api/grading/history${query ? `?${query}` : ""}`,
    { method: "GET" },
  );
}

export async function getGradingStats() {
  return apiFetch<GradingStats>("/api/grading/stats", { method: "GET" });
}

export async function getGradingActivity() {
  return apiFetch<{ items: GradingActivityItem[] }>("/api/grading/activity", {
    method: "GET",
  });
}

export async function getOcrReview(id: string) {
  return apiFetch<{ items: OcrReviewItem[] }>(`/api/grading/${id}/ocr-review`, {
    method: "GET",
  });
}

export async function getOcrStatus(id: string) {
  return apiFetch<{ total: number; pending: number; resolved: boolean }>(
    `/api/grading/${id}/ocr-status`,
    { method: "GET" },
  );
}

export async function acceptOcrReview(id: string) {
  return apiFetch<OcrReviewItem>(`/api/grading/ocr-review/${id}/accept`, {
    method: "PATCH",
  });
}

export async function correctOcrReview(id: string, correction: string) {
  return apiFetch<OcrReviewItem>(`/api/grading/ocr-review/${id}/correct`, {
    method: "PATCH",
    body: jsonBody({ correction }),
  });
}

// Chat API (Epic 5)

export async function chatKbStatus() {
  return apiFetch<{ has_content: boolean }>("/api/chat/kb-status", {
    method: "GET",
  });
}

export async function chatRate(rating: "up" | "down", tenantId: string) {
  return apiFetch<{ status: string }>("/api/chat/rate", {
    method: "POST",
    body: jsonBody({ rating, tenant_id: tenantId }),
  });
}

export type ChatExportMessage = {
  role: string;
  content: string;
  timestamp?: string | null;
};

export async function chatExportPdf(messages: ChatExportMessage[]) {
  return apiDownload("/api/chat/export-pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: jsonBody({ messages }),
  });
}

// Student Feedback API (Epic 6)

export type StudentFeedbackItem = {
  id: string;
  rubric_name: string | null;
  rubric_subject: string | null;
  status: "approved" | "edited";
  question: string;
  total_score: number | null;
  max_score: number | null;
  teacher_name: string;
  final_feedback: GradingFeedback | null;
  updated_at: string;
};

export type FeedbackStats = {
  this_test_pct: number;
  class_avg_pct: number;
  personal_best_pct: number;
};

export type StudentDashboardData = {
  recent_feedback: StudentFeedbackItem[];
  recommended_materials: SavedContentItem[];
  feedback_count: number;
  materials_count: number;
};

export async function getStudentFeedback(params?: {
  limit?: number;
  offset?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.offset) qs.set("offset", String(params.offset));
  const query = qs.toString();
  return apiFetch<{ items: StudentFeedbackItem[] }>(
    `/api/student/feedback${query ? `?${query}` : ""}`,
    { method: "GET" },
  );
}

export async function getStudentFeedbackDetail(id: string) {
  return apiFetch<StudentFeedbackItem>(`/api/student/feedback/${id}`, {
    method: "GET",
  });
}

export async function getStudentFeedbackStats(id: string) {
  return apiFetch<FeedbackStats>(`/api/student/feedback/${id}/stats`, {
    method: "GET",
  });
}

export async function getStudentDashboard() {
  return apiFetch<StudentDashboardData>("/api/student/dashboard", {
    method: "GET",
  });
}
