# Consult applicable skills when making decisions

At the start of a task and when its scope changes, identify the decisions involved, resolve applicable skills by name, read their `SKILL.md` files, and apply relevant guidance. Consult only skills that apply, so users can describe work without needing to know the skill catalog.

| Work involved | Skill to consult |
| --- | --- |
| Module boundaries, seams where behavior varies, or testing through a public interface | `codebase-design` |
| Component-level responsibility, dependency, interface, or substitutability decisions; exclude tactical fixes to individual smells | `arch-solid` |
| Choosing a pattern for a concrete problem | `design-patterns` |
| React component interfaces, explicit variants, or shared state ownership | `vercel-composition-patterns` |
| React rendering, asynchronous work, or bundle performance | `vercel-react-best-practices` |
| Defining domain terms, updating the glossary, or writing or revising ADRs | `domain-modeling` |
| Designing a new user interface or substantially reshaping an existing one | `frontend-design` |

Apply composition patterns where they solve a concrete complexity or reuse problem. Apply framework-specific guidance where it fits the application. Ground visual choices in the application's audience and purpose, and keep interfaces usable, accessible, and appropriately simple.
