# How it works

The rules of the lab and why the code does what it does. Start with the [README](../README.md).

## The places

- The website has one frame for every page: a menu on the left, or at the bottom on a phone.
  The app has the same menu at the bottom. `apps/web/lib/menu.ts` says who sees what. Scoring,
  the table clock and signing in fill the whole screen, without a menu.
- The first screen comes from `GET /v1/home`: what waits for this person, the open tables, how
  many lots wait for each step, and the latest coffees. The app keeps it for when there is no
  internet.
- What waits is in the order of `todosOf` in `packages/contracts/src/home.ts`: a cup gets cold,
  a cupper waits for an answer, a table waits for its names, and a lot can wait until tomorrow.
  A lot on hold does not wait again until somebody finds out something new about it.
- A lot goes from its green beans to a sample roast, a blind cupping and the decision. The rule
  is `stepOf` in `packages/contracts/src/steps.ts`. The app has it in `lib/core/steps.dart`, and
  the list of lots has it as SQL in `lots.service.ts`. A test compares all three. A lot that was
  already cupped goes to the decision, also without a grading or a roast.
- `/lots/compare` shows two to four lots next to each other, with their latest blind table. The
  parts of a form are compared only when all of them were cupped with the same form.
- Two files for Excel: `/v1/sheets/lots` has every lot in the store, and `/v1/sheets/sessions/:id`
  has one row for each score, only after the reveal. A text that starts like a formula gets a
  sign in front, so opening the file runs nothing.
- Finding a table looks only at its name. Finding it by a coffee would tell what is on it.
- `/standards` shows the limits that the code uses, from the same constants.

## Cupping sessions

- A judge or admin sets the table: the coffees, the form and who will cup. Every coffee
  gets a random code: three digits, three letters, or A, B, C and 1, 2, 3 for training. Any
  two codes of three signs differ in at least two of them.
- Until the reveal, the API sends the names only to the person who set the table. If that
  person also cups, those scores are shown in the results but not counted.
- The sender picks the id of a new session, so a request that is sent twice after a lost
  answer makes one session.
- Every tap is saved by itself. Without internet the sheet stays on the device and is
  sent when the connection returns.
- A cupper cannot change a locked sheet. The reveal closes the scoring for everyone.
- To fix a mistake in a locked sheet, the cupper asks and gives a reason, and the host opens
  that one sheet. Both are possible only before the reveal, while the names are hidden.
- An opened sheet has to be locked again, or it does not count.
- Every opened sheet is recorded: the reason, the score before and after, and who opened it.
  Everyone at the table sees the record after the reveal. The record cannot be removed, and
  a session that has one cannot be deleted.
- Opening a sheet raises its revision, so a phone that still has the locked copy drops it.

## Blind, double-blind and open tables

- Blind: the host knows the names, so the scores of the host do not count.
- Double-blind: the host puts a tag on each sample and sees which name has which tag. A helper
  sees which tag gets which code, puts the codes on, and says so. The API gives nobody both
  halves before the reveal, so the scores of the host and the helper count too.
- Open: everybody sees the names. The results have an average, but it never counts for a lot or
  for the panel agreement. `apps/api/src/sessions/blind.ts` holds this rule for every query.
- A table can have a date. It waits on the start screen from 12 hours before. Dates are chosen
  and shown on the clock of Addis Ababa, whatever clock the computer or the phone has.
- `PATCH /v1/sessions/:id` changes the name, the date and the purpose until the reveal. The kind,
  the codes and the coffees stay as they are.
- The rules are in `packages/contracts/src/tables.ts` and `apps/mobile/lib/core/tables.dart`.
  Change both. Both run the cases in `packages/contracts/test/tables.json`.

## Guests and cuppers who are left out

- The host can add a guest from outside the lab, such as a buyer, to a table that is not
  revealed. Each guest gets a link of their own, shown once. The secret is after `#`, so it
  never reaches a server log. A new link stops the old one.
- The guest page (`/guest`) hands the secret to the API once. The API answers with a cookie
  that scripts cannot read, and the guest scores with the normal pages. Only routes marked
  `@Guests()` accept that cookie, and a guest reaches nothing but their own table. The link
  works until the reveal and two weeks after it.
- A guest is a row in `user` with the role `guest`. They never appear in the team, cannot sign
  in, and their scores count like any blind cupper's. The panel agreement leaves them out.
  A guest who scored nothing can be taken off; a table made by mistake takes its guests along.
- The host can leave a cupper out, with a reason, before or after the reveal, and count them
  again. Their scores stay on the sheets but count nowhere: not the table, not the lots, not
  the PDF and not the agreement. Everybody at the table reads who did it and why.
  `apps/api/src/sessions/blind.ts` holds this rule for every query.

## A report link for buyers

A judge or an admin can make a link to one revealed coffee, on its page on the website or in
the app. The buyer opens it without an account and sees the flavors, the lot, the sample and
the green beans, and can download the PDF. It names no cupper, no table and no other coffee.

- The link is shown once and works for 90 days. A new link stops the old one, and it can be
  turned off. It also stops when the person who made it leaves the team.
- The page is live, so a later correction or a cupper left out changes what it shows.
- Scores from the CVA form stay off the page and off its PDF. When the SCA has agreed, write
  `allowed` as the value of `CVA_SHARING` under Environment in Render. Scores from the 2004
  form are shown.
- The PDF that the team downloads always has the scores. Ask the same question before sending
  that one outside.

## Your own scoring forms

An admin makes them on the website under **More**, then **Your own forms**: up to 12 parts
on one scale, up to 3 checks on each cup, and 1 to 10 cups. The score is out of 100. A change
makes a new version, and a session keeps the version it was set with. A form that is no
longer used is only retired. The phone app needs no update.

Going back to the version before this one: sessions that were set with a form of your own
cannot be opened there. Nothing is lost, and they open again after the next update.

## Grading green beans

- Judges and admins count the defects in 350 g of a lot, on the website or in the app. The 16
  defects, and how many beans make a full one, come from the SCA form for arabica (May 2025).
- Within the limits means: no full defect of category 1, at most 5 of category 2, a blue-green
  to green color, no strange smell and a water activity below 0.70. Things that nobody
  measured do not count against a lot. Full defects are never rounded up.
- The warning for moisture uses the limits of the International Coffee Organization for
  export: 8 to 12.5 percent. It does not change the verdict.
- The rules are in `packages/contracts/src/green.ts` and `apps/mobile/lib/core/green.dart`.
  Change both. Both run the cases in `packages/contracts/test/green.json`.
- A grading is never changed. A corrected one is a new one, and the newest counts. It also
  sets the moisture of the lot, and stands in the PDF report of the coffee.
- This is not the export grade of Ethiopia. That is the next section.
- The drawings of the defects are ours: `apps/web/public/defects`. The app has them as
  pictures of 176 pixels in `apps/mobile/assets/defects`.

## The cups of coffee

- Every coffee has a real cup, seen from above: one of 11 photos, turned by some degrees. The
  code of the coffee or the id of the lot decides which one, so it stays the same. The rule is in
  `packages/brand/src/cups.ts` and `apps/mobile/lib/core/cups.dart`, and
  `packages/brand/test/cups.json` checks both.
- The photos are in `apps/web/public/cups`, `apps/api/assets/cups` for the PDF, and
  `apps/mobile/assets/cups`. Keep the same numbers in all three.
- They come from Unsplash, whose license allows commercial use without a credit. In order, each
  one is at `unsplash.com/photos/` and then: `nBJHO6wmRWw`, `WU7geESRAIY`, `h0OcUPm38w8`,
  `tvsIMSM1ZKc`, `G4Zf0ThPDH4`, `AIkFaeX9ILc`, `KVOdNW3_O50`, `t2hMcW-XcXw`, `sjQEsvk96h0`,
  `QGtkcCWHaqE`, `ma90umjzwT4`.
- The large pictures `steam`, `teal`, `splash` and `latte` came from the owner of the project.
  Find out who made them before the platform is sold.

## The calculated ECX grade

- Judges and admins work out which grade the Ethiopia Commodity Exchange would give a lot: up
  to 40 points for the raw beans and 60 for the cup. It is not an official grade, and the
  screens say so.
- The points come from the "Coffee Contracts" of the ECX, September 2015. The scan is hard to
  read, so the washed table was checked against Table 1 of doi.org/10.1155/2022/9184374, and
  the grades against doi.org/10.1080/23311932.2023.2196868. If the ECX has a newer table,
  change the numbers.
- The rules are in `packages/contracts/src/ecx.ts` and `apps/mobile/lib/core/ecx.dart`. Change
  both. Both run the cases in `packages/contracts/test/ecx.json`, which were worked out by hand.
- There is no grade until every part is judged. The raw beans can be saved today and the cup
  tomorrow. Every save is a new sheet, and the newest counts.
- A new sheet starts with the primary defects, the moisture and the screen of the newest
  grading of the green beans. These two forms do not have the same defects, so check them.
- The grade in the details of a lot is what its papers say. This one never changes it. The
  person who fills in this sheet knows the lot, so it never counts as a blind score, and it is
  not in the PDF for buyers.

## Roasting samples

- Judges and admins write down each sample roast of a lot, on the website or in the app: when
  the beans came out, the times, the weights, the color and what went wrong.
- The limits come from SCA standard 102-2024: a color of 63 on the Agtron "Gourmet" scale,
  and a rest of 8 to 24 hours until the water goes in. The standard gives no tolerance for
  the color, so we use 1 point, from the protocol before it.
- A sample outside the standard gives a warning, and never blocks a table. The standard asks
  to report it to everyone, so the results and the PDF say it.
- The rules are in `packages/contracts/src/roast.ts` and `apps/mobile/lib/core/roast.dart`.
  Change both. Both run the cases in `packages/contracts/test/roast.json`.
- `PUT /v1/lots/:id/roasts/:roastId` makes a roast or completes it, because the color is
  measured later. After a revealed table used it, the server refuses changes with 423.
- A coffee on a table keeps the roast that was chosen for it. Until the reveal the API sends
  it only to the host, like the name.
- The timer counts from the time at which the beans went in. It goes on when the page or the
  app is closed.

## The decision about a lot

- An admin approves a lot, rejects it or puts it on hold, and always writes down why. Judges
  see the decision. Cuppers do not, because they do not see the lots.
- A decision keeps a copy of what the lab knew: the newest blind score, the ECX grade and the
  green beans. When something new comes in later, the lot says so.
- The server refuses a decision with 409 when the person had not seen the newest facts of that
  moment. What came in after the decision does not count against it, because a phone without
  internet can send both later. The app sends a grading before the decision about it.
- Nothing here may tell that a lot is on a table that is still blind. Only revealed scores
  count as facts.
- A decision is never changed. A new one takes its place, and the old one stays.
- The rules are in `packages/contracts/src/decision.ts` and
  `apps/mobile/lib/core/decision.dart`. Change both. Both run the cases in
  `packages/contracts/test/decision.json`.
- The decision is not in the PDF for buyers.

## How strong a coffee is

- The host can ask the cuppers of a table to describe the coffees too: a strength from 0 to 15
  for seven parts, up to two main tastes and up to two words for the mouthfeel. This follows
  SCA standard 103-2024. It is off unless somebody asks for it, because it takes longer.
- It never changes a score. Strong is not better, and the results say so.
- The standard also has lists of flavors. The lab keeps its own flavor words for that, in one
  list for the whole coffee.
- Only blind cuppers count in the averages, as with the scores.
- A new page or app wants every strength before a sheet can be locked. The server does not,
  because an older phone app cannot send them. When such an app saves a sheet, the server keeps
  the description that is there.
- The rules are in `packages/contracts/src/description.ts` and
  `apps/mobile/lib/core/description.dart`. Change both. Both run the cases in
  `packages/contracts/test/description.json`.

## The recipe and the table clock

- Every session has a recipe: what a bowl holds, the coffee and the water temperature, and
  when to break the crust. It starts with the middle of the SCA standard: 8.25 g for 150 ml
  at 93 degrees, and 4 minutes. The next table starts with the recipe of the last one.
- Every coffee has its own clock, because the water reaches the last bowls minutes after the
  first ones. Anyone at the table can tap "Water is in". The first tap counts.
- The rules are in `packages/contracts/src/clock.ts` and `apps/mobile/lib/core/table_clock.dart`:
  break for one minute, taste from 8 minutes, cold after 60. Change both. Both run the cases
  in `packages/contracts/test/clock.json`.
- The clock stands in front of the cuppers, so it must never show a name, also not to the host.
- All devices follow the time of the server, from the `Date` of its answers. A tap without
  internet is sent later with its age, so the server still gets the right time.

## Coffee lots

- Judges and admins keep green coffee as lots: region, station, altitude, harvest, grade,
  bags. Only the name is needed. Cuppers do not see the lots.
- A coffee on a table can come from a lot. The table keeps a copy of its name, origin and
  process, so changing the lot never changes an old result.
- A lot shows every cupping after its reveal. Before that, nothing on a lot page may tell
  that the lot is on a table, because a judge can be a blind cupper there.
- Lots are put away, not deleted, so their history stays.
- The PDF report shows the station, altitude, variety, harvest and grade. The stock, the
  moisture, the lot number and the remarks stay in the lab.

## Labels and table cards

- `GET /v1/lots/:id/labels?count=10` draws labels for sample bags, ten on an A4 page.
  `GET /v1/sessions/:id/cards` draws one card for each code on a table, for the host and
  the helper.
- The cards hold only the code and the name of the session. A lot must never appear on them.
- The printed codes are links to the website (`WEB_URL`), so any phone camera can read them.
  A label opens the lot, for judges and admins. A card opens the scoring at that coffee.
- Android opens these links in the app when the website has
  `apps/web/public/.well-known/assetlinks.json`. `build-app.sh` writes that file from the
  key of the app. Put it online before you install the app, because Android asks then.
- Do not rename the pages `/lots/...` and `/sessions/...`: labels are already printed.

## Reports and agreement

- `GET /v1/sessions/:id/coffees/:coffeeId/report` draws the one-page PDF. The API makes it,
  so the website and the phone app give the same file. It holds only blind scores, and it
  names no cupper and no other coffee.
- The Panel page compares each cupper with the average of the others on the same coffees,
  over 180 days. It needs 5 shared coffees. Cuppers see only their own numbers.

## Online

The `Dockerfile` puts the website and the API in one container. Only the website can be
reached from outside. `render.yaml` tells Render how to run it.

- A push to `main` puts the new version online. It first brings the tables up to date.
- A new migration must also work with the version before it, because that one is still
  online while the new one starts.
- To go back, open the service in Render, then Events, and choose Rollback on the last good
  version. The tables stay as they are, which is safe because of the rule above.
- The free plan sleeps after 15 quiet minutes and takes about a minute to wake.
- Secrets live in Render under Environment, never in this repository.

## Android app

```bash
bash scripts/build-app.sh   # makes the signed app, and prints what Google needs
cd apps/mobile && flutter run --release   # puts it on a phone with a USB cable
```

- The app uses the online server. For a server on your own computer, add
  `--dart-define=SERVER=http://192.168.1.5:3000` with the address of that computer.
- Keep a copy of `apps/mobile/android/addis-cupping.jks` and `key.properties` in a safe
  place. They are not in git. Without them nobody can update the installed app.
- Google login needs an Android client in Google Cloud with the package name and the
  SHA-1 that `build-app.sh` prints.
- Everything is saved on the phone first. `lib/core/sheet_saver.dart` sends it, and tries
  again until the server has it.
- Judges can set a table in the app, and admins can invite people. A table that is not
  ready stays on the phone.
- Judges and admins can add lots without internet. `lib/core/lots.dart` keeps each new lot
  on the phone until the server has it. The phone picks the id, so a lot that is sent twice
  is made once. Changing a lot that the server already has needs internet.

### A new version of the app

1. Raise both numbers in `apps/mobile/pubspec.yaml`, for example `1.0.1+18`, and write the
   first one in `apps/mobile/lib/core/version.dart` too.
2. Say what is new in `docs/releases/v1.0.1.md`.
3. Commit and push, then run `bash scripts/release-app.sh`.

The script stops when the key is missing, when something is not pushed, or when the number
after the `+` is not higher than in the last release. It sends everything as a draft first,
so it can be run again after the internet drops. The website and the README always link to
the newest release. That link works for visitors only while the repository is public.

## Accounts

- Nobody can sign up. An admin makes an invite link on the Team page. It works once, for
  7 days, and only its hash is stored.
- Roles are `admin`, `judge` and `cupper`. Every API route needs a login unless it is
  marked `@Public()`.
- Google login works only for an email that is in the team or has an open invite.
- On the Team page, or in the app, an admin can give somebody a new role, make a link for a
  new password, or remove them. The password link works once, for 24 hours. A new password
  ends every login of that person.
- Somebody who is removed is signed out at once. Their scores stay in the old results, their
  open sessions go to the admin who removed them, and an invite lets them back in.
- Admins cannot change or remove themselves, so there is always at least one. When an admin
  loses that role, the links they made stop working.
- Change your own password under Your account. It signs out every other place.
- Is the only admin locked out? Run `bash scripts/create-owner.sh` again with the same email.

## Showing it to somebody

`bash scripts/sample-data.sh add` puts example coffees, cuppers and tables into the lab of
`apps/api/.env`, and `remove` takes exactly those out again. See [DEMO.md](DEMO.md).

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
