# Colors and Styles

Apply these rules only when the user asks for colors or icons.

## Highlight an outcome

1. Use the requested color. Otherwise, keep the existing color. If neither is available, use orange (`#D97706`) for a decline, exception, or cancellation path, and blue (`#2563EB`) for the happy path.
2. Reuse a matching key in `layout.colors`. If none matches, add the hex value under an unused key. Set `connect[].color` to the key, not the hex value.

## Distinguish lanes

1. Use the requested colors. Otherwise, keep the existing colors. For lanes with neither, choose from this palette and give adjacent lanes distinct colors: `lane-blue` (`#2563EB`), `lane-teal` (`#0F766E`), `lane-violet` (`#7C3AED`), `lane-rose` (`#BE185D`), `lane-green` (`#4D7C0F`), `lane-slate` (`#64748B`).
2. Add only the colors you use to `layout.colors`. Set `layout.lanes[].lanes[].color` to the matching key.

## Choose an icon

1. New Start: set `visual.icon` only when a standard icon matches the trigger: `std:Message`, `std:Timer`, `std:Condition`, `std:Signal`, `std:Error`, `std:Escalation`, or `std:Compensate`. Otherwise, omit it.
2. Custom icon: use one only when requested. Reuse a suitable asset under `webContent/icons/` or create a simple, self-contained SVG there. Set `visual.icon` to the asset URI (`res:/webContent/icons/review.svg`).
