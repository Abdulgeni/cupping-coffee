# Addis Exporter cupping

Blind coffee cupping and scoring: a website, an API and (later) a Flutter app.

| Folder                    | What it is                                                                   |
| ------------------------- | ---------------------------------------------------------------------------- |
| `apps/web`                | Next.js website                                                              |
| `apps/api`                | NestJS API. Its score is always the final one                                |
| `packages/contracts`      | The shape of accounts, invites and team data, shared by the API and the apps |
| `packages/protocols`      | Scoring forms as data, and the scoring engine in TypeScript                  |
| `packages/protocols_dart` | The same engine in Dart, for the Flutter app                                 |

## First time on a computer

```bash
pnpm install
bash scripts/setup-env.sh      # asks for the Neon and Google secrets
pnpm db:migrate                # makes the tables
bash scripts/create-owner.sh   # makes the first admin
```

## Commands

```bash
pnpm dev         # website on http://localhost:3000, API on http://localhost:4000
pnpm check       # lint, types and tests
pnpm test:dart   # Dart analysis and tests
pnpm build       # production build
```

## Accounts

- Nobody can sign up. An admin makes an invite link on the Team page. It works once, for
  7 days, and only its hash is stored.
- Roles are `admin`, `judge` and `cupper`. Every API route needs a login unless it is
  marked `@Public()`.
- Google login works only for an email that is in the team or has an open invite.
- Forgot the admin password? Run `bash scripts/create-owner.sh` again with the same email.

## Changing the database

1. Edit `apps/api/src/db/schema.ts`.
2. Run `pnpm --filter @addis/api db:generate --name what-changed`.
3. Write the way back in `apps/api/drizzle/down` with the same file name.
4. Run `pnpm check`, then `pnpm db:migrate`.

## Scoring rules

- A form is a JSON file in `packages/protocols/src/data`. Never edit a released
  version. Add a new file with the next version number, so old results stay the same.
- `vectors.json` holds example sheets with their correct scores. Both engines run it,
  so the phone and the server cannot disagree. The CVA totals come from the table in
  SCA-104-2024, which rounds exact halves up.
- The CVA form belongs to the Specialty Coffee Association. Get its consent before
  the app is used outside the team.
# cupping-coffee
