# Interface Elements

Rules for `RestClientCall`, `Database`, `EMail`, `WebServiceCall`, `ProgramInterface` and `ProgramStart`. Mapping rules are in the [process guide](../process.md).

1. `RestClientCall`: choose a client from the project's `config/rest-clients.yaml`, never put a URL in the element. The request body map writes `param.<field>`, and the Entity-Type must declare every field you map. Use a data class (create one if none fits). `java.util.Map` has no fields; fill a Map in the body `code` instead. The response body is `result`; assign it with `out.<field>` in the response `code` or `map`. Set the response type to a data class with the fields you need, or to a JSON node. Connection and timeout failures and non-2xx responses have separate error settings. If the requirement handles failure, set both.
2. `Database`: use a database from the project's `config/databases.yaml`. Prefer the structured query kinds (read, write, update, delete). Use `ANY` only for SQL they cannot express, and never put untrusted strings into it. Never touch `IWA_` tables.
3. `EMail`: server settings live in `ivy.yaml`. From and Reply-to must be valid addresses. Separate recipients with a comma or semicolon.
4. `WebServiceCall`: read the response from `wsResponse`; write `out.<field>`.
5. `ProgramInterface`, `ProgramStart` and `WaitEvent` need a Java class. Use them only when the project already has one for the need. For Java code alone, use a `Script`; for process logic, a callable.
6. `ProgramStart`: select a Java start bean that implements the trigger. For a schedule, use TimerBean with a periodic delay, a daily time or a cron expression. Take the configuration keys from the project or engine, never from memory; copy the class name and settings from an existing process, or ask if there is none.
7. A `WaitEvent`'s event ID must be unique per case (include the case ID). See [events-advanced.md](events-advanced.md).
