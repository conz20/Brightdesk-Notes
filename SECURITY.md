# Security Policy — Brightdesk-Notes

## Supported versions

This is a private Brightdesk source repository. Security fixes are assessed against the current default `main` branch and any release branch explicitly maintained by the project. No external support SLA is promised.

## Reporting a vulnerability

This repository is private. Suspected vulnerabilities must be handled through an owner-approved private route. Do not disclose details in a public issue, pull request, discussion or external service.

Do not include customer documents, personal information, credentials, tokens, signing material or recovery codes in a report. Use synthetic data and the minimum reproduction necessary.

## Access and secret handling

- Collaborator access requires the owner's personal approval for this exact repository and task.
- Use the minimum permission needed; do not grant administration or secrets access by default.
- Never commit credentials, private keys, certificates, recovery codes or session data.
- Keep workflow permissions minimal and never expose secrets to untrusted pull-request code.
- Rotate any credential that may have been exposed; removing it from a later commit is not enough.

## Handling principles

Record the affected file/component, commit or version, impact, mitigation, fix and verification evidence. Preserve audit evidence without copying secret values. Keep this repository private unless the owner explicitly changes its visibility.
