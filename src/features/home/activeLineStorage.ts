const ACTIVE_LINE_STORAGE_KEY = "impulsate.activeLineId";
const ACTIVE_LINE_SERVICE_TYPE_KEY = "impulsate.activeLineServiceType";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidLineId(value: string | null | undefined): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export function readActiveLineId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.sessionStorage.getItem(ACTIVE_LINE_STORAGE_KEY);
    return isValidLineId(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function writeActiveLineId(lineaId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (isValidLineId(lineaId)) {
      window.sessionStorage.setItem(ACTIVE_LINE_STORAGE_KEY, lineaId);
    } else {
      window.sessionStorage.removeItem(ACTIVE_LINE_STORAGE_KEY);
      window.sessionStorage.removeItem(ACTIVE_LINE_SERVICE_TYPE_KEY);
    }
  } catch {
    // Ignore storage errors (private mode / disabled storage).
  }
}

export function readActiveLineServiceType(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.sessionStorage.getItem(ACTIVE_LINE_SERVICE_TYPE_KEY);
    return typeof stored === "string" && stored.trim() ? stored.trim().toUpperCase() : null;
  } catch {
    return null;
  }
}

export function readActiveLineIsTcp(): boolean {
  return readActiveLineServiceType() === "TCP";
}

export function writeActiveLineServiceType(serviceType: string | null | undefined): void {
  if (typeof window === "undefined") return;
  try {
    if (typeof serviceType === "string" && serviceType.trim()) {
      window.sessionStorage.setItem(ACTIVE_LINE_SERVICE_TYPE_KEY, serviceType.trim().toUpperCase());
    } else {
      window.sessionStorage.removeItem(ACTIVE_LINE_SERVICE_TYPE_KEY);
    }
  } catch {
    // Ignore storage errors (private mode / disabled storage).
  }
}
