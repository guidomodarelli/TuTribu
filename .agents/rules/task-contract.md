---
trigger: always_on
---

# Task Contract

Agree on what done means before starting, and judge the result against it with evidence. Otherwise a task drifts, a result is accepted because it looks fine, and the next session has to rebuild what this one knew.

## Before starting

<!-- rule id=task-contract/state-contract-before-work -->
- Before a task that spans several files, steps, or sessions, state a short contract in your first message or plan.
  - Scope: what will change.
  - Verification: the concrete checks that will prove it done, such as a command and its expected result, a flow and what the user sees, or a file and what it must contain.
  - Exclusions: what stays out, even if related.
  - Do not wait for approval unless the user asked to review the plan or a decision in it is theirs.
  - A task of one small change needs no contract.

<!-- rule id=task-contract/announce-scope-change -->
- When the scope has to change during the work, say so and update the contract instead of drifting from it in silence.

## Judge the result

<!-- rule id=task-contract/grade-each-verification -->
- Before finishing, grade each verification of the contract as met, not met, or not verified, with its evidence: the command and its output, the screenshot, or the file and line.
  - A verification not met means the task is not done: fix it and grade again.
  - Report what is not verified as `verify-changes.md` asks.

<!-- rule id=task-contract/evaluate-by-dimensions -->
- When you evaluate work (your own result, a subagent's, or a change the user asks you to review), grade each dimension with its evidence.
  - Correctness: what was run and what it showed.
  - Scope: what the contract asked for, and nothing it excluded.
  - Project rules: the rules under `.agents/rules/` and the `AGENTS.md` that the work touches.
  - Verification coverage: each level the change needed was run.
  - When the project's `AGENTS.md` defines its own rubric, use that one instead.

<!-- rule id=task-contract/concrete-rejection -->
- A rejection or a request for changes names the defect, where it is (file and line, step, or screen), and the evidence that shows it.
  - Never reject with a vague judgment such as «it does not feel right».

## Hand off

<!-- rule id=task-contract/hand-off-state -->
- When a task will continue in another session or with another agent, leave its contract and its state where the next one will read it.
  - The state is what is done and verified, what is pending, the next step, and how to resume it (the command or the branch).
  - Leave it in the issue or pull request of the task, or in the file the project's `AGENTS.md` names for it; never only in the conversation.
