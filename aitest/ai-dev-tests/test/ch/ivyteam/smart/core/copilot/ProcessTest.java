package ch.ivyteam.smart.core.copilot;

import static ch.ivyteam.smart.core.assertion.AspireSpansAssert.assertThat;
import static ch.ivyteam.smart.core.copilot.AiUtils.findFile;
import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;

import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.junit.jupiter.api.extension.ExtendWith;

import ch.ivyteam.smart.core.AgentRuntime;
import ch.ivyteam.smart.core.AgentRuntimeExtension;

@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@ExtendWith(AgentRuntimeExtension.class)
public class ProcessTest {

  // Conditional routing based on device condition.
  @Test
  @Order(Complexity.INDEPENDENT) // The fixture for this method seeds the workspace for the whole class.
  void returnDecision(AgentRuntime rt) throws IOException {
    createProcess(rt, "ReturnDecision", """
        In the purchase project, create a process named ReturnDecision to route returned laptops.
        When a laptop comes back, the IT desk records whether it's damaged. Log "Send to repair"
        for a damaged laptop or "Return to stock" otherwise.
        """);
  }

  // Sequential task handoff across roles and swimlanes.
  @Test
  @Order(Complexity.COMPOSITE)
  void handoverAcrossRoles(AgentRuntime rt) throws IOException {
    createProcess(rt, "HandoverAcrossRoles", """
        In the purchase project, create a process named HandoverAcrossRoles to hand a laptop over to an employee.
        The EquipmentDesk team gets a task to confirm the handover using the existing ConfirmHandover form.
        After they confirm, the Employee gets a task to acknowledge receipt using the existing
        AcknowledgeReceipt form. Close the handover when the employee acknowledges receipt.
        """);
  }

  // Reuse a callable process and map its input and result.
  @Test
  @Order(Complexity.COMPOSITE)
  void reclaimDevice(AgentRuntime rt) throws IOException {
    createProcess(rt, "ReclaimDevice", """
        In the purchase project, create a process named ReclaimDevice to record a returned laptop's asset tag.
        When an employee brings back a laptop, the IT desk enters the tag as printed on the device.
        Use the existing NormalizeAssetTag process to clean it up. Log the tag it returns and close the return.
        """);
  }

  // Group a local phase in an embedded subprocess.
  @Test
  @Order(Complexity.COMPOSITE)
  void prepareDevice(AgentRuntime rt) throws IOException {
    createProcess(rt, "PrepareDevice", """
        In the purchase project, create a process named PrepareDevice to get a laptop ready for handover.
        Start with the laptop's asset tag. Wipe the laptop, then install the standard software.
        On the main diagram, show these actions together as one "Prepare for handover" step.
        For now, log each action with the asset tag, then log "Ready for handover" once both are done.
        """);
  }

  // Split parallel work and wait for both branches to finish.
  @Test
  @Order(Complexity.COMPOSITE)
  void closeDeviceReturn(AgentRuntime rt) throws IOException {
    createProcess(rt, "CloseDeviceReturn", """
        In the purchase project, create a process named CloseDeviceReturn to wrap up a laptop return.
        After a laptop comes back, the system updates inventory and records the return receipt at the same time.
        Neither action needs a person to pick up a task. For now, log "Update inventory" and "Record return receipt",
        then log "Return closed" only after both actions finish.
        """);
  }

  // Use a boundary signal to cancel only the matching open task.
  @Test
  @Order(Complexity.COMPOSITE)
  void cancelOpenHandover(AgentRuntime rt) throws IOException {
    createProcess(rt, "CancelOpenHandover", """
        In the purchase project, create a process named CancelOpenHandover to handle cancelled laptop handovers.
        Each handover has a request number. The EquipmentDesk team gets a task to confirm it using the existing
        ConfirmHandover form. If the ticketing system sends a cancellation notice before they confirm, use the
        request number from the notice to withdraw only the matching task and close that handover as cancelled.
        """);
  }

  private static void createProcess(AgentRuntime rt, String name, String prompt) throws IOException {
    var spans = rt.prompt(prompt);
    assertThat(spans).usedTools("skill", "axonivy-designer-new_axon_ivy_process");

    var processDir = rt.ivyWorkspace().path().resolve("purchase/process");
    assertThat(findFile(processDir, name + ".p.json")).isRegularFile();
  }
}
