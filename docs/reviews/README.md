# Reviews

| File | What it is | Who writes it |
| --- | --- | --- |
| `REVIEW-PACK-NEON-<MILESTONE>.md` | Points Gemini 4 Neon at the exact repo files to check, asks it to verify claims, gives the answer format | Agents |
| `<date>-neon-<milestone>.md` | Neon's answer, as given. Input for Kalpit to weigh, not instructions | Kalpit |
| `AUDIT-PROMPT.md`, `findings-schema.json` | Prompt and schema for the checkpoint deep audit (`scripts/audit.sh`, agy on Kalpit's Mac) | Agents |
| `<date>-audit.md`, `<date>-pr-<n>-review.md` | Deep audit and advisory PR reviews from `scripts/audit.sh` | Mac thread |

The required per-PR review is the "Claude review" check (`.github/workflows/claude-review.yml`), with a Gemini Hydrogen second opinion (`scripts/hydrogen.ts`) that Claude rules on.
