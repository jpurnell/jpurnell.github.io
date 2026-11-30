---
title: CorpusKit: Single-Implementation Corpus Reader and Writer for Quality-Gate Telemetry
description: The authoritative Swift library for reading and writing quality-gate corpus artifacts — telemetry, snapshots, and derived judgments — across macOS and iOS.
date: 2026-10-30 12:25
lastModified: 2026-11-30
tags: showcase, quality-gate-corpus-kit, selfReflection
layout: ShowcaseLayout
style: caseStudy
project: CorpusKit
published: true
---

# CorpusKit: Single-Implementation Corpus Reader and Writer for Quality-Gate Telemetry

> The authoritative Swift library for reading and writing quality-gate corpus artifacts — telemetry, snapshots, and derived judgments — across macOS and iOS.

## Motivation

The quality-gate system I'm building depends on longitudinal telemetry: data that only means something when you can compare one point to another across time. That comparison breaks the moment two different pieces of code write the same kind of artifact with slightly different schemas. You end up with two series that can't be joined, and the whole point of collecting the data is gone.

CorpusKit exists to prevent that. The MASTER_PLAN.md for the project states the mission directly: "one implementation" of the corpus reader and writer. Every target in the system that touches telemetry, snapshots, or judgment artifacts goes through this library. There is no second writer.

Beyond the data-integrity argument, I wanted a single place to evolve the schema. When a format changes, it changes here, and every consumer gets the update through the package dependency.

## Approach

The package is written in Swift targeting macOS and iOS, using Swift Package Manager with tools version 6.2. It depends on `quality-gate-types` for shared domain types, `Yams` for YAML serialization, and the `swift-docc-plugin` for documentation generation.

The package is organized into several named targets beyond the core `CorpusKit` library: `IJSAggregator`, `IJSPolicyDiscovery`, `IJSDashboardCore`, and `JudgmentWorkbench`. Each has a corresponding test target. This structure keeps the aggregation logic, policy discovery, dashboard data preparation, and workbench tooling separate while still living inside the one-implementation boundary — they all depend on the same `CorpusKit` core rather than reimplementing any read or write path.

The CLAUDE.md file describes architecture sections, project conventions, a defined development workflow, and a quality gate that runs before any change is considered done. I followed that workflow throughout development.

## Results

The library reached version 1.27.0 across 35 releases in roughly four months (first commit July 2026, latest November 2026), with 73 commits from a single contributor across 11 branches. The release history shows consistent, incremental versioning — mostly minor releases with occasional patch corrections — which reflects the pace of adding format support and new targets as the broader quality-gate system expanded.

The package ships eight targets in total (four library targets, four test targets) and runs on both macOS and iOS, covering the deployment contexts where corpus data needs to be read.

## Decisions

**One package, not one file per consumer.** The temptation with a shared schema library is to let each consumer own its own serialization and just share the type definitions. I didn't do that. All read and write logic lives in `CorpusKit` and the named targets that build on it. The cost is that adding a new artifact kind requires a change here rather than locally in a consuming package; the benefit is that the schema stays singular.

**YAML via Yams.** Corpus artifacts are YAML rather than JSON or a binary format. YAML is readable in a text editor and diffable in version control, which matters when debugging why two telemetry points diverged. Yams is the established Swift YAML library, so this was a straightforward dependency choice rather than a custom parser.

**Separate targets for aggregation, policy discovery, dashboard, and workbench.** Rather than a monolithic library, I split distinct responsibilities into named targets within the same package. This keeps compilation scopes smaller and makes it possible to depend on only the targets a given consumer needs without pulling in the full surface area.

**No design-first workflow.** There were no design proposals before or during development. The architecture evolved through the commit history rather than from a spec written ahead of time. The CLAUDE.md document captures the conventions and rules that accumulated, but those were written to reflect practice rather than to prescribe it in advance.

**What's unfinished.** The versioning has been consistent but the minor version is at 27 after four months, which means the schema has changed frequently. I haven't yet formalized a compatibility policy — there's no declared stability guarantee for any of the serialized formats, and consumers in the same monorepo environment update in lockstep. If the library ever needs to serve consumers that can't update immediately, a migration or compatibility layer would need to be added.
