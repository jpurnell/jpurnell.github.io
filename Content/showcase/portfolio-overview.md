---
title: Developer Portfolio Overview
description: Cross-project portfolio covering 42 projects and 7601 total commits.
date: 2026-05-13 16:41
lastModified: 2026-11-30
tags: showcase, portfolio, overview
layout: ShowcaseLayout
infographics: none
projects: ApplesoftBASICAppCore, ApplesoftBASICLib, development-guidelines, MLXTest, IconquerAI, IconquerClient, IconquerCLILib, IconquerCore, IconquerGameKit, IconquerMatch, IconquerMCP, IconquerServer, IconquerUI, IJSCore, MCPClient, narbis, org-judgement-corpus, PersonalSiteLib, BoundedIO, ProjectShowcase, QualityGateCore, QualityGateTypes, SearchOperatorCore, swift-security-rules, SwiftCLIKit, SwiftMCPServer, SwiftSVG, WebScraper, SwiftExcelFunctions, CTokenizer, SwiftOAuthCore, BusinessMathMCP, CorpusKit, GeoSEOMCP, SwiftXLSX, SwiftZIP, SwiftWebAuthn, SwiftCLIKitAuth, KEXPPower, DesignTokens, SwiftHTTPService, SwiftTLSKit
published: true
---

# Swift Portfolio: 42 Projects, 7,601 Commits, 2019–2026

> I build Swift libraries and applications across Apple platforms and Linux, working alone with AI assistance, organized around a shared quality gate, design-first workflow, and an evolving set of cross-project rules.

## Overview

My work spans seven years, from a first commit in June 2019 to the most recent in November 2026. The 42 projects fall into several loosely ordered families: a game engine and its surrounding ecosystem (the Iconquer packages), a financial and spreadsheet computation stack (BusinessMath, SwiftExcelFunctions, SwiftXLSX, SwiftZIP), server and protocol infrastructure (SwiftMCPServer, SwiftMCPClient, SwiftHTTPService, SwiftTLSKit), AI tooling (CTokenizer, IconquerAI, BusinessMathMCP), terminal UI (SwiftCLIKit), and supporting utilities (DesignTokens, SwiftWebAuthn, SwiftOAuthCore).

The trajectory visible across the commit history is a move from application-level work toward infrastructure: packages that started as internal helpers (SwiftTLSKit, SwiftHTTPService, SwiftCLIKit) became named, versioned libraries that now serve eleven or more downstream packages each. The MCP work is the most recent axis — SwiftMCPServer, SwiftMCPClient, IconquerMCP, GeoSEOMCP, BusinessMathMCP, and SearchOperatorCore all emerged as that protocol became a viable integration point.

The 212 AI-assisted commits (across 29 Claude Code sessions) are concentrated in infrastructure projects — SwiftHTTPService (35), SwiftTLSKit (37), PersonalSiteLib (35), MCPClient (14), SwiftCLIKit (12) — not spread uniformly, which reflects where the feedback loop between specification and implementation was most active.

## Technical Breadth

All 42 projects are written in Swift. Platform targets span iOS, macOS, tvOS, watchOS, visionOS, and Linux (via SwiftNIO-based servers). The dependency graph covers:

- **Concurrency and networking**: swift-nio, swift-nio-ssl, swift-nio-http2, swift-nio-ssh, swift-nio-extras, websocket-kit, async-http-client
- **Cryptography and identity**: swift-crypto, swift-certificates, swift-asn1, swift-oauth, swift-identity
- **Protocol**: swift-mcp-sdk, the MCP family built on top of it
- **Static analysis**: swift-syntax, indexstore-db (used by QualityGateCore)
- **ML**: mlx-swift (IconquerAI), Metal compute pipelines (CTokenizer)
- **Web and document formats**: vapor, fluent, leaf, stripe-kit, ZIP/XLSX, SVG generation
- **Parsing**: swift-argument-parser, swift-syntax, Yams

The game project (Iconquer) is the most architecturally complete cross-section: pure rules engine (IconquerCore), match orchestration (IconquerMatch), AI agents (IconquerAI), terminal client (IconquerCLILib), WebSocket multiplayer server (IconquerServer), MCP integration (IconquerMCP), SwiftUI presentation (IconquerUI), and a WebSocket client library (IconquerClient) — all as separate packages with explicit dependency contracts.

## Patterns

**One quality gate, applied everywhere.** QualityGateCore (825 commits, 22 releases) is the most-committed single project. It runs SwiftSyntax-based static analysis, enforces a zero-warning build, and gates every commit. 31 of 42 projects carry a CLAUDE.md that references this gate. The gate also checks its own code, and QualityGateTypes exists specifically so the diagnostic types are defined once and shared rather than duplicated between the gate and the corpus that stores its output.

**Design proposals before implementation.** One project is flagged as using a design-first workflow (CTokenizer), and several others cite specific design proposal documents as authorities: SwiftHTTPService references `DesignProposal_SwiftHTTPService.md`; SwiftCLIKitAuth references a named, revision-tracked proposal approved on a specific date. The development-guidelines project encodes this as "Design-First TDD" and serves as the vendored rulebook consumed by the other packages.

**Libraries over applications.** The recurring structural choice is to extract logic into a separate library product and keep the executable or app target thin. IconquerCLILib/iconquer-cli, QualityGateCore/quality-gate CLI, SwiftMCPServer (protocol and transport, not tools), and SwiftHTTPService (routing and middleware separate from the transport) all follow this split. This shows up in the dependency graph: shared packages like SwiftTLSKit, SwiftCLIKit, and DesignTokens appear in eleven or more downstream Package.swift files.

**Telemetry and longitudinal tracking.** The org-judgement-corpus project (2,834 commits, the most of any single project) stores gate telemetry for every run across the portfolio, with daily and weekly Pulse narratives generated from it. IJSCore reads that corpus and feeds summaries back into session start. The pattern is: gate produces structured output, corpus stores it, Pulse derives a narrative, next session starts from that narrative.

**Determinism as a testing constraint.** Multiple projects name determinism explicitly as a design requirement: IconquerCore's RNG is seeded so a TypeScript oracle can drive parity tests; IconquerAI's agents accept explicit seeds for reproducible games; ApplesoftBASICLib carries SwiftDeterminism as a dependency; QualityGateCore and SwiftWebAuthn both depend on SwiftDeterminism. The SwiftDeterminism package appears in the shared ecosystem dependency list.

**Security by construction rather than configuration.** SwiftTLSKit has no "trust anything" case in its client API. SwiftWebAuthn's CBOR decoder refuses everything outside the attestation object subset. SwiftHTTPService refuses ambiguous request targets rather than normalising them. The WebScraper validates URLs against SSRF before any fetch. These aren't listed as features; they're stated as the absence of an option.

## Key Projects

**QualityGateCore** (825 commits, 22 releases) is a SwiftSyntax-based static analysis tool for Swift 6 projects. It exists because lint tools that use regular expressions cannot answer cross-file questions, and because I wanted a gate that could check documentation claims against computed output — not just style. It runs checkers for correctness, concurrency, security, and documentation; supports dated suppression so existing debt is acknowledged rather than hidden; and ships a reusable GitHub Actions workflow. It runs on itself. At 825 commits it has the deepest history of any project I maintain, and QualityGateTypes (10 releases) exists specifically to hold the shared diagnostic types so the gate and the corpus stay on the same schema.

**SwiftMCPServer** (251 commits, 52 releases) implements the Model Context Protocol server with HTTP transport. It exists to separate protocol and transport concerns from tool implementation: a server built on it supplies tools, resources, and prompts without handling MCP framing, HTTP, or auth. At 52 releases it has the most release activity of any project in the portfolio, which reflects how frequently the MCP specification and the downstream consumer packages (IconquerMCP, GeoSEOMCP, BusinessMathMCP, SearchOperatorCore) have driven API changes.

**SwiftCLIKit** (213 commits, 29 releases) is a terminal UI library providing low-level terminal foundation, a cell-based UI framework, and an embedded SSH server module. It exists because the Iconquer CLI, the quality gate CLI, and the OAuth server all needed terminal UI that could also be served over SSH. The SSH module makes it possible to build a terminal app that is accessible remotely without a separate networking layer.

**SwiftHTTPService** (111 commits, 17 releases, 5 Claude Code sessions, 35 AI-assisted commits) is a kit for serving a JSON API over HTTP/1.1 and TLS. It exists to close a repeated gap: routing, middleware, problem details, conditional requests, and TLS configuration were being reproduced across server projects. Its core has no NIO, so routing and middleware are testable without a network. The 35 AI-assisted commits here are the highest concentration in the portfolio, which corresponds to the period when the design proposal was being translated into implementation.

**KEXPPower** (349 commits, 25 releases) is a personal native listener for KEXP 90.3 FM across iOS, iPadOS, macOS, watchOS, tvOS, visionOS, and CarPlay. It exists because I listen to KEXP and wanted a single app that shows the live playlist, plays the stream, and saves songs to Apple Music — shared across every platform I use. At 349 commits it has the second-deepest history in the portfolio, behind the corpus project.

**CTokenizer** (188 commits, 3 releases) is a Swift inference engine for Mixture-of-Experts language models on Apple Silicon. It streams 200GB+ models from NVMe through a custom Metal compute pipeline at approximately 6GB resident memory, with seven GPU optimization paths and an OpenAI-compatible HTTP API. It is the only project flagged as using a design-first workflow, which is documented in its architecture notes under "What We Tried (and What Worked)."

**DesignTokens** (179 commits, 24 releases) holds the design system's values — colour roles, type scale, spacing, chart palette — once, as typed Swift, and generates them for surfaces that cannot import Swift (JSON, CSS). It exists because the same values were being duplicated across SwiftGUIKit, the personal site, and other consumers. The palette is validated for adjacency and colour-vision separation with failures recorded in a conformance ledger rather than silently corrected.

**development-guidelines** (174 commits, 17 releases) is a versioned rulebook for AI-assisted Swift development. It exists to give the rules a single home with version history, so an update is a replacement rather than a merge across 31 consuming projects. Rules that failed in practice are recorded with the failure. It is the upstream authority for the CLAUDE.md files present in 31 of the 42 projects.
