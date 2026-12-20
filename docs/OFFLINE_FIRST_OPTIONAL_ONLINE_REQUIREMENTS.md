# Brightdesk Offline-First and Optional-Online Build Contract

**Status:** Mandatory product requirement and implementation acceptance contract.  
**Applies to:** Brightdesk Pages, Sheets, Decks, Notes, Database, Forms, Lists, Planner, To Do and Workspace.  
**Canonical owner:** Brightdesk-suite.  
**Local repository:** Brightdesk-Notes. This is the matching local copy so the build agent can apply the contract without relying on another repository being open.

## 1. The rule

**Brightdesk must be fully useful without an internet connection. Internet is an optional extra, never a requirement for ordinary work.**

Offline is the normal operating baseline, not a reduced/demo mode. A customer must be able to install and launch the product, create work, edit it, save it, close it, reopen it and continue working while disconnected.

The application must not wait for the network at startup, require an account, lock core screens, block saving, or disable local features because an online service cannot be reached.

When internet is available, only the explicitly approved optional operations in section 4 may use it. When the connection disappears, ordinary work continues. When it returns, the optional operation becomes available again without a restart, data loss or interruption to an active task.

This contract is a build requirement, not a statement that any feature has already passed testing. The product repository must prove its own implementation with code, tests and platform evidence.

## 2. Everyday work that must operate offline

The following must work with network access physically disabled and on a clean installation:

- Launching the product, opening its interface, navigating, menus, settings and help already bundled with the product.
- Creating, editing, organising, saving, closing, reopening and deleting the product's local work.
- Searching local files, notes, records, lists, projects and other locally stored content.
- Autosave, undo/redo where provided, local version history, recovery and restart after an interrupted session.
- Importing, validating, processing and exporting supported local files using installed product capabilities.
- Using bundled or already-installed fonts, dictionaries, spelling data, locale data and other resource packs.
- Where a product provides speech, dictation, transcription or another on-device language feature, using its supported local model and runtime fully offline. Model files and runtime dependencies must ship locally with the product; microphone audio and recognised text must remain on-device.
- Where a product provides speech, dictation, transcription or another on-device language feature, using its supported local model and runtime fully offline. Model files and runtime dependencies must ship locally with the product; microphone audio and recognised text must remain on-device.
- Using local calculations, local indexing, local media handling and other processing that the product advertises as available.
- Opening the product directly from its own installed desktop entry. The Suite is not needed for the product to open or keep working.

No essential interface code, stylesheet, icon, font, application resource, JavaScript/WASM/Rust runtime, schema, help content or core model may be fetched from the internet at runtime. Ship the required runtime assets locally with the product or make the feature clearly optional.

A clean offline installation must not need to contact a server to initialise a profile, create a data directory, migrate a database, generate a licence token or unlock the product.

## 3. Required local data behaviour

Each product owns its own domain data and local persistence. Customer content stays on the user's device.

- Treat the local product store and local files as authoritative. Network availability must never determine whether a save is accepted.
- Save safely. Use atomic replacement, transactions, journaling or an equivalent mechanism so interrupted writes do not destroy the last known-good data.
- Keep schemas and migrations versioned. Migrations must run locally, without a server, and must preserve existing customer data.
- Autosave and recovery must not depend on a cloud queue, remote database or background service.
- Keep temporary work, indexes, previews and caches local and bounded. A cache is not the authoritative copy of a document or record.
- A failed import, export, edit, resource download or update must not overwrite or corrupt existing customer work.
- User-selected documents, notes, spreadsheets, presentations, images, recordings, database records, form responses, tasks and other content must never be included in a request to an online service.
- Do not add cloud storage, cloud synchronisation, online collaboration, remote AI processing, customer-content upload, server-side search or account-based storage.

If a local resource is missing, use an installed fallback or show a feature-specific explanation. Never make the entire product unusable.

## 4. The only approved online operations

Customer-facing product runtime network access is limited to these purposes:

| Optional operation | Allowed behaviour | Must not do |
| --- | --- | --- |
| Official Brightdesk update check | Contact official Brightdesk update locations to check whether an approved update exists. Any download/install must follow the existing approved update and integrity process. | Upload documents, usage history, identifiers, settings or diagnostics; block startup or saving. |
| Approved official language resources | Let the customer obtain an approved language, spelling or localisation resource from an official Brightdesk-controlled location. Verify provenance and integrity, install it locally and make it usable offline thereafter. | Download from arbitrary hosts, send customer text for translation or upload documents, notes or typed content. |
| Free font a customer chooses | Load a font only when the customer picks it or opens their own work that uses it, download one only when they click its cloud, and check for new fonts only when they ask. Use only the addresses in the Brightdesk-Fonts catalogue, refuse redirects, check the size and SHA-256 of every file, then use it completely or not at all. A downloaded font works offline afterwards. A font used online without downloading is kept in memory only and loads again next time. Approved by the project owner on 20 December 2026. | Load fonts just because the product opened; use any other address; supply Microsoft's proprietary fonts; make editing, saving or opening wait for a font; send any customer content. |

This is a strict allowlist. No other customer-runtime network operation is authorised by this contract. Do not add third-party APIs, remote AI, remote fonts other than the customer-chosen downloads in the table above, content delivery for essential UI, external search, cloud databases, telemetry, analytics, advertising, crash reporting, remote logging or usage tracking.

Resource retrieval must use the approved Brightdesk resource-delivery and integrity mechanism. Check the exact source, manifest/signature or approved hash, size limits and resource version before installation. Stage to a temporary local location, validate completely, then install atomically. A failed or interrupted download must leave the previously installed resource intact.

Do not start compulsory downloads on first launch. Resource acquisition is optional and user-directed. Once installed, the resource must continue working when offline.

An online feature must not silently send the current document, selection, text, record, response, media, filename, local path or any other customer data. No customer data is needed for update checks or language-pack acquisition.

## 5. Connection-loss and reconnection behaviour

Connectivity is a property of an individual optional feature, not a global application mode.

- Never gate core navigation, editing, saving, calculations, local search, local processing or recovery on a global `isOnline` check.
- Use bounded connection timeouts and cancellation. A DNS failure, refused connection, unavailable host, timeout or lost connection must end the optional request cleanly.
- Do not use endless retries, tight polling or retry loops that consume CPU, block the interface or delay local work.
- When an optional operation cannot run, disable or explain only that operation. State plainly which feature is unavailable and that local work remains available.
- Preserve the customer's current screen, unsaved edits, selected records and pending local operations when an online request fails.
- When connectivity returns, make the optional action available again. Retry only a safe, idempotent check automatically; do not silently repeat a download, install, submission or other user-directed action.
- Never require an application restart to recover optional update-check or language-resource availability.

Do not display alarming whole-product warnings for a normal offline condition. The interface should make it clear that the product is working and only a specific optional online operation is unavailable.

## 6. Product-by-product offline acceptance

Every product must pass the shared requirements above and the following domain checks:

| Product | Everyday work that must pass without internet |
| --- | --- |
| **Brightdesk Pages** | Create, edit, format, save, close, reopen and recover local documents; use installed fonts, spelling and language resources. |
| **Brightdesk Sheets** | Create and edit workbooks; save and reopen them; calculate formulas; sort, filter and work with tables and charts locally. |
| **Brightdesk Decks** | Create and edit presentations; change slide layouts and content; use locally available media; save, reopen and present locally. |
| **Brightdesk Notes** | Create and organise notebooks, sections and pages; edit, save, reopen and search local notes and attachments. |
| **Brightdesk Database** | Create local tables, fields and records; query, sort, filter and search local data; save, reopen and recover it. |
| **Brightdesk Forms** | Build and edit forms; validate and collect responses locally; view, manage, save and export local responses. |
| **Brightdesk Lists** | Create and edit lists, columns and records; sort, filter, search, save and reopen local lists. |
| **Brightdesk Planner** | Create and manage local projects, plans, boards, schedules, priorities and progress; preserve them through restart. |
| **Brightdesk To Do** | Create and organise tasks, due dates and priorities; save and reopen tasks; use supported local reminders without a server. |
| **Brightdesk Workspace** | Create and manage local project pages, notes, tasks, checklists and resources; search, save, reopen and recover the workspace locally. |

A product may have a feature that is not listed here, but its ordinary local equivalent must not be made internet-dependent. Do not represent an online-only operation as a core capability.

## 7. Required implementation approach

Before making changes, the implementation agent must inspect the product's current startup path, persistence layer, file/resource loading, update checks, language-resource handling, network libraries and existing tests. Record every runtime network call and classify it as either one of the three permitted operations or an unauthorised dependency to remove or replace.

Then:

1. Make startup, first-run setup, core UI and local persistence independent of network access.
2. Make all advertised everyday workflows use local processing and local resources.
3. Isolate each permitted online operation behind a small feature-specific service with strict official-host allowlisting, timeout, cancellation and integrity checks.
4. Provide an installed-resource fallback and clear feature-level offline state.
5. Preserve current customer data, schemas and file compatibility. Use safe migrations if storage changes are necessary.
6. Add tests before calling the behaviour complete. Tests must demonstrate both network-disabled operation and recovery after connectivity returns.
7. Keep implementation claims honest: distinguish implemented, locally tested, CI-tested, platform-tested and not yet verified.

Do not redesign unrelated features, broaden product scope, add new customer products or change unrelated architecture as part of this work. Make only the changes needed to satisfy this offline-first/optional-online contract.

## 8. Mandatory acceptance tests

A product is not accepted as offline-first merely because it has local storage or an `offline` label. The following tests are required:

### A. Clean offline launch
- Install or prepare the product with network access disabled.
- Launch it from its own desktop entry.
- Confirm first-run initialisation, local data directories, core UI, navigation and settings work without waiting for a network request.

### B. Full local-work cycle
- Create representative product data.
- Edit it, save it, close the product, relaunch and reopen the data.
- Verify values and formatting are preserved.
- Repeat after an application restart and after an interrupted-save/recovery test where supported.

### C. Domain workflows
Run the product-specific checks in section 6 with networking disabled. Include local search, local processing and relevant import/export operations.

### D. Connection failure during use
- Start with the product online, then disconnect during use and while an optional request is pending.
- Confirm that local editing and saving continue.
- Confirm a failed request does not corrupt data, freeze the interface or dismiss work.
- Confirm only the relevant optional feature reports unavailable.

### E. Reconnection
- Restore connectivity without restarting the product.
- Confirm the optional action becomes available again.
- Confirm local work is unchanged.
- Confirm no non-idempotent action or resource download is repeated without the customer's direction.

### F. Network and privacy boundary
- Instrument or block outbound requests during tests.
- Verify the only attempted runtime destinations are the official Brightdesk update locations, the approved official language-resource locations and, only after a customer chooses a font or asks for new ones, the addresses in the Brightdesk-Fonts catalogue.
- Verify ordinary document, spreadsheet, slide, note, record, response, task and workspace content is never sent.
- Verify no telemetry, analytics, advertising, crash upload, cloud sync, account or remote-AI request is made.
- Verify the product does not fail when all non-allowlisted network destinations are blocked.

### G. Installed resources
- Install or bundle the required baseline fonts, dictionaries, locale data and language resources.
- Disconnect networking and confirm installed resources remain available.
- Test an unavailable optional language resource and confirm a usable local fallback or clear feature-specific limitation.

### H. Platform evidence
Run the relevant offline checks on Windows, macOS and Linux. Record the exact repository commit, test command, platform and result. A test on one operating system is not evidence for the others.

## 9. Definition of done

A product meets this contract only when:

- Clean offline launch succeeds.
- All everyday workflows listed for that product work offline.
- Local saves, reopen, recovery and migrations pass.
- Loss of connection does not interrupt or lose local work.
- Reconnection restores only the approved optional features.
- Runtime network access is restricted to the three approved purposes.
- No customer content leaves the device.
- Installed resources work offline.
- Windows, macOS and Linux evidence is recorded, with any untested platform clearly marked outstanding.

A design document, checkbox, mock-up, code stub or passing unit test alone is not completion. The working product and its offline acceptance evidence are required.

## 10. Portfolio authority

This document makes the existing local-first and network restrictions in the [Brightdesk Portfolio Charter](BRIGHTDESK_PORTFOLIO_CHARTER.md) testable. It supplements, and does not weaken, that charter or the [Local Media and Background Work](LOCAL_MEDIA_AND_BACKGROUND_WORK.md) architecture baseline. Where another instruction appears to allow broader network use, this contract and the portfolio charter take precedence unless the portfolio owner explicitly changes the rule.
