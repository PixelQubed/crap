---
id: EV-0001
type: evidence
title: Index memory benchmark
status: current
date: 2026-03-06
classification: public
origin: observed
verification: verified
commits: [4f2c9e1]
---

# EV-0001: Index memory benchmark

*Fictional example. The numbers are invented.*

## Claim

A full in-memory index of 50,000 real-shaped notes uses 410 MB. A lazy title index uses 38 MB, and the first open of a note costs 45 ms on a cold start.

## Source

The `bench/index-memory` benchmark at commit `4f2c9e1`, run on the reference laptop (8 GB RAM, SATA SSD), with the generated real-shaped corpus `corpus-50k-v2`.

## Reproduction

Run `npm run bench:index -- --corpus corpus-50k-v2` at commit `4f2c9e1`.
