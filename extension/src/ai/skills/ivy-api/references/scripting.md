# IvyScript types

Check the target data class or method signature before importing Java types.
`ch.ivyteam.ivy.scripting.objects` defines `List`, `Date`, `Time`, `DateTime`, `Duration`, `File`, `Record` and `Recordset`.

## IvyScript and Java

Use `as Type` for an explicit IvyScript cast, e.g. `out.orderId = signal.getSignalData() as String;` for a String payload.

Automatic conversions work in both directions:

| Java | IvyScript |
|---|---|
| `java.sql.Timestamp` | `DateTime` |
| `java.sql.Date` / `java.sql.Time` | `Date` / `Time` |
| `java.util.Date` | `DateTime`, `Date` or `Time` |
| `byte[]` | `Binary` |
| `T[]` | `List<T>` |

## Lists

Ivy's `List<E>` implements `java.util.List<E>`. Pass it directly to Java list consumers.
For the reverse direction, use the typed factory rather than a cast:

```java
var names = ch.ivyteam.ivy.scripting.objects.List.create(String.class, javaNames);
```

## Business calendar

IvyScript with an Ivy DateTime input:

```ivyscript
out.dueAt = ivy.cal.getWorkDayIn(in.receivedAt, 2);
```

Use `ivy.cal.get(calendarName)` for a named calendar. For working time rather than whole workdays use `getBusinessTimeIn(start, businessDuration)` or `getBusinessDuration(start, end)`.
In Java, pass `dueAt.toJavaDate()` to [task expiry](workflow.md).

## Dates and files

- Combine Ivy `Date` and `Time` with `new DateTime(date, time)`. Split with `getDate()` and `getTime()`.
- Ivy `Duration(long)` takes seconds. `new Duration("P2D")` represents two days. Use `dateTime.add(duration)` or `end.minus(start)` for two Ivy DateTime values.
- Ivy File: `new File(path)` is relative to the application's persistent file area; `new File(path, true)` is temporary.
- Use `read()` / `write(text)` for text, `readBinary()` / `writeBinary(binary)` for Ivy Binary and `getJavaFile()` for Java file APIs.
