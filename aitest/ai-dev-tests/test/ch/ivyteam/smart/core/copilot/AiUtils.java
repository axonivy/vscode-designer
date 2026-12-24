package ch.ivyteam.smart.core.copilot;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import java.util.stream.Collectors;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

final class AiUtils {

  private AiUtils() {
  }

  static Path findFile(Path dir, String pattern) throws IOException {
    var matcher = dir.getFileSystem().getPathMatcher("glob:**/" + pattern);
    try (var files = Files.walk(dir)) {
      return files.filter(Files::isRegularFile)
          .filter(file -> matcher.matches(file.toAbsolutePath()))
          .findFirst().orElseThrow(() -> new IllegalStateException(pattern + " not found in " + dir));
    }
  }

  static JsonNode readJson(Path file) throws IOException {
    try (var in = Files.newInputStream(file)) {
      return JsonMapper.shared().readTree(in);
    }
  }
}