import type { Role } from "../types";

/**
 * Floating AI SupportChatWidget is strictly scoped to:
 * - Public Landing Page (`/`)
 * - Customer Portal (`/customer` and `/customer/*`, plus `/` when logged in as CUSTOMER)
 * It MUST stay completely hidden on `/dispatcher/*`, `/technician/*`, `/admin/*`,
 * and when logged in as DISPATCHER, TECHNICIAN, or ADMIN (even at `/`).
 */
export function shouldShowSupportChatWidget(
  pathname: string,
  userRole?: Role | string | null,
  isAuthLoading: boolean = false
): boolean {
  const cleanPath = (pathname || "/").split("?")[0] || "/";
  const normalizedRole = userRole ? String(userRole).toUpperCase() : null;

  if (
    cleanPath.startsWith("/dispatcher") ||
    cleanPath.startsWith("/technician") ||
    cleanPath.startsWith("/admin")
  ) {
    return false;
  }

  if (normalizedRole && normalizedRole !== "CUSTOMER") {
    return false;
  }

  if (isAuthLoading && cleanPath === "/") {
    return false;
  }

  if (cleanPath === "/") {
    return true;
  }

  return cleanPath === "/customer" || cleanPath.startsWith("/customer/");
}
