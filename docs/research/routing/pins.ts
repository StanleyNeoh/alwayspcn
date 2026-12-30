import { UnreachablePin } from "../../../web/routing/unreachable";
import { decodeGraph } from "../../../web/routing/graph";
import { defaultPenalties } from "../../../web/routing/penalties";
import { solve, type Request } from "../../../web/routing/solve";

const g = await decodeGraph(await Bun.file(Bun.argv[2]).text());

const places: Record<string, Request["origin"]> = {
  jurong: [103.7422, 1.333],
  bay: [103.8545, 1.2834],
  punggol: [103.902, 1.405],
  woodlands: [103.786, 1.436],
  changi: [103.988, 1.356],
  bedok: [103.93, 1.324],
  sentosa: [103.819, 1.254],
  tampines: [103.945, 1.353],
  west: [103.8725446, 1.40049],
  waterway: [103.8959371, 1.4099895],
  tuas: [103.635, 1.329],
  orchard: [103.832, 1.304],
  bukit: [103.76, 1.378],
  bugis: [103.855, 1.3],
  kallang: [103.872, 1.311],
};
const { xy, links } = g.compact;
console.log(g.version, xy.length / 2, links.length / 5);
for (let mask of [3, 12, 16]) {
  let m = 0,
    n = 0;
  for (let i = 0; i < links.length; i += 5)
    if (links[i + 3] & mask) {
      m += links[i + 2];
      n++;
    }
  console.log(mask, (m / 1000).toFixed(3), n);
}
console.log(
  "from to mode default_m dismount_m footpath_5x_m dismount_m pcn_1x_m",
);
for (const mode of ["walking", "cycling"] as const) {
  for (const [a, b] of [
    ["jurong", "bay"],
    ["punggol", "woodlands"],
    ["bedok", "changi"],
    ["tampines", "sentosa"],
    ["west", "waterway"],
    ["tuas", "orchard"],
    ["bukit", "bugis"],
    ["kallang", "bay"],
  ]) {
    const req = {
      origin: places[a],
      destination: places[b],
      mode,
      penalties: defaultPenalties,
    };
    try {
      const r = solve(g, req);
      const push = (route: typeof r) =>
        Math.round(
          route.segments.reduce(
            (a, s) => a + (s.attributes.dismount ? s.metres : 0),
            0,
          ),
        );
      const preferred =
        mode === "cycling"
          ? solve(g, {
              ...req,
              penalties: { ...defaultPenalties, footpath: 5 },
            })
          : r;
      const pcn = solve(g, {
        ...req,
        penalties: { ...defaultPenalties, pcn: 1 },
      });
      console.log(
        a,
        b,
        mode,
        Math.round(r.metres),
        push(r),
        Math.round(preferred.metres),
        push(preferred),
        Math.round(pcn.metres),
      );
    } catch (e) {
      if (!(e instanceof UnreachablePin)) throw e;
      console.log(a, b, mode, String(e));
    }
  }
}
