---
title: SwiftCLIKitAuth: Account Sign-In Layer for SwiftCLIKit
description: A Swift package that handles credential gathering, prompting, and session management for SwiftCLIKit apps — both local terminal and SSH — without touching identity verification or leaking refusal reasons.
date: 2026-11-02 11:40
lastModified: 2026-11-30
tags: showcase, swift-cli-kit-auth, selfReflection
layout: ShowcaseLayout
style: caseStudy
project: SwiftCLIKitAuth
published: true
---

# SwiftCLIKitAuth: Account Sign-In Layer for SwiftCLIKit

> A Swift package that handles credential gathering, prompting, and session management for SwiftCLIKit apps — both local terminal and SSH — without touching identity verification or leaking refusal reasons.

## Motivation

SwiftCLIKit apps that call account-bound services need a `login` command. SSH apps built on SwiftCLIKitSSH need to know who connected and whether the app admits them. Without a shared layer, every app author has to wire up credential prompts, session state, and sign-in flows from scratch.

I wanted a single package that handles that surface — gathering credentials, running prompts, admitting or refusing — while keeping identity verification entirely in SwiftIdentity's `Authenticator`. The package had to be pay-for-what-you-use: apps without accounts pull in nothing, and apps that do add only the targets they need.

The shape of that idea was settled before I wrote a line of code. A design proposal (`SwiftCLIKit/project/plans/proposals/2026-10-20_SwiftCLIKitAuth.md`) was approved on 2026-10-24 at revision 7, with revisions 8 and 9 — covering device sign-in closure ownership and other details — decided by me before development began. That proposal remained the authority throughout.

## Approach

The package is split into two library targets: `SwiftCLIKitAuth` for local terminal flows and `SwiftCLIKitAuthSSH` for SSH. Each has its own test target. This keeps the SSH dependency chain — swift-nio, swift-nio-ssh — out of apps that don't need it.

Three design rules shaped every decision:

1. **Identity verification stays in SwiftIdentity.** The package calls `Authenticator.authentication(for:)`, the statically dispatched form. It never inspects the result for a reason; it only learns admitted or refused.

2. **Refusals stay private.** Because the package uses the statically dispatched authenticator form, no layer here can surface a reason. Every refusal the user sees reads "Sign-in failed", with no information about why.

3. **No auth method's dependencies belong here.** For device sign-in, the app passes a closure. `swift-oauth` or anything else it calls is the app's dependency, not this package's. This was revision 9 of the design proposal.

The package builds on swift-cli-kit for terminal interaction, swift-identity for the `Subject` and `Authenticator` types, swift-crypto for any credential handling that needs it, and swift-nio plus swift-nio-ssh for the SSH target. swift-docc-plugin is present for documentation generation.

The platforms are macOS, iOS, and visionOS, using Swift Tools version 6.2.

## Results

Five releases shipped across roughly four weeks (2026-10-26 to 2026-11-24): v0.1.0 through v0.5.0, across 31 commits on a single branch with one contributor.

The two library targets — `SwiftCLIKitAuth` and `SwiftCLIKitAuthSSH` — are covered by `SwiftCLIKitAuthTests` and `SwiftCLIKitAuthSSHTests` respectively.

## Decisions

**Statically dispatched authenticator form.** The design proposal specified `Authenticator.authentication(for:)` over any dynamically dispatched variant. The consequence is that neither the package nor any app layer built on it can read a refusal reason. That made the "Sign-in failed" behavior a structural guarantee rather than a convention.

**Two separate library targets.** Splitting SSH support into `SwiftCLIKitAuthSSH` meant pulling swift-nio and swift-nio-ssh only into apps that use SSH auth. The tradeoff is two test targets to maintain.

**Device sign-in via closure (revision 9).** Rather than taking a direct dependency on swift-oauth or any OAuth library, the package accepts a closure from the app for device sign-in flows. The app owns the OAuth dependency; this package owns only the prompt and session state around it.

**Single branch, no forks.** With one contributor over four weeks, the overhead of branch management wasn't justified. All 31 commits landed on the main branch directly.

**What's unfinished.** The git history runs to v0.5.0 in roughly a month, which is fast for a package with two distinct targets and an SSH dependency chain. I don't have data on which of the three user-facing experiences (local `mytool login`, SSH with accounts, SSH without accounts) has complete coverage in the tests, or whether revision 8 of the design proposal is fully implemented. Those are the areas I'd verify before treating any release as stable for downstream use.
