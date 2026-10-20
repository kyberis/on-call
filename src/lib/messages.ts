// Maps the short codes that actions put in the redirect query string to user-facing text.
export const MESSAGES: Record<string, { kind: "error" | "notice"; text: string }> = {
  invalid: { kind: "error", text: "Check the details and try again." },
  pending: { kind: "error", text: "Your account is waiting for admin approval." },
  exists: { kind: "error", text: "An account with that email already exists." },
  no_invite: { kind: "error", text: "That email has not been added to a rotation. Ask an admin to add you first." },
  forbidden: { kind: "error", text: "You don't have permission to do that." },
  self: { kind: "error", text: "You can't do that to your own account." },
  name: { kind: "error", text: "Shift name is required." },
  invalid_email: { kind: "error", text: "One or more email addresses are not valid." },
  in_other_shift: { kind: "error", text: "A person can only be in one rotation. One of these emails is already in another shift." },
  invalid_time: { kind: "error", text: "Enter a valid start and end time." },
  past: { kind: "error", text: "Overrides must start in the future." },
  end_before_start: { kind: "error", text: "The end time must be after the start time." },
  not_member: { kind: "error", text: "Overrides must go to someone in this rotation." },
  too_short: { kind: "error", text: "New password must be at least 8 characters." },
  mismatch: { kind: "error", text: "New passwords do not match." },
  wrong_password: { kind: "error", text: "Current password is incorrect." },
  created: { kind: "notice", text: "Created." },
  approved: { kind: "notice", text: "Account approved. The person can now log in." },
  rejected: { kind: "notice", text: "Registration rejected." },
  role_changed: { kind: "notice", text: "Role updated." },
  password_reset: { kind: "notice", text: "New password generated. Copy it now, it will not be shown again." },
  deleted: { kind: "notice", text: "Deleted." },
  member_added: { kind: "notice", text: "Member added. Upcoming shifts were rebuilt." },
  member_removed: { kind: "notice", text: "Member removed. Upcoming shifts were rebuilt." },
  override_created: { kind: "notice", text: "Override created." },
  override_deleted: { kind: "notice", text: "Override cancelled." },
  changed: { kind: "notice", text: "Password changed." },
  ended: { kind: "error", text: "That override has already ended." },
  override_updated: { kind: "notice", text: "Override updated." },
  member_moved: { kind: "notice", text: "Rotation order updated. Upcoming shifts were rebuilt." },
  registered: { kind: "notice", text: "Registration received. An admin needs to approve it before you can log in." },
};

export function message(code: string | undefined) {
  return code ? MESSAGES[code] : undefined;
}
