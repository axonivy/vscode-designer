# Process starts, calls and events

## Request starts

Use `Ivy.session().getStartables()` for the current user's web starts.
`Ivy.session().findStartable(id)` returns an `Optional<IWebStartable>`. Use `getLink()` on the startable for navigation.
The startable ID is `{appName}/{processModelName}/{processName}/{startSignature}.ivp`.

In process tests, use the injected `ch.ivyteam.ivy.bpm.engine.client.BpmClient` with the deployed request path:

```java
var execution = bpmClient.start().process("MyProcess/start1.ivp")
    .withParam("customerId", customerId).execute();
var activeTasks = execution.workflow().activeTasks();
```

## Callable subprocess

Use `ch.ivyteam.ivy.process.call.SubProcessCall` for a callable subprocess. Read the target's path, start signature and parameter names first.

```java
var result = SubProcessCall.withPath(processPath)
    .withStartSignature(startSignature)
    .withParam("customerId", customerId)
    .call();
var approved = result.get("approved", Boolean.class);
```

Use `withStartName(name)` to select by name or `withStartSignature(signature)` to select by name and exact parameter types.

## BPM error

Use `ch.ivyteam.ivy.bpm.error.BpmError` with the error code expected by the process error handler.

IvyScript: `BpmError.create("order:invalid").throwError();`

Java, with a technical cause and a named attribute:

```java
throw BpmError.create("order:invalid")
    .withCause(cause).withAttribute("orderId", orderId).build();
```

In an error handler's output, read `error.getErrorCode()`, `error.getTechnicalCause()` or `error.getAttribute("orderId")`.

## Signals

IvyScript in a Script activity:

```ivyscript
ivy.wf.signals().create().data(in.orderId).send("order:shipped");
```

Without payload: `ivy.wf.signals().create().send("order:shipped");`
To persist the current task as in the deprecated payload overload, insert `.makeCurrentTaskPersistent()` before `.send(...)`.
In the listener's output, read `signal.getSignalCode()` and `signal.getSignalData()` (Object).
