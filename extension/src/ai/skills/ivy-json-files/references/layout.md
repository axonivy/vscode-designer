# Axon Ivy Process Layout

Follow steps A–E in order. Compute layout from the tables without scripts. Do not change process behavior to make the diagram fit.

## Work order

1. **A. Plan:** Write a table with `id`, `lane`, `col`, and `row`.
2. **B. Place:** Write a table with `id`, `x`, and `y`, including boundary events.
3. **C. Route:** Write a table with `from`, `to`, `case`, and `via`. Record label positions there too.
4. **D. Write:** Draft the layout JSON from the tables. Do not write a coordinate that is not in a table.
5. **E. Check:** Mark each check `PASS` or `FAIL`. Include the affected IDs for failures. If a check fails, adjust the plan and redo B–E. Apply the layout only if it passes. Stop after three rounds and report any remaining failures.

## A. Plan the placement

1. Find the main path from start to successful end. Place its steps left to right in row `0` of their lane or diagram. Identify intentional loopbacks before numbering columns.
2. Give each gateway its own column. No other node may use that column, even in another row or lane.
3. Place each forward step in the first available column to the right of its rightmost input, except for short exception paths (see below). Ignore loopbacks. At a rejoin, use the lowest row number of its inputs. Shift later main-path steps right if a longer branch needs the space.
4. Keep the main branch on its row. Put other branches on separate rows below it, in connector order. Leave one node per `lane`, `col`, `row` slot. Keep main end events in the last column.
5. Put boundary handlers near and below their host. For a linear boundary or signal path with one to three nodes after the trigger, put each node in the next row of the same clear column if they share a lane or the diagram has no lanes. For a boundary path, prefer the host’s column if clear. Place the boundary event itself in step B.
6. Assign lanes by actor. For a new diagram, order lanes by first appearance on the main path. Keep existing lane names and order unless asked to change them. Plan embedded subprocess children separately, without lanes.
7. Use at most 12 columns. If a new flow needs more, consider an embedded subprocess during modeling. Do not restructure an existing process just to fit the diagram.

## B. Compute positions

`visual.at` is the node center. Use an 8 px grid. `round8` is rounding to the nearest multiple of 8, rounding up on a tie. Leave `ProcessAnnotation` where it is and do not count it as an obstacle.

| Shape                                                               | Default width × height | Half width / half height |
| ------------------------------------------------------------------- | ---------------------- | ------------------------ |
| Task (other types)                                                  | 112 × 60               | 56 / 30                  |
| Event (type ends in `Start`, `End`, `EndPage`, or `Event`)          | 30 × 30                | 15 / 15                  |
| Gateway (`Alternative`, `Split`, `Join`, or type ends in `Gateway`) | 32 × 32                | 16 / 16                  |

- **Columns:** Start at `x = 96` without lanes, `88` with lanes, or `64` inside an embedded subprocess. For each pair of columns, take the widest shape in each (use 32 px for an empty column). The step is `round8(left half-width + 56 + right half-width)`. Add 72 px if a labeled connector leaves the left column for a later column.
- **Rows:** Use `y = 64 + 112 × row` without lanes and `y = 256 + 112 × row` inside an embedded subprocess.
- **Lanes:** Reserve rows through the highest row in the lane, with at least one row. Add a spare row if a loop's lower endpoint uses the last row. Lane size is `112 × rows`. Lane top is the sum of the sizes of the lanes above. Use `y = lane top + 112 × row + 56`.
- **Boundary events:** For event index `i`, starting at `0`, use `x = host.x + 32 + 32 × i`. For a standard host, use `y = host.y + 32`. For a custom-height host, round its bottom edge up to the 8 px grid. If an event would fall off the host horizontally, widen the host in steps of 16 px and recompute the columns.

Use default sizes without writing `visual.size`. For a wider node, use a width divisible by 16. Keep existing custom sizes when checking clearances.

## C. Compute routes

Route the main path first, then branches and exceptions. Read each path as source center, bends, target center. For a boundary connector, start at the boundary event.

**Blocked test:** Grow shape boxes by 2 px. Reject segments that touch them except where a route leaves its source or enters its target. Keep bends outside endpoint boxes. A boundary connector may touch its host’s clearance margin on departure but must not enter the host box. Reject shared visible segments with earlier routes.

Try these cases in order. Check every leg, including detours:

1. **Loop:** With different endpoint x coordinates, use `(sx, yb)` and `(tx, yb)`, where `yb = max(sy, ty) + 48`. For the same x, use `(xr, sy)` and `(xr, ty)`, where `xr = round8(sx + max(source half-width, target half-width) + 28)`. For a self-loop, use `(xr, sy)`, `(xr, yb)`, `(sx, yb)`. If a channel is used or blocked, try the next 8 px outward while there is room, or revise the plan.
2. **Straight:** If actual `x` or `y` coordinates match and the segment is clear, omit `via`. A shared slot column is not enough to align a boundary event with its target.
3. **L bend:** Try `(sx, ty)` first for gateway and boundary connectors, except when a boundary handler sits below its host in the same column. In that case and for other sources, try `(tx, sy)` first. If blocked, try the other turn.
4. **Z bend:** Try `(xm, sy)`, `(xm, ty)`, with `xm = round8(tx − target half-width − 28)`.
5. **Detour:** Try `(xa, sy)`, `(xa, yd)`, `(xb, yd)`, `(xb, ty)`, where `xa = round8(sx + source half-width + 28)`, `xb = round8(tx − target half-width − 28)`, and `yd = max(sy, ty) + 48`. If blocked or backtracking, revise the plan instead of writing the route.

Before accepting a route, remove repeated points and intermediate points that lie between two other points on a straight line. Recheck the cleaned path. Do not remove a turn to hide a backtrack. Record only bends in `via`.

**Labels:** Use the first horizontal segment with room: `segment = index + 0.2` (zero-based), `offset = {"y": -8}`. For a straight vertical connector, use `segment = 0.5`, `offset = {"x": 12}`. Keep labels and captions clear of connectors and shapes.

## D. Write the JSON

- Write node and boundary centers as `visual.at: {"x": X, "y": Y}`. Add `visual.size.width` only for a custom width. Keep existing styles and settings.
- Write the ordered absolute bend points in `connect[].via`. Include a boundary event’s connectors on the event, not its host. Do not change connection IDs or targets during layout.
- Use element key order `id`, `type`, `name`, `config`, `visual`, `connect`, `boundaries`, `elements`.
- Write `layout.lanes` only when the process has lanes. Each pool size is the sum of its lane sizes. For example, for a one-row and a two-row lane:

  ```json
  {
    "layout": {
      "lanes": [
        {
          "name": "Order Process",
          "size": 336,
          "lanes": [
            { "name": "Customer", "size": 112 },
            { "name": "Processor", "size": 224 }
          ]
        }
      ]
    }
  }
  ```

## E. Check the layout

| #   | Check                                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Every node and boundary event has `visual.at`. Every `connect.to` exists in its diagram.                                                                                 |
| 2   | Node and bend coordinates are multiples of 8, excluding annotations.                                                                                                     |
| 3   | Within a lane or unlaned diagram, a row has one `y`. A column has one `x` across lanes. No other node shares a gateway’s column. Boundary events use their host offsets. |
| 4   | Shape boxes have at least 8 px clearance. Ignore annotations and intended host contact. Boundary events on the same host must not overlap each other.                    |
| 5   | Every segment is horizontal or vertical, including the first and last.                                                                                                   |
| 6   | No duplicate point or redundant bend.                                                                                                                                    |
| 7   | Forward connectors never move left, except to align a boundary event with a handler directly below its host.                                                             |
| 8   | Connectors stay clear of other shapes and captions. Connector labels stay clear of shapes and lines.                                                                     |
| 9   | No two connectors share a visible segment. Loops use distinct channels.                                                                                                  |
| 10  | No connectors cross. If they do, try swapping branch rows and recompute.                                                                                                 |
| 11  | Every node and boundary event is inside its lane when lanes are used.                                                                                                    |
| 12  | Each pool's size equals the sum of its lane sizes.                                                                                                                       |
| 13  | Every outgoing connector of a decision gateway has a label.                                                                                                              |
| 14  | Start events are in the leftmost column. There are at most 12 columns.                                                                                                   |

## Edit an existing diagram

Keep unchanged nodes and connectors fixed. Place new nodes in free slots and route around existing geometry. If a node does not fit, try another row. Shift existing columns only with the user’s approval, then reroute affected connectors. Apply the checklist to the changes and report pre-existing issues separately.
