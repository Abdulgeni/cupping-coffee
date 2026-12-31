<div align="center">

<img src="docs/assets/readme-banner.svg" alt="Addis Exporter - coffee cupping and scoring" width="100%">

<br>

**A cupping lab for coffee exporters: cuppers score blind, every lot keeps its history,<br>and buyers get a clean report. A website and an Android app.**

<br>

![Next.js](https://img.shields.io/badge/Next.js-16.5-0d0906?style=for-the-badge&labelColor=1b100a&color=e9be7a)
![NestJS](https://img.shields.io/badge/NestJS-12.7-0d0906?style=for-the-badge&labelColor=1b100a&color=e9be7a)
![Flutter](https://img.shields.io/badge/Flutter-Android-0d0906?style=for-the-badge&labelColor=1b100a&color=e9be7a)
![Postgres](https://img.shields.io/badge/Postgres-Neon-0d0906?style=for-the-badge&labelColor=1b100a&color=e9be7a)
![TypeScript](https://img.shields.io/badge/TypeScript-6-0d0906?style=for-the-badge&labelColor=1b100a&color=e9be7a)
<br>
[![release](https://img.shields.io/github/v/release/Abdulgeni/cupping-coffee?style=for-the-badge&labelColor=1b100a&color=1f7f5c&label=Android_app)](https://github.com/Abdulgeni/cupping-coffee/releases/latest)
![tests](https://img.shields.io/badge/tests-425_TypeScript_%2B_240_Flutter-0d0906?style=for-the-badge&labelColor=1b100a&color=1f7f5c)
![offline](https://img.shields.io/badge/offline-works_at_the_table-0d0906?style=for-the-badge&labelColor=1b100a&color=1f7f5c)
![access](https://img.shields.io/badge/access-invite_only-0d0906?style=for-the-badge&labelColor=1b100a&color=1f7f5c)

**[Open the lab](https://addis-cupping.onrender.com)** &nbsp;&middot;&nbsp; **[Get the Android app](https://github.com/Abdulgeni/cupping-coffee/releases/latest)** &nbsp;&middot;&nbsp; [Show it to a client](DEMO.md) &nbsp;&middot;&nbsp; [How it works](docs/HOW-IT-WORKS.md)

</div>

<img src="docs/assets/readme-divider.svg" alt="" width="100%">

<div align="center">
<img src="docs/assets/readme-showcase.jpg" alt="A lot with its score and decision on a computer, and the scoring screen on a phone" width="100%">
</div>
<div align="center"><sub>The website with sample data. The coffees and scores are invented.</sub></div>

<img src="docs/assets/readme-divider.svg" alt="" width="100%">

## The way of a lot

<div align="center">
<img src="docs/assets/readme-journey.svg" alt="Green beans, sample roast, blind cupping, decision, buyer report" width="100%">
</div>

<img src="docs/assets/readme-divider.svg" alt="" width="100%">

## See it

<div align="center">
<img src="docs/assets/readme-screens.jpg" alt="Home, the list of lots, a blind table and the comparison of two lots" width="100%">
</div>

### In your hand

<div align="center">
<img src="docs/assets/readme-phones.jpg" alt="On a phone: home, scoring, the reveal and the decision" width="100%">
</div>
<div align="center"><sub>The website on a phone. The Android app works the same way, also without internet.</sub></div>

<img src="docs/assets/readme-divider.svg" alt="" width="100%">

## Quick start

```bash
pnpm install
bash scripts/setup-env.sh      # asks for the Neon and Google secrets
pnpm db:migrate                # makes the tables
bash scripts/create-owner.sh   # makes the first admin
pnpm dev                       # website on http://localhost:3000, API on :4000
```

> No secret is typed into a command. The scripts ask for each one at a hidden prompt.

<img src="docs/assets/readme-divider.svg" alt="" width="100%">

## How a request travels

<div align="center">
<img src="docs/assets/readme-flow.svg" alt="The browser and the Android app go through Next.js to the NestJS API, which keeps everything in Postgres and draws the PDF reports" width="100%">
</div>

<img src="docs/assets/readme-divider.svg" alt="" width="100%">

## What is in it

| At the table                                   | For the lots                                  | For the lab                                     |
| ---------------------------------------------- | --------------------------------------------- | ----------------------------------------------- |
| Blind, double-blind and open tables            | Green bean grading, 16 defects                | Invite only, with admin, judge and cupper roles |
| Random codes, names only after the reveal      | A calculated ECX grade                        | Panel agreement, to train the cuppers           |
| The CVA form, the 2004 form and your own forms | Sample roasts with a timer                    | Guests score one table through a link           |
| A clock for every bowl                         | Approve, hold or reject, always with a reason | A report link for buyers, and PDF reports       |
| Locked sheets; every correction is recorded    | Compare two to four lots                      | Labels, table cards and files for Excel         |

**Without internet.** The app saves every tap on the phone first and sends it when the connection returns.
Cupping, grading, roasting and new lots all work that way.

**Fair scores.** Before the reveal nobody is told which coffee is behind a code, except the person who
set the table, and then that person's scores do not count. The server's score is always the final one.

<img src="docs/assets/readme-divider.svg" alt="" width="100%">

## Commands

| Command                                       | What it does                                  |
| --------------------------------------------- | --------------------------------------------- |
| `pnpm dev`                                    | Website and API for development               |
| `pnpm build`                                  | Production build                              |
| `pnpm check`                                  | Lint, types and the TypeScript tests          |
| `pnpm test:dart`                              | Dart analysis and tests of the scoring engine |
| `pnpm test:app`                               | Android app: analysis and tests               |
| `pnpm db:migrate`                             | Brings the database up to date                |
| `bash scripts/create-owner.sh`                | First admin, or a way back in                 |
| `bash scripts/build-app.sh`                   | The signed Android app                        |
| `bash scripts/release-app.sh`                 | Puts the signed app on GitHub as a release    |
| `bash scripts/sample-data.sh add` or `remove` | Example coffees for a demo, in and out        |

<img src="docs/assets/readme-divider.svg" alt="" width="100%">

## Layout

```text
apps/web/                  Next.js website
apps/api/                  NestJS API, database schema and migrations
apps/mobile/               Flutter app for Android
packages/contracts/        shapes and rules shared by the API and the apps
packages/protocols/        scoring forms as data, and the engine in TypeScript
packages/protocols_dart/   the same engine in Dart
packages/brand/            which cup of coffee every lot gets
scripts/                   setup, first admin, app build, release, sample data
docs/releases/             what is new in each version of the app
docs/HOW-IT-WORKS.md       the rules of the lab, and where each one is in the code
DEMO.md                    how to show it to a client
Dockerfile, render.yaml    one container for the website and the API
```

<img src="docs/assets/readme-divider.svg" alt="" width="100%">

## Quality bar

Every step ships only once all of this passes on a clean clone:

- **425 TypeScript tests**: scoring, who sees what before a reveal, access rules, lots, reports and pages.
- **240 Flutter tests**: the same rules on the phone, and saving without internet.
- **Shared cases**: both engines run the same example sheets, so the phone and the server cannot disagree.
- **Security**: content security policy, security headers, rate limits and hashed one-time links.

<img src="docs/assets/readme-divider.svg" alt="" width="100%">

## Online

A push to `main` builds the container on Render, brings the tables up to date and starts the new version.
The free plan sleeps when nobody uses it, so open the site a few minutes before a meeting.
The details, and how to go back, are in [How it works](docs/HOW-IT-WORKS.md#online).

<img src="docs/assets/readme-divider.svg" alt="" width="100%">

<details>
<summary><b>Build history</b>: built in loops, newest first</summary>

<br>

| Loop       | What it added                                                                                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **30**     | The first release of the Android app, and a privacy page.                                                                                                        |
| **29**     | Real cups of coffee for every coffee, and new large pictures.                                                                                                    |
| **28**     | New pictures of the new design in this README.                                                                                                                   |
| **27**     | A new look: journey tabs, floating menu and page cards, on the website and the app.                                                                              |
| **26**     | This README, with its banner and diagram.                                                                                                                        |
| **25**     | Ready to show to a client.                                                                                                                                       |
| **24**     | Your own scoring forms.                                                                                                                                          |
| **23**     | A report link for buyers.                                                                                                                                        |
| **22**     | Guests and cuppers who are left out.                                                                                                                             |
| **21**     | Blind, double-blind and open tables.                                                                                                                             |
| **20**     | One frame, a start screen and the way of a lot.                                                                                                                  |
| **19**     | How strong a coffee is.                                                                                                                                          |
| **18**     | The decision about a lot.                                                                                                                                        |
| **17**     | The calculated ECX grade.                                                                                                                                        |
| **16**     | Roasting samples.                                                                                                                                                |
| **15**     | Grading green beans.                                                                                                                                             |
| **14**     | The recipe and the table clock.                                                                                                                                  |
| **13**     | Fix a mistake in a locked sheet.                                                                                                                                 |
| **12**     | Labels to print and scan.                                                                                                                                        |
| **11**     | Coffee lots in the phone app.                                                                                                                                    |
| **10**     | Coffee lots and their history.                                                                                                                                   |
| **9**      | Tests that do not depend on the speed of the computer. New passwords, new roles and leaving the team.                                                            |
| **8**      | Run a cupping from the phone.                                                                                                                                    |
| **7**      | Android app.                                                                                                                                                     |
| **6**      | Online.                                                                                                                                                          |
| **5**      | Coffee reports and panel agreement.                                                                                                                              |
| **4**      | Cupping sessions.                                                                                                                                                |
| **1 to 3** | The base: the workspace, the scoring forms as data and the scoring engine in TypeScript and Dart. The API, the database and sign-in. The website and its design. |

</details>

<details>
<summary><b>Still open</b>: before real use</summary>

<br>

- The scoring form called CVA belongs to the Specialty Coffee Association. Get its consent before the lab
  is used outside the team. Until then, buyer reports leave CVA scores out.
- Scores are the lab's own, not an SCA or Q certificate. The ECX grade is calculated, not official.
- Permission to use the photographs.
- The [privacy page](apps/web/app/privacy/page.tsx) says what the code does. The company has to check it
  and add its own contact.
- A domain name.
- A safe copy of `addis-cupping.jks` and `key.properties`, or the app cannot be updated.
- iPhone app, Amharic and Afaan Oromoo.

</details>

<img src="docs/assets/readme-divider.svg" alt="" width="100%">

## Requirements

Node.js 22 or newer (the server runs 26) &middot; pnpm 12.15 &middot; a free Neon Postgres project &middot;
Flutter with Dart 3.13 or newer for the app.

<div align="center">
<br>
<sub>Built in loops, each one tested on a clean clone before it shipped.</sub>
</div>
