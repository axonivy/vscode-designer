# Parallel Gateways

Rules for `TaskSwitchGateway`, `Split` and `Join`. Use `Alternative` for exactly one path (see [common.md](common.md)). Variable rules (`in1`, `out1`, …) are in the [process guide](../process.md).

1. Parallel human tasks, count known at design time → a `TaskSwitchGateway` to fork and another to rejoin. The fork creates one task per outgoing connector; the rejoin waits for all of them. Match each outgoing connector to its task with `condition` set to `ivp=="<task id>.ivp"`, using `config.tasks[].id`. Each branch calls its dialog with a `DialogCall`, not a `UserTask`, because the gateway has already created the task. Assign the continuation to SYSTEM if it needs no user action. Never a `Split`.
2. Parallel automatic work (for example several REST calls at once) → `Split` and `Join`, always as a pair. The `Split` copies the data to every path; the `Join` waits for all paths. Never use them for human tasks.
3. Do not use a `Join` or `TaskSwitchGateway` to merge mutually exclusive branches: it waits for paths that never ran. Use an `Alternative`.
4. To start independent work in response to a signal, use a `SignalStartEvent` (see [events-advanced.md](events-advanced.md)). A single signal can match several starts.
