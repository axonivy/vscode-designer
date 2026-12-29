package ch.ivyteam.smart.core.copilot;

import static ch.ivyteam.smart.core.assertion.AspireSpansAssert.assertThat;
import static ch.ivyteam.smart.core.copilot.AiUtils.findFile;
import static ch.ivyteam.smart.core.copilot.AiUtils.readJson;
import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.util.stream.Collectors;

import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.junit.jupiter.api.extension.ExtendWith;

import ch.ivyteam.smart.core.AgentRuntime;
import ch.ivyteam.smart.core.AgentRuntimeExtension;
import tools.jackson.databind.JsonNode;

@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@ExtendWith(AgentRuntimeExtension.class)
public class ApiTest {

  @Test
  @Order(Complexity.INDEPENDENT)
  void currentUserWorklistWithoutApiDiscovery(AgentRuntime rt) throws IOException {
    var spans = rt.prompt("""
        In the purchase project, create a Java class Worklist with a method returning
        the first 20 tasks the current session user can work on now, highest task ID first.
        Apply the ordering and page limit in the Ivy workflow query.
        """);
    assertThat(spans).loadedSkill("ivy-api").viewed("ivy-api/references/workflow-query.md");

    assertThat(spans).toolCallArguments("view").noneMatch(args -> args.contains("api-discovery.md"));

    var source = javaSource(rt, "Worklist.java");
    assertThat(source).contains("TaskQuery", "currentUserCanWorkOn()", "taskId().descending()")
        .containsPattern("\\.(results\\(|getResults\\([^,]+,)0,20\\)");
  }

  @Test
  @Order(Complexity.INDEPENDENT)
  void getTimeUntilTaskExpiry(AgentRuntime rt) throws IOException {
    var spans = rt.prompt("""
        In the purchase project, create a Java class ApprovalDeadline with a method
        that takes an Ivy ITask and returns the remaining business time until the
        approval task expires, excluding non-working hours.
        """);
    assertThat(spans).loadedSkill("ivy-api").viewed("ivy-api/references/api-discovery.md");
    assertThat(spans).toolCallArguments("bash").anyMatch(args -> args.contains("javap"));

    var source = javaSource(rt, "ApprovalDeadline.java");
    assertThat(source).contains("ITask", "BusinessDuration", ".getExpiresInBusinessDuration()");
  }

  @Test
  @Order(Complexity.COMPOSITE)
  void addCaseNote(AgentRuntime rt) throws IOException {
    var spans = rt.prompt("""
        In the purchase project, create a business process named RegisterPurchase.
        In a Script activity, use IvyScript to add the note "Purchase registered" to the current case
        on behalf of the current session, then end the process.
        """);
    assertThat(spans).loadedSkill("ivy-api").viewed("ivy-api/references/workflow.md");

    var process = readJson(findFile(rt.ivyWorkspace().path().resolve("purchase/process"), "RegisterPurchase.p.json"));
    assertThat(process.path("elements").valueStream().toList())
        .filteredOn(element -> "Script".equals(element.path("type").asString()))
        .anySatisfy(script -> {
          var code = script.at("/config/output/code");
          var source = code.isArray() ? code.valueStream().map(JsonNode::asString).collect(Collectors.joining("\n")) : code.asString("");
          assertThat(source).contains("ivy.case", "ivy.session", "createNote(", "Purchase registered");
        });
  }

  private static String javaSource(AgentRuntime rt, String fileName) throws IOException {
    var file = findFile(rt.ivyWorkspace().path().resolve("purchase/src"), fileName);
    return Files.readString(file).replaceAll("\\s+", "");
  }
}
