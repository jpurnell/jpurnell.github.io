---
title: SwiftTLSKit: Centralised TLS Configuration for SwiftNIO Servers and Clients
description: A Swift package that consolidates TLS identity, trust, and certificate-reload logic shared across eleven server and client packages into one tested location.
date: 2026-11-30 11:34
lastModified: 2026-11-30
tags: showcase, swifttlskit, selfReflection
layout: ShowcaseLayout
style: caseStudy
project: SwiftTLSKit
published: true
---

# SwiftTLSKit: Centralised TLS Configuration for SwiftNIO Servers and Clients

> A Swift package that consolidates TLS identity, trust, and certificate-reload logic shared across eleven server and client packages into one tested location.

## Motivation

I had TLS configuration duplicated across several SwiftNIO servers and clients. Each copy made the same decisions independently: which files constitute a server identity, what makes those files unfit to use, how a running server accepts a renewed certificate without restarting, and what a client is willing to trust. The copies also shared a silent failure mode — configuration was only attempted `if let certPath, let keyPath`, so supplying one path without the other caused the server to fall back to plaintext without any diagnostic.

I built SwiftTLSKit to hold that logic once: written, tested, and corrected in one place, then consumed as a dependency. The scope is configuration only — no sockets, no event loops, no listener framework.

## Approach

The package targets macOS, iOS, tvOS, and visionOS and is written in Swift with Swift Package Manager tooling at version 6.2. It sits on top of swift-nio, swift-nio-ssl, swift-crypto, swift-certificates, and swift-asn1, and uses swift-docc-plugin for documentation.

Three targets ship in the package: `SwiftTLSKit` (the library itself), `SwiftTLSKitTestSupport` (helpers for consumers writing their own tests), and `SwiftTLSKitTests`.

The CLAUDE.md file defines the development workflow, quality gate, and rules specific to the package. Two Claude Code sessions contributed 37 of the 56 total commits across 62 messages, handling multi-task work. Friction in those sessions was minor: two tool-permission denials, one external blocker, and one wrong approach corrected; outcomes were partially achieved in one session and mostly achieved in the other.

## Results

The package has shipped seven releases — 0.1.0, 0.2.0, 0.2.1, 1.0.0-beta.1, 1.0.0, 1.0.1, and 1.1.0 — across 56 commits from a single contributor between October and November 2026. Eleven packages depend on it: FleetWatch, ijs-dashboard-server, SwiftHTTPService, SwiftPushHub, SwiftDiagnosticsHub, SwiftPenTest, IconquerClient, IconquerServer, IconquerTournament, IconquerCLI, and swiftMoE. Six of those pin `.upToNextMinor(from: "0.2.1")` and four pin `.upToNextMinor(from: "0.2.0")`; the dependency count was confirmed by scanning every `Package.swift` on the machine for the package name rather than checking a hard-coded list.

## Decisions

**A half-configured identity is a hard error.** The previous copies treated a missing key or certificate path as a signal to serve plaintext. SwiftTLSKit treats it as a configuration fault. There is no code path that degrades to unencrypted traffic silently.

**Refusals are typed and name the path, never the contents.** When the package refuses a file — wrong format, expired, missing — the error identifies the path that was rejected. It does not echo file contents into error messages, which matters for key material.

**No "trust anything" case in the client API.** There is no option to disable certificate verification. This was a deliberate omission rather than a deferred feature.

**Configuration only.** Keeping the package free of sockets and event loops means it can be tested without a running server and depended on without pulling in networking behaviour.

**Three packages were expected to adopt SwiftTLSKit and have not.** SwiftMCPServer, SwiftMCPClient, and VaultMCP were named in the original plan. They are present on the machine but have no SwiftTLSKit dependency. Whether they will adopt it is unresolved. An earlier note in the plan said they were not in the workspace; that was wrong and resulted from an incomplete search that only looked in `Tools/` before falling back to a hard-coded name list.
