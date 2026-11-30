---
title: SwiftMCPClient: A Swift MCP Client Library
description: A Swift package that implements the Model Context Protocol client specification, connecting Swift applications to MCP servers over HTTP/SSE, WebSocket, and stdio transports.
date: 2026-05-12 15:58
lastModified: 2026-11-30
tags: showcase, mcpclient, infrastructure, selfReflection
layout: ShowcaseLayout
style: caseStudy
project: Internal Infrastructure
published: true
---

# SwiftMCPClient: A Swift MCP Client Library

> A Swift package that implements the Model Context Protocol client specification, connecting Swift applications to MCP servers over HTTP/SSE, WebSocket, and stdio transports.

## Motivation

The Model Context Protocol defines a standard way for AI agents and applications to discover and invoke tools hosted on external servers. When I started this project in March 2026, there was no Swift client library that tracked the spec. I needed something that would work across the platforms Swift targets — server-side Vapor and Hummingbird apps, iOS and macOS applications, CLI tools — without being locked to any one hosting environment.

The initial framing in the MASTER_PLAN was "zero dependencies, Foundation only." That was the aspiration. It didn't hold: each transport I actually shipped required a real dependency — AsyncHTTPClient and NIO for Streamable HTTP, WebSocketKit for WebSocket, swift-crypto and swift-oauth for the OAuth flow. The plan now says this plainly: every dependency maps to a named, shipped feature. What stayed consistent across the whole project was the commitment to Swift 6 strict concurrency — actor-based, fully `Sendable`, no data races — and to spec compliance against the 2024-11-05 MCP specification.

## Approach

The library is structured around a protocol-based transport layer. Each transport (HTTP/SSE, Streamable HTTP, WebSocket, stdio subprocess) conforms to a shared protocol, so the session layer above doesn't need to know which one it's talking to. This also means custom transports can be added without touching the core. The session itself is an actor, which is the mechanism that enforces the Swift 6 concurrency guarantees throughout.

The package has five targets: `MCPClient` (the library), `MCPClientTests`, `MCPExplorer` (a companion tool for exercising a live server), `MCPExplorerTests`, and `MCPDump` (a diagnostic CLI). It targets macOS 14+, iOS 17+, tvOS 17+, and watchOS 10+, and builds with Swift tools version 6.2.

I used Claude Code for one multi-task session that produced 14 of the 131 total commits. That session covered multiple tasks across 25 messages. The friction log recorded 3 instances of incorrect claims, 2 wrong approaches, 2 cases of buggy code, and 2 unverified assumptions — most of which I caught and corrected before merge. The session outcome was recorded as mostly achieved.

The CLAUDE.md file captures the development workflow, key rules, and quality gate that govern the project, which I used to orient both my own work and the Claude Code session.

## Results

The library has shipped 12 releases over roughly eight months, from v0.2.0 through v0.16.1, across 131 commits. The release cadence shows steady incremental work: the jump from v0.4.0 to v0.9.0 and then through the v0.1x series reflects the transport additions and OAuth work landing in sequence. The package is multi-platform and covers the four transport types called out in the spec. `MCPExplorer` and `MCPDump` are included as first-party tools for testing and diagnostics against real servers.

## Decisions

**Accepting dependencies.** The original differentiator was zero dependencies. I traded that for the ability to ship three additional transports and a complete OAuth flow. The current position — minimal, purposeful dependencies, one per feature — is the honest description of what the package actually is.

**Swift 6 strict concurrency from the start.** This constrained every API and implementation decision. It ruled out patterns that would have been simpler to write but would have introduced data races. The actor model for sessions is a direct consequence.

**Protocol-based transports.** Making each transport pluggable meant more upfront interface design, but it's what allows the library to serve server-side, CLI, and app use cases from a single package without conditional compilation sprawl.

**Spec version pinned to 2024-11-05.** The MCP spec is still evolving. Tracking a specific revision keeps the implementation coherent but means there is work to do as the spec moves. That is the main open question: how closely to track future spec revisions and when to increment the major version.

**MCPExplorer and MCPDump as targets in the same package.** These are developer-facing tools rather than library code. Keeping them in the same package made iteration faster but means consumers of the library as a dependency pull in those targets' dependencies unless they're careful with their own target declarations. Whether to split them into a separate repository is unresolved.
