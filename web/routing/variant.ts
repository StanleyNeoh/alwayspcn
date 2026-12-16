// Bun only inlines explicitly configured public environment variables.
export function connectedVersion(): string | undefined {
  try {
    return process.env.ALWAYSPCN_PUBLIC_GRAPH || undefined;
  } catch {
    return undefined;
  }
}

export function singaporePlanner() {
  try {
    return process.env.ALWAYSPCN_PUBLIC_AREA === "singapore";
  } catch {
    return false;
  }
}
