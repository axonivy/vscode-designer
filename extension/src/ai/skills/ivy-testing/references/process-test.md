# Process Tests

Annotate the class with `@IvyProcessTest` and inject `BpmClient` as a test method parameter.
Inject `AppFixture` to temporarily change application variables or configuration.

## Select processes and elements

Use the filename without `.p.json` for `BpmProcess.name(...)`, e.g. `ExpenseApproval.p.json` → `BpmProcess.name("ExpenseApproval")`. If names collide, use `BpmProcess.id(...)` with the top-level `id` or `BpmProcess.path(...)` with the fully qualified process name.

- Known element name: use `process.elementName(...)` with `elements[].name`, not `elements[].config.signature`.
- Known element type: use `process.element().type()` (`TypeSelector`) to select a start, end, task switch, UI, HTML dialog, web page or callable start. Narrow the selection by name if needed, e.g. `process.element().type().start().name("submit.ivp")`.
- Variable names: use `StringSelector` for partial or case-insensitive matches, e.g. `process.element().name().startsWith("Review")`.
- Unnamed or ambiguous element: use `process.element().fieldId(...)` with `elements[].id` (e.g. `"f12"`).

## Start processes

Choose the entry point with `bpmClient.start()` (`ByBuilder`).

- Regular process: pass the `BpmProcess` to `process(...)` for a single start. For multiple starts, pass the specific `BpmElement`.
- Callable subprocess: pass the process or callable start element to `subProcess(...)`. Read return values from `execute(...).subResult()`.

## Configure execution

- Inputs: For regular processes, chain `RequestBuilder.withParam(String name, String value)`. For callable subprocesses, chain `SubRequestBuilder.withParam(String name, Object value)` or pass positional arguments in declaration order via `execute(Object... params)`.
- Identity: use `.as().everybody()`, `.as().role("Finance")` or `.as().user("Maria")` to exercise the intended responsibility. Use `.as().anonymous()` for unauthenticated access or `.as().systemUser()` for system execution.
- HTTP: requests use GET by default. Use `.http().post()` for POST or `.http().disable()` to simulate execution without an HTTP context.

## Mock dependencies

Register mocks with `bpmClient.mock()` (`Mocker`) before executing the task that reaches the element.

- Skip an irrelevant operation → `element(...).withNoAction()`.
- Mock elements that communicate with external systems like database, REST or SOAP web services → `element(...).with(Data.class, (in, out) -> ...)`.
- Return prepared process data → `element(...).with(in -> data)`.
- Simulate user input and test dialog mappings → `uiOf(...).with((params, results) -> ...)`.

`element(...)` bypasses all configured behavior, including mappings. `uiOf(...)` replaces only the UI.

Mock every HTML dialog on the tested path. Pass the `UserTask` or `DialogCall` that opens it to `uiOf(...)`. Assert relevant dialog inputs and mock outputs using the dialog's declared return names and types. Test the UI itself with web integration tests.

## Execute tasks

The client executes one task at a time, ignores `skipTaskList` and stops at system tasks.
Each `execute()` returns an `ExecutionResult`.

- List active tasks → `result.workflow().activeTasks()`.
- Resume any active task → `bpmClient.start().anyActiveTask(result)`.
- Resume a specific task → `bpmClient.start().task(...)`.

Use `result.workflow().activeTask()` (`TaskSelector`) to select a task:

- By name → `name(...)` for exact matches or `name()` (`StringSelector`) for flexible matching.
- By responsibility → `responsibleUser("Maria")` or `responsibleRole("Finance")`.
- For a system task → `system()`.

Pass the returned `Optional<ITask>` directly to `task(...)`. Selecting a task by responsibility does not set the execution identity.

## Verify outcomes

Cover meaningful business paths and outcomes, including alternative user decisions and boundary conditions. Choose the `ExecutionResult` accessor that directly expresses the expected outcome.

| What to verify | API |
| --- | --- |
| Branch taken, skipped elements or execution order | `history()` → `History`: elements, names or PIDs |
| Case, executed task, active tasks or session | `workflow()` → `Workflow` |
| Mappings and business results | `data()` → `ProcessData`: `last()` for the last element, `lastOnElement(...)` for a specific element, `onElement(...)` for all its iterations in this execution |
| Callable subprocess outputs | `subResult()` → `SubProcessCallResult`: `param(...)` by name, `firstParam()` or `asMap()` |
| Response content, redirect or HTTP session | `http()` → `HttpResponse` |
| Expected BPM error | Use `executeAndIgnoreBpmError()` instead of `execute()`, then assert the `BpmError` from `bpmError()`, e.g. its `getErrorCode()` |

## Example: complete an invoice task

In this process, the start creates a single task for Everybody. The task opens a dialog that returns `total`.

```java
import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import ch.ivyteam.ivy.bpm.engine.client.BpmClient;
import ch.ivyteam.ivy.bpm.engine.client.element.BpmProcess;
import ch.ivyteam.ivy.bpm.exec.client.IvyProcessTest;
import crm.Order;

@IvyProcessTest
public class TestInvoiceProcess {
  private static final BpmProcess INVOICE = BpmProcess.name("invoice");

  @Test
  void writeInvoice(BpmClient bpmClient) {
    var started = bpmClient.start().process(INVOICE).execute();
    assertThat(started.workflow().activeTasks()).hasSize(1);

    var writeInvoice = INVOICE.elementName("write invoice");
    bpmClient.mock().uiOf(writeInvoice)
        .with((params, results) -> results.set("total", 935));

    var completed = bpmClient.start().anyActiveTask(started).as().everybody().execute();
    assertThat(completed.history().elementNames()).contains("write invoice", "end");
    assertThat(completed.workflow().activeTasks()).isEmpty();

    Order order = completed.data().last();
    assertThat(order.getTotal()).isEqualTo(935);
  }
}
```
