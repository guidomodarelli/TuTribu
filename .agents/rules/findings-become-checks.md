---
trigger: always_on
---

# Findings Become Checks

A fix without a check fixes one occurrence: the same error comes back in the next change, and nobody notices until a person reads it again. Every finding you fix leaves a check that fails without the fix, as close as possible to running the real thing.

## Turn each finding into a check

<!-- rule id=findings-become-checks/every-finding-gets-check -->
- When you fix an error, a contradiction, or a false assumption, add in the same change a check that fails without the fix.
  - This applies to any artifact: code, configuration, documentation, a contract (an API schema, a spec, a data format), a report, data, or the instructions of an agent.
  - It applies whoever found it: you while working, a review, a test that failed, or the user.
  - The check covers the kind of error, not the single occurrence: «a figure of the report that does not match its data», not «the total of page 3».
  - Except: a finding closed without changes (an unrealistic case, a defect left out of scope, a non-blocking nit) gets no check.
  - When the project has `review-feedback-promotion.md`, it says which check fits code and where to record it.

<!-- rule id=findings-become-checks/prefer-empirical-check -->
- Choose the check by the kind of error, and among the checks that fail on it, the cheapest.
  - An error in what something produces when it runs (a wrong result, a command that fails, a figure that does not match): run it and compare with what is expected, as a regression test at the layer where the error shows or as a script that runs the artifact.
  - An error in the shape of the text (a forbidden call or pattern, a link, path, or name that must exist): a lint rule or a static script, which runs on every change without running the artifact.
  - Use a pre-push or CI script only when no test or lint rule of the project can hold the check.
  - Never check the shape of the text for an error in what it produces: a text that matches can still fail when it runs.
  - A document: run the commands it gives and check their output, and check that the paths, links, and names it cites exist.
  - A report or a figure: recompute it from its source data with a script, and compare.
  - A contract: validate real requests and responses against the schema, from both sides.
  - Two instructions that contradict each other: write the case that triggers both and run it, such as an eval, to show which one wins after the fix.
  - Configuration: load it with the tool that reads it, not only a syntax check.

<!-- rule id=findings-become-checks/prove-check-fails -->
- Prove the check fails without the fix before relying on it: run it against the version before the fix, or against a copy broken on purpose, and confirm it reports.
  - A check that passes on the broken version checks nothing: fix the check.

<!-- rule id=findings-become-checks/check-message-actionable -->
- Make the failure message of a new check say what is wrong and where (file and line, field, or step), and how to fix it.

## Ambiguities and doubts

<!-- rule id=findings-become-checks/ambiguity-becomes-written-decision -->
- When you resolve an ambiguity or a doubt by deciding between readings, write the decision where the next reader will look, never only in the conversation.
  - That place is the artifact itself, the project's `AGENTS.md`, or a rule under `.agents/rules/`.
  - When the decision can be checked, add its check as `every-finding-gets-check` asks.
  - When the decision belongs to the user (scope, product behavior, precedence between their instructions), ask them before writing it.

<!-- rule id=findings-become-checks/not-checkable-says-why -->
- When a finding cannot be checked automatically (a judgment of design, naming, or wording), write it as a rule or a note where the next reader will look, and say why no check applies.

## Report

<!-- rule id=findings-become-checks/report-names-check -->
- When reporting a fixed finding, name the check that covers it and the command that runs it, or why none applies.
  - One line is enough, for example «Verificación: `python3 scripts/check_report.py` recalcula las cifras, falla sin el fix» or «Verificación: no aplica: cambio de redacción sin comportamiento».
