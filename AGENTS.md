# better-bac

This project rewrites the legacy webOS application in `mojo/` as a modern Progressive Web App. New application code belongs in `app/`. App-specific conventions are in `app/AGENTS.md`.

## Planning

Project planning lives in `plan/`. When creating or updating plans, read `plan/AGENTS.md` and follow `plan/spec-template.md`.

Each spec should be implemented on its own branch. Start on `master` and run `git checkout -b [branch name]`. Do not push or create a PR without the user's permission.

## Collaboration

The user is hands-on. Before creating or updating a decision or spec, present the proposed content and get explicit approval. When committing, create small, logical commits that tell the story of how a feature was developed so that the changelog is easy to read and useful for debugging or bisecting.
