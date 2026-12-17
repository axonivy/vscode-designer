---
name: ivy-market
description: 'MUST use to search for or install Axon Ivy Market products, including connectors, utilities, solutions, and demos. Also use when users ask whether an existing integration or connector is available for an external system.'
user-invocable: false
---

# Market Extensions

## Search

Use a `web` tool (not a `curl` command) to fetch the complete product listing; do not cap or truncate it:
`GET https://market.axonivy.com/stable/api/product?llm&designerVersion=${ivyVersion}`
Use the exact product `id` from the listing; never guess.

## Install

For installs, fetch the complete listing and use its exact product `id`. Resolve the matching version, then call:
`GET https://market.axonivy.com/stable/api/product-details/${productId}/${ivyVersion}/bestmatch?isShowDevVersion=true`
Use the returned `version` as `productVersion` in one install call:
`GET https://market.axonivy.com/stable/api/product/${productId}/install?productVersion=${productVersion}`

If either API call fails, report it; do not guess versions or coordinates.

1. Inspect the target project's `pom.xml` and read the Ivy version from its `ivy-project-parent`; ask if the project is ambiguous.
2. Read `maven-dependency` installer data using `schema/market/product.json`. Select required dependencies, only the requested member(s) of each `requireOneOfGroup`, and optional standalone add-ons only when requested. Ask if a group choice is unspecified.
3. Edit the existing POM: add selected dependencies directly under `<dependencies>` with their exact coordinates, and add missing installer repositories. Preserve unrelated XML.

## Importing demos

Import only demos the user explicitly requests. Use the full Market install response and exact `maven-import` artifactIds; ask if names are missing or ambiguous. Pass those IDs in `productId` to `import_market_product`. Never infer selections or download/unpack artifacts manually. After success, verify `.ivyproject` and `pom.xml`.
