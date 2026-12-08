# Brightdesk Notes desktop installers

This repository builds desktop installers for **Brightdesk Notes** only.

## Customer installation

Customers install Brightdesk Notes using the installer for their operating system. Node.js is a development and build tool only; customers do not need it installed.

## Development runtime

The automated installer workflow pins Node.js **24.22.2**, matching the repository's `.node-version` file and `package.json` engine requirement. The workflow checks the exact runtime and lockfile before installing dependencies.

## Installer commands

Build on the operating system for which the installer is intended:

- Windows: `npm run dist:product:win`
- macOS: `npm run dist:product:mac`
- Linux: `npm run dist:product:linux`

Run the matching verification command after each build:

- Windows: `npm run verify:product:win`
- macOS: `npm run verify:product:mac`
- Linux: `npm run verify:product:linux`

The verification checks confirm the expected Brightdesk Notes installer files exist, are non-empty and have SHA-256 checksums.

## GitHub Actions

The normal product quality workflow handles pull-request and main-branch checks. The separate desktop installer workflow starts only when explicitly requested from GitHub Actions. It first runs the Notes quality checks on GitHub-hosted Ubuntu. When the build option is selected, it creates the configured formats on GitHub-hosted Windows, macOS and Linux runners:

- Windows NSIS installer: `.exe`
- macOS: `.dmg`, `.pkg` and `.zip`
- Linux: `.AppImage` and `.deb`

Installer files are uploaded as temporary GitHub Actions artifacts. They are not automatically published as customer downloads. Publishing is separately gated to an owner-approved workflow dispatch from the `main` branch after all platform builds and verification checks pass.

The workflow does not request a self-hosted runner or personal computer. Build configuration does not prove that installers have already been built, installed, upgraded or removed successfully.
