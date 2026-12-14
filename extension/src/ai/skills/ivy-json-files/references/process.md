# Axon Ivy Process Guide

Do these steps for every new or edited process (`*.p.json`). Element names are the `type` values of the schema (`UserTask`, `DialogCall`, …).

## Modeling

### A. Divide the requirement into units before building

1. List every step. Mark each with: actor (human or system), whether the caller must wait for it, and whether another step or process needs the same behavior. Use separate pools when distinct participants interact, and lanes within a pool when different roles are responsible for different steps. Naming follows the **Naming conventions**.
2. Reuse first. If an existing Callable Sub Process matches a step's behavior, inputs and results, use it instead of building new steps. If the same steps repeat across branches with only different values, make one callable and pass the differences as inputs.
3. Group the remaining steps into a unit when they share one goal or output, have one entry and one exit, and mostly use the same data.
4. Keep all activities on one level at the same granularity. Do not mix a phase with a single task.
5. Keep existing steps where they are unless a rule above requires moving them.

### B. Decide where each unit belongs

For each unit from step A, decide whether it needs its own process file:

- **Keep it in the parent:** leave the steps inline if the flow stays easy to read. Hide technical steps in an `EmbeddedProcess` or prefer a BPMN Activity when its icon makes the high-level flow easier to read.
- **Create a standalone process:** use `new_axon_ivy_process` with the matching `type` for the unit.

To decide how a process is called or started, see `ElementSubProcessCall`, `ElementTriggerCall`, and `ElementSignalStartEvent` in the [process schema](../schemas/project/process.json).

### Data mapping

The table below covers the mapping conventions shared by process elements. For element-specific variables and mapping examples, see the relevant element definition in the [process schema](../schemas/project/process.json).

| Where                                                        | Variable                                                                                                           |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Standard output mapping or code                              | `in` = incoming data; `out` = outgoing data, mapped from `in` by default. Write fields as `out.<field>`.           |
| SubProcessCall, TriggerCall, UserTask, DialogCall            | Write `param.<name>`; read caller data from `in`.                                                                  |
| Start elements, input mapping                                | Read `param.<name>` (the declared input parameters); write `out.<field>`.                                          |
| Start elements, result mapping                               | Declare return names and types in `config.result.params`. In the map, write `result.<name>` and read `in.<field>`. |
| Output of SubProcessCall, UserTask, DialogCall, call mapping | Read `result.<name>` (absent if nothing is returned); write `out.<field>`.                                         |

Never use a bare field name as a mapping key: `{"damaged": "param.damaged"}` is wrong; use `{"out.damaged": "param.damaged"}`.

Use mappings for simple assignments and code for calculations or loops. The map runs before the code in the same block. When mapping process data, use only fields declared in its data class.

## Naming conventions

- Activity: verb + object, at most 30 characters (`Review request`).
- Start and End event: at most 16 characters. Start = trigger (`Start purchase`). End = business state (`Invoice paid`).
- `Alternative`: a question, at most 16 characters (`Approved?`). `Join`, `Split`, `TaskSwitchGateway`: no name.
- Connector label: at most 12 characters, one line (`Yes`, `Declined`). Label every outgoing connector of a decision gateway; label no other connector.
- Pool and lane name: one line (string, not array).
- Do not repeat the lane's role in a name (`Review request`, not `Manager reviews request`).

## Diagram layout

For new processes, flow changes, or requests to tidy a diagram, freely develop on your first attempt, MUST follow the [layout rules](layout.md). Skip layout for changes to settings, scripts, or data mappings alone.

## Colors and styles

When the user asks for colors or icons, see `VisualLayout`, `VisualColorKey`, and `VisualNodeShape` in the [process schema](../schemas/project/process.json).

## Errors and signals

Use this guidance only when the process handles errors or sends signals.

- **Errors:** See [Catching Errors](https://developer.axonivy.com/doc/14.0/en/reference/process/error-handling.html#catching-errors) for the handler order.
- **Retries:** If a call returns a retryable failure as a normal result, initialize a retry counter in the process data. Increment it before each retry and take the failure path when the limit is reached. Do not loop from an error boundary back to the same activity: a second failure can trigger `ivy:error:loop`.
- **Signals:** When sending from a `Script`, use a code that matches the intended listener's `signalCode` pattern. Prefer an ID or a string (such as JSON) for payloads sent across projects, since listeners may not have access to the sender's data class.

```java
import ch.ivyteam.ivy.process.model.value.SignalCode;

ivy.wf.signals().send("<code>");
ivy.wf.signals().send(SignalCode.of("<code>"), "<payload>");
```

## References

Only browse the links below if this guide and schema do not answer a question about an element:

- Process elements: https://developer.axonivy.com/doc/14.0/en/reference/process/process-elements/index.html
- IvyScript: https://developer.axonivy.com/doc/14.0/en/reference/process/ivyscript/index.html
- Public API documentation: https://developer.axonivy.com/public-api/14.0/index.html
