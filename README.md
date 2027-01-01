# Arcana Musica

Arcana Musica is a self-hosted music companion for one person. It gathers everything you listen to in one place, from streaming to CDs and vinyl, and keeps what you think of it. It also shows how your bands are linked by the musicians they share, and suggests what to listen to next.

It is a web application made for the phone first, which installs on the home screen. It runs on your own AWS account, without any server to maintain. Its interface is in French.

Version 1.1 is complete. The [specifications](openspec/specs/) tell precisely how it behaves, and the [backlog](openspec/backlog.md) holds the ideas for what comes next (both in French).

## Screenshots

The bands, albums and covers below are invented.

| Listening history | Band page | Discography |
|---|---|---|
| ![Listens of the day, with hearts](docs/screenshots/ecoutes.png) | ![Summary, rating and tags of a band](docs/screenshots/groupe.png) | ![Albums of a band with their covers, and its listens by track](docs/screenshots/albums.png) |

| Library | Constellation | Discovery |
|---|---|---|
| ![Owned albums of rock bands, with their ratings and media](docs/screenshots/bibliotheque.png) | ![Map of linked bands, with the musicians that two of them share](docs/screenshots/constellation.png) | ![Bands close to those of the library, to add or dismiss](docs/screenshots/decouverte.png) |

## Features

**Listening history**

- Imports your listens from [ListenBrainz](https://listenbrainz.org/) every hour, past ones included, without duplicates.
- Imports older YouTube Music listens from a Google Takeout export. The file is read in the browser and never leaves the device: only the listens that you keep are sent.
- Records the albums that you play on CD, on vinyl or from files.
- Lists the listens that no source recognises, with a search. You can correct a track or erase it, for all its listens, past and future.
- Corrects the name of a band or the album of a track everywhere at once, by choosing the right one in MusicBrainz.
- Keeps every correction and erasure in one list, where each can be undone.

**Library**

- Fills itself with the bands, albums and tracks that you listen to. You can also add some by hand, to discover later.
- Keeps your ratings out of 5 by halves, a heart for the tracks you love, a status (to discover, listened, loved), your own tags, and the media you own.
- Leaves out the musicians who are only guests on the tracks of others. Searching their name still finds these tracks.
- Searches by name, and filters by type, status, tag, style and medium.
- Gathers the hundreds of genres of MusicBrainz into a few families, with metal first and divided into subfamilies. You can move a genre to other families.
- Shows the tracks of an album as listened once you mark the album so.

**Band pages**

- Country, styles, short summary from Wikipedia, and a link that searches YouTube Music.
- Current and former members, with their roles and periods, their stage names and their other bands.
- The real name of a solo artist, and the projects linked to a band or an artist.
- Albums with their covers, apart from EPs, singles, live albums and compilations.
- Your listens of the band, track by track.

**Constellation**

- A map of your bands, where two bands are linked as soon as they share a musician. Touch a link to see who, and when.
- Filters by the same families of genres, several at once, and can add the side projects that are not in your library.
- The same links are available as a list, for screen readers.

**Discovery**

- Suggests bands close to those you love, rate well or play most, and tells which ones led to each suggestion.
- Lists the albums and EPs of your bands released in the last 90 days, or announced.

## How it works

```mermaid
flowchart LR
  player["Music player"] --> lb["ListenBrainz"]
  takeout["Google Takeout file"] --> app
  lb -->|every hour| sync["Synchronisation"]
  sync --> db[("Database")]
  sync -->|what is missing| queue["Queue"]
  queue --> enrich["Enrichment"]
  sources["MusicBrainz<br/>Wikidata<br/>Wikipedia"] --> enrich
  enrich --> db
  db <--> api["API"]
  api <--> app["Web application"]
```

1. **Collect.** Your music player reports what you play to ListenBrainz. Every hour, a job reads the new listens, going a few days back to catch those that arrived late.
2. **Identify.** Each listen only holds an artist and a title. ListenBrainz, then MusicBrainz, turn them into a known band, album and track.
3. **Enrich.** What is missing about a band goes through a queue: members, other bands of its musicians, albums, summary. MusicBrainz allows one request per second, so a large library takes a while the first time. The application stays usable meanwhile.
4. **Suggest.** Once a day, the same job looks for close bands and new releases on ListenBrainz.
5. **Show.** The API puts the library, the constellation and the suggestions together when you open them, from what is stored.

Two rules shape the whole design:

- **What you type is never overwritten.** Ratings, tags, statuses, owned media and corrections are stored apart from the data of the sources. The jobs never write there, and tests check it.
- **The sources are spared.** They are free and shared by everyone, so their answers are reused for 30 days before being asked again, at the pace they allow.

## Technical environment

| Part | Technologies |
|---|---|
| Web application | React 19, TypeScript, Vite, installable (PWA). Cytoscape.js and d3-force draw the constellation |
| API and jobs | Python 3.14 on AWS Lambda (Arm), behind an API Gateway HTTP API |
| Data | DynamoDB, a single table, restorable to any moment of the last 35 days |
| Background work | EventBridge Scheduler for the hourly job, SQS for the enrichment queue |
| Sign-in | Amazon Cognito: a single account, password and one-time code, no sign-up |
| Delivery | CloudFront in front of a private S3 bucket and of the API, Route 53 for the address |
| Infrastructure | AWS CDK in Python, with a budget alert by e-mail |
| Tests | pytest and moto, Vitest and Testing Library, Playwright |
| Quality | Ruff, mypy, ESLint, Gitleaks, GitHub Actions |
| Specifications | [OpenSpec](https://github.com/Fission-AI/OpenSpec) |

External services: [ListenBrainz](https://listenbrainz.org/), [MusicBrainz](https://musicbrainz.org/), [Wikidata](https://www.wikidata.org/), [Wikipedia](https://www.wikipedia.org/) and the [Cover Art Archive](https://coverartarchive.org/).

To host it, you need an AWS account, a domain name whose DNS zone is in Route 53, and a ListenBrainz account that your music player reports to. The [deployment guide](docs/deploiement.md) (in French) gives every step. Deployments are run from your computer: GitHub has no access to AWS.

The reasons behind these choices are in the [design of the V1](openspec/changes/archive/2027-01-01-v1-arcana-musica/design.md) (in French).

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

## License

[GPL v3](LICENSE)
