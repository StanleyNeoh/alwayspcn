import { UnreachablePin } from "./unreachable";
import type { Graph } from "./graph";
import type { Request, Edge, project } from "./solve";
type Point = Request["origin"];

export function compactNetwork(
  { xy, links, pathTypes, names }: Graph["compact"],
  mode: Request["mode"],
  inputs: Point[],
  nodes: Record<string, Point>,
  projectPoint: typeof project,
  failed: (leg: number, message: string) => Error,
) {
  const point = (i: number): Point => [xy[i * 2], xy[i * 2 + 1]];
  // Bits 0/1 are walking forward/reverse, 2/3 cycling, 4 marked PCN, 5 dismount.
  const shift = mode === "walking" ? 0 : 2;
  const cuts = new Map<number, { t: number; id: number }[]>();
  let count = xy.length / 2;
  const stops = inputs.map((input, index) => {
    const [lng, lat] = input;
    let best = Infinity,
      record = -1,
      fraction = 0;
    for (let i = 0; i < links.length; i += 5) {
      if (!((links[i + 3] >> shift) & 3)) continue;
      // 0.003 degrees exceeds the snap radius on both axes across Singapore.
      const a = links[i] * 2,
        b = links[i + 1] * 2;
      if (
        lng < Math.min(xy[a], xy[b]) - 0.003 ||
        lng > Math.max(xy[a], xy[b]) + 0.003 ||
        lat < Math.min(xy[a + 1], xy[b + 1]) - 0.003 ||
        lat > Math.max(xy[a + 1], xy[b + 1]) + 0.003
      )
        continue;
      const { distance, t } = projectPoint(
        input,
        point(links[i]),
        point(links[i + 1]),
      );
      if (distance < best) {
        best = distance;
        record = i;
        fraction = t;
      }
    }
    if (best > 250) throw new UnreachablePin(index, inputs.length - 1);
    if (fraction === 0 || fraction === 1) return links[record + fraction];
    const split = cuts.get(record) ?? [];
    const same = split.find((c) => c.t === fraction);
    if (same) return same.id;
    const id = count++;
    nodes[id] = projectPoint(
      input,
      point(links[record]),
      point(links[record + 1]),
    ).point;
    split.push({ t: fraction, id });
    cuts.set(record, split);
    return id;
  });
  const remember = (id: number) => {
    nodes[id] ??= point(id);
    return String(id);
  };
  // Reserve two consecutive arcs per piece, even on a one-way link.
  // Flipping bit zero retrieves the tail without a second endpoint array.
  const capacity = links.length / 5 + inputs.length;
  const classCount = pathTypes.length;
  const head = new Int32Array(count).fill(-1);
  const next = new Int32Array(capacity * 2);
  const to = new Int32Array(capacity * 2);
  const record = new Int32Array(capacity);
  const length = new Float64Array(capacity);
  let pieces = 0;
  function add(i: number, a: number, b: number, fraction: number) {
    const direction = links[i + 3] >> shift;
    const arc = pieces * 2;
    to[arc] = b;
    to[arc + 1] = a;
    if (direction & 1) {
      next[arc] = head[a];
      head[a] = arc;
    }
    if (direction & 2) {
      next[arc + 1] = head[b];
      head[b] = arc + 1;
    }
    record[pieces] = i;
    length[pieces++] = links[i + 2] * fraction;
  }
  for (let i = 0; i < links.length; i += 5) {
    if (links[i + 3] >>> 6 >= classCount)
      throw Error("Missing path type. Refresh the network.");
    let a = links[i],
      t = 0;
    const splits = cuts.get(i);
    if (splits)
      for (const cut of splits.sort((a, b) => a.t - b.t)) {
        add(i, a, cut.id, cut.t - t);
        a = cut.id;
        t = cut.t;
      }
    add(i, a, links[i + 1], 1 - t);
  }

  function describe(arc: number, index: number, path: number[]): Edge {
    const piece = arc >> 1,
      i = record[piece],
      reverse = arc & 1;
    // A bend in a single path is different from a choice at a junction.
    // The adjacency list already respects access and one-way restrictions.
    const from = to[arc ^ 1];
    const previousNode = index ? to[path[index - 1] ^ 1] : -1;
    let junction = false;
    for (let exit = head[from]; exit !== -1; exit = next[exit]) {
      if (to[exit] !== previousNode && to[exit] !== to[arc]) {
        junction = true;
        break;
      }
    }
    const name = names?.[links[i + 4]];
    return {
      from: remember(from),
      to: remember(to[arc]),
      name: typeof name === "string" ? name : undefined,
      junction,
      original: [String(links[i + reverse]), String(links[i + 1 - reverse])],
      metres: length[piece],
      dismount: mode === "cycling" && !!(links[i + 3] & 32),
      pcn: !!(links[i + 3] & 16),
    };
  }
  // An indexed binary heap keeps at most one frontier entry per node.
  const heap = new Int32Array(count + 1);
  const position = new Int32Array(count);
  const distance = new Float64Array(count);
  const previous = new Int32Array(count);
  const used = new Uint8Array(capacity);
  function put(slot: number, node: number) {
    position[node] = slot;
    heap[slot] = node;
  }
  function leg(index: number, factor: number, rates: number[]) {
    const start = stops[index - 1],
      end = stops[index];
    distance.fill(Infinity);
    position.fill(0);
    distance[start] = 0;
    let size = 1;
    put(1, start);
    while (size) {
      const node = heap[1];
      if (node === end) {
        const path: number[] = [];
        for (let v = end; v !== start; v = to[previous[v] ^ 1])
          path.push(previous[v]);
        return path.reverse();
      }
      const last = heap[size--];
      let slot = 1;
      while (slot * 2 <= size) {
        let child = slot * 2;
        if (child < size && distance[heap[child + 1]] < distance[heap[child]])
          child++;
        if (distance[last] <= distance[heap[child]]) break;
        put(slot, heap[child]);
        slot = child;
      }
      if (size) put(slot, last);
      for (let arc = head[node]; arc !== -1; arc = next[arc]) {
        const v = to[arc],
          piece = arc >> 1;
        const rate = rates[links[record[piece] + 3] >>> 4];
        const cost =
          distance[node] + length[piece] * rate * (used[piece] ? factor : 1);
        if (cost >= distance[v]) continue;
        previous[v] = arc;
        distance[v] = cost;
        let pos = position[v] || ++size;
        while (pos > 1 && distance[heap[pos >> 1]] > cost) {
          put(pos, heap[pos >> 1]);
          pos >>= 1;
        }
        put(pos, v);
      }
    }
    throw failed(index, "No connected path for this travel mode.");
  }
  function candidates(rates: number[], compare: boolean) {
    // Only discovery uses the penalty. Rank by the unmodified preference cost.
    const result = [];
    // First look for a close alternative within the planner's 20% window.
    // A large initial penalty can skip useful routes with a shared approach.
    for (const factor of compare ? [1, 1.2, 1.5, 2] : [1]) {
      const arcs: number[] = [];
      for (let index = 1; index < stops.length; index++) {
        for (const arc of leg(index, factor, rates)) arcs.push(arc);
      }
      const path = arcs.map(describe);
      let cost = 0;
      for (const arc of arcs) {
        const piece = arc >> 1;
        used[piece] = 1;
        cost += length[piece] * rates[links[record[piece] + 3] >>> 4];
      }
      result.push({ path, cost });
    }
    return result.sort((a, b) => a.cost - b.cost);
  }
  return { stops: stops.map(remember), candidates };
}
