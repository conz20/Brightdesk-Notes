# Brightdesk Notes diagrams and charts

Brightdesk Notes includes a small, offline diagram and chart feature. It is an original Brightdesk implementation; it does not embed NoteCraft's Rust renderer or a third-party diagram package.

## Add a diagram or chart

Open a Notes page, choose **Insert → Diagram or chart**, and enter one of the supported text formats. After insertion, the page shows the rendered graphic and its source. Choose **Edit source** under the graphic to change it.

### Flowchart

Use `flowchart LR` for left-to-right layout or `flowchart TD` for top-to-bottom layout. Each connection is one line. A node can have an optional label in square brackets. Add an optional plain-text connection label after the destination node using ` : `; this is useful for simple Yes/No branches.

```text
flowchart TD
A[Capture idea] --> B{Ready to publish?}
B --> C[Publish] : Yes
B --> D[Revise] : No
```

Node IDs must start with a letter and contain no more than 12 letters, digits or underscores. Connectors attach to each symbol's actual outline: delay curves, decision diamonds, terminator ellipses, input/output slants, document edges and database cylinder curves are accounted for. Use `ID[Label]` for the ordinary rounded box shape, `ID[|Subroutine label|]` for a predefined process with double vertical bars, `ID[/Input/output label/]` for a slanted input/output parallelogram, `ID[[Document label]]` for a document with a wavy lower edge, `ID[(Database label)]` for a database/storage cylinder, `ID{Decision label}` for a diamond decision shape, `ID{Delay: description}` for a D-shaped delay, and `ID((Start/end label))` for an elliptical start/end terminator, and `ID{{Preparation label}}` for a hexagonal preparation step. A node's shape is explicit when one of these labelled forms is used; referencing the same node later without a shape leaves its original shape unchanged, while conflicting explicit shapes are rejected. Node and connection labels are plain text, not HTML.
### Gantt timeline

Use `gantt: Title`, optional `section Name` headings, and dated task rows. Each task uses an inclusive calendar range in ISO date format.

```text
gantt: Delivery plan
section Planning
Research: 2026-12-14, 2026-12-16
Design: 2026-12-17, 2026-12-20
section Build
Implementation: 2026-12-21, 2026-12-28
```

Dates must be real calendar dates in `YYYY-MM-DD` format. End dates cannot precede start dates, and each task range is limited to 366 elapsed days. Task names are unique within a diagram. This first version does not support dependencies, milestones, completion percentages, weekends/working-day calendars, date formats other than ISO or Mermaid's full Gantt syntax.

### Entity relationship diagram

Use `erDiagram`, declare entities with `entity Name`, and add one attribute per line as `Name : attribute type`. Relationship lines use one of four cardinality markers at each end.

```text
erDiagram
entity CUSTOMER
CUSTOMER : customerId int
CUSTOMER : name string
entity ORDER
ORDER : orderId int
CUSTOMER ||--o{ ORDER : places
```

Supported cardinality markers are `||` (one), `o|` (zero or one), `|{` (one or more), and `o{` (zero or more). Relationships use the fixed `--` connector; entity declarations must appear before their attributes and relationships. This first version does not support Mermaid key/index annotations, weak entities, identifying relationships or custom layout directives.

### State diagram

Use `stateDiagram-v2` (or `stateDiagram`) followed by one transition per line. The initial and final markers use `[*]`. States can be inferred from transitions or declared with `state ID` and an optional quoted label.

```text
stateDiagram-v2
state "Draft notes" as Draft
state "In review" as Review
[*] --> Draft
Draft --> Review : Submit
Review --> Draft : Request changes
Review --> Published : Approve
Published --> [*]
```

Transitions use `-->` and may have a plain-text label after a colon. This first version supports simple state boxes and transitions only; it does not support nested states, forks/joins, concurrent regions, notes, composite states or the complete Mermaid state syntax.

### Class diagram

Use `classDiagram`, declare each class with `class Name`, and add optional member lines as `Name : member`. A relationship line connects two declared classes.

```text
classDiagram
class Note
Note : +string title
Note : +save()
class Attachment
Attachment : +string fileName
Note --> Attachment : owns
```

Relationships use `-->` for an association, `..>` for a dashed dependency, and `--` for a plain link. Class names, members and relationship labels are plain text; this first version does not parse UML types, visibility rules or generics.

### Mind map

Use `mindmap` followed by one root label and indented child labels. Indent children by exactly two spaces for each level.

```text
mindmap
Brightdesk Notes
  Capture
    Quick ideas
  Organise
    Notebooks
    Sections
  Review
```

The renderer infers the parent/child relationships from indentation. Labels are plain text and are not interpreted as HTML.

### Sequence diagram

Use `sequenceDiagram` followed by one message per line. The supported arrows are `->>` (solid arrow), `-->>` (dashed arrow), `->` (solid line) and `-->` (dashed line).

```text
sequenceDiagram
Alice->>API: Request data
API-->>Alice: Return result
Alice->Bob: Follow up
```

Participant names are plain text. The renderer infers participants from the messages; separate participant declarations are not needed.

### Bar chart

```text
bar: Monthly sales
January: 12
February: 18
March: 15
```

### Line chart

```text
line: Weekly temperatures
Monday: 18
Tuesday: 21
Wednesday: 19
```

### Pie chart

```text
pie: Household budget
"Rent": 60
"Food": 25
"Other": 15
```

Labels may be unquoted when they do not contain a colon. Use quotes for labels that contain a colon.

## Limits in this first version

- Source text is limited to 4,000 characters.
- Flowcharts allow up to 20 nodes and 40 connections; optional plain-text connection labels are limited to 60 characters. Cycles are rejected. Sequence diagrams allow up to 8 participants and 24 messages, with participant names limited to 31 characters and message labels limited to 100 characters. Mind maps allow up to 20 nodes and five child levels below the root, with labels limited to 60 characters. Class diagrams allow up to 10 classes, 8 members per class and 20 relationships. ER diagrams allow up to 12 entities, 8 attributes per entity and 20 relationships. State diagrams allow up to 15 states and 25 transitions; state IDs are limited to 12 characters and labels to 60 characters. Gantt timelines allow up to 12 tasks, 6 sections and 366 elapsed days per task; task and section names are limited to 50 characters.
- Bar, line and pie charts need 2–12 data points.
- Chart labels are limited to 50 characters; titles are limited to 80 characters.
- Numeric values must be non-negative, have no more than three decimal places, and must not exceed 1,000,000,000. Pie values must be greater than zero.
- This is not full Mermaid syntax. Mermaid's conditional-edge notation, subgraphs, task dependencies, Gantt milestones and imported Mermaid blocks are not supported in this increment; simple plain-text labels such as `: Yes` and `: No` are supported on flowchart connections.

## Storage, safety and privacy

Each diagram is stored as validated plain-text source inside the Notes page. The SVG preview is generated locally when the page opens; it is not the authoritative stored content. Saving removes the generated preview and revalidates the source.

The renderer creates SVG elements through DOM APIs and writes labels with text nodes. It does not interpret labels as HTML, load external images, run scripts, fetch remote resources or require a network connection. The page sanitiser retains only a recognised diagram source element whose type agrees with the parsed source. Invalid or unsupported source markup loses its special diagram attributes and remains ordinary text. The Notes export HTML contains the validated text source but excludes the generated preview; the notebook backup retains the source as part of the page record. Printed pages show the rendered graphic and hide the source block and Edit source control.

No NoteCraft code, NoteCraft artwork, diagram runtime, external model, or new npm dependency is bundled for this feature.

## Verification status

Unit and Notes UI integration tests have been added for parsing, bounds, cycles, invalid input, safe SVG text rendering, storage sanitisation, translated labels and the edit workflow. They must run on the exact PR head before this feature is considered verified. Native Windows, macOS and Linux acceptance is also still required.
