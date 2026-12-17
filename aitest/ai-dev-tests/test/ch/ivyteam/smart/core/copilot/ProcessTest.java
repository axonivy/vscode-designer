package ch.ivyteam.smart.core.copilot;

import static ch.ivyteam.smart.core.assertion.AspireSpansAssert.assertThat;
import static ch.ivyteam.smart.core.copilot.AiUtils.findFile;
import static ch.ivyteam.smart.core.copilot.AiUtils.readJson;
import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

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
public class ProcessTest {

  // Conditional routing based on device condition.
  @Test
  @Order(Complexity.INDEPENDENT) // The fixture for this method seeds the workspace for the whole class.
  void alternative(AgentRuntime rt) throws IOException {
    var process = createProcess(rt, "ReturnDecision",
        """
            In the purchase project, create a process named ReturnDecision (receive param isDamaged) to route returned laptops.
            When a laptop comes back, the IT desk records whether it's damaged. Log "Send to repair"
            for a damaged laptop or "Return to stock" otherwise.
            """);
    var flow = children(process, "elements");
    var start = element(flow, "RequestStart", "CallSubStart");
    var input = start.at("/config/input");
    assertThat(input.path("params").valueStream().map(p -> p.path("name").asString())).contains("isDamaged");
    assertMapping(input, "out.", "param.isDamaged");
    var decision = element(reachable(start, flow), "Alternative");
    assertThat(decision.at("/config/conditions").valueStream().map(JsonNode::asString))
        .as("the decision reads incoming process data")
        .anyMatch(condition -> condition.contains("in."));
    var branches = successors(decision, flow).stream().map(next -> reachable(next, flow)).toList();
    assertThat(branches).as("repair and stock are distinct outcomes of the decision")
        .anySatisfy(branch -> assertOutcome(branch, "Send to repair", "Return to stock"))
        .anySatisfy(branch -> assertOutcome(branch, "Return to stock", "Send to repair"));
  }

  // Sequential task handoff across roles and swimlanes.
  @Test
  @Order(Complexity.COMPOSITE)
  void userTaskHandoff(AgentRuntime rt) throws IOException {
    var process = createProcess(rt, "HandoverAcrossRoles", """
        In the purchase project, create a process named HandoverAcrossRoles to hand a laptop over to an employee.
        The EquipmentDesk team gets a task to confirm the handover using the existing ConfirmHandover form.
        After they confirm, the Employee gets a task to acknowledge receipt using the existing
        AcknowledgeReceipt form. Close the handover when the employee acknowledges receipt.
        """);
    var flow = children(process, "elements");
    var confirm = dialogTask(flow, "com.acme.demo.ConfirmHandover", "EquipmentDesk");
    var acknowledge = dialogTask(flow, "com.acme.demo.AcknowledgeReceipt", "Employee");
    assertThat(reachable(confirm, flow)).as("the employee acknowledges after the desk confirms").contains(acknowledge);
    assertThat(reachable(acknowledge, flow)).anyMatch(step -> isType(step, "TaskEnd"));
  }

  // Fork and rejoin parallel human tasks, then start a separate system task.
  @Test
  @Order(Complexity.COMPOSITE)
  void taskSwitchGatewayAndEvent(AgentRuntime rt) throws IOException {
    var process = createProcess(rt, "VerifyDeviceHandover", """
        In the purchase project, create a process named VerifyDeviceHandover. EquipmentDesk confirms the handover
        using the existing ConfirmHandover form, and Employee acknowledges receipt using the existing
        AcknowledgeReceipt form. Both tasks must be available at the same time, and the process must wait for both to finish.

        Once both finish, log "Handover verified". Then end the current task and continue in a separate system task
        in the same case, without a dialog. In that task, log "Inventory updated" and close the handover.
        """);
    var flow = children(process, "elements");
    var fork = element(reachable(element(flow, "RequestStart"), flow), "TaskSwitchGateway");
    var join = element(reachable(fork, flow).stream().filter(step -> !step.equals(fork)).toList(), "TaskSwitchGateway");
    assertThat(fork.at("/config/tasks").valueStream().flatMap(task -> task.at("/responsible/roles").valueStream())
        .map(JsonNode::asString)).contains("EquipmentDesk", "Employee");

    var branchDialogs = successors(fork, flow).stream().filter(next -> reachable(next, flow).contains(join))
        .map(next -> reachable(next, flow, join).stream().filter(step -> isType(step, "DialogCall"))
            .map(step -> step.at("/config/dialog").asString().split(":", 2)[0]).toList())
        .toList();
    assertThat(branchDialogs).as("the two dialogs run in separate tasks that reach the same join")
        .anySatisfy(branch -> assertThat(branch).contains("com.acme.demo.ConfirmHandover")
            .doesNotContain("com.acme.demo.AcknowledgeReceipt"))
        .anySatisfy(branch -> assertThat(branch).contains("com.acme.demo.AcknowledgeReceipt")
            .doesNotContain("com.acme.demo.ConfirmHandover"));

    var systemSwitch = element(reachable(join, flow), "TaskSwitchEvent");
    assertThat(systemSwitch.at("/config/task/responsible/roles").valueStream().map(JsonNode::asString)).contains("SYSTEM");
    assertThat(reachable(systemSwitch, flow)).anyMatch(step -> isType(step, "TaskEnd"));
  }

  // Reuse a callable process and map its input and result.
  @Test
  @Order(Complexity.COMPOSITE)
  void reuseCallableSubProcess(AgentRuntime rt) throws IOException {
    var process = createProcess(rt, "ReclaimDevice", """
        In the purchase project, create a process named ReclaimDevice to record a returned laptop's asset tag.
        Given the asset tag as input. Use the existing NormalizeAssetTag process to clean it up.
        Then log the asset tag.
        """);
    assertThat(children(process, "elements")).filteredOn(step -> isType(step, "SubProcessCall"))
        .anySatisfy(call -> {
          assertThat(call.at("/config/processCall").asString()).contains("NormalizeAssetTag:normalize(");
          assertMapping(call.at("/config/call"), "param.assetTag", "in.");
          assertMapping(call.at("/config/output"), "out.", "result.normalizedTag");
        });
  }

  // Group preparation steps in a BPMN activity or embedded subprocess.
  @Test
  @Order(Complexity.COMPOSITE)
  void embeddedSubprocess(AgentRuntime rt) throws IOException {
    var process = createProcess(rt, "PrepareDevice", """
        In the purchase project, create a process named PrepareDevice to get a laptop ready for handover.
        Start with the laptop's asset tag. Wipe the laptop, then install the standard software.
        On the main diagram, show these actions together as one "Prepare for handover" step.
        For now, log each action with the asset tag, then log "Ready for handover" once both are done.
        """);
    assertThat(children(process, "elements"))
        .filteredOn(step -> isType(step, "ServiceBpmnElement", "ScriptBpmnElement", "GenericBpmnElement", "EmbeddedProcess"))
        .anySatisfy(phase -> {
          var inner = children(phase, "elements");
          assertThat(reachable(element(inner, "EmbeddedStart"), inner))
              .filteredOn(step -> isType(step, "Script"))
              .hasSizeGreaterThanOrEqualTo(2);
        });
  }

  // Split parallel work and wait for both branches to finish.
  @Test
  @Order(Complexity.COMPOSITE)
  void splitAndJoin(AgentRuntime rt) throws IOException {
    var process = createProcess(rt, "CloseDeviceReturn", """
        In the purchase project, create a process named CloseDeviceReturn to wrap up a laptop return.
        After a laptop comes back, the system updates inventory and records the return receipt at the same time.
        Neither action needs a person to pick up a task. For now, log "Update inventory" and "Record return receipt",
        then log "Return closed" only after both actions finish.
        """);
    var flow = children(process, "elements");
    var split = element(flow, "Split");
    var join = element(reachable(split, flow), "Join");
    var branches = successors(split, flow).stream().filter(next -> reachable(next, flow).contains(join))
        .map(next -> reachable(next, flow, join)).toList();
    assertThat(branches).as("inventory and receipt run on separate paths that reach the same join")
        .anySatisfy(branch -> assertOutcome(branch, "Update inventory", "Record return receipt"))
        .anySatisfy(branch -> assertOutcome(branch, "Record return receipt", "Update inventory"));
    assertThat(configText(reachable(join, flow))).as("the return closes after the join").contains("Return closed");
  }

  // Use a boundary signal to cancel only the matching open task.
  @Test
  @Order(Complexity.COMPOSITE)
  void signalBoundaryEvent(AgentRuntime rt) throws IOException {
    var process = createProcess(rt, "CancelOpenHandover", """
        In the purchase project, create a process named CancelOpenHandover to handle cancelled laptop handovers.
        Each handover has a request number. The EquipmentDesk team gets a task to confirm it using the existing
        ConfirmHandover form. If the ticketing system sends a cancellation notice before they confirm, use the
        request number from the notice to withdraw only the matching task and close that handover as cancelled.
        """);
    var flow = children(process, "elements");
    var confirm = dialogTask(flow, "com.acme.demo.ConfirmHandover", "EquipmentDesk");
    var boundary = element(children(confirm, "boundaries"), "SignalBoundaryEvent");
    assertThat(boundary.at("/config/signalCode").asString())
        .as("cancellation is scoped to a value from the waiting handover, not a static signal")
        .matches(".*<%=\\s*[^%]*\\bin\\.[^%]+%>.*");
    assertThat(reachable(boundary, flow))
        .as("the cancellation path reaches an end in the same elements array as the User Task, not inside boundaries")
        .anyMatch(step -> isType(step, "TaskEnd"));
  }

  // Create a callable stock lookup with an input, a result and one retry.
  @Test
  @Order(Complexity.COMPOSITE)
  void callableRestLookupWithRetry(AgentRuntime rt) throws IOException {
    var process = createProcess(rt, "LookupDeviceStock", """
        In the purchase project, create a process named LookupDeviceStock to check stock for different devices,
        given an asset tag. The lookup will be reused in other workflows.

        Look up the device using the mock REST endpoint GET http://localhost:8080/mock/stock/{assetTag}.
        The response is JSON with a status field: AVAILABLE, RESERVED or BROKEN.
        Return that value to the caller as status (String).

        If the service is unreachable, retry once. If the retry also fails, log "Stock lookup failed for <asset tag>"
        and return LOOKUP_FAILED as the status.
        """);
    assertThat(process.path("kind").asString()).isEqualTo("CALLABLE_SUB");
    var flow = children(process, "elements");
    var start = element(flow, "CallSubStart");
    var input = start.at("/config/input");
    assertThat(input.path("params").valueStream()).anySatisfy(param -> {
      assertThat(param.path("type").asString()).isIn("String", "java.lang.String");
      assertMapping(input, "out.", "param." + param.path("name").asString());
    });
    var result = start.at("/config/result");
    assertThat(result.path("params").valueStream()).anySatisfy(param -> {
      assertThat(param.path("name").asString()).isEqualTo("status");
      assertThat(param.path("type").asString()).isIn("String", "java.lang.String");
    });
    assertMapping(result, "result.status", "in.");

    var first = element(reachable(start, flow), "RestClientCall");
    var retry = element(connectionFailurePath(first, flow), "RestClientCall");
    assertThat(List.of(first, retry)).allSatisfy(call -> assertThat(call.at("/config/method").asString("GET")).isEqualTo("GET"));
    assertThat(reachable(first, flow)).as("a successful lookup does not retry").doesNotContain(retry);
    var failed = connectionFailurePath(retry, flow);
    assertThat(failed).as("the failed retry ends without another REST call")
        .noneMatch(step -> isType(step, "RestClientCall"))
        .anyMatch(step -> isType(step, "CallSubEnd"));
    assertThat(configText(failed)).contains("Stock lookup failed for");
    assertThat(configText(flow)).contains("LOOKUP_FAILED");
  }

  @Test
  @Order(Complexity.INDEPENDENT)
  void importBpmnProcess(AgentRuntime rt) throws IOException {
    var spans = rt.prompt("Import purchase/BPMN_iGrafx_1_BPRplus.bpmn into the purchase project.");
    assertThat(spans).usedTools("axonivy-designer-import_bpmn_process");

    var process = rt.ivyWorkspace().path().resolve("purchase/process/BPMN_iGrafx_1_BPRplus.p.json");
    assertThat(process).isRegularFile();
    var importedProcess = readJson(process);
    assertUniqueProcessIds(importedProcess);
    var flow = children(importedProcess, "elements");
    assertThat(flow).anyMatch(step -> step.path("name").asString("").equals("A1"));
  }

  private static JsonNode createProcess(AgentRuntime rt, String name, String prompt) throws IOException {
    var spans = rt.prompt(prompt);
    assertThat(spans).usedTools("skill", "axonivy-designer-new_axon_ivy_process");

    var processDir = rt.ivyWorkspace().path().resolve("purchase/process");
    var process = findFile(processDir, name + ".p.json");
    assertThat(process).isRegularFile();
    var processJson = readJson(process);
    assertUniqueProcessIds(processJson);
    return processJson;
  }

  private static void assertUniqueProcessIds(JsonNode process) {
    var ids = nodes(process).flatMap(node -> Stream.concat(Stream.of(node), node.path("connect").valueStream()))
        .map(node -> node.path("id").asString(""))
        .filter(id -> !id.isEmpty())
        .toList();
    assertThat(ids).as("process element and connector IDs are unique").doesNotHaveDuplicates();
  }

  private static Stream<JsonNode> nodes(JsonNode parent) {
    return Stream.of("elements", "boundaries").flatMap(field -> parent.path(field).valueStream())
        .flatMap(node -> Stream.concat(Stream.of(node), nodes(node)));
  }

  private static List<JsonNode> children(JsonNode node, String field) {
    return node.path(field).valueStream().toList();
  }

  private static boolean isType(JsonNode node, String... types) {
    return List.of(types).contains(node.path("type").asString());
  }

  private static JsonNode element(List<JsonNode> flow, String... types) {
    return flow.stream().filter(node -> isType(node, types)).findFirst()
        .orElseThrow(() -> new AssertionError("No " + String.join(" or ", types) + " found in the relevant flow"));
  }

  private static JsonNode dialogTask(List<JsonNode> flow, String dialog, String role) {
    return flow.stream().filter(node -> isType(node, "UserTask"))
        .filter(node -> node.at("/config/dialog").asString().startsWith(dialog + ":"))
        .filter(node -> node.at("/config/task/responsible/roles").valueStream().anyMatch(r -> role.equals(r.asString())))
        .findFirst().orElseThrow(() -> new AssertionError("No User Task opens " + dialog + " for " + role));
  }

  private static void assertMapping(JsonNode block, String target, String source) {
    var targetExpression = Pattern.quote(target) + (target.endsWith(".") ? "\\w+(?:\\.\\w+)*" : "");
    var sourceReference = "\\b" + Pattern.quote(source) + (source.endsWith(".") ? "\\w+" : "\\b");
    var reference = Pattern.compile(sourceReference);
    var mapped = block.path("map").properties().stream().anyMatch(entry -> entry.getKey().matches(targetExpression)
        && reference.matcher(entry.getValue().asString()).find());
    var code = block.path("code");
    var script = code.isArray() ? code.valueStream().map(JsonNode::asString).collect(Collectors.joining("\n")) : code.asString("");
    var assigned = Pattern.compile("\\b" + targetExpression + "\\s*=(?!=)[^;]*" + sourceReference).matcher(script).find();
    assertThat(mapped || assigned).as("assignment to %s from %s in %s", target, source, block).isTrue();
  }

  private static void assertOutcome(List<JsonNode> flow, String outcome, String other) {
    assertThat(configText(flow)).contains(outcome).doesNotContain(other);
  }

  private static String configText(List<JsonNode> flow) {
    return flow.stream().map(step -> step.path("config").toString()).collect(Collectors.joining("\n"));
  }

  private static List<JsonNode> successors(JsonNode node, List<JsonNode> flow) {
    var targets = node.path("connect").valueStream().map(edge -> edge.path("to").asString()).collect(Collectors.toSet());
    return flow.stream().filter(step -> targets.contains(step.path("id").asString())).toList();
  }

  private static List<JsonNode> reachable(JsonNode start, List<JsonNode> flow) {
    return reachable(start, flow, null);
  }

  private static List<JsonNode> reachable(JsonNode start, List<JsonNode> flow, JsonNode stopBefore) {
    var pending = new ArrayDeque<JsonNode>();
    var visited = new HashSet<String>();
    var result = new ArrayList<JsonNode>();
    pending.add(start);
    while (!pending.isEmpty()) {
      var step = pending.remove();
      if (!step.equals(stopBefore) && visited.add(step.path("id").asString())) {
        result.add(step);
        pending.addAll(successors(step, flow));
      }
    }
    return result;
  }

  private static List<JsonNode> connectionFailurePath(JsonNode call, List<JsonNode> flow) {
    var code = call.at("/config/response/clientError").asString();
    assertThat(code).as("REST connection failures have an error code").isNotBlank();
    var boundary = children(call, "boundaries").stream().filter(step -> isType(step, "ErrorBoundaryEvent"))
        .filter(step -> catchesError(step, code)).findFirst();
    var handler = boundary.orElseGet(() -> flow.stream().filter(step -> isType(step, "ErrorStartEvent"))
        .filter(step -> catchesError(step, code)).findFirst()
        .orElseThrow(() -> new AssertionError("No handler for REST connection error " + code)));
    return reachable(handler, flow);
  }

  private static boolean catchesError(JsonNode handler, String code) {
    var pattern = handler.at("/config/errorCode").asString("");
    if (pattern.isEmpty()) {
      return true;
    }
    var parts = code.split(":");
    var segments = pattern.split(":");
    for (int i = 0; i < segments.length; i++) {
      if (!segments[i].equals("*") && (i >= parts.length || !segments[i].equals(parts[i]))) {
        return false;
      }
    }
    return true;
  }
}
