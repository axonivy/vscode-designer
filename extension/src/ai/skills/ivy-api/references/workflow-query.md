# Workflow queries

Import `TaskQuery` and `CaseQuery` from `ch.ivyteam.ivy.workflow.query`.
Choose the scope before filtering: `TaskQuery.create()`, `CaseQuery.create()`, `CaseQuery.businessCases()` or `CaseQuery.subCases()`.

## Current user's worklist

```java
var tasks = TaskQuery.create()
    .where().currentUserCanWorkOn()
    .orderBy().taskId().descending()
    .executor().results(0, 25);
```

| Intent | Filter after `where()` |
|---|---|
| Can work now | `currentUserCanWorkOn()` |
| Worked previously | `currentUserHasWorkedOn()` |
| User or their roles involved | `currentUserOrHisRolesAreInvolved()` |
| Tasks of one technical case | `caseId().isEqual(caseId)` |
| Tasks across a business case | `businessCaseId().isEqual(businessCaseId)` |

Do not substitute involvement for permission to work on a task.

Use `executor().count()` for totals, `executor().results(offset, size)` for a page.
For aggregate projections use `executor().recordset()` rather than task or case objects.

## Combine filters

```java
var matches = TaskQuery.create().where().currentUserCanWorkOn()
    .and().customField().stringField("customerId").isEqual(customerId)
    .executor().results(0, 25);
```

Use `customField()` on the query for the field's owner. To filter tasks by case fields, pass a `CaseQuery` to `TaskQuery.create().where().cases(caseQuery)`.

## Group and aggregate

```java
var counts = TaskQuery.create().aggregate().countRows()
    .groupBy().state().executor().recordset();
```

Read projected rows as a [Recordset](persistence.md), not as `ITask` instances.
