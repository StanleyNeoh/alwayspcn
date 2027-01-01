import { expect, test } from "bun:test";
import { compassBearing, turn } from "./compass";

const event = {
  type: "deviceorientation",
  alpha: 45,
  beta: 0,
  gamma: 0,
  absolute: false,
};

test("only north-referenced readings can supply facing direction, including a zero heading", () => {
  expect(compassBearing(event, 0)).toBeNull();
  expect(compassBearing({ ...event, absolute: true }, 0)).toBe(315);
  expect(
    compassBearing({ ...event, type: "deviceorientationabsolute" }, 0),
  ).toBe(315);
  expect(compassBearing({ ...event, webkitCompassHeading: 0 }, 0)).toBe(0);
  expect(
    compassBearing({ ...event, absolute: true, webkitCompassHeading: 150 }, 0),
  ).toBe(150);
  for (const value of [null, NaN, Infinity, -1, 361]) {
    expect(
      compassBearing({ ...event, alpha: value, absolute: true }, 0),
    ).toBeNull();
    expect(
      compassBearing({ ...event, webkitCompassHeading: value ?? undefined }, 0),
    ).toBeNull();
  }
  expect(
    compassBearing(
      { ...event, webkitCompassHeading: 100, webkitCompassAccuracy: -1 },
      0,
    ),
  ).toBeNull();
});

test("the heading follows the top of the displayed map across screen rotations and tilt", () => {
  for (const angle of [0, 90, 180, 270, -90]) {
    const expected = (315 + angle) % 360;
    expect(compassBearing({ ...event, absolute: true }, angle)).toBeCloseTo(
      expected,
    );
    expect(
      compassBearing({ ...event, webkitCompassHeading: 315 }, angle),
    ).toBeCloseTo(expected);
    expect(
      compassBearing(
        { ...event, absolute: true, beta: null, gamma: null },
        angle,
      ),
    ).toBeCloseTo(expected);
  }
  expect(compassBearing({ ...event, absolute: true, beta: 85 }, 0)).toBeCloseTo(
    315,
  );
  expect(
    compassBearing({ ...event, absolute: true, beta: 90, gamma: -30 }, 0),
  ).toBeCloseTo(345);
  expect(
    compassBearing({ ...event, absolute: true, alpha: 90, gamma: -85 }, 90),
  ).toBeCloseTo(0);
});

test("smooth turns across north use the short arc", () => {
  expect(turn(357, 4)).toBe(7);
  expect(turn(2, 359)).toBe(-3);
  expect(turn(90, 90)).toBe(0);
});
