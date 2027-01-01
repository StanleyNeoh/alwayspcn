import type { Key } from "./contract";

/** Several sources can draw the same kind of path. Keep every source name
 * under the stroke a map reader actually sees. */
export function legendEntries(enabled: Key[]) {
  const entries = new Map<
    string,
    { color: string; dashed: boolean; labels: string[] }
  >();
  for (const { color, dashed = false, label, zoomIn } of enabled) {
    if (zoomIn) continue;
    const style = color + (dashed ? "-dashed" : "");
    const entry = entries.get(style);
    if (entry) entry.labels.push(label);
    else entries.set(style, { color, dashed, labels: [label] });
  }
  return [...entries.values()];
}
