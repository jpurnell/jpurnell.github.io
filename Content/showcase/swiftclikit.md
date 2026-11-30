---
title: SwiftCLIKit: A Pure Swift Terminal UI Library
description: A two-layer terminal UI framework for Swift 6, covering everything from raw terminal control to a cell-based component system, with an embedded SSH server and no C dependencies beyond system libc.
date: 2026-05-12 15:58
lastModified: 2026-11-30
tags: showcase, project, swiftclikit, infrastructure, selfReflection
layout: ShowcaseLayout
style: caseStudy
project: Internal Infrastructure
published: true
---

# SwiftCLIKit: A Pure Swift Terminal UI Library

> A two-layer terminal UI framework for Swift 6, covering everything from raw terminal control to a cell-based component system, with an embedded SSH server and no C dependencies beyond system libc.

## Motivation

I wanted a Swift-native way to build rich terminal applications — the kind with real layouts, keyboard handling, and interactive components — without reaching for C libraries like ncurses. Most existing options either wrap C, lack Swift 6 concurrency support, or stop at basic ANSI escape sequences. I also wanted SSH support built in, so a terminal app could be served over the network without bolting on a separate process or daemon.

SwiftCLIKit became the answer: a library I could use as a foundation for my own tools, designed from the start for Swift 6 strict concurrency and zero C dependencies beyond what the system libc already provides.

## Approach

The library is organized into two abstraction layers. The low-level foundation handles raw terminal I/O, escape sequence parsing, cursor control, and terminal capability detection. Above that sits a cell-based UI framework — `SwiftGUIKit` — that lets you compose layouts from discrete cells and respond to input events. A SwiftUI compatibility layer, `SwiftGUIKitSwiftUIKit`, bridges the cell model toward SwiftUI concepts for contexts where that makes sense.

The SSH module, `SwiftCLIKitSSH`, embeds an SSH server using `swift-nio-ssh` and `swift-crypto`, so a terminal application can accept remote connections directly. Cryptographic operations route through `swift-crypto` rather than any C crypto library, keeping the zero-C-dependency rule intact.

I used `swift-atomics` for lock-free state in concurrency-sensitive paths. The package targets macOS, iOS, tvOS, watchOS, and visionOS, though the terminal and SSH targets are practically macOS and Linux.

A `CLAUDE.md` file documents the architecture, development workflow, key rules, and quality gate requirements for the project. I used Claude Code for one multi-task session that produced 12 commits across 38 messages; the session log records three instances of buggy generated code and one misunderstood request, all of which I caught and corrected before merging. The session was recorded as fully achieved.

The `DesignTokens` dependency and a `QualityGateDashboard` target — with its own app, dashboard, and test suite — suggest a system for tracking build and test health metrics, though the specifics of what the dashboard surfaces aren't fully documented in the available materials.

## Results

The project has 213 commits from 2 contributors across roughly six months (May to November 2026), with 29 releases from `v0.1.0` through `v3.0.0-beta.1`. The release cadence covers steady minor releases through the v2.x line before moving to the v3.0 beta. Test targets exist for `SwiftCLIKit`, `SwiftCLIKitSSH`, `SwiftGUIKit`, `SwiftGUIKitSwiftUI`, and `QualityGateDashboard`. The library ships with example and playground targets for exploring the API.

The package builds with Swift Tools version 6.2 and enforces Swift 6 strict concurrency throughout the codebase.

## Decisions

**Zero C dependencies.** Keeping the dependency graph to pure Swift and system libc was a deliberate constraint. It eliminates the need to manage C library versions across platforms and keeps Swift Package Manager resolution clean. The tradeoff is that I had to implement more from scratch, particularly around terminal capability detection and SSH cryptography.

**Two-layer abstraction.** Separating the low-level terminal foundation from the cell-based UI layer means the foundation can be used standalone, and the UI layer doesn't have to know about escape sequences directly. This also made it easier to write isolated tests for each layer.

**SSH as a first-class module.** Rather than treating SSH as an afterthought, `SwiftCLIKitSSH` is a proper package target with its own test suite. Embedding it in the same package means the terminal and SSH layers share types directly rather than serializing across a process boundary.

**SwiftUI bridge target.** `SwiftGUIKitSwiftUI` exists, but its role relative to `SwiftGUIKit` isn't fully settled. It's the part of the library I'm least certain about in terms of long-term API direction.

**v3.0.0-beta.1 state.** The v3 beta is the current tip. What specifically changes between v2.8.0 and v3.0 isn't captured in the available project materials, so the scope of the breaking changes — and what will be required to reach a stable v3.0.0 — remains something I haven't documented here.
