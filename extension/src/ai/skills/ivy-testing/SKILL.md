---
name: ivy-testing
description: 'MUST use when writing or updating Axon Ivy tests, or when implementing or modifying Java code, processes, or dialogs in an Axon Ivy project.'
user-invocable: false
---

# Axon Ivy Testing

## 1. Find test project

Find projects whose `pom.xml` declares the reference project as an `iar` dependency. Match by `groupId` and `artifactId`, not by project name.

- Unit and process tests: `iar` packaging and `ivy-test-api`.
- Web integration tests: `iar-integration-test` packaging and `ivy-web-test-api`.

Write or update relevant tests in the matching project. If no matching project exists, create one and write the tests only if the user explicitly requested tests.

## 2. Configure module build

When creating a test project, add it to the Maven module build that includes the reference project. If none exists, create an aggregator `pom.xml` in their common parent directory with `pom` packaging and include both projects as modules.

## 3. Write tests

Read only the relevant guides: [Unit tests](references/unit-test.md), [Process tests](references/process-test.md), or [Web integration tests](references/web-test.md).

Tests can use the reference project's application configuration. Do not duplicate it in the test project.

Prefer dedicated testing helpers, selectors and assertions.

Use the reference guides directly when they cover the required API. If you need additional capabilities or a signature is unclear, inspect only the relevant classes and methods in the source or compiled JARs for the versions resolved by the test project:

- Unit and process tests: `com.axonivy.ivy.api:ivy-core-api`
- Web integration tests: `com.axonivy.ivy.webtest:web-tester` and `com.axonivy.ivy.webtest:primeui-tester`

Never search the entire local Maven repository, enumerate all cached versions or guess API signatures.

Place test classes under `src_test`.

After writing the first real test of each type, remove the corresponding generated files:

- Unit tests: `SampleIvyTest.java`
- Process tests: `SampleIvyProcessTest.java`, `ProcessForTest.p.json` and `ProcessForTestData.d.json`
- Web integration tests: `SampleIvyWebTestIT.java`

## 4. Run tests

Run tests from the directory containing the aggregator `pom.xml`. Choose one command based on the scope of the changes:

- Unit and process tests: `mvn -pl <test-project> -am -Dtest=<test-class> -Dsurefire.failIfNoSpecifiedTests=false test`
- Web integration tests: `mvn -pl <test-project> -am -Dit.test=<test-class> verify`
- Full build: `mvn clean verify`

Prefer targeted execution unless full verification is needed.
