# agora-trulience-sdk — Repo Card

> Sample integrating Agora RTC/RTM with the Trulience Avatar SDK in a React web
> app, embedded by iOS and Android native WebView hosts.

## Identity

| Field         | Value                                                          |
| ------------- | -------------------------------------------------------------- |
| Repo          | `BenWeekes/agora-trulience-sdk`                                |
| Type          | `sample-app` (multi-platform: web + iOS + Android)            |
| Language      | React 19 (JS) · Swift (SwiftUI/WKWebView) · Kotlin (Compose/WebView) |
| Deploy Target | Web: Node/Express + PM2 (port 3040); native apps embed the web build |
| Owner         | BenWeekes (maintainer)                                         |
| Last Reviewed | 2026-06-07                                                     |

## L1 — Summaries

The Audience column helps agents prioritise: **Use** = consuming the repo's
functionality, **Maintain** = modifying internals.

| File                                     | Purpose                                              | Audience       |
| ---------------------------------------- | ---------------------------------------------------- | -------------- |
| [01_setup](L1/01_setup.md)               | Environment setup, quick commands, env vars          | Use & Maintain |
| [02_architecture](L1/02_architecture.md) | Three-tier design, webview bridge, data flow         | Maintain       |
| [03_code_map](L1/03_code_map.md)         | Directory tree, module map, "where does X live?"     | Maintain       |
| [04_conventions](L1/04_conventions.md)   | Naming, hook/util patterns, error handling, testing  | Maintain       |
| [05_workflows](L1/05_workflows.md)       | Step-by-step: run web, build native, add an event    | Use            |
| [06_interfaces](L1/06_interfaces.md)     | Native-bridge events, env/URL params, agent endpoint | Use & Maintain |
| [07_gotchas](L1/07_gotchas.md)           | Critical gotchas, tribal knowledge                   | Maintain       |
| [08_security](L1/08_security.md)         | Trust boundaries, tokens, secrets, permissions       | Maintain       |
