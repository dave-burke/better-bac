# better-bac

This repository contains the modern Better BAC Progressive Web App in `app/` and the continuing webOS application in `mojo/`. New PWA code belongs in `app/`. App-specific conventions are in `app/AGENTS.md`; leave the webOS app and its documentation intact unless a task explicitly concerns them.

## Planning

Project planning lives in `plan/`. When creating or updating plans, read `plan/AGENTS.md` and follow `plan/spec-template.md`.

Each spec should be implemented on its own branch. Start on `master` and run `git checkout -b [branch name]`. As you go, create small, logical commits that tell the story of how a feature was developed so that the changelog is easy to read and useful for debugging or bisecting. Do not push or create a PR without the user's permission.

## Collaboration

The user is hands-on. Before creating or updating a decision or spec, present the proposed content and get explicit approval.
