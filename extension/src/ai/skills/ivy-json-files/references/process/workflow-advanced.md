# Workflow Elements: Calls, Nesting and Task Switch

Rules for `SubProcessCall`, `EmbeddedProcess`, `TriggerCall` and `TaskSwitchEvent`. Mapping rules and process kinds are in the [process guide](../process.md).

## SubProcessCall

Map inputs to the called start's declared parameters (`CallSubStart`). Read what it returns from `result` and map it back to data explicitly. The caller waits for the called process.

## EmbeddedProcess

1. Use it for a repeating or multi-step phase of this one process (process guide, rule B4). It reads and writes the parent's data; there is no parameter mapping and no separate process file.
2. Nest one inside another only when the inner one is a repeating unit of the outer phase.
3. Attach an `ErrorBoundaryEvent` to it to cover everything inside (see [events-advanced.md](events-advanced.md)).

## TriggerCall

1. Use it when the caller must not wait and knows exactly one target (process guide, rule B2). Map inputs the same way as for a `SubProcessCall`.
2. The target's task runs later, by a user or by the system. Pass everything the target needs as inputs; only the created task comes back (`triggeredTask`).
3. Target `RequestStart`: enable the trigger, disable the HTTP request, set the trigger's responsible role (SYSTEM for automatic work), and say whether the case attaches to the caller's Business Case.
4. To notify several or unknown processes, use a signal instead (see [events-advanced.md](events-advanced.md)).

## TaskSwitchEvent

1. It ends the current task and continues in a new one. Use it when a step must run as its own task without opening a dialog. A `UserTask` already replaces a `TaskSwitchEvent` + `DialogCall`.
2. Read the incoming data from `in1` and write `{"out": "in1"}` (see the mapping table in the process guide).
3. To abort a task by signal, send the signal from a step after a `TaskSwitchEvent` with role SYSTEM (see [events-advanced.md](events-advanced.md)).
