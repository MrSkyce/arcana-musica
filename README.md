# arcana-musica
Arcana Musica: a self-hosted music companion. Track what you listen to (streaming, CDs, vinyl), rate bands, albums and tracks, explore the links between bands through shared musicians, and discover new releases.

> Work in progress: the V1 is specified in [`openspec/`](openspec/changes/v1-arcana-musica/), and only sign-in, the listening history (ListenBrainz and Google Takeout), band pages, the library (ratings, tags, owned albums) and the infrastructure exist so far.

## Repository layout

| Folder | Content |
|---|---|
| `backend/` | API and synchronisation jobs (Python) |
| `frontend/` | Web application (React, TypeScript, Vite) |
| `infra/` | AWS infrastructure (CDK, Python) |
| `openspec/` | Specifications, design and tasks |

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

# Infrastructure: generate the CloudFormation templates, without contacting AWS.
# Needs the frontend build above.
(cd infra && npx cdk synth --quiet)

# Secrets
uv run pre-commit run --all-files
```

To start the web application locally: `npm run dev --workspace frontend`. The development server skips sign-in and has no API.

## This repository is public

Never commit a secret, an AWS account ID, a private domain name, a user name or real listening data. Private values go in `.env`, which Git ignores. Gitleaks blocks known secret formats before each commit, but it cannot recognise a domain name or a listening history: review what you commit.

## License

[GPL v3](LICENSE)
