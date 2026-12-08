# Brightdesk Notes desktop installers

This repository builds desktop installers for **Brightdesk Notes** only.

## Customer installation

Customers install Brightdesk Notes using the installer for their operating system. Node.js is a development and build tool only; customers do not need it installed.

## Development and build tools

Use Node.js **26.14.0 LTS** for development and automated checks. Electron **45.6.1** is the desktop runtime, and electron-builder **26.18.1** prepares the installers.

## Installer commands

Build on the GitHub-hosted runner for the intended operating system:

- Windows: `npm run dist:product:win` (NSIS `.exe`)
- macOS: `npm run dist:product:mac` (`.dmg`, `.pkg`, `.zip`)
- Linux: `npm run dist:product:linux` (`.AppImage`, `.deb`)

Run the matching verification command after each build:

- Windows: `npm run verify:product:win`
- macOS: `npm run verify:product:mac`
- Linux: `npm run verify:product:linux`

The verifier checks that the expected Notes installer files exist, are non-empty and have SHA-256 checksums.

## GitHub Actions

Pull requests and main-branch changes run quality checks on GitHub-hosted Ubuntu. Installer builds run only after the repository owner manually requests them from GitHub Actions on `main`. Windows, macOS and Linux use their matching GitHub-hosted runners. The build option is off by default, and completed installers are uploaded as temporary workflow artifacts.

Customer release publishing is separate, disabled by default and restricted to an owner-triggered run on `main`. It requires the explicit release approval input and all three platform builds to pass. No self-hosted runner or personal computer is required.

Build configuration does not prove that installers have already been built, installed, upgraded or removed successfully.
