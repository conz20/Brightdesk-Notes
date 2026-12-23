# Brightdesk contributor instructions

## Runtime
Use exactly Node.js **26.14.0 LTS**. Do not change the pinned runtime in package.json, .nvmrc, .node-version, .npmrc, the dev container or GitHub Actions without explicit project-owner approval.

## Product scope
Keep the approved catalogue exactly ten Brightdesk products: Pages, Sheets, Decks, Notes, Database, Forms, Lists, Planner, To Do and Workspace. All ten are integrated into the Brightdesk suite and have desktop installer build targets.

Do not add Outlook, OneDrive, Teams or any other unapproved product.

## Product naming
Use each product's actual name on its own (for example, **Brightdesk Pages**). Describe distribution as **desktop installers**.

Do not use the words "standalone" or "app" in customer-facing text, product descriptions, repository names or descriptions, README files, documentation, UI labels, download controls, installer names, release names, workflow names, artwork or progress updates. Replace those terms with the product name or clear desktop-installer wording.

Apply this rule to all ten products and all future product repositories. Rename avoidable internal filenames, functions, variables, comments, tests and workflow identifiers when practical. Keep only framework-required API names or compatibility keys when a change would break runtime behavior or saved data; never display those technical names to customers.

## Product identity
Brightdesk is an independent product. Use original names, source code, interface design and artwork. Do not claim Microsoft affiliation or copy proprietary Microsoft code or assets.

## Distribution
Keep Brightdesk-suite as the complete ten-product desktop suite. Its Product Centre must link to verified desktop installer files for the correct operating system. Each product has a dedicated installer target and can be prepared as a product repository folder from the same tested suite source. Brightdesk-Pages is the only separate product repository currently confirmed to exist. The other nine product folders are not GitHub repositories until GitHub confirms their creation and the source has been pushed. Never describe a prepared folder as a created repository.

## Release safety
Do not claim an installer is ready until its platform build, legal files, checksum verification and release tests have passed. Do not publish a GitHub Release unless the project owner explicitly selects the publish option.

## Interface wording
Brightdesk-Localization holds the wording of every product. Add the words for new features here, in every file of `src/window-words/`; they reach Localization each day by themselves. Do not correct an existing translation here: correct it in Brightdesk-Localization, then run `npm run words:update` and the tests, and open a pull request.

## Offline-first and optional-online build requirement

This is a mandatory acceptance requirement for Brightdesk Notes, not an optional enhancement. Before changing startup, persistence, resource loading or network behaviour, read `docs/OFFLINE_FIRST_OPTIONAL_ONLINE_REQUIREMENTS.md` in full and follow it. The everyday workflows listed for Brightdesk Notes must work with networking disabled. The only approved product-runtime network purposes are official Brightdesk update checks and customer-directed acquisition of approved official language resources, and free fonts a customer chooses from the Brightdesk-Fonts catalogue. Keep customer content on the device, keep local data authoritative, and never introduce accounts, cloud sync, uploads, remote AI, telemetry, analytics or crash reporting. Connectivity loss may disable only the affected optional feature; it must not interrupt local work. Add and run the offline, connection-loss, reconnection and privacy/network-boundary tests in the local contract. Implement working behaviour rather than prototypes, and do not broaden this task into unrelated product changes.
