# Security

`ch.ivyteam.ivy.security`: `IUser`, `IRole`, `ISecurityMember`, `ISession`.

| Operation | Java |
|---|---|
| Current user | `Ivy.session().getSessionUser()` |
| Anonymous / system session | `Ivy.session().isSessionUserUnknown()` / `Ivy.session().isSessionUserSystemUser()` |
| Find by username | `Ivy.security().users().find(username)` |
| Find by stable user ID | `Ivy.security().users().findById(userId)` |
| Find role | `Ivy.security().roles().find(roleName)` |
| Check membership | `user.has().role(roleName)` |
| Direct / all roles | `user.getRoles()` / `user.getAllRoles()` |
| Add / remove membership | `user.addRole(role)` / `user.removeRole(role)` |

For task eligibility use [workflow queries](workflow-query.md), not role membership alone.

## Session roles and user queries

Use `Ivy.session().authenticated()` for authentication and `Ivy.session().has().role(roleName)` for the current token.
Substitutions can give the token more roles than the user.

```java
var users = Ivy.security().users().query()
    .where().hasRole(roleName).and().name().isLike("john%")
    .executor().results(0, 25);
```

`hasRole` includes the role hierarchy and role members. `hasRoleAssigned` selects direct assignments only.

## Task responsibility

For an existing task, pass an `IUser` or `IRole` to [responsibles()](workflow.md), not the configured String.
