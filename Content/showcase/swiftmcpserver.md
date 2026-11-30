---
title: SwiftMCPServer: A Swift HTTP Transport Layer for the Model Context Protocol
description: A macOS Swift package that handles MCP framing, HTTP, and auth so that servers built on top of it only have to supply tools, resources, and prompts.
date: 2026-05-12 15:58
lastModified: 2026-11-30
tags: showcase, project, swiftmcpserver, infrastructure, selfReflection
layout: ShowcaseLayout
style: caseStudy
project: Internal Infrastructure
published: true
---

# SwiftMCPServer: A Swift HTTP Transport Layer for the Model Context Protocol

> A macOS Swift package that handles MCP framing, HTTP, and auth so that servers built on top of it only have to supply tools, resources, and prompts.

## Motivation

The Model Context Protocol defines how AI models communicate with external servers — exchanging tools, resources, and prompts over a structured wire format. When I needed to build MCP-compatible servers in Swift, I kept finding the same boilerplate: session management, HTTP transport, authentication plumbing, TLS. None of that is specific to what any given server actually does, so I pulled it into a separate package.

The goal was a clean division of responsibility. Code that owns protocol and transport lives here. Code that owns what a server actually exposes lives elsewhere. A developer building a new MCP server on top of this package should not have to think about framing, HTTP, or auth at all.

## Approach

The package targets macOS and is written in Swift 6.2. The core transport is built on SwiftNIO and SwiftNIO HTTP/2, with TLS handled by SwiftNIO SSL and SwiftTLSKit. Authentication runs through swift-oauth and SwiftOAuthServer. The swift-mcp-sdk provides the protocol layer that this package wraps and exposes over HTTP.

The package defines several targets beyond the main library. `ConformanceServer` and `ConformanceFixtures` exist to verify protocol conformance against expected behavior. `KitSoakServer` runs the implementation under sustained load. `R1ShadowServer` is a separate target I use to test specific edge cases. The test target is `SwiftMCPServerTests`. Documentation is generated via swift-docc-plugin.

A `CLAUDE.md` file captures the development workflow, key rules, and quality gates for the project. I used Claude Code across four sessions — 37 messages, 8 commits — primarily for multi-task work. The sessions each reached their goals, though there were three instances of buggy generated code and one of a misunderstood request that I had to correct.

## Results

The package has shipped 52 releases across roughly eight months of active development, from 1.0.0 through 6.2.0, with 251 commits across 11 branches. The version history reflects a fast iteration pace: major versions 1 through 6 each introduced breaking changes or significant new capability, while minor and patch versions refined behavior and fixed issues.

The conformance targets provide a reproducible way to validate that the implementation behaves correctly against the protocol spec. The soak target gives a way to catch resource or stability issues under load before they appear in dependent servers.

## Decisions

**Separating protocol/transport from application logic.** The core constraint I set at the start was that this package owns the wire, not the application. Everything in the dependency list — NIO, TLS, OAuth — serves that constraint. Dependent servers import this package and implement their domain; they do not reimplement sessions or auth.

**Using SwiftNIO as the networking foundation.** NIO is the standard for non-blocking I/O in Swift server work and integrates cleanly with the SSL and HTTP/2 layers I needed. The alternative would have been URLSession or a higher-level framework, neither of which gives the same control over connection and session lifecycle.

**Maintaining conformance targets as first-class build targets.** Rather than putting conformance checks into the main test target, I kept `ConformanceServer` and `ConformanceFixtures` separate. This makes it possible to run the server against external protocol validators without coupling that to unit tests.

**Version cadence.** The jump from 1.0.0 to 6.2.0 in roughly eight months reflects a project that was evolving alongside the protocol spec and alongside dependent servers that surfaced new requirements. Some of the major version bumps were driven by breaking changes in the MCP SDK or transport layer; some were driven by auth changes. The release history is complete but the changelog detail behind each version is not captured in this document.

**What is unfinished.** There are no design proposals on record — the architecture evolved through direct implementation rather than written specs. That means the rationale for some earlier structural decisions lives in commit messages and the `CLAUDE.md` rather than in a dedicated design document. Whether the current session model is the right long-term abstraction for multi-tenant servers is an open question I haven't resolved.
