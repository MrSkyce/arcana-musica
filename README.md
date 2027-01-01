# arcana-musica
Arcana Musica: a self-hosted music companion. Track what you listen to (streaming, CDs, vinyl), rate bands, albums and tracks, explore the links between bands through shared musicians, and discover new releases.

> The V1 is complete: sign-in, the listening history (ListenBrainz and Google Takeout), band pages, the library (ratings, tags, owned albums), the constellation of linked bands and discovery (close bands and new releases). [`openspec/specs/`](openspec/specs/) tells how it behaves, and [the backlog](openspec/backlog.md) holds the ideas for what comes next.

## Screenshots

The interface is in French. The bands, albums and covers below are invented.

| Listening history | Band page | Discography |
|---|---|---|
| ![Listens of the day, with hearts](docs/screenshots/ecoutes.png) | ![Summary, rating and tags of a band](docs/screenshots/groupe.png) | ![Albums of a band with their covers, and its listens](docs/screenshots/albums.png) |

| Library | Constellation | Discovery |
|---|---|---|
| ![Owned albums with their ratings and media](docs/screenshots/bibliotheque.png) | ![Map of linked bands, with the musicians that two of them share](docs/screenshots/constellation.png) | ![Bands close to those of the library, to add or dismiss](docs/screenshots/decouverte.png) |

## Repository layout

| Folder | Content |
|---|---|
| `backend/` | API and synchronisation jobs (Python) |
| `frontend/` | Web application (React, TypeScript, Vite) |
| `infra/` | AWS infrastructure (CDK, Python) |
| `e2e/` | End-to-end tests in a browser (Playwright), with their simulated services |
| `openspec/` | Specifications (`specs/`), backlog, and the design and tasks of each change |

## Local setup

Requirements: [uv](https://docs.astral.sh/uv/) and Node.js 26. No AWS account is needed to develop and test.

```bash
git clone https://github.com/MrSkyce/arcana-musica.git
cd arcana-musica
uv sync --all-packages
npm ci
uv run pre-commit install
cp .env.example .env
```

The example values in `.env` are enough to run the checks. Fill it in before a [deployment](docs/deploiement.md) (in French). The first commit takes about a minute, while the secret scanner is being built.

## Checks

The same checks run on GitHub for each pull request.

```bash
# Python: lint, format, types, tests
uv run ruff check
uv run ruff format --check
uv run mypy backend
uv run mypy infra
uv run pytest

# Frontend: lint, tests, build
npm run lint --workspace frontend
npm test --workspace frontend
npm run build --workspace frontend

# End-to-end tests (see below)
uv run mypy e2e/server
npm run lint --workspace e2e
npm run e2e

# Infrastructure: generate the CloudFormation templates, without contacting AWS.
# Needs the frontend build above.
(cd infra && npx cdk synth --quiet)

# Secrets
uv run pre-commit run --all-files
```

To start the web application locally: `npm run dev --workspace frontend`. The development server skips sign-in and has no API.

## End-to-end tests

`npm run e2e` builds the web application and drives it in Google Chrome, which must be installed, on a 360 px wide screen. The site and the backend code are the real ones. The database, the sign-in service, ListenBrainz, MusicBrainz, Wikidata, Wikipedia and the covers are simulated, with invented bands: nothing reaches AWS or the internet.

There is one file per group of tasks. To run a single group, or a single test:

```bash
npm run e2e group-4
npm run e2e -- -g "attaches it"
```

Each test names the OpenSpec scenarios it covers (`covers({ ratings: ['Cœur activé'] })`), and the run ends with their list. A name that is not in the specifications stops the run. After a failure, `e2e/test-results/` holds a screenshot and a trace.

To look for tests that fail at random, run the "Repeat tests" workflow from the Actions tab of GitHub: it runs all of them ten times.

They do not cover what only exists once deployed: the real sign-in page and its second factor, CloudFront, the AWS permissions, and the answers of the real services.

## This repository is public

Never commit a secret, an AWS account ID, a private domain name, a user name or real listening data. Private values go in `.env`, which Git ignores. Gitleaks blocks known secret formats before each commit, but it cannot recognise a domain name or a listening history: review what you commit.

## License

[GPL v3](LICENSE)
