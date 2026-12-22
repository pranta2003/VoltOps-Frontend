/**
 * Extracts a human-readable error message and any field-level validation details
 * from Axios or API errors, never falling back to raw "Request failed with status code XXX"
 * when structured backend details exist.
 */
export function extractApiErrorMessage(err: unknown, fallback = "Operation failed. Please try again."): string {
  const e = err as {
    message?: string;
    code?: string;
    response?: {
      status?: number;
      data?: {
        message?: string;
        error?: string;
        errors?: Record<string, string[] | string> | Array<{ path?: string | string[]; field?: string; message?: string; msg?: string }>;
        details?: { fieldErrors?: Record<string, string[] | string> } | Array<{ path?: string | string[]; field?: string; message?: string; msg?: string }> | string;
        issues?: Array<{ path?: string | string[]; field?: string; message?: string; msg?: string }>;
        fieldErrors?: Record<string, string[] | string>;
      };
    };
  };

  if (!e?.response && (e?.code === "ERR_NETWORK" || e?.message?.includes("Network Error"))) {
    return "Network error: unable to reach the server. Please check your connection and try again.";
  }

  const data = e?.response?.data;
  const primary =
    (typeof data?.message === "string" && data.message.trim()) ||
    (typeof data?.error === "string" && data.error.trim()) ||
    "";

  const fieldDetails: string[] = [];

  const appendFieldRecord = (rec: Record<string, string[] | string> | undefined) => {
    if (!rec || typeof rec !== "object" || Array.isArray(rec)) return;
    for (const [field, val] of Object.entries(rec)) {
      if (field === "_root") {
        const text = Array.isArray(val) ? val.join(", ") : String(val || "");
        if (text) fieldDetails.push(text);
        continue;
      }
      const text = Array.isArray(val) ? val.join(", ") : String(val || "");
      if (text) fieldDetails.push(`${field}: ${text}`);
    }
  };

  const appendIssueList = (
    list: Array<{ path?: string | string[]; field?: string; message?: string; msg?: string }> | undefined
  ) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      const path = Array.isArray(item.path) ? item.path.join(".") : item.path || item.field || "";
      const msg = item.message || item.msg || "";
      if (msg) fieldDetails.push(path ? `${path}: ${msg}` : msg);
    }
  };

  if (Array.isArray(data?.errors)) {
    appendIssueList(data.errors);
  } else if (data?.errors && typeof data.errors === "object") {
    appendFieldRecord(data.errors);
  }

  if (Array.isArray(data?.issues)) {
    appendIssueList(data.issues);
  }

  if (data?.fieldErrors) {
    appendFieldRecord(data.fieldErrors);
  }

  if (typeof data?.details === "string" && data.details.trim()) {
    fieldDetails.push(data.details.trim());
  } else if (Array.isArray(data?.details)) {
    appendIssueList(data.details);
  } else if (data?.details && typeof data.details === "object") {
    appendFieldRecord(data.details.fieldErrors);
  }

  const uniqueDetails = Array.from(new Set(fieldDetails)).filter(
    (d) => d && (!primary || !primary.includes(d))
  );

  if (primary && uniqueDetails.length > 0) {
    return `${primary} (${uniqueDetails.join("; ")})`;
  }
  if (primary) {
    return primary;
  }
  if (uniqueDetails.length > 0) {
    return uniqueDetails.join("; ");
  }

  const rawMsg = typeof e?.message === "string" ? e.message.trim() : "";
  if (rawMsg && !/^Request failed with status code \d+$/i.test(rawMsg)) {
    return rawMsg;
  }

  const status = e?.response?.status;
  if (status === 400) return "Invalid request data. Please check the highlighted fields and try again.";
  if (status === 401) return "Your session has expired. Please log in again.";
  if (status === 403) return "You do not have permission to perform this action.";
  if (status === 409) return "A record with these details already exists.";
  if (status && status >= 500) return `Server error (${status}). Please try again shortly.`;

  return fallback;
}
