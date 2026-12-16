import { stopName } from "./stops";

export function legMessage(last: number, leg: number, message: string) {
  return last > 1
    ? `Leg ${leg} (points ${leg} to ${leg + 1}). ${message}`
    : message;
}

export class UnreachablePin extends Error {
  constructor(
    readonly index: number,
    last: number,
  ) {
    super(
      legMessage(
        last,
        Math.max(index, 1),
        `Move ${stopName(index, last)} within 250 m of an eligible path.`,
      ),
    );
  }
}

export async function routeRejection(response: Response, last: number) {
  const body = (await response.json().catch(() => null)) as {
    unreachablePin?: unknown;
  } | null;
  const index = body?.unreachablePin;
  if (
    typeof index === "number" &&
    Number.isInteger(index) &&
    index >= 0 &&
    index <= last
  )
    return new UnreachablePin(index, last);
  return Error("No eligible route. Check your stops and travel mode.");
}
