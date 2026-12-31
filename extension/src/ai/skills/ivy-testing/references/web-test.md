# Web Integration Tests

Annotate the test class with `@IvyWebTest` to set up the browser.

```java
// Default settings, equivalent to @IvyWebTest
@IvyWebTest(browser = "firefox", headless = true, reportFolder = "target/selenide/reports")
```

## Open the application

Use `EngineUrl` instead of hardcoding the engine address.

Process path: `<projectName>/<processId>/<startSignature>.ivp`

- Start a process → `EngineUrl.createProcessUrl(path)`.
- Pass start parameters → `EngineUrl.create().process(path).queryParam(key, value).toUrl()`.
- Open a static JSF page → `EngineUrl.createStaticViewUrl("<projectName>/<pagePath>.xhtml")`, relative to the project's `webContent/view/` folder.

## Interact with PrimeFaces widgets

For Ivy Forms (`*.f.json`), inspect the generated XHTML under `target/dialog/`.

Prefer `PrimeUi` helpers for PrimeFaces widgets:

- Selection → `selectOne(...)`, `selectOneRadio(...)`, `selectCheckboxMenu(...)`.
- Checkboxes → `selectBooleanCheckbox(...)`, `selectManyCheckbox(...)`.
- Numeric inputs → `inputNumber(...)`.
- Tables and accordions → `table(...)`, `accordion(...)`.

The returned widget classes in `primeui-tester` provide dedicated actions and assertions, e.g. `SelectOneMenu.selectedItemShould(...)` or `Table.valueAtShouldBe(...)`.

Use Selenide for ordinary HTML elements and unsupported operations.

## Configure application state

Inject `WebAppFixture` as a test method parameter when the scenario needs a different user or application settings.

- Change the current user or switch to an anonymous session → `login(username, password)` or `logout()`.
- Override an application variable → `var(...)`, then `resetVar(...)`.
- Override configuration such as a REST client URL → `config(...)`, then `resetConfig(...)`.

Unlike `AppFixture`, `WebAppFixture` does not automatically reset overrides. Clean up in `finally` or `@AfterEach` even if the test fails.

## Example: register a customer

```java
import static com.codeborne.selenide.Condition.enabled;
import static com.codeborne.selenide.Condition.exactText;
import static com.codeborne.selenide.Condition.visible;
import static com.codeborne.selenide.Selenide.$;
import static com.codeborne.selenide.Selenide.open;

import org.junit.jupiter.api.Test;
import org.openqa.selenium.By;

import com.axonivy.ivy.webtest.IvyWebTest;
import com.axonivy.ivy.webtest.engine.EngineUrl;
import com.axonivy.ivy.webtest.primeui.PrimeUi;

@IvyWebTest
public class RegisterCustomerIT {
  @Test
  void registerNewCustomer() {
    open(EngineUrl.createProcessUrl("myProject/154616078A1D629D/start.ivp"));

    $(By.id("form:firstname")).setValue("Unit");
    $(By.id("form:lastname")).setValue("Test");
    PrimeUi.selectOne(By.id("form:country"))
        .selectItemByLabel("Switzerland")
        .selectedItemShould(exactText("Switzerland"));
    $(By.id("form:submit")).shouldBe(enabled).click();

    $(By.id("form:newCustomer")).shouldBe(visible).shouldHave(exactText("Unit Test"));
  }
}
```
