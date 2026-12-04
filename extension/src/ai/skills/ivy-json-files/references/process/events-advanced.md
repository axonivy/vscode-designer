# Events: Errors, Signals and Waiting

Rules for `ErrorBoundaryEvent`, `ErrorStartEvent`, `ErrorEnd`, `SignalStartEvent`, `SignalBoundaryEvent` and `WaitEvent`. Mapping rules are in the [process guide](../process.md).

## Errors

1. Catch an error with an `ErrorBoundaryEvent` attached to the activity, or to an `EmbeddedProcess` to cover everything inside it. An `ErrorStartEvent` catches what is left unhandled in the process. An empty error code catches every error, a prefix matches longer codes, `*` is a wildcard. `Database`, `WebServiceCall`, `EMail` and `ProgramInterface` throw `ivy:error:...` codes.
2. Each process, including an embedded one, is its own error level. An error nobody catches goes to the caller. The order is: boundary on the activity, `ErrorStartEvent` in the same process, then the caller, then the project's error process.
3. Retry = a second copy of the call as a separate element with its own boundary. Never connect the boundary back to the same activity: the engine stops a repeated catch of the same error there and raises `ivy:error:loop`.
4. Error codes you define use `domain:entity:reason` (`stock:lookup:failed`). Never start one with `ivy:`.
5. End as failed → `ErrorEnd`. It throws to the caller and cannot be caught on the same process level. To pass on a caught error, rethrow it with `throws`. Other business outcomes (declined, cancelled, incomplete) → a normal `TaskEnd` named by the outcome.

## Signal

Sent from a `Script`; received by `SignalStartEvent` or `SignalBoundaryEvent`.

1. Use a signal when several or unknown processes must react to one event, sender and receiver must not depend on each other, or open tasks must be aborted when the situation changes.
2. Use a `TriggerCall` instead when the caller knows exactly one target.
3. Send with `ivy.wf.signals().send("<code>")` or `ivy.wf.signals().send(SignalCode.of("<code>"), "<string>")`.
4. Use letters and digits separated by `:` for sent codes and for the literal parts of listener patterns. Start the code with a letter and use `domain:entity:event` (`hr:employee:quit`). Append an id to address one object (`order:canceled:<orderId>`).
5. Payload: prefer an id or a string (e.g. JSON). A receiving project may not have access to the sender's data class.
6. A `SignalStartEvent` starts a new process when its pattern matches. Set `attachToBusinessCase` explicitly to choose whether the new case belongs to the sender's Business Case.
7. Attach a `SignalBoundaryEvent` to a `UserTask`. A matching signal destroys the task only while it is SUSPENDED, then the boundary path continues. To match a specific item, use a macro in the boundary pattern (`order:canceled:<%=in.orderId%>`). Both listeners match by prefix; `*` matches one segment and an empty pattern matches all signals. Use the narrowest pattern that fits.
8. Every `SignalBoundaryEvent` needs a sender. Look for it in the project. If none exists, ask the user; do not invent one.
9. Never send an aborting signal from the task it aborts. Send it from a step in a separate system task (`TaskSwitchEvent` with role SYSTEM).

## WaitEvent

1. It ends the current task and waits for an external event in a new system task. Set the Java bean and a unique event ID (include the case ID).
2. Use it only when the project already has a Java class for the need (see [interface-activities.md](interface-activities.md)).
3. If a timeout is needed, choose whether to handle an error, delete the waiting task or continue without the event.
