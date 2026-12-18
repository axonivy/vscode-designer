# Workflow

`ch.ivyteam.ivy.workflow`: `ITask`, `ICase`, `IWorkflowContext`, `IWorkflowSession`.

| Operation                             | Java                                                                  |
| ------------------------------------- | --------------------------------------------------------------------- |
| Current task / technical case         | `Ivy.wfTask()` / `Ivy.wfCase()`                                       |
| Find by ID                            | `Ivy.wf().findTask(id)` / `Ivy.wf().findCase(id)`                     |
| Task's case / enclosing business case | `task.getCase()` / `task.getCase().getBusinessCase()`                 |
| Technical / business state            | `task.getState()` / `task.getBusinessState()`                         |
| Assigned members / actual worker      | `task.responsibles().all()` / `task.getWorkerUser()`                  |
| Add a responsible / replace all       | `task.responsibles().add(member)` / `task.responsibles().set(member)` |
| Add a case note                       | `wfCase.createNote(Ivy.session(), text)`                              |

## Custom fields

Use the configured type and scope. Task and case fields are separate.

IvyScript in a Script activity:

```ivyscript
ivy.case.customFields().stringField("customerId").set(in.customerId);
out.taskId = ivy.task.getId();
```

Java:

```java
var field = Ivy.wfCase().customFields().stringField("customerId");
var previous = field.get(); // Optional<String>
field.set(customerId);
```

Other accessors: `textField`, `numberField`, `timestampField`. For filtering use [workflow queries](workflow-query.md).

## Case owners and documents

Case ownership is descriptive; it does not assign tasks.
Use `wfCase.owners().add(member)`, `remove(member)` or `all()`.

```java
var docs = Ivy.wfCase().documents();
var doc = docs.add("orders/summary.txt").write().withContentFrom(summary);
var text = doc.read().asString();
```

`docs.get(String)` takes a UUID, not a path. For a path use `docs.get(ch.ivyteam.ivy.workflow.document.Path.of(path))`.
Read binary content with `doc.read().asBinary()`; attach it to [mail](connectivity.md) directly as an `IDocument`.

## Expiry and escalation

To change a task at runtime, use `ch.ivyteam.ivy.workflow.WorkflowPriority` and a `java.util.Date` deadline:

```java
task.expiry().responsibles().set(supervisor);
task.setExpiryPriority(WorkflowPriority.HIGH);
task.setExpiryTimestamp(deadline);
```

`setExpiryTimestamp`: null disables expiry, a past deadline expires immediately, and an already expired task is unaffected. Without an expiry responsible the task is destroyed on expiry.

## Park and resume

- `Ivy.session().parkTask(task)` reserves a `CREATED`, `RESUMED` or `SUSPENDED` task for a known session user.
- `Ivy.session().resumeTask(taskId)` resumes a suspended task for a responsible user or a parked task for its worker. It returns null for a missing task, wrong state or insufficient access.
