# ReGen contribution guide

This guide adds ReGen-specific requirements to the upstream Godot contribution guidance in the repository's `CONTRIBUTING.md`. Both documents apply: follow upstream engine conventions and the additional downstream-project requirements below.

## Scope and workflow

1. Search existing issues and pull requests before starting duplicate work.
2. For substantial features or architecture changes, agree on scope and acceptance criteria before implementation.
3. Work on a dedicated branch. Do not commit directly to `master`.
4. Keep each pull request focused on one concern. Split unrelated refactors, formatting, and feature work.
5. Explain whether a change is inherited upstream behavior, a ReGen-specific modification, or a downstream integration.

Suggested branch prefixes: `feature/`, `fix/`, `docs/`, and `test/`.

## Licensing and assets

- Preserve Godot copyright headers, MIT license notices, third-party notices, and attribution.
- Do not remove or rewrite upstream contribution guidance.
- Document the source and redistribution license for every newly introduced model, texture, font, sound, or code dependency.
- Do not add assets with unclear ownership or redistribution terms.
- ReGen is an independent downstream project, not an official Godot release.

## Engineering standards

- Follow the conventions of the surrounding upstream code.
- Prefer small changes with explicit ownership, bounded behavior, and clear failure handling.
- Avoid unrelated renames, broad formatting churn, generated binaries, build outputs, and editor caches.
- Keep platform-specific behavior behind the appropriate platform abstractions.
- Document intentional divergence from upstream and its maintenance implications.
- Never commit credentials, private keys, access tokens, pairing secrets, personal information, or real user project contents.

## Verification

Include exact commands and actual results in every pull request.

For engine changes:
- Build at least one affected target when the required toolchain is available.
- Run relevant unit, headless, editor, or runtime tests.
- State which platforms were not tested and why.
- Claim device verification only after installing and launching on a physical target.

For Local Bridge changes:

```sh
cd tools/regen-local-bridge
npm test
```

Local Bridge changes must preserve workspace confinement, loopback binding, authentication, bounded request sizes, and explicit local approval for writes. Add regression tests for security-sensitive behavior. Remote relay, device pairing, editor control, asset import, and build capabilities must not be described as available until their authorization model, approval flow, and automated tests are implemented and verified.

## Pull request checklist

- [ ] Problem statement, motivation, and intended outcome.
- [ ] Scope and notable design decisions.
- [ ] Tests added or updated.
- [ ] Exact test/build commands and actual results.
- [ ] Affected platforms and untested targets.
- [ ] Documentation and migration notes updated.
- [ ] Asset provenance and license details included, if applicable.
- [ ] Screenshots, logs, or recordings attached when they materially help review.
- [ ] Known limitations and follow-up work listed.

Use a descriptive PR title and concise commits. Passing CI is necessary but does not alone prove correctness, platform compatibility, or release readiness.

## Security reports

Do not publish exploitable vulnerabilities, secrets, pairing tokens, or private project data in public issues. Contact the maintainers privately with enough information to reproduce the issue safely.

## Review and merge

Changes require maintainer review and applicable CI checks. Reviewers may request narrower scope, additional tests, licensing clarification, or stronger security controls before approval.
