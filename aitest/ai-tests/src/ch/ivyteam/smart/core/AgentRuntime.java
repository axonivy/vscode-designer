package ch.ivyteam.smart.core;

import java.io.IOException;
import java.io.RandomAccessFile;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.GenericContainer;

import com.github.dockerjava.api.exception.NotFoundException;
import tools.jackson.databind.ObjectMapper;

import ch.ivyteam.smart.core.aspire.AspireAPI;
import ch.ivyteam.smart.core.aspire.AspireContainer;
import ch.ivyteam.smart.core.aspire.AspireSpans;
import ch.ivyteam.smart.core.copilot.Copilot;
import ch.ivyteam.smart.core.copilot.CopilotContainer;
import ch.ivyteam.smart.core.mcp.DesignerMcpContainer;
import ch.ivyteam.smart.core.mcp.IvyEngine;
import ch.ivyteam.smart.core.mcp.IvyWorkspace;
import ch.ivyteam.smart.core.mcp.IvyWorkspaceSetup;
import ch.ivyteam.smart.core.report.AiTestReport;
import ch.ivyteam.smart.core.report.MarkdownReporter;
import ch.ivyteam.smart.core.report.SysoutReporter;

public class AgentRuntime {
  private static final String NETWORK_NAME = "smart-test-network";
  private static final ObjectMapper JSON = new ObjectMapper();

  /*
   * Reuse containers between test runs to speed up development.
   * Enabled by default for local development, disabled in CI.
   * https://java.testcontainers.org/features/reuse/
   */
  static boolean reuseContainers = Boolean
      .parseBoolean(System.getenv().getOrDefault("TESTCONTAINERS_REUSE_ENABLE", Boolean.TRUE.toString()));

  private final List<GenericContainer<?>> containers = new ArrayList<>();

  private Copilot copilot;
  private AspireAPI aspireApi;
  private Path ivyWorkspace;
  private IvyWorkspaceSetup workspaceSetup;
  private Path userData;
  private String designerExtensionId;

  private final AiTestReport reporter = new AiTestReport();
  private MarkdownReporter markdown;
  private IvyEngine ivyEngine;
  private String testUnit;

  private String currentTest;

  public void start(String testUnit) throws IOException, InterruptedException {
    this.testUnit = testUnit;
    System.out.println("Container reuse: " + reuseContainers);
    ensureNetworkExists();

    Path workspaceRoot = findWorkspaceRoot();
    Path extensionDir = workspaceRoot.resolve("extension");
    designerExtensionId = readDesignerExtensionId(extensionDir.resolve("package.json"));
    workspaceSetup = new IvyWorkspaceSetup(workspaceRoot);
    ivyWorkspace = workspaceSetup.initialize(reuseContainers);
    Path mcp = workspaceRoot.resolve("aitest/mcp.sh");
    userData = workspaceRoot.resolve("ci-user-data");
    Path vscodeCache = workspaceRoot.resolve(".vscode-test");
    try {
      Files.createDirectories(userData);
      Files.createDirectories(vscodeCache);
    } catch (IOException ex) {
      throw new UncheckedIOException("Failed to create user data or VS Code cache directory", ex);
    }

    String javaHome = System.getenv("JAVA_HOME");
    var designerMcpContainer = new DesignerMcpContainer(ivyWorkspace, extensionDir, userData, vscodeCache, javaHome,
        mcp);
    startContainer(designerMcpContainer);

    var aspireContainer = new AspireContainer();
    startContainer(aspireContainer);
    aspireApi = AspireAPI.create("http://" + aspireContainer.getHost() + ":" + aspireContainer.getMappedPort(18888));
    System.out.println("Aspire dashboard bound: " + aspireApi);

    var copilotSkills = extensionDir.resolve("src/ai/skills");
    var copilotContainer = new CopilotContainer(ivyWorkspace, userData, copilotSkills);
    copilot = new Copilot(copilotContainer);
    copilot.otlpEndpoint(aspireContainer.getAspireEndpoint());
    startContainer(copilotContainer);
    copilot.addMcp(designerMcpContainer.getMcpUri());

    markdown = new MarkdownReporter();
    reporter.register(markdown);
    reporter.register(new SysoutReporter());
    reporter.resetReport(testUnit);

    try (var log = openLog("Axon Ivy Extension.log")) {
      waitForLogEntry(log, "Success - Deploying project", Duration.ofMinutes(1));
    }
  }

  private void startContainer(GenericContainer<?> container) {
    container.withNetworkMode(NETWORK_NAME).withReuse(reuseContainers);
    container.start();
    containers.add(container);
  }

  public void stop() {
    if (reuseContainers) {
      System.out.println("Reusing containers: not stopping them!");
      return;
    }
    System.out.println("Stopping containers...");
    for (var container : containers) {
      container.stop();
    }
    Path reportFile = Path.of(System.getProperty("ai.report.file", "target/ai-test-report.md"));
    String fileName = reportFile.getFileName().toString();
    int extension = fileName.lastIndexOf('.');
    String unitReportName = extension > 0
        ? fileName.substring(0, extension) + "-" + testUnit + fileName.substring(extension)
        : fileName + "-" + testUnit;
    reportFile = reportFile.resolveSibling(unitReportName);
    markdown.toMarkdownFile(reportFile);
  }

  public Copilot copilot() {
    return copilot;
  }

  void prepareTest(String testName) throws IOException, InterruptedException {
    currentTest = testName;
    if (!workspaceSetup.hasFixture(testUnit, testName)) {
      return;
    }
    try (var log = openLog("Axon Ivy Validation.log")) {
      log.seek(log.length());
      workspaceSetup.applyFixture(testUnit, testName);
      waitForLogEntry(log, "Axon Ivy Workspace validation finished", Duration.ofSeconds(10));
    }
  }

  public AspireSpans prompt(String prompt) {
    var resourceName = currentTest;
    if (resourceName == null) {
      throw new IllegalStateException("AgentRuntime is not attached to a test");
    }
    try {
      ivyEngine().mark();
    } catch (Exception e) {
      throw new RuntimeException("Failed to mark engine logs", e);
    }
    try {
      copilot.prompt(prompt, resourceName);
    } catch (InterruptedException | IOException e) {
      throw new RuntimeException("Failed to prompt Copilot", e);
    }
    var spans = aspire().spansOfResource(resourceName);
    reporter().report(resourceName, spans);
    return spans;
  }

  public AspireAPI aspire() {
    return aspireApi;
  }

  public AiTestReport reporter() {
    return reporter;
  }

  public IvyWorkspace ivyWorkspace() {
    return new IvyWorkspace(ivyWorkspace);
  }

  public IvyEngine ivyEngine() {
    if (ivyEngine != null) {
      return ivyEngine;
    }
    Path engines = userData.resolve("User").resolve("globalStorage").resolve(designerExtensionId).resolve("engines");
    var engineDirs = engines.toFile().listFiles();
    if (engineDirs == null || engineDirs.length == 0) {
      throw new IllegalStateException("No Ivy engines found under " + engines);
    }
    var firstEngine = engineDirs[0].toPath();
    ivyEngine = new IvyEngine(firstEngine);
    return ivyEngine;
  }

  private static void waitForLogEntry(RandomAccessFile log, String entry, Duration timeout) throws IOException, InterruptedException {
    long deadline = System.nanoTime() + timeout.toNanos();
    while (System.nanoTime() < deadline) {
      var line = log.readLine();
      if (line == null) {
        Thread.sleep(500);
      } else if (line.contains(entry)) {
        return;
      }
    }
    System.out.println("Continuing after " + timeout.toSeconds() + " seconds without log entry: " + entry);
  }

  private RandomAccessFile openLog(String name) throws IOException {
    try (var logs = Files.walk(userData.resolve("logs"))) {
      var latest = logs.filter(path -> path.endsWith(name))
          .max(Path::compareTo)
          .orElseThrow(() -> new IllegalStateException(name + " not found"));
      return new RandomAccessFile(latest.toFile(), "r");
    }
  }

  private static String readDesignerExtensionId(Path extensionManifest) {
    try {
      var manifest = JSON.readValue(Files.readString(extensionManifest), ExtensionManifest.class);
      return "axonivy." + manifest.name();
    } catch (IOException ex) {
      throw new UncheckedIOException("Failed to read Designer extension manifest " + extensionManifest, ex);
    }
  }

  private record ExtensionManifest(String name) {}

  private static void ensureNetworkExists() {
    var dockerClient = DockerClientFactory.instance().client();
    try {
      dockerClient.inspectNetworkCmd().withNetworkId(NETWORK_NAME).exec();
    } catch (NotFoundException exception) {
      dockerClient.createNetworkCmd().withName(NETWORK_NAME).withEnableIpv6(true).exec();
    }
  }

  private static Path findWorkspaceRoot() {
    Path current = Path.of(System.getProperty("user.dir")).toAbsolutePath();
    while (current != null) {
      if (Files.exists(current.resolve(".github/workflows/ai.yml"))) {
        return current;
      }
      current = current.getParent();
    }
    throw new IllegalStateException("Could not locate workspace root containing .github/workflows/ai.yml");
  }
}
