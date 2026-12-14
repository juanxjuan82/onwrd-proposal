export function googleDocFailureMessage(
  status: number | undefined,
  fallback?: string,
): string {
  if (status === 401) {
    return "Google is not connected. Connect your account in Settings → Google Docs, then try again.";
  }
  if (status === 400) {
    return "No Google Drive destination folder is configured. Choose one in Settings → Google Docs, then try again.";
  }
  return fallback || "Could not create Google Doc. Try again.";
}
