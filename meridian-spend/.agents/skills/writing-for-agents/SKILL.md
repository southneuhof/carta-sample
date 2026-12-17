---
name: writing-for-agents
description: Write or edit skills, AGENTS.md, CLAUDE.md, and other instructions for agents.
---

# Writing for agents

Write each rule once, at the exact point where the agent needs it. Every instruction spends either context load (always-loaded tokens on every turn) or cognitive load (human effort to know which document exists). Protect both.

## Context pointers

A context pointer is an always-loaded line (an `AGENTS.md` rule, a skill `description`, or a link to a reference file) that names out-of-context material and states when to open it.

- Front-load the leading action or condition so the pointer triggers reliably.
- Name each genuine invocation branch once. Collapse synonyms for the same branch.
- State what the target contains and when to read it. If a required target fails to fire, sharpen the pointer wording before inlining the target.
- Cut facts the body already carries.

## Information hierarchy and co-location

Place each piece of guidance on the lowest rung that still fires reliably:

1. **In-file step**: ordered actions the agent runs on every invocation. Give each step a checkable completion condition, clear prerequisites, and required evidence.
2. **In-file reference**: definitions, rules, and constraints needed on most runs. Keep a concept beside its rules, exceptions, and prohibitions under one heading so related guidance travels together.
3. **Disclosed reference**: conditional procedures, schemas, or deep catalogs pushed into a separate file behind a context pointer. Inline what every branch needs; disclose what only some branches reach.

- Use familiar terms and positive actions. Reserve prohibitions for hard constraints.
- Split a workflow sequence only when the next step distracts from a decision that needs an independent pass.
- Prevent sprawl: keep each bullet to one clear rule. Never pack unrelated rules into dense multi-sentence paragraphs.
- Cut duplicate rules, stale references, and simple lookups the agent can read from config or directory layout. Retain unwritten constraints, reasons for trade-offs, and non-obvious failure modes.

## Skill mechanics

- Include YAML frontmatter with `name` (matching the folder) and a short, trigger-oriented `description`.
- Allow model invocation when agents or other skills must discover the skill. Set `disable-model-invocation: true` on hosts that support it, or `policy.allow_implicit_invocation: false` in `agents/openai.yaml`, when only the user should invoke the skill.
- Split a skill only when requests have distinct triggers or require separate context. Share common rules across explicit-only skills through one referenced file instead of duplicating them.
- Verify routing on representative requests after editing pointers or splitting skills.
