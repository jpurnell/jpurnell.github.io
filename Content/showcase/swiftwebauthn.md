---
title: Server-Side WebAuthn Verification in Swift
description: A Swift package that implements WebAuthn's registration and authentication ceremonies on the server, written from the W3C specification, so passkeys can replace passwords rather than supplement them.
date: 2026-11-02 11:40
lastModified: 2026-11-30
tags: showcase, swiftwebauthn, selfReflection
layout: ShowcaseLayout
style: caseStudy
project: SwiftWebAuthn
published: true
---

# Server-Side WebAuthn Verification in Swift

> A Swift package that implements WebAuthn's registration and authentication ceremonies on the server, written from the W3C specification, so passkeys can replace passwords rather than supplement them.

## Motivation

I built this to give `SwiftIdentity` a credential kind that removes passwords entirely. The goal is not to offer passkeys as a second factor or an alternative login path — it is to make them the default, because they are the only credential kind a person cannot accidentally expose by typing it into the wrong form.

The existing Swift ecosystem has at least one maintained WebAuthn library. I did not start from it. The MASTER_PLAN.md for this project states the condition under which I should abandon this package in favour of that one, so the decision to write from scratch carries a written exit clause. The differentiator is not novelty; it is that every step in the implementation traces directly to a numbered step in the W3C specification, with no code and no tests carried over from another project, which avoids any licence ambiguity.

A secondary target is any Swift service authenticating people on Apple platforms, where a platform authenticator and iCloud Keychain already make passkeys the path of least resistance.

## Approach

The package is structured around the two ceremonies the specification defines: registration and authentication. No cryptographic primitives live here — `swift-crypto` does the mathematics. The package parses the ceremony inputs and checks the specification's steps in order.

The one piece of bespoke parsing is a CBOR decoder scoped to the subset an attestation object actually uses. It rejects everything outside that subset. The reasoning is that the input arrives from an authenticator that may be under attacker control, so failing closed on unexpected bytes is preferable to being permissive.

Dependencies are `swift-crypto` for cryptography, `SwiftDeterminism` and `swift-identity` for integration with the broader identity layer I maintain, and `swift-docc-plugin` for documentation generation. The `SwiftWebAuthnIdentity` target is the bridge that connects the WebAuthn ceremonies to `SwiftIdentity` as a credential kind. A `CaptureHTTP` target and a `webauthn-capture` command-line tool handle local testing against a real browser and authenticator.

The package targets macOS and is written against Swift Tools version 6.2 with strict concurrency in mind.

## Results

The project shipped five releases across roughly twelve weeks, from 0.1.0 through 0.3.0, with 39 commits from a single contributor. The targets `SwiftWebAuthnTests` and `SwiftWebAuthnIdentityTests` and `CaptureHTTPTests` exist as named test targets. No session data from Claude Code was recorded against this project.

## Decisions

**Write from the specification, not from an existing implementation.** The W3C WebAuthn Level 3 specification numbers its steps. The implementation follows those numbers. This makes it possible to audit a step in the code against the specification without tracing through someone else's abstractions first. It also avoids any licence question from the maintained reference implementation.

**A written abandonment condition.** The MASTER_PLAN.md names the condition under which this package should be retired in favour of the maintained community implementation. That condition is stated before the work is finished rather than after, which keeps the decision from drifting.

**Narrow CBOR decoder.** A general-purpose CBOR decoder would accept types the attestation object never produces. The decoder here refuses them. If an unexpected byte sequence arrives, it fails rather than proceeding with a partial parse. This is the deliberate trade-off: less reusable code in exchange for a smaller attack surface on inputs the server does not control.

**No primitives.** The elliptic curve operations, hashing, and signature verification are entirely delegated to `swift-crypto`. This keeps the security-critical mathematics in an audited library and limits the surface of this package to parsing and step sequencing.

**What is unfinished.** At 0.3.0 the package is still pre-1.0. The integration with `SwiftIdentity` exists as a named target but the full credential lifecycle — storage, retrieval, and revocation — is ongoing work. The `CaptureHTTP` tooling enables end-to-end testing against a browser but that test surface is not yet automated.
