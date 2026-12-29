// Bun only inlines explicitly configured public environment variables.
export function connectedVersion(): string | undefined {
  try {
    return process.env.ALWAYSPCN_PUBLIC_GRAPH || undefined;
  } catch {
    return undefined;
  }
}

export { nationalMap as singaporePlanner } from "../public-map";
