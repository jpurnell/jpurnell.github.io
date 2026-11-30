---
title: IconquerClient: WebSocket Client Library for the iConquer Game Server
description: A Swift package that wraps a WebSocket connection to a hosted iConquer game behind the same session interface the UI already uses for local play.
date: 2026-05-12 15:56
lastModified: 2026-11-30
tags: showcase, iConquer, selfReflection
layout: ShowcaseLayout
style: caseStudy
project: iConquer
published: true
---

# IconquerClient: WebSocket Client Library for the iConquer Game Server

> A Swift package that wraps a WebSocket connection to a hosted iConquer game behind the same session interface the UI already uses for local play.

## Motivation

iConquer is a multiplayer game with a client–server architecture. The presentation layer — `IconquerApp` and `IconquerUI` — needed a way to join a remotely hosted game without the UI code branching on whether the session was local or networked. I built IconquerClient to handle that transport boundary: it connects to the iConquer WebSocket server and presents the resulting session through the same interface as a local game session. The goal was that the UI would not need to know which kind of session it held.

A secondary goal was test harness support — anything that needs to exercise the server's protocol should be able to use this library to do so without pulling in UI code.

## Approach

The library targets macOS, iOS, tvOS, and visionOS, and is built on SwiftNIO rather than URLSession WebSockets. That choice makes the package usable in server-side Swift contexts and on Linux, where URLSession is not available. TLS support comes from SwiftTLSKit.

Transport selection is encoded in the URL scheme: a `wss://` URL gets a TLS connection; anything that would fall back to plaintext is an error instead. Connection state and server-side rejections surface as typed Swift errors rather than opaque failures or string messages.

The package depends on IconquerCore, which defines the shared protocol types and session interface that both local and remote sessions conform to. IconquerClient's job is to implement that interface over a WebSocket.

The Swift tools version is 6.2, and swift-docc-plugin is included as a dependency for generating documentation.

## Results

The project reached four releases across roughly seven months of development: v0.1.0, v0.2.0, a beta v0.3.0-beta.1, and the stable v0.3.0. There are 29 commits from one contributor across two branches. The package includes an `IconquerClientTests` target.

## Decisions

**SwiftNIO over URLSession WebSockets.** URLSession's WebSocket support is Apple-platform-only. Because IconquerCore and the game server are themselves Swift packages that run on Linux, using SwiftNIO keeps all three layers on a common networking foundation and allows test harnesses to run outside Apple platforms.

**Scheme-driven transport with no plaintext fallback.** Rather than accepting any URL and silently degrading, the library treats a non-`wss://` scheme as an error condition. This avoids accidental unencrypted connections in production without requiring callers to pass a separate flag.

**Typed errors for connection state and rejections.** The server can reject a join attempt for several reasons. Surfacing those as distinct Swift error cases rather than a single generic failure means callers can respond differently to, for example, a full lobby versus an authentication failure.

**Session interface parity with local play.** The requirement that `IconquerApp` and `IconquerUI` not branch on transport means the remote session must conform to whatever interface the local session already presents. That constraint is defined in IconquerCore; this library's scope is limited to satisfying it over WebSocket.

What remains open: the beta-to-stable gap between v0.3.0-beta.1 and v0.3.0 is not documented in the available history, so I cannot say what changed between them. The test target exists but no test counts are recorded here, so coverage is uncharacterized.
