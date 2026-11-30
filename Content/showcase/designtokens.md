---
title: DesignTokens: A Swift Package That Holds Design System Values Once and Generates Outputs for Every Surface That Can't Import Swift
description: A single-source-of-truth design token library written in typed Swift, with generated JSON and CSS outputs kept honest by a test that fails when any generated file drifts from its checked-in copy.
date: 2026-11-30 11:33
lastModified: 2026-11-30
tags: showcase, designtokens, selfReflection
layout: ShowcaseLayout
style: caseStudy
project: DesignTokens
published: true
---

# DesignTokens: A Swift Package That Holds Design System Values Once and Generates Outputs for Every Surface That Can't Import Swift

> A single-source-of-truth design token library written in typed Swift, with generated JSON and CSS outputs kept honest by a test that fails when any generated file drifts from its checked-in copy.

## Motivation

Every app and library I maintain — SwiftGUIKit, BusinessMath-UI, BusinessMathCharts, WineTaster, Spinner — shares the same set of design values: colour roles, a type scale, spacing, rule weights, a grid, corner radii, and a chart palette. Before this package, those values lived in multiple places and drifted apart. The Ignite site, slide generators, spreadsheet generators, and a Tumblr paste block also need the same values, but none of them can import Swift.

The goal was to hold every value once, as typed Swift, and produce whatever format each downstream surface needs. The compiler becomes the first line of enforcement; the test suite is the second.

## Approach

The core library (`DesignTokens`) is Foundation-only. That's a deliberate constraint, not a limitation: keeping SwiftUI out of the core means the package builds on macOS, iOS, tvOS, and visionOS, and is expected to build on Linux. A shell script (`scripts/check-platforms.sh`) checks the first four; watchOS is not yet verified.

The package is structured into several targets. `DesignTokensSwiftUI` layers SwiftUI resolvers on top of the core — Apple's own system colours are resolved there, not stored as `Color` values in the token data itself. `DesignTokensChrome` handles the generation side. The `design-tokens` command-line tool and `swiss-gallery` / `skins-gallery` executables serve as gallery apps and generators. `SwissGalleryScenes` and `SkinsGalleryKit` back those galleries.

The chart palette is validated programmatically for adjacency and colour-vision separation. It does not pass every target: yellow in light mode and orange, green, yellow, and cyan in dark mode fall outside the dataviz lightness band, and those four slots also fail the 3:1 contrast threshold on light backgrounds. Rather than swap out Apple's system colours, I recorded the exact non-conformances in `SwissConformanceLedger.md` and surfaced them in the API — `SwissLedger.directLabelSlots` lists which slots require direct labels, and `SwissLedger.slotsNeedingDirectLabels(in:)` computes the set dynamically by contrast context. With Increase Contrast enabled in dark mode, all eight series clear the dark band, so that environment requires direct labels on every slot.

Dependencies are `swift-docc-plugin` for documentation generation and `swift-crypto` for any hashing the generation pipeline needs. The project reached 179 commits across 24 releases in roughly three weeks, on 6 branches, with one contributor.

## Results

- 24 releases shipped, from 0.1.0 through 0.20.0, over approximately three weeks
- Colour, type, spacing, grid, radius, and chart palette tokens defined in one place and consumed by five apps and libraries plus the Ignite site
- JSON and CSS outputs generated from Swift source, with a test that fails on any drift between the generated file and the checked-in copy
- Platform coverage: macOS, iOS, tvOS, visionOS (Linux expected but untested; watchOS not yet verified)
- Non-conformances in the chart palette fully enumerated in `SwissConformanceLedger.md` and reflected in the public API rather than hidden

## Decisions

**Swift as the single source, not a JSON or YAML token file.** The compiler catches type errors and missing cases at build time. This trades portability of the source for correctness enforcement on every change.

**Foundation-only core.** Keeping SwiftUI imports out of `DesignTokens` proper means the core can be used in contexts where SwiftUI isn't available. SwiftUI resolution lives in a separate target, so the dependency is opt-in.

**Storing data, not `Color` values.** The tokens hold raw data; Apple resolvers in `DesignTokensSwiftUI` map them to system colours at the call site. This keeps the core independent of any rendering framework.

**Keeping Apple's system colours despite palette non-conformance.** The chart palette validation found that four colour slots fail the 3:1 contrast threshold on light backgrounds and fall outside the dataviz lightness band in dark mode. Swapping those colours would have broken visual consistency with the system. The decision was to keep them, document every failure in a ledger, and expose the affected slots in the API so callers can compensate with direct labels.

**Test-enforced code generation.** Generated files are checked in. A test compares the checked-in copy against a fresh generation and fails on any difference. This means a token change that isn't reflected in the outputs will break the test suite before it ships.

**What's unfinished.** watchOS platform support is unverified. Linux builds are expected to work but untested. The package has not yet reached a 1.0 release, so the API is still subject to change. No design proposals or design-first workflow governed this project; the token values and structure emerged from the needs of the downstream apps rather than from a prior visual specification.
