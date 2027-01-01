import type { Flags, Manifest } from "./plugins";

/** Administrator controls for the plugin that provides a map tool. */
export function pluginSettings(
  p: Manifest,
  flags: Flags,
  guest: boolean,
  name: (id: string) => string,
) {
  const summary = document.createElement("p");
  summary.textContent = [
    p.audience === "account"
      ? "Accounts only"
      : guest
        ? "Guests and accounts"
        : "Sign-in required",
    ...p.platforms,
    ...p.capabilities,
  ].join(" · ");
  const details = document.createElement("details");
  details.innerHTML = "<summary>Plugin settings</summary>";
  details.append(summary);
  for (const [label, values] of [
    ["Extends", p.extends.map(name)],
    ["Required plugins", p.required.map((r) => name(r.id) + " " + r.version)],
    ["Optional plugins", p.optional.map(name)],
    ["Required data", p.datasets],
    ["Optional data", p.optionalData],
    ["Permissions", p.permissions],
  ] as const) {
    const line = document.createElement("p");
    line.textContent = label + " · " + (values.join(", ") || "None");
    details.append(line);
  }
  if (!p.workspace) {
    for (const key of ["available", "guest"] as const) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked =
        key === "available" ? flags[p.id]?.available !== false : guest;
      input.disabled =
        key === "guest" && (!!p.mandatoryGuest || p.audience === "account");
      input.onchange = async () => {
        input.disabled = true;
        try {
          const response = await fetch("/api/plugins", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: p.id, [key]: input.checked }),
          });
          if (!response.ok) throw Error();
        } catch {
          input.checked = !input.checked;
          label.append(" Update failed. Try again.");
        } finally {
          input.disabled = false;
        }
      };
      label.append(
        input,
        key === "available" ? " Available globally" : " Guest default",
      );
      details.append(label);
    }
  }
  return details;
}
