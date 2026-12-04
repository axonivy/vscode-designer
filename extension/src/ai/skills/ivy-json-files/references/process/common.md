# Common Process Elements

Rules for `RequestStart`, `TaskEnd`, `DialogCall`, `UserTask`, `Script` and `Alternative`. Mapping rules and naming are in the [process guide](../process.md).

## Starts

1. A `RequestStart` creates a new case and task every time it runs. It can be started by HTTP request, by a `TriggerCall`, or both. Enable only what is needed. For a start that only a `TriggerCall` uses, see [workflow-advanced.md](workflow-advanced.md).
2. Start that people open: set the permission roles explicitly and disable Anonymous unless public access is intended. Anonymous is on by default. Hiding a start from the start list does not disable its HTTP link.
3. The start link name ends with `.ivp` and is unique within the process.
4. Keep existing start signatures. Changing the name, a parameter type or the parameter order breaks every `SubProcessCall` and `TriggerCall` that references it.
5. A custom or scheduled start uses `ProgramStart` (see [interface-activities.md](interface-activities.md)).

## Human tasks

1. Use one `UserTask` when a dialog needs a new task. Use a `DialogCall` to open a dialog in the current task. To run a step as its own task without a dialog, see `TaskSwitchEvent` in [workflow-advanced.md](workflow-advanced.md).
2. The process state is stored at every task switch (`UserTask`, `TaskSwitchEvent`, `TaskSwitchGateway`). Only persistent data class fields survive; keep everything needed later in those fields.
3. To escalate a task that is not done in time, set its expiry: timeout (`2D`), responsible and priority after expiry, and optionally an error that an `ErrorStartEvent` catches. A delay hides the task until it passes; the expiry timeout starts after the delay.

## Decisions

1. Exactly one path → `Alternative`. Put the most specific conditions first; the first true condition wins. Put an unconditional `true` fallback last. Do not use a `Join` or `TaskSwitchGateway` to merge mutually exclusive branches: it waits for paths that never ran.
2. Parallel paths → see [gateways-advanced.md](gateways-advanced.md).

## Script

Use a `Script` for assignments, logging and signals. Call services with their own element, not from a `Script`.

## Ends

A failed outcome → `ErrorEnd` (see [events-advanced.md](events-advanced.md)). Other business outcomes (declined, cancelled, incomplete) → a normal `TaskEnd` named by the outcome.

## Diagram artifacts

1. A BPMN Activity (`GenericBpmnElement`, `UserBpmnElement`, `ManualBpmnElement`, `ScriptBpmnElement`, `ReceiveBpmnElement`, `RuleBpmnElement`, `SendBpmnElement`, `ServiceBpmnElement`) carries no configuration, so it executes nothing. Use it only for a step done outside the process or when the user asks for a conceptual model. Never use it for a step the process must run.
2. Use a Note for an explanation that belongs on the diagram but is not a process step.
