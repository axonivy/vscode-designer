# API discovery

## Locate the engine

Call `get_engine_info` without arguments. Use the returned `directory` as `$ENGINE` in the commands below and `version` for documentation.

## Inspect locally

Set a classpath for the engine JARs. Use `;` instead of `:` for a Windows JDK.

```sh
CP="$ENGINE/system/plugins/*:$ENGINE/webapps/ivy/WEB-INF/lib/*"
```

Use `javap` to inspect public declarations and signatures. Start with a known entry point, then follow return types and supertypes; inspect parent interfaces for inherited methods.

```sh
javap -public -classpath "$CP" "$CLASS"
```

If you do not know the class name, use its package to choose a likely plugin JAR. Treat these mappings as a starting point, not a guarantee.

| Package | Plugin JAR prefix |
|---|---|
| `ivy.environment` | `ch.ivyteam.ivy.server_` |
| `ivy.workflow` and `ivy.workflow.query` | `ch.ivyteam.ivy.workflow_` |
| `ivy.security` and `ivy.security.query` | `ch.ivyteam.ivy.security_` |
| `ivy.process.call` | `ch.ivyteam.ivy.bpm.exec_` |
| `ivy.bpm.error` | `ch.ivyteam.ivy.bpm.engine_` |
| `ivy.scripting.objects` | `ch.ivyteam.ivy.scripting.objects_` |
| `ivy.cm.exec` | `ch.ivyteam.ivy.cm.exec_` |
| `ivy.request` | `ch.ivyteam.ivy.request_` |
| `ivy.variables.config` | `ch.ivyteam.ivy.variables.config_` |
| `ivy.application.calendar` | `ch.ivyteam.ivy.application_` |
| `ivy.htmldialog` | `ch.ivyteam.ivy.htmldialog_` |

If the package is not listed or the candidate JAR does not contain the class, search other engine JARs. Use `jar tf` to find the class entry, then pass its fully qualified name to `javap`:

```sh
jar tf "$JAR" | grep -i "$TERM"
```

For missing dependencies, also check `system/plugins/*/lib/`.

## Documentation

If local inspection leaves questions, see the [Public API](https://developer.axonivy.com/public-api/${major}.${minor}/index.html) or [developer guide](https://developer.axonivy.com/doc/${major}.${minor}/en/index.html).
