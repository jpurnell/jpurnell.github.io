---
title: SwiftHTTPService: An HTTP/1.1 + TLS Server Library for Swift
description: A focused Swift package that provides routing, middleware, problem-detail error handling, conditional requests, and a NIO-backed TLS transport for JSON API servers.
date: 2026-11-30 11:34
lastModified: 2026-11-30
tags: showcase, swifthttpservice, selfReflection
layout: ShowcaseLayout
style: caseStudy
project: SwiftHTTPService
published: true
---

# SwiftHTTPService: An HTTP/1.1 + TLS Server Library for Swift

> A focused Swift package that provides routing, middleware, problem-detail error handling, conditional requests, and a NIO-backed TLS transport for JSON API servers.

## Motivation

My personal project stack had a gap I labeled `http-service` in what I call the Stack Map. The servers I was building — starting with `ijs-dashboard-server`, which needs 19 routes, bearer auth, ETag/304 responses, `problem+json` errors, TLS, and graceful shutdown — had no shared foundation. Each one was wiring sockets directly. I wanted to write routes and handlers, not transport plumbing, and I wanted that code to be testable without a network in the loop.

The stated mission in `MASTER_PLAN.md` is narrow on purpose: a small, safe kit for serving a JSON API over HTTP/1.1 and TLS. The scope is not a general-purpose framework; it is what `ijs-dashboard-server` needs, extracted so later servers can reuse it.

## Approach

The package is split across four targets: `SwiftHTTPService`, `SwiftHTTPServiceNIO`, `SwiftHTTPServiceTests`, and `SwiftHTTPServiceNIOTests`. The split reflects the central architectural choice — the core (routing, middleware, problem details, conditional-request logic, configuration validation) has no NIO dependency. It can be exercised in tests as pure functions. The transport layer, in `SwiftHTTPServiceNIO`, is where SwiftNIO, SwiftNIO Extras, SwiftNIO HTTP/2, and `SwiftTLSKit` are imported.

Dependencies are intentionally constrained to Apple-vended packages where possible. `swift-http-types` is the only dependency of the pure core. The transport layer adds `swift-nio`, `swift-nio-extras`, `swift-nio-http2`, and `SwiftTLSKit`. Documentation tooling comes in through `swift-docc-plugin`.

Three design rules are stated explicitly in `MASTER_PLAN.md` and shaped implementation decisions throughout:

- An ambiguous request target is refused, not silently normalised.
- A configuration that contains contradictions causes the server to refuse to start rather than starting in an undefined state.
- Error detail text is never forwarded to a client response body.

The project uses a `CLAUDE.md` file that defines session-start steps, development workflow, key rules, and a quality gate. Five Claude Code sessions contributed 35 of the 111 total commits, covering 119 messages. Those sessions were mostly multi-task in nature. Friction events included tool failures, two rejected actions, and two cases where the approach taken was wrong; outcomes were fully or mostly achieved in all five sessions.

The release history — seventeen tags from `v0.1.0` through `v1.1.0` across roughly four weeks — reflects incremental delivery rather than a single large drop.

## Results

The package reached `v1.1.0` across 111 commits and 17 releases between 27 October and 24 November 2026. It targets macOS and iOS and builds under Swift Tools version 6.2. Two branches exist in the repository. The package has one contributor.

The test targets (`SwiftHTTPServiceTests` for the pure core, `SwiftHTTPServiceNIOTests` for the transport layer) exist as separate compilation units so the network-free tests can run without a NIO dependency on the test host. No specific test count or coverage number is recorded in the available data.

The first downstream consumer, `ijs-dashboard-server`, is identified in `MASTER_PLAN.md` as the target that drove the initial feature set.

## Decisions

**No NIO in the core.** Putting routing and middleware in a NIO-free target was the most consequential structural decision. It means the core logic is exercisable in a standard Swift test run without any network or event-loop setup. The tradeoff is the added complexity of two targets and the boundary between them.

**Apple-vended dependencies only in the core.** Using `swift-http-types` as the sole core dependency reduces the surface area that can break between Swift releases and keeps the dependency graph auditable. The transport layer accepts third-party packages because there is no Apple-vended NIO alternative.

**Strict refusal over silent normalisation.** Each of the three strictness rules (ambiguous targets, contradictory configuration, error text leakage) represents a choice to fail loudly rather than proceed in an ambiguous state. The alternative — normalising or suppressing — would hide bugs in callers.

**Incremental release cadence.** Seventeen releases over four weeks, starting at `v0.1.0`, means `ijs-dashboard-server` could integrate against real tags throughout development rather than waiting for a stable release. It also means the version history records what the API looked like at each stage.

**What is unfinished or uncertain.** The `MASTER_PLAN.md` frames the library as serving later servers beyond `ijs-dashboard-server`, but those consumers are not yet defined. HTTP/2 is included as a NIO dependency but it is not stated in the available data how completely the HTTP/2 path is exercised. The two branches suggest active work was in progress at the latest commit.
