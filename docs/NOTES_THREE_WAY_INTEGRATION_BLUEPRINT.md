# Brightdesk Notes — three-way OneNote and GridCraft integration

**Reviewed:** 14 December 2026  
**Product:** Brightdesk Notes  
**Master application:** Brightdesk Notes  
**Connected references:** Microsoft OneNote and GridCraft  
**Status:** Implementation in a review branch; runtime and cross-platform acceptance are still required.

## The decision

**Brightdesk Notes is the centre of the three-way integration.** It owns the application, user interface, notebooks, pages, storage, identity and final experience.

The three participants have distinct roles:

1. **Brightdesk Notes** — the main notebook application and integration hub.
2. **Microsoft OneNote** — the Microsoft-familiar notebook workflow and local-file compatibility target.
3. **GridCraft** — the spreadsheet connection, including its cell notes, threaded comments and workbook context.

This is a hub-and-spoke integration. OneNote and GridCraft do not connect directly to each other; each communicates with Brightdesk Notes through the supported boundary for that product. Brightdesk Notes must feel very similar to Microsoft OneNote while retaining Brightdesk's own name, branding, colours, fonts, icons and product identity.

GridCraft is a spreadsheet application with cell notes and comments, not a separate notebook application named “GridCraft Notes”. The third connection therefore uses GridCraft's actual workbook-notes and comments features.

## The connected experience

```mermaid
flowchart TD
    ON["Microsoft OneNote<br/>Local notebook files and familiar workflows"]
    GC["GridCraft<br/>Open workbooks, cell notes and threaded comments"]
    BD["BRIGHTDESK NOTES<br/>Master application and Microsoft-like interface"]
    OI["Local OneNote importer<br/>Inspect · preview · validate · confirm"]
    GI["Authenticated GridCraft bridge<br/>Loopback only · token challenge"]
    MODEL["Brightdesk notebook and page model"]
    STORE["Brightdesk local storage and backups"]
    UI["Brightdesk ribbon · notebooks · sections · pages"]
    ON --> OI
    OI --> MODEL
    GC <--> GI
    GI <--> BD
    BD <--> MODEL
    MODEL <--> STORE
    MODEL <--> UI
```

The shared Brightdesk model remains the source of truth for Brightdesk notebooks. GridCraft remains the source of truth for its workbook values and cell comments. The local OneNote importer converts selected source files into a new Brightdesk notebook.

## Microsoft OneNote — familiar workflow and local notebook import

The design reference is intentionally close to OneNote's everyday experience:

- A familiar Microsoft-style ribbon with clearly grouped commands.
- Notebook navigation and expandable section groups on the left.
- Visible horizontal section tabs.
- A page list with nested pages.
- A large, uncluttered note-editing canvas.
- Familiar formatting, insertion, drawing, context-menu and keyboard patterns.
- Consistent spacing, typography, accessibility and polish.

The implementation must keep Brightdesk's own visual identity and original assets.

The existing Notes foundation branch contains a local import route for **.one** section files and **.onetoc2** notebook indexes. It stages a private local copy, inspects the file, creates a preview, asks for confirmation and converts supported content to the Brightdesk notebook model. The original source is not modified. Existing notebooks are not silently overwritten.

The importer does **not** connect to the running OneNote application, Microsoft Graph, OneDrive or SharePoint. A native OneNote writer is not proposed. **.onepkg** remains deferred until a separately secured archive-extraction path is implemented and tested.

This means the OneNote leg is a reliable local-file compatibility path, not a claim of live, two-way OneNote desktop synchronisation.

## GridCraft — live, same-device workbook-notes connection

The new Brightdesk connector uses GridCraft's documented control protocol rather than copying the complete GridCraft Rust/egui application into Brightdesk Notes. This keeps the Brightdesk application native to its existing Electron/JavaScript architecture while using GridCraft's supported commands.

### Connection discovery and security

GridCraft publishes an `agent-connection.json` file in its settings directory while its authenticated agent connection is enabled:

- Windows: `%APPDATA%\GridCraft`
- macOS: `~/Library/Application Support/GridCraft`
- Linux: `$XDG_CONFIG_HOME/gridcraft`, or `~/.config/gridcraft`

The connection file supplies the loopback port and the path to a separate `agent-control.token` file. The token is not stored in the connection JSON.

Brightdesk Notes:

1. Reads only the expected connection file and token file in the GridCraft settings folder.
2. Rejects symbolic links, unexpected token-file paths, unsupported connection versions, malformed tokens and overly broad POSIX token permissions.
3. Connects only to `127.0.0.1`; it does not accept a user-supplied host or remote URL.
4. Performs GridCraft's documented HMAC-SHA256 challenge handshake. The token itself is never sent over the socket.
5. Keeps token handling in Electron's main process. The renderer receives only the result of the requested workbook operation.
6. Opens a fresh authenticated control session for each operation and never silently retries a write after a transport failure.

The user must first open GridCraft and enable its supported authenticated agent connection (the Craft/ArtCraft Launcher setting, where available). If GridCraft is closed or that connection is disabled, Brightdesk reports that it is not connected. There is no hidden service or cloud relay.

### Supported workbook operations

The Brightdesk Notes panel is designed for deliberate, user-selected operations:

| Direction | Operation |
|---|---|
| GridCraft → Brightdesk Notes | List open workbooks. |
| GridCraft → Brightdesk Notes | Read a selected cell's value, displayed text, formula and cell note/comment. |
| Brightdesk Notes → GridCraft | Add a classic cell note to a selected cell, after confirmation. |
| Brightdesk Notes → GridCraft | Add a threaded cell comment to a selected cell, after confirmation. |
| Future, separately tested | Reply to comments, resolve threads and attach persistent workbook/cell references to Brightdesk pages. |

Workbook identifiers come from GridCraft's open-window list. The user chooses the workbook and supplies a worksheet name (optional) and a cell reference. Brightdesk does not scan or copy an entire workbook, change cell values, save files, or delete comments as part of this connector.

GridCraft remains the authority for spreadsheet data. Brightdesk Notes remains the authority for its own notebook content.

## What the three-way connection does — and does not mean

- **OneNote → Brightdesk Notes:** local, preview-first notebook import.
- **GridCraft ↔ Brightdesk Notes:** authenticated same-device access to selected workbook cell notes and comments, while GridCraft's connection is enabled.
- **Brightdesk Notes:** holds the familiar notebook interface and its own data, and coordinates the supported exchange paths.
- **OneNote ↔ GridCraft:** no direct connection. Brightdesk Notes is the hub.

The connector does not claim native OneNote write-back or live OneNote desktop synchronisation. Full three-product, real-time, bidirectional communication is not available from the documented OneNote local interface while the product remains offline-first and independent of Microsoft cloud services. The supported integration above is the honest, useful connection the applications can provide today.

## Brightdesk product protections

- Free forever: no subscriptions, trials, paid tiers or customer-account requirement.
- Offline-first: ordinary notebook work continues without a network connection.
- No OneDrive, Dropbox, SharePoint, Microsoft Graph or third-party cloud dependency.
- No advertising, telemetry, tracking or external AI processing of notebook content.
- No uploading private notes or workbook contents.
- No automatic overwrite of existing Brightdesk notebooks.
- No remote connection to GridCraft. The control channel is loopback-only and authenticated.
- No direct file access through GridCraft's control protocol beyond its own documented agent-folder permissions.
- Brightdesk's own branding, fonts, icons, assets and product decisions remain in control.

## Implementation record

The GridCraft implementation is being developed on `feat/notes-gridcraft-bridge-2026-12-14`, based on the current Notes foundation review branch. It adds:

- `src/notes-gridcraft-bridge.js` — settings discovery, token validation, local challenge authentication and the constrained workbook/cell operations.
- Electron main-process IPC handlers — sender checks, Notes-only scope and a native confirmation before writing a note or comment.
- Preload methods — narrowly scoped calls; no token or raw socket is exposed to the renderer.
- A collapsible GridCraft panel in the Notes navigation — connect, choose an open workbook, read a cell/note, add a cell note or add a threaded comment.
- English, French, German and Spanish interface labels.
- `tests/notes-gridcraft-bridge.test.js` — authentication, protocol, settings-path and input-validation tests.

The existing OneNote importer remains in the Notes foundation branch. The branch implementation is not yet proof of a successful connection to an installed GridCraft app. Automated execution, native Windows/macOS/Linux packaging and live acceptance with GridCraft running are still required.

## Verification and release gates

Before this integration is treated as complete:

1. Run the focused GridCraft bridge tests and the full Notes test suite on the exact review-branch head.
2. Test successful and failed challenge authentication against a running GridCraft instance.
3. Verify workbook selection, cell reads, classic-note creation and threaded-comment creation on a disposable workbook.
4. Verify that cancelling the native confirmation makes no GridCraft change.
5. Verify a missing, disabled, closed or stale GridCraft connection fails safely.
6. Verify a malicious or malformed connection file and unsafe token-file path are rejected.
7. Verify OneNote import remains local, preview-first and does not affect existing notebooks.
8. Complete Windows, macOS and Linux application builds, install/upgrade/uninstall checks and accessibility review.

The branch and any pull request remain draft and unmerged until those checks and the user's separate approval. No release is authorised by this document.
