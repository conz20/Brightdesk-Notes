# Brightdesk Notes

<p align="center"><img src="src/branding/mark.svg" alt="Brightdesk brand mark" width="82" height="82"><br><strong>brightdesk</strong></p>
<p align="center"><img src="src/branding/icons/notes.svg" alt="Brightdesk Notes application icon" width="112" height="112"></p>

<p align="center"><strong>Capture notes, pages, sections, lists and ideas.</strong></p>

<p align="center"><img src="src/branding/previews/notes.svg" alt="Brightdesk Notes workspace design preview" width="100%"></p>

> **Visual example:** This is an original Brightdesk design preview showing the intended desktop workspace. It is an illustrative concept, not a screenshot of a completed release build.

Brightdesk Notes is a dedicated desktop application within the independent Brightdesk Office Suite. It uses the shared Brightdesk design language and opens directly into Notes.

## Shared Brightdesk design standard

This product follows the [Brightdesk visual and interaction standard](https://github.com/connormolloy12/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md) for branding, icon usage, layout, responsive behaviour and accessibility.

## What this product does

Keep notes and ideas together in an organised notebook with pages, sections and lists.

## Desktop installers

| Platform | Installer |
| --- | --- |
| Windows | Windows x64 installer (.exe) |
| macOS | Universal installer (.dmg), package (.pkg) and archive (.zip) |
| Linux | x64 AppImage and Debian package (.deb) |

Installers are built and verified by this repository's release workflow. Publishing a GitHub Release is a separate manual choice and is disabled by default.

The complete ten-product desktop suite remains available from [Brightdesk-suite](https://github.com/connormolloy12/Brightdesk-suite).

## Quality and security

Pull requests and pushes run the product and shared-engine test suite, verify the dependency lock and third-party licences, check release preflight and block high-severity dependency vulnerabilities. The same checks repeat daily. Dependabot checks npm packages and GitHub Actions weekly.

## Run from source

Use Node.js **24.22.2**.

    npm ci
    npm start

To build and verify an installer on its native operating system:

    npm run dist:product:mac
    npm run verify:product:mac

Use win on Windows or linux on Linux instead of mac.

## Project structure

- src/ — Brightdesk desktop renderer and product modules.
- assets/brightdesk-product.svg — original Notes artwork.
- scripts/ — build and release verification tools.
- tests/ — automated product and shared-engine tests.

## Related project

[Brightdesk Office Suite](https://github.com/connormolloy12/Brightdesk-suite) brings all ten approved Brightdesk products together in one desktop installer.

## Identity and licence

Brightdesk is independent and is not affiliated with Microsoft. It uses original product names, code, interface design and artwork. See LICENSE, TERMS_AND_CONDITIONS.txt and THIRD_PARTY_NOTICES.md.

## Professional workspace examples and acceptance

Notes should open into a calm, fast writing environment where capturing and finding information is effortless. The primary example should show a realistic collection of notes, a selected note and readable note content—not an empty dashboard.

### Example workflow

1. Create a note for a meeting or project idea.
2. Add a useful title, formatted text and a short checklist.
3. Find the note using search or its collection/category.
4. Edit the note and confirm the updated content is retained.
5. Reopen the note and verify its content and organisation.

Keep the writing area visually dominant. Use clear note-list hierarchy, readable typography, quiet supporting surfaces and obvious selected, edited and saved states. Avoid clutter and controls that do not perform an action.

Follow the shared [Brightdesk visual and interaction standard](https://github.com/connormolloy12/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md).

### Acceptance checks

- Create, edit, search and reopen workflows behave consistently.
- Empty, selected, modified and saved states are distinct.
- Keyboard navigation, focus visibility and accessible labels are checked.
- Screenshots contain realistic note content and are labelled accurately.
