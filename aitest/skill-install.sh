#!/bin/bash
set -euo pipefail

install_dir=$1
exit_code=0

expected_api_files=(
  SKILL.md
  references/api-discovery.md
  references/process.md
  references/scripting.md
  references/security.md
  references/workflow-query.md
  references/workflow.md
)
expected_yaml_files=(
  SKILL.md
  schemas/config/custom-fields.json
  schemas/config/databases.json
  schemas/config/formats.json
  schemas/config/persistence.json
  schemas/config/rest-clients.json
  schemas/config/roles.json
  schemas/config/users.json
  schemas/config/variables.json
  schemas/config/webservice-clients.json
)
expected_json_files=(
  SKILL.md
  references/process.md
  schemas/project/casemap.json
  schemas/project/data-class.json
  schemas/project/form.json
  schemas/project/process.json
)
expected_ui_files=(
  SKILL.md
)
expected_market_files=(
  SKILL.md
  schemas/market/product.json
)

assert() {
  local -n expect=$1
  local dir="$2"
  diff -u \
    <(printf '%s\n' "${expect[@]}" | sort) \
    <(find "$dir" -type f -printf '%P\n' | sort) || exit_code=1
}

copySkill() {
  source_dir=$(mktemp -d)
  git archive HEAD extension/src/ai/skills | tar -x -C "$source_dir"
}

copySkill
gh skill install "$source_dir" --from-local --all --dir "$install_dir"

assert expected_api_files "$install_dir/ivy-api"
assert expected_yaml_files "$install_dir/ivy-yaml-files"
assert expected_json_files "$install_dir/ivy-json-files"
assert expected_ui_files "$install_dir/ivy-ui"
assert expected_market_files "$install_dir/ivy-market"
exit "$exit_code"