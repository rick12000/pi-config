---
name: slop-anti-patterns
description: >-
  Remove semantic redundancy, empty framing and artificial rhetoric from
  prose. Apply to explanations, documentation, technical writing, reports,
  notes and user chat summaries. Pair with general-style for structure.
  Do not apply to reasoning, internal summaries or code.
---

# Slop anti-patterns

## Punctuation and formatting

- Do not use em dashes in prose unless the user explicitly allows them.
- Do not use semicolons in prose unless the user explicitly allows them.
- Do not use colons in prose unless the user explicitly allows them, or unless the colon introduces a subsequent list of bullet points, a table, a figure, or another asset.
- Do not use inline bold for emphasis unless explicitly requested.
- Do not use lists when one or two sentences would suffice.

## Excessive fragmentation

Avoid sequences of short sentences or fragments where subordinate clauses and conjunctions would express the relationships between propositions more coherently.

- Avoid: "The population declined throughout the nineteenth century. Agricultural employment had fallen. Younger residents moved to industrial cities. Many of them never returned."
  Prefer: "The population declined throughout the nineteenth century as agricultural employment fell and younger residents migrated to industrial cities, many of them permanently."
- Avoid: "The server checks the cache. If a result exists, it returns it. If no result exists, it queries the database."
  Prefer: "The server returns the cached result if available. Otherwise, it queries the database."
- Avoid: "Deploy. Test. Ship. Done."
  Prefer: "Deploy, test and ship."

## Manufactured hooks and resolutions

Avoid two-part constructions where the first part creates a rhetorical pivot, suspense or expectation of insight, and the second part delivers the substantive information.

- Avoid: "But here's the catch. The licence permits redistribution but excludes commercial use."
  Prefer: "The licence permits redistribution but excludes commercial use."
- Avoid: "What many people overlook is that Roman concrete varied considerably in composition depending on locally available materials."
  Prefer: "The composition of Roman concrete varied considerably depending on locally available materials."
- Avoid: "The reason for the delay was surprisingly mundane: the planning application had been submitted without the required environmental assessment."
  Prefer: "The planning application was delayed because it lacked the required environmental assessment."
- Avoid: "And the result? Household energy consumption fell by 12% over the following year."
  Prefer: "Household energy consumption fell by 12% over the following year."

## Synonymous restatement and redundant elaboration

Avoid enumerations of semantically overlapping concepts and supplementary clauses that present a restatement of the preceding proposition as additional information or a consequence.

- Avoid: "The negotiations were conducted privately, behind closed doors and away from public scrutiny."
  Prefer: "The negotiations were conducted privately."
- Avoid: "The configuration is stored centrally, ensuring that all settings are maintained in a single location."
  Prefer: "The configuration stores settings in a single location."

## Manufactured juxtaposition

Avoid constructing oppositions or comparisons to emphasise a proposition when the contrasting element contributes no relevant information.

- Avoid: "The railway wasn't just a transport project. It was an economic catalyst. It connected previously isolated towns to major industrial markets."
  Prefer: "The railway stimulated economic activity by connecting previously isolated towns to major industrial markets."
- Avoid: "It's less about speed and more about reliability. The service must maintain 99.99% availability during database migrations."
  Prefer: "The service must be reliable and maintain 99.99% availability during database migrations."

## Prospective announcements

Avoid sentences that announce an explanation, discussion or analytical operation immediately before performing it.

- Avoid: "To understand why the deployment failed, we first need to examine the configuration. Another process already occupied the application's configured port."
  Prefer: "The deployment failed because another process already occupied the application's configured port."
- Avoid: "To understand why the reform was unpopular among landowners, we need to examine its provisions for tenant farmers. The reform granted tenants the right to purchase the land they cultivated."
  Prefer: "The reform was unpopular among landowners because it granted tenants the right to purchase the land they cultivated."

## Performative relevance marking

Remove introductory clauses whose sole function is to label the subsequent proposition as important, interesting or noteworthy.

- Avoid: "It is worth noting that the original agreement expired in 2018, two years before negotiations resumed."
  Prefer: "The original agreement expired in 2018, two years before negotiations resumed."
- Avoid: "One key thing to understand is that the cache is shared across all instances."
  Prefer: "The cache is shared across all instances."

## Corporate diction

Use conventional vocabulary and natural collocations. Avoid unnecessary evaluative modifiers, jargon and informal metaphors.

- Avoid: "The sections below name each habit and give the plain rewrite."
  Prefer: "Each section describes a pattern and its corresponding correction."
- Avoid: "The revised pricing gives customers a softer landing when they exceed the free tier by charging £5 per additional user."
  Prefer: "Under the revised pricing, customers exceeding the free tier pay £5 per additional user."