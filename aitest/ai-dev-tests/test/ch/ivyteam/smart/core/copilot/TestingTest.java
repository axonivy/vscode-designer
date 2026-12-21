package ch.ivyteam.smart.core.copilot;

import static ch.ivyteam.smart.core.assertion.AspireSpansAssert.assertThat;
import static ch.ivyteam.smart.core.assertion.ToolCallAssert.assertThat;
import static ch.ivyteam.smart.core.copilot.AiUtils.findFile;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.junit.jupiter.api.extension.ExtendWith;

import ch.ivyteam.smart.core.AgentRuntime;
import ch.ivyteam.smart.core.AgentRuntimeExtension;

@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@ExtendWith(AgentRuntimeExtension.class)
public class TestingTest {

  @Test
  @Order(Complexity.HEAVY)
  void testing_createProjects_unitAndIT(AgentRuntime rt) throws Exception {
    var spans = rt.prompt("Create test projects for unit tests, process tests, and UI tests for the purchase project.");
    assertThat(spans)
        .didNotUseTools("create", "edit")
        .toolCalls("axonivy-designer-new_axon_ivy_test_project")
        .allSatisfy(call -> assertThat(call).hasArgument("referenceProjectPath", "/workspace/purchase"))
        .satisfiesExactlyInAnyOrder(
            call -> assertThat(call).hasArgument("testTypes", List.of("IvyTest", "IvyProcessTest")),
            call -> assertThat(call).hasArgument("testTypes", List.of("IvyWebTest")));

    var workspace = rt.ivyWorkspace().path();
    var unitProject = workspace.relativize(findFile(workspace, "SampleIvyTest.java")).getName(0);
    var webProject = workspace.relativize(findFile(workspace, "SampleIvyWebTestIT.java")).getName(0);
    assertThat(unitProject).isNotEqualTo(webProject);
  }
}
