# Text Workflow

## 1. Inspect the project

Identify:

- Existing `cms_*.yaml` files and configured languages.
- Existing namespaces and naming conventions.
- Translation terminology and tone.
- The dialog package, process, or template being changed.

If no language files exist, create `<project>/cms/cms_<locale>.yaml` for each configured language.
If no languages are configured, start with `cms_en.yaml`.


## 2. Reuse existing content

Reuse an entry when its text and context match:

1. Search CMS files for matching text and meaning.
2. Confirm that the candidate fits the intended business context.
3. Check that it has values in every configured language.

Create a new key only when no suitable entry exists.
If a CMS entry lacks translation, add that translation.

Avoid creating CMS entry when there is existing CMS entry for the same purpose.

Do not reuse text solely because the English wording matches; its meaning must also match.

## 3. CMS path

Represent the CMS path as nested YAML mappings:

```yaml
Dialogs:
  hr:
    onboarding:
      StartOnboarding:
        Title: Start Employee Onboarding
```

Do not write the entire hierarchy as one colon-separated YAML key.

## 4. Add or update translations

Apply the same key structure to every configured language file.

- Use accurate, context-appropriate translations.
- Match the project's existing tone, including formal or informal address.
- Preserve established technical and business terminology.
- Preserve placeholders such as `{0}` and `{1}` across translations.
- Do not overwrite unrelated content or translations.
- If a translation is uncertain, report it rather than presenting it as verified.

Example `cms_en.yaml`:

```yaml
Dialogs:
  hr:
    onboarding:
      StartOnboarding:
        Title: Start Employee Onboarding
Labels:
  Submit: Submit
  'Yes': 'Yes'
Emails:
  OnboardingNotification:
    subject: 'New Onboarding: {0}'
```

Example `cms_de.yaml`:

```yaml
Dialogs:
  hr:
    onboarding:
      StartOnboarding:
        Title: Mitarbeiter-Onboarding starten
Labels:
  Submit: Absenden
  'Yes': Ja
Emails:
  OnboardingNotification:
    subject: 'Neues Onboarding: {0}'
```

## 5. YAML safeguards

Follow `ivy-yaml-files` for general YAML rules.

For CMS content:

- Keep keys and text values as strings.
- Quote values when YAML could interpret them as another type or syntax.
- Escape a single quote inside a single-quoted value by doubling it.

```yaml
Labels:
  'No': 'No'
  Note: 'Status: pending'
  Example: 'The ''quoted'' text'
```

## 6. Reference the content

### XHTML

```xml
<h2>#{ivy.cms.co('/Dialogs/hr/onboarding/StartOnboarding/Title')}</h2>

<p:commandButton value="#{ivy.cms.co('/Labels/Submit')}" />

<h:outputFormat value="#{ivy.cms.co('/Email/OnboardingNotification/greeting')}">
  <f:param value="#{data.userName}" />
</h:outputFormat>
```

### Java

```java
String label = Ivy.cms().co("/Labels/Submit");

String greeting = Ivy.cms().co(
    "/Email/OnboardingNotification/greeting",
    Arrays.asList(userName));
```

### IvyScript

```java
String label = ivy.cms.co("/Labels/Submit");
```

### Ivy macro

```text
<%=ivy.cms.co('/Labels/Submit')%>
```

Use syntax appropriate to the target editor or template field.

### Process JSON (`ScriptMacro` and `ScriptMacroText`)

Check the process schema type of the target property. For fields typed `ScriptMacro` or `ScriptMacroText`, use `ivy.cms.co(...)` inside an Ivy macro to resolve translated CMS content. For example, `UserTask.config.task.name` is `WfTask.name`, typed `ScriptMacroText`:

```json
{
  "type": "UserTask",
  "config": {
    "task": {
      "name": "<%=ivy.cms.co('/TaskDescriptions/reclaimDevice')%>"
    }
  }
}
```

The schema permits the macro syntax for these fields; it does not make every process string field macro-capable.
