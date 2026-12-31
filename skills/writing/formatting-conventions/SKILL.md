---
name: formatting-conventions
description: >-
  Apply formatting conventions for titles, bullet points, equations and
  asset references in prose. Use in all prose writing and final output
  writing skills, alongside the slop-anti-patterns skill. Do not apply
  to reasoning, internal summaries or code.
---

# Formatting conventions

## Titles

Title-case every title, including document titles, section titles,
subsection titles and anything that conceptually resembles a title.
Capitalize major words. Lowercase articles, coordinating conjunctions
and short prepositions, unless the word is the first or last word of
the title.

Example:

```markdown
Avoid: formatting conventions for technical writing
Prefer: Formatting Conventions for Technical Writing
```

## Bullet points

Capitalize the first word after the bullet marker and end every bullet
with a period.

Example:

```markdown
Avoid: - run the tests before committing
Prefer: - Run the tests before committing.
```

## Equations

Introduce every display equation, meaning any equation placed on its
own line, with a sentence that ends in a colon. The first line after
the equation must start with a capitalized letter.

Example:

```markdown
The residual sum of squares is defined as:

$$\mathrm{RSS} = \sum_{i=1}^{n} (y_i - \hat{y}_i)^2$$

Where $y_i$ is the observed value and $\hat{y}_i$ is the predicted
value for the i-th observation.
```

## Asset references

When prose discusses a table, equation, image or any other asset that
pertains to the overall discussion, reference the asset explicitly and
end the referencing sentence with a colon that introduces it.

Example:

```markdown
The table below compares the two rendering modes:

| Mode | Latency | Cost |
|---|---|---|
| Fast | 120 ms | Low |
| Accurate | 850 ms | High |
```