# Axon Ivy Process Guide

Do these steps for every new or edited process (`*.p.json`). Element names are the `type` values of the schema (`UserTask`, `DialogCall`, …).

## Modeling

### A. Divide the requirement into units before building

1. List every step. Mark each with: actor (human or system), whether the caller must wait for it, and whether another step or process needs the same behavior. Use separate pools when distinct participants interact, and lanes within a pool when different roles are responsible for different steps. Naming follows the **Naming conventions**.
2. Reuse first. If an existing Callable Sub Process matches a step's behavior, inputs and results, use it instead of building new steps. If the same steps repeat across branches with only different values, make one callable and pass the differences as inputs.
3. Group the remaining steps into a unit when they share one goal or output, have one entry and one exit, and mostly use the same data.
4. Keep all activities on one level at the same granularity. Do not mix a phase with a single task.
5. Keep existing steps where they are unless a rule above requires moving them.

### B. Choose one process kind per unit

Apply the rules in order; the first match wins. Use the `new_axon_ivy_process` tool and set its `type` for every standalone process.

1. The unit must be exposed as SOAP operations → **Web Service Process**. Define each operation with a WebserviceStart and map its inputs and outputs. Do not use HTML or User Dialogs in it; the engine will throw an exception.
2. The caller must not wait for the unit and knows exactly this one target → **Business Process** started with a TriggerCall. Declare the target's RequestStart as triggerable. Only the created task comes back, not the target's results.
3. The caller waits for the unit, and the unit is used in 2 or more places or has a clear input/result contract → **Callable Sub Process**. Invoke it with a SubProcessCall and map inputs and results explicitly.
4. The unit is a repeating or multi-step phase of this one process that reads and writes the parent's data → **Embedded Subprocess** (`EmbeddedProcess`). No parameter mapping or separate process file. Nest one inside another only when the inner one is a repeating unit of the outer phase.
5. No rule matches → leave the steps inline in the parent.

### C. Read the element guides you need

Always read [common elements](process/common.md). It covers `RequestStart`, `TaskEnd`, `DialogCall`, `UserTask`, `Script` and `Alternative`. Read the others only when the process uses one of their elements:

| Element                                                                                                     | Guide                                                      |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `SubProcessCall`, `EmbeddedProcess`, `TriggerCall`, `TaskSwitchEvent`                                       | [workflow-advanced.md](process/workflow-advanced.md)       |
| `TaskSwitchGateway`, `Split`, `Join`                                                                        | [gateways-advanced.md](process/gateways-advanced.md)       |
| `ErrorBoundaryEvent`, `ErrorStartEvent`, `ErrorEnd`, `SignalStartEvent`, `SignalBoundaryEvent`, `WaitEvent` | [events-advanced.md](process/events-advanced.md)           |
| `RestClientCall`, `Database`, `EMail`, `WebServiceCall`, `ProgramInterface`, `ProgramStart`                 | [interface-activities.md](process/interface-activities.md) |

### Data mapping

In every map, the key is the variable you assign to and the value is the expression you read. Write the key with its full path:

- RequestStart input map: `{"out.damaged": "param.damaged"}`
- Output map (Script, SubProcessCall, UserTask, …): `{"out.route": "\"Send to repair\""}`
- Call map: `{"param.address": "in.address"}`
- Start result (`config.result`): declare each return value in `params` with its name and type. The `map` assigns values; it does not declare them.
- REST request body map (`body.entity.map`): `{"param.ticket": "in.ticket"}`

Never a bare field name: `{"damaged": "param.damaged"}` is wrong. Exceptions: `out1`, `out2` (Split) and a single `out` (TaskSwitchGateway, Join) are variables, written without `out.`. Every incoming connector of a TaskSwitchGateway, TaskSwitchEvent or Join has a `var`.

| Where                                                        | Variable                                                                                                                                                                                          |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Standard output mapping or code                              | `in` = incoming data; `out` = outgoing data, mapped from `in` by default. Write fields as `out.<field>`.                                                                                          |
| SubProcessCall, TriggerCall, UserTask, DialogCall            | Write `param.<name>`; read caller data from `in`.                                                                                                                                                 |
| Start elements, input mapping                                | Read `param.<name>` (the declared input parameters); write `out.<field>`.                                                                                                                         |
| Start elements, result mapping                               | Write `result.<name>` (the declared return values); read `in.<field>`.                                                                                                                            |
| Output of SubProcessCall, UserTask, DialogCall, call mapping | Read `result.<name>` (absent if nothing is returned); write `out.<field>`.                                                                                                                        |
| RestClientCall, request body (`body.entity.map`)             | Write `param.<field>`; the field must be declared by the Entity-Type, read `in.<field>`.                                                                                                          |
| Output of RestClientCall                                     | Read `result` (the deserialized response body) in `response.entity.map`; write `out.<field>`. Code also has the JAX-RS `response`.                                                                |
| Output of WebServiceCall                                     | Read `wsResponse`; write `out.<field>`.                                                                                                                                                           |
| Output of TriggerCall                                        | Read `triggeredTask` (the created task, not the target's results).                                                                                                                                |
| Output of WaitEvent                                          | Read `result` (supplied by the event bean when it fires).                                                                                                                                         |
| Output of SignalStartEvent, SignalBoundaryEvent              | Read `signal` (the signal event, `ISignalEvent`).                                                                                                                                                 |
| Output of ErrorStartEvent                                    | Read `error` (the caught error: code, cause, call stack).                                                                                                                                         |
| Output of TaskSwitchEvent                                    | Read `in1`. Write `{"out": "in1"}`.                                                                                                                                                               |
| Output of TaskSwitchGateway, Join                            | Every incoming connector needs a `var`: `in1`, `in2`, … A fork has one incoming connector and still needs `var: "in1"` (no plain `in`). Write one `out`, using one branch as the base if it fits. |
| Output of Split                                              | Set each outgoing connector's `outVar` to `out1`, `out2`, …; write each branch's own variable: `{"out1": "in", "out2": "in"}`.                                                                    |

Use mappings for simple assignments and code for calculations or loops. The map runs before the code in the same block. When mapping process data, use only fields declared in its data class.

## Naming conventions

- Activity: verb + object, at most 30 characters (`Review request`).
- Start and End event: at most 16 characters. Start = trigger (`Start purchase`). End = business state (`Invoice paid`).
- `Alternative`: a question, at most 16 characters (`Approved?`). `Join`, `Split`, `TaskSwitchGateway`: no name.
- Connector label: at most 12 characters, one line (`Yes`, `Declined`). Label every outgoing connector of a decision gateway; label no other connector.
- Pool and lane name: one line (string, not array).
- Do not repeat the lane's role in a name (`Review request`, not `Manager reviews request`).

Only when the user asks for colors or icons, follow [Colors and Styles](process/colors-and-styles.md) — highlight outcomes, distinguish lanes, and choose icons.

## References

If this guide does not answer a question about an element, browse more at https://developer.axonivy.com/doc/14.0/en/reference/process/process-elements/index.html.
If you are uncertain about any API or class, refer to the public API documentation at https://developer.axonivy.com/public-api/14.0/index.html
