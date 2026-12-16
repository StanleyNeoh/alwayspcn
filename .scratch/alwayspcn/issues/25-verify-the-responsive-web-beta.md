# 25: Verify the responsive web beta

Triage: ready-for-agent
Status: resolved
Type: verification
Blocked by: 07, 09, 13, 16, 17, 18, 19

[Parent spec](../spec.md) · Stories 1, 5, 8, 28, 32, 39, 42 · [Delivery plan](../map.md)

## What to build

Demonstrate the beta path from source refresh through an attributed map to a customized trip and recovery.

## Acceptance criteria

- [x] Run guest planning on desktop and mobile layouts with keyboard, touch, reduced motion, denied location and interrupted loading.
- [x] Simulate upstream and Airflow outages. Check consent, attribution, privacy, API authorization and measured budgets from research.
- [x] Record reproducible results, owner feedback, remaining risks and a go or no-go recommendation. Revisit ADR 0003 before retaining real user data.

## Comments

## Answer

Local trial passes with a no-go for public beta and retained user data. See docs/research/web-beta.md for 40 measured trips, browser and publication recovery checks, owner feedback and outstanding risks. Fixed panel occlusion and preference slider overflow.
