# 41 · Make choosing arbitrary points the primary planner workflow

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 38

[Spec](../spec.md) · [Gate](../../../docs/research/gate.md#arbitrary-singapore-trips--16-december-2026)

## Acceptance criteria

- [x] Offer map start and destination, search directions, editing, clear snap feedback and travel modes on web and native. Remove example controls from the Singapore planner. Keep navigation off and credit the source.

## Comments

Owner requested choosing arbitrary points across Singapore. Test at the existing public interfaces. These parallel slices share the graph contract and must pass integrated checks before closure.

## Answer

Both clients offer map selection and search Directions. The Singapore planner omits presets and navigation. Proxy checks passed at three viewport sizes. Physical verification remains under 26. See [evaluation and limits](../../../docs/research/singapore.md).
