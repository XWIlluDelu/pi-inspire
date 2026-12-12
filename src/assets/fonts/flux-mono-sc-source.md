# Flux Mono SC

This web bundle uses release `v1.0.1` (OpenType version `1.001`), built by the
font project's `tools/build_web.py` and extracted from `FluxMonoSC-1.0.1.zip`.
The stylesheet records each shard's Unicode ranges.
[`SHA256SUMS`](flux-mono-sc/SHA256SUMS) records the distributed file hashes.

The build assigns public zero- and one-cell mappings to `core`. It assigns
two-cell mappings to the first matching official IBM Plex Sans SC 1.1.0 bucket
and combines four ordered buckets per shard. Inspire ships `core` in Regular
and Medium plus the high-frequency CJK shards (`cjk-000-003` and
`cjk-064-067` through `cjk-096-100`) in Regular; rare glyphs outside this set
fall back to system fonts.

| Source input | SHA-256 |
| --- | --- |
| `FluxMonoSC-1.0.1.zip` | `f59e87ec0e4f6ef1b95e920e2e360d571eed678c9a98753587dc821805986d2b` |
| `policies/regular-widths.tsv` | `a64791db9734a6c9f7589ad5233b426e6d7651ea4b280046d3433b11d50e52fb` |
| `policies/web-shards.json` | `6693796b956dd8df142269b5877a79354adb56c6165a5923e980321a46bd6b15` |
| `artifacts/regular/FluxMonoSC-Regular.ttf` | `c6e7695ff7f24afffd358ebea811ad962d1d468c0035866fe463a6dd9f273625` |
| `artifacts/medium/FluxMonoSC-Medium.ttf` | `ed75ccb02764f9967e3d752b375f191196b80d78255118f010cf20776f5c85ab` |
