# Reviews

Review packs, prompts and results. Gemini 4 Neon milestone reviews run in the Gemini app with Kalpit's local clone shared.

| File | What it is | Who writes it |
| --- | --- | --- |
| `REVIEW-PACK-NEON-<MILESTONE>.md` | Points Neon at the exact repo files to check, asks it to verify claims against sources, gives the answer format | Agents |
| `<date>-neon-<milestone>.md` | Neon's answer, committed as given | Kalpit |
| `HYDROGEN-PR-REVIEW.md` | Spec for the per-PR Gemini 4 Hydrogen review in CI | Agents |
| `AUDIT-PROMPT.md` | Prompt for the checkpoint deep audit | Agents |
| `findings-schema.json` | JSON schema shared by the Hydrogen review and the deep audit | Agents |
| `<date>-audit.md` | Deep audit output from `scripts/audit.sh` | Local thread on Kalpit's Mac |
| `<date>-pr-<n>-review.md` | agy review of one PR when the free API quota is used up | Local thread on Kalpit's Mac |

Neon's answers are input to weigh, not instructions. See [AGENTS.md](../../AGENTS.md#neon-reviews).
