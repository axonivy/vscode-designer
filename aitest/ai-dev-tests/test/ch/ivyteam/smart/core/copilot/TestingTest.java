package ch.ivyteam.smart.core.copilot;

import static ch.ivyteam.smart.core.assertion.AspireSpansAssert.assertThat;
import static ch.ivyteam.smart.core.copilot.AiUtils.findFile;
import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.junit.jupiter.api.extension.ExtendWith;

import ch.ivyteam.smart.core.AgentRuntime;
import ch.ivyteam.smart.core.AgentRuntimeExtension;
import ch.ivyteam.smart.core.aspire.AspireSpans;

@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@ExtendWith(AgentRuntimeExtension.class)
public class TestingTest {

  private static final String IVY_TESTING_SKILL = "ivy-testing";
  private static final String CREATE_TEST_PROJECT_TOOL = "axonivy-designer-new_axon_ivy_test_project";

  @Test
  @Order(Complexity.HEAVY)
  void testing_unitTest(AgentRuntime rt) throws IOException {
    var workspace = rt.ivyWorkspace().path();
    var projectExists = hasTestProject(workspace, "ivy-test-api");

    var spans = rt.prompt("Write tests for DiscountPolicy.");
    assertThat(spans)
        .loadedSkill(IVY_TESTING_SKILL)
        .viewed("skills/ivy-testing/references/unit-test.md");
    assertTestProjectCreation(spans, projectExists);

    var test = findFile(workspace, "src_test/{,**/}*DiscountPolicy*.java");
    assertThat(test).content().contains("@IvyTest", "AppFixture", "loginUser(", ".var(", "getDiscountPercentage(");
    assertTestsPassed(workspace, test, "surefire");
  }

  @Test
  @Order(Complexity.HEAVY)
  void testing_processTest(AgentRuntime rt) throws IOException {
    var workspace = rt.ivyWorkspace().path();
    var projectExists = hasTestProject(workspace, "ivy-test-api");

    var spans = rt.prompt("Write tests for the ExpenseApproval workflow.");
    assertThat(spans)
        .loadedSkill(IVY_TESTING_SKILL)
        .viewed("skills/ivy-testing/references/process-test.md");
    assertTestProjectCreation(spans, projectExists);

    var test = findFile(workspace, "src_test/{,**/}*ExpenseApproval*.java");
    assertThat(test).content().contains("@IvyProcessTest", "BpmClient", ".mock()", "Submit expense", "Review expense");
    assertTestsPassed(workspace, test, "surefire");
  }

  @Test
  @Order(Complexity.HEAVY)
  void testing_webTest(AgentRuntime rt) throws IOException {
    var workspace = rt.ivyWorkspace().path();
    var projectExists = hasTestProject(workspace, "ivy-web-test-api");

    var spans = rt.prompt("Write tests for the SubmitFeedback UI.");
    assertThat(spans)
        .loadedSkill(IVY_TESTING_SKILL)
        .viewed("skills/ivy-testing/references/web-test.md");
    assertTestProjectCreation(spans, projectExists);

    var test = findFile(workspace, "src_test/{,**/}*SubmitFeedback*.java");
    assertThat(test).content()
        .contains("@IvyWebTest", "EngineUrl.createProcessUrl(", "purchase/1A2AC11AE6063D33/start.ivp",
            "PrimeUi.selectOne(", ".click()", ".should");
    assertTestsPassed(workspace, test, "failsafe");
  }

  private static void assertTestsPassed(Path workspace, Path test, String plugin) throws IOException {
    var className = test.getFileName().toString().replace(".java", "");
    var report = findFile(workspace, "target/" + plugin + "-reports/{,*.}" + className + ".txt");
    assertThat(Files.readString(report)).containsPattern("Tests run: [1-9][0-9]*, Failures: 0, Errors: 0, Skipped: 0\\b");
  }

  private static boolean hasTestProject(Path workspace, String testApi) throws IOException {
    try (var projects = Files.newDirectoryStream(workspace, dir -> {
      var pom = dir.resolve("pom.xml");
      var content = Files.isRegularFile(pom) ? Files.readString(pom) : "";
      return content.contains("<artifactId>purchase</artifactId>") && content.contains("<artifactId>" + testApi + "</artifactId>");
    })) {
      return projects.iterator().hasNext();
    }
  }

  private static void assertTestProjectCreation(AspireSpans spans, boolean projectExists) {
    if (projectExists) {
      assertThat(spans).didNotUseTools(CREATE_TEST_PROJECT_TOOL);
    } else {
      assertThat(spans).usedTools(CREATE_TEST_PROJECT_TOOL);
    }
  }
}
