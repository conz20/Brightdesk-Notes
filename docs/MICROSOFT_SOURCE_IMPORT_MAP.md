# Microsoft source import map — Brightdesk Notes

This document records the Microsoft-published source material being acquired for Brightdesk Notes. It distinguishes reusable source code from documentation, Office-hosted samples and cloud APIs that are not compatible with Brightdesk's offline desktop requirements.

## Microsoft-first shared source

- Fluent UI Web Components: https://github.com/microsoft/fluentui/tree/master/packages/web-components (MIT; the source snapshot in `src/vendor/microsoft/fluentui-web-components/button/SOURCE_SNAPSHOT.md` contains copied button implementation files and the full licence notice).
- Open XML SDK: https://github.com/dotnet/Open-XML-SDK (MIT; Word, Excel and PowerPoint Open XML processing source; .NET/C#, so not wired into this Electron/Node runtime yet).
- Office Add-in samples: https://github.com/OfficeDev/Office-Add-in-samples (published JavaScript examples, but many require the actual Microsoft Office host).
- Microsoft Office technical specifications: https://learn.microsoft.com/en-us/openspecs/office_standards/ (format and protocol specifications, not proprietary application source code).

## Product-specific source assessment

### Brightdesk Pages
Microsoft Open XML SDK (WordprocessingML / OPC) and OfficeDev Word OOXML sample code. The SDK is MIT-licensed and its C# implementation can be evaluated for a local helper or later port; Office add-in samples require a Word host and are reference-only for Brightdesk.

### Brightdesk Sheets
Microsoft Open XML SDK (SpreadsheetML / OPC) and OfficeDev Excel samples. Use the published source/specifications for workbook, worksheet, styles, shared strings and relationships; do not rely on Office.js or Microsoft Graph at runtime.

### Brightdesk Decks
Microsoft Open XML SDK (PresentationML / OPC) and OfficeDev PowerPoint samples. Use the document-format code and examples as references for slides, layouts, themes and relationships; Office-hosted add-in samples are not standalone runtime code.

### Brightdesk Notes
Microsoft OneNote has published API samples, but the older OneNote sample repository is archived and the service examples require Microsoft account/cloud access. Preserve the Fluent UI source only; do not add cloud sign-in or OneNote service dependencies to Brightdesk Notes.

### Brightdesk Database
Microsoft has not published the complete Access desktop database engine source. Access documentation and format/API references can inform compatibility, but Microsoft does not provide an engine to copy into Brightdesk Database. Keep any future local database engine offline and independently licensed.

### Brightdesk Forms
Microsoft does not publish the complete Microsoft Forms application source. Graph/Forms APIs are remote service interfaces, not an offline form-builder engine. Use Fluent UI controls as reusable building blocks; do not add Microsoft account or cloud dependencies.

### Brightdesk Lists
Microsoft Lists/SharePoint examples and Graph APIs are tied to hosted Microsoft services. They are not a local/offline list application source. Use Fluent UI controls as UI building blocks and build local list storage and filtering without Graph or SharePoint dependencies.

### Brightdesk Planner
Microsoft Planner examples and Graph APIs operate against the Planner service and require network authentication. They cannot be used as the offline Brightdesk Planner engine. Keep them as reference-only; use the copied Fluent UI controls as local UI building blocks.

### Brightdesk To-Do
Microsoft To Do samples and Graph APIs are service-backed and require Microsoft account/cloud connectivity. They are not the source code for a local task manager. Preserve the offline product boundary and use Fluent UI components only as local UI building blocks.

### Brightdesk Workspace
Microsoft Fluent UI Web Components is the most direct reusable Microsoft source for this product: a framework-agnostic component library for web interfaces. The copied button source is a starting snapshot; complete FAST dependencies and integration tests are still required.

## Integration safeguards

- Keep all Brightdesk products fully local/offline. Do not add Microsoft Graph, SharePoint, OneNote service calls, account sign-in, Microsoft-hosted CDNs or telemetry.
- Preserve upstream MIT copyright and licence notices with every copied source file.
- Do not copy Microsoft's proprietary Word, Excel, PowerPoint, Access, OneNote or other unreleased application source. Microsoft's complete proprietary desktop application source is not publicly available.
- Do not copy Microsoft trademarks, product icons, fonts or proprietary assets into Brightdesk branding.
- The Fluent UI source preserved on this repository's main branch is a preserved upstream snapshot only. It is not yet wired into the renderer. FAST dependencies, local bundling, Brightdesk theming, accessibility checks and tests must be completed before runtime use.
- The Open XML SDK is a separate .NET codebase. It must not be added as an untested runtime dependency or bundled with these Electron products without a compatible local integration and full licence review.


## Source files preserved in this repository

The following Microsoft Fluent UI Web Components source families are copied as original files under `src/vendor/microsoft/fluentui-web-components/`:

- **Button:** base class, component class, options, CSS styles and HTML template.
- **Checkbox:** base class, component class, options, CSS styles and HTML template.
- **Dialog:** component class, options, CSS styles, HTML template and definition.
- **Menu:** component class, options, CSS styles, HTML template and definition.
- **Menu item:** component class, options, CSS styles, HTML template and definition required by the menu.
- **Text input:** base class, component class, options, CSS styles and HTML template.
- The shared `LICENSE` file carries Microsoft's MIT licence. Component-level `SOURCE_IMPORT.md` / `UPSTREAM.md` notes point to the upstream source and record dependency and integration constraints.

The Microsoft source search did not find a complete public source tree for the corresponding Microsoft application. The published samples and APIs are recorded above as references, not treated as offline application source.

**Integration status:** The Fluent UI source snapshot is committed to `main` in commit [`b78ee2a`](https://github.com/conz20/Brightdesk-Notes/commit/b78ee2a0522529d2dd0b8d9a7d21ad5cb16a7e69). It is not wired into Brightdesk Notes' runtime. FAST dependencies, local bundling, Brightdesk theming, accessibility checks and product tests are required before use. No Open XML SDK or Power Fx source is imported in Notes. No cloud APIs, CDNs or Microsoft accounts were added.
