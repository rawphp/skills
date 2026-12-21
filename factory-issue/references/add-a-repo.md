# Adding a repo to Foundry's factory

Foundry's guide holds the steps: `docs/guide/factory.md` ("Turn a project's factory on") and `docs/install.md` ("Set up the factory") in `~/EA/projects/foundry`. What bites:

1. **All seven `factory:*` labels**, before anything goes `ready`. With `factory:triage` missing, every claim fails. Copy names, colours and descriptions from a watched repo: `gh label list -R <watched> --json name,color,description`.
2. **A `factory` block in `.dw/config.yml` on the default branch.** A block only in the checkout leaves the session with no config, and the project shows **Factory idle**. Before calling that commit "no runtime effect", check whether the default branch deploys on push (compare merge times with release times on the server). If it does, the block's pull request is the owner's to merge, and the report names that merge as the blocker.
3. **The project's repo is a `https://github.com/<owner>/<repo>` URL**, and a machine holds a token for the project's login (`foundryd secret set github:<login>`). Then turn the project's factory on.

Then read the project's `factory_status` row (SKILL.md step 1): an `idle` reason names what is still missing.
