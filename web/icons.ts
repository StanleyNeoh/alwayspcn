import { createElement, type IconNode } from "lucide";

export function icon(node: IconNode, size = 20) {
  return createElement(node, {
    "aria-hidden": "true",
    width: size,
    height: size,
    "stroke-width": 1.9,
  });
}
