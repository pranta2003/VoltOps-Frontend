import type { Role } from "../types";

export const ALLOWED_MESSAGE_RECIPIENT_ROLES: Record<Role, readonly Role[]> = {
  CUSTOMER: ["DISPATCHER", "ADMIN"],
  TECHNICIAN: ["DISPATCHER", "ADMIN"],
  DISPATCHER: ["CUSTOMER", "TECHNICIAN", "ADMIN", "DISPATCHER"],
  ADMIN: ["DISPATCHER", "TECHNICIAN", "CUSTOMER", "ADMIN"],
};

export function isRoleAllowedToMessage(senderRole?: Role | null, targetRole?: Role | null): boolean {
  if (!senderRole || !targetRole) return false;
  return ALLOWED_MESSAGE_RECIPIENT_ROLES[senderRole]?.includes(targetRole) ?? false;
}

export function filterAllowedMessageContacts<T extends { role: Role; id?: string }>(
  senderRole: Role | undefined | null,
  contacts: T[],
  currentUserId?: string | null
): T[] {
  return contacts.filter((c) => {
    if (currentUserId && c.id === currentUserId) return false;
    return isRoleAllowedToMessage(senderRole, c.role);
  });
}

export function formatMessageRoleLabel(role: Role | string): string {
  switch (String(role).toUpperCase()) {
    case "DISPATCHER":
      return "Dispatcher";
    case "ADMIN":
      return "Admin";
    case "TECHNICIAN":
      return "Technician";
    case "CUSTOMER":
    default:
      return "Customer";
  }
}

export function getMessagesRouteForRole(
  role?: Role | string | null,
  withUserId?: string | null,
  refCode?: string | null
): string {
  const normalized = String(role || "CUSTOMER").toUpperCase();
  let base = "/customer/messages";
  if (normalized === "DISPATCHER") base = "/dispatcher/messages";
  else if (normalized === "TECHNICIAN") base = "/technician/messages";
  else if (normalized === "ADMIN") base = "/admin/messages";

  const params = new URLSearchParams();
  if (withUserId && withUserId.trim()) params.set("with", withUserId.trim());
  if (refCode && refCode.trim()) params.set("ref", refCode.trim());
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}
