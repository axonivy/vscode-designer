# Unit Tests

Annotate the test class with `@IvyTest` to access the Ivy environment without starting the BPM engine.

Use `Ivy` to access application services and `AppFixture` to temporarily change configuration or log in as a test user.

## Example

```java
import jakarta.inject.Named;

import ch.ivyteam.ivy.environment.AppFixture;
import ch.ivyteam.ivy.environment.Ivy;
import ch.ivyteam.ivy.environment.IvyTest;
import ch.ivyteam.ivy.security.IUser;

@IvyTest
public class TestOrderUtil {

  @Test
  void products_variable(AppFixture fixture) {
    /* The AppFixture can manipulate variables. */
    fixture.var("table", "799.95");
    assertThat(OrderUtil.getProducts().get(0).getSinglePrice()).isEqualTo(799.95);
  }

  @Test
  void products_config(AppFixture fixture) {
    /* Access Ivy environment */
    assertThat(Ivy.rest().client("jsonPlaceholder").getUri().toString())
        .isEqualTo("https://jsonplaceholder.typicode.com/");

    /* The AppFixture can manipulate app configurations. */
    fixture.config("RestClients.jsonPlaceholder.Url", "{ivy.app.baseurl}/api/testMock");
  }

  /* For role-based tests, choose users with and without the role.
   * Pass each user's Name from the reference project's config/users.yaml to fixture.loginUser() to log in
   * or to @Named to inject an IUser. */
  @Test
  void products_userLogin(AppFixture fixture, @Named("Maria") IUser user) {
    /* Login with a username */
    fixture.loginUser("James Bond");
    var products = OrderUtil.getProductsWithClearance();

    /* Login with an IUser object that we injected as a parameter */
    fixture.loginUser(user);
    var otherProducts = OrderUtil.getProductsWithClearance();
  }
}
```
