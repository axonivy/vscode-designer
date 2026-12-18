---
name: ivy-api
description: 'MUST use for any question or task involving the Axon Ivy Public API, including discovering APIs and writing or reviewing API calls in Java or IvyScript. This includes IvyScript calls in script blocks, mappings and conditions in *.p.json processes.'
user-invocable: false
---

# Axon Ivy Public API

Read only the reference relevant to your task. If it covers the API you need, use it instead of inspecting JARs.

| Task | Reference |
|---|---|
| Manage tasks, expiry, case owners, documents, fields and notes | [Workflow](references/workflow.md) |
| Filter, group, count or page tasks and cases | [Workflow queries](references/workflow-query.md) |
| Query users, check session roles and assign responsibilities | [Security](references/security.md) |
| Find process starts, call subprocesses, handle errors and signals | [Process](references/process.md) |
| Convert IvyScript types and work with lists, calendars and files | [Scripting](references/scripting.md) |

If you can't find what you need in the relevant references above, follow [API discovery](references/api-discovery.md). Never guess imports or methods.

## Java vs IvyScript

In Java, import `ch.ivyteam.ivy.environment.Ivy`. In IvyScript, use the predefined `ivy` object.

| Context | Java | IvyScript |
|---|---|---|
| Current task, case | `Ivy.wfTask()`, `Ivy.wfCase()` | `ivy.task`, `ivy.case` |
| Workflow, session | `Ivy.wf()`, `Ivy.session()` | `ivy.wf`, `ivy.session` |
| Security | `Ivy.security()` | `ivy.security` |
| Variable | `Ivy.var().get(name)` | `ivy.var.get(name)` |
| Content, HTML dialog | `Ivy.cm()`, `Ivy.html()` | `ivy.cm`, `ivy.html` |
| Request, response | `Ivy.request()`, `Ivy.response()` | `ivy.request`, `ivy.response` |
| Log, calendar | `Ivy.log()`, `Ivy.cal()` | `ivy.log`, `ivy.cal` |
