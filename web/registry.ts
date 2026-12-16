import { library, type Manifest, type Flags, type Resource } from "./plugins";
export type Change = {
  actor: string;
  id: string;
  guest?: boolean;
  available?: boolean;
};
export function registry(
  plugins: Manifest[],
  resources: Resource[],
  flags: Flags,
  audit: (event: Change) => Promise<void>,
) {
  async function serve(
    signedIn: boolean,
    id: string,
    dataset: string | undefined,
    get: () => Promise<Response>,
  ) {
    const catalog = library(plugins, resources, flags, signedIn);
    const item = plugins.find((p) => p.id === id);
    try {
      catalog.enable(id, []);
      if (
        dataset !== undefined &&
        (!catalog.data(dataset) ||
          !item ||
          ![...item.datasets, ...item.optionalData].includes(dataset))
      )
        throw Error();
    } catch {
      return new Response(null, { status: 403 });
    }
    const result = await get();
    result.headers.set("Cache-Control", "private, no-store");
    return result;
  }
  async function change(actor: string, input: unknown) {
    const bad = () => new Response(null, { status: 400 });
    if (!input || typeof input !== "object") return bad();
    const { id, guest, available } = input as Change;
    const item = plugins.find((p) => p.id === id);
    if (!item || item.workspace) return bad();
    let patch: Flags[string];
    if (
      typeof guest === "boolean" &&
      available === undefined &&
      !item.mandatoryGuest &&
      item.audience === "everyone"
    )
      patch = { guest };
    else if (typeof available === "boolean" && guest === undefined)
      patch = { available };
    else return bad();
    if (patch.guest !== undefined) {
      // Suspension is temporary. Guest defaults must still work when it ends.
      const defaults: Flags = Object.fromEntries(
        plugins.map((p) => [p.id, { guest: flags[p.id]?.guest }]),
      );
      defaults[id] = patch;
      const access = library(plugins, resources, defaults, false);
      try {
        for (const p of plugins)
          if (p.mandatoryGuest || (p.id === id && patch.guest))
            access.enable(p.id, []);
      } catch {
        return bad();
      }
    }
    await audit({ actor, id, ...patch });
    flags[id] = { ...flags[id], ...patch };
    return Response.json(flags);
  }
  return { serve, change, flags };
}
