# arcana-musica
Arcana Musica: a self-hosted music companion. Track what you listen to (streaming, CDs, vinyl), rate bands, albums and tracks, explore the links between bands through shared musicians, and discover new releases.

> Work in progress: the V1 is specified in [`openspec/`](openspec/changes/v1-arcana-musica/), and only the repository foundation exists so far.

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

Fill in `.env` before a deployment. The first commit takes about a minute, while the secret scanner is being built.

## Checks

The same checks run on GitHub for each pull request.

```bash
# Python: lint, format, types, tests
uv run ruff check
uv run ruff format --check
uv run mypy backend infra
uv run pytest

# Frontend: lint, tests, build
npm run lint --workspace frontend
npm test --workspace frontend
npm run build --workspace frontend

# Infrastructure: generate the CloudFormation templates, without contacting AWS
(cd infra && npx cdk synth --quiet)

# Secrets
uv run pre-commit run --all-files
```

To start the web application locally: `npm run dev --workspace frontend`.

## This repository is public

Never commit a secret, an AWS account ID, a private domain name, a user name or real listening data. Private values go in `.env`, which Git ignores. Gitleaks blocks known secret formats before each commit, but it cannot recognise a domain name or a listening history: review what you commit.

## License

[GPL v3](LICENSE)
