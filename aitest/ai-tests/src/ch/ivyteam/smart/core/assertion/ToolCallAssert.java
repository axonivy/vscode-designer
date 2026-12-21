package ch.ivyteam.smart.core.assertion;

import org.assertj.core.api.AbstractAssert;
import org.assertj.core.api.Assertions;

import ch.ivyteam.smart.core.aspire.AspireSpans.UsedTool;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

public class ToolCallAssert extends AbstractAssert<ToolCallAssert, UsedTool> {

  private final JsonNode arguments;

  public static ToolCallAssert assertThat(UsedTool call) {
    return new ToolCallAssert(call);
  }

  private ToolCallAssert(UsedTool call) {
    super(call, ToolCallAssert.class);
    var json = call.arguments();
    Assertions.assertThat(json).as("arguments of %s", call.name()).isNotBlank();
    arguments = JsonMapper.shared().readTree(json);
  }

  public ToolCallAssert hasArgument(String key, Object expected) {
    JsonNode expectedValue = JsonMapper.shared().valueToTree(expected);
    Assertions.assertThat(arguments.path(key))
        .as("%s argument %s", actual.name(), key)
        .isEqualTo(expectedValue);
    return this;
  }
}
