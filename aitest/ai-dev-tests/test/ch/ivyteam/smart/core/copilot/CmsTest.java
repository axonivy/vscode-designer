package ch.ivyteam.smart.core.copilot;

import static ch.ivyteam.smart.core.assertion.AspireSpansAssert.assertThat;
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
import tools.jackson.databind.JsonNode;
import tools.jackson.dataformat.yaml.YAMLMapper;

@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@ExtendWith(AgentRuntimeExtension.class)
public class CmsTest {

  @Test
  @Order(Complexity.INDEPENDENT)
  void configureCms(AgentRuntime rt) throws Exception {
    var spans = rt.prompt("""
        add a shared CMS entry /Labels/OrderSubmitted to purchase.
        Its English text is 'Order submitted' and its German translation is 'Bestellung übermittelt'.
        """);
    var cms = rt.ivyWorkspace().path().resolve("purchase/cms");

    assertThat(readYaml(cms.resolve("cms_en.yaml")).at("/Labels/OrderSubmitted").asString())
        .isEqualTo("Order submitted");
    assertThat(readYaml(cms.resolve("cms_de.yaml")).at("/Labels/OrderSubmitted").asString())
        .isEqualTo("Bestellung übermittelt");

    assertThat(spans)
        .loadedSkill("ivy-cms")
        .viewed("skills/ivy-cms/text-workflow.md")
        .didNotUseTools("web_fetch", "web_search")
        .usedTokensBelow(200_000, 2_500);
  }

  @Test
  @Order(Complexity.INDEPENDENT)
  void configureCmsFile(AgentRuntime rt) throws Exception {
    var spans = rt.prompt("""
        Add an image to a dialog in the purchase project, but provide German and French variants.
        """);
    var cms = rt.ivyWorkspace().path().resolve("purchase/cms");

    try (var files = Files.walk(cms)) {
      var germanImages = files.filter(Files::isRegularFile)
          .filter(path -> path.getFileName().toString().matches("(?i).+_de\\.(png|jpe?g|gif|webp|svg)"))
          .toList();
      assertThat(germanImages)
          .as("a German CMS image has a matching French variant")
          .anySatisfy(german -> {
            var french = german.resolveSibling(
                german.getFileName().toString().replaceFirst("(?i)_de(?=\\.[^.]+$)", "_fr"));
            assertThat(french).exists();
          });
    }

    assertThat(spans)
        .loadedSkill("ivy-cms")
        .viewed("skills/ivy-cms/file-workflow.md")
        .didNotUseTools("web_fetch", "web_search");
  }

  private static JsonNode readYaml(Path file) throws IOException {
    return YAMLMapper.shared().readTree(Files.readString(file));
  }
}
