# Showing the lab to a client

## The day before

1. Put the example coffees in. They are marked "(sample)".
   `bash scripts/sample-data.sh add`
2. Sign in on the website and on your phone, and look through every step below once.
3. Run the same command again, so that the live demo table is fresh.

Run it on the day of the meeting or the day before: the dates are counted from then.

## Ten minutes before

Open https://addis-cupping.onrender.com. The free Render plan puts the site to sleep
when nobody uses it, and the first page then takes about half a minute. Open it again
if the meeting starts late.

Have a second way online ready, such as your phone's hotspot.

## The walk, about 10 minutes

| Show                           | Say                                                         |
| ------------------------------ | ----------------------------------------------------------- |
| Home                           | What waits for me today, and where every lot stands         |
| Lots, then one lot             | One record: green beans, sample roast, cupping, decision    |
| Sessions, "Live demo table"    | Cuppers see codes only. Names stay with the host            |
| Score one coffee, on the phone | It keeps working without internet and sends later           |
| "Reveal the coffees"           | Names and scores appear together, so nobody follows anybody |
| "Arrivals table", one coffee   | The panel average, each cupper, flavors, PDF report         |
| Compare two lots               | Side by side, to choose what to offer                       |
| Panel agreement                | Who scores high or low, to train the panel                  |
| Team, Your own forms           | Invite only, and the lab's own scoring form                 |

## Answer these truthfully

- The sample coffees and their scores are invented, to show how it works.
- Scores are the lab's own. They are not an SCA or Q certificate.
- The ECX grade is calculated from published templates. It is not an official ECX grade.
- Buyers get a report link. It leaves out CVA scores until the SCA agrees to that.
- The phone app is for Android, in English. iPhone, Amharic and Afaan Oromoo come later.

## Afterwards

`bash scripts/sample-data.sh remove`

It takes out the sample coffees, sample cuppers and sample sessions, with everything
done on them. It removes nothing if one of your own sessions uses them.

## Before the client uses it for real work

- A paid Render plan, so the site does not sleep.
- Check how Neon keeps backups on your plan, or pay for longer ones.
- A domain name of their own.
- Ask the SCA about using the CVA forms and about showing scores to buyers.
- Permission to use the photos.
- The company checks the privacy page of the website and adds its own contact.
- A safe copy of `addis-cupping.jks` and `key.properties`. Without them the app
  cannot be updated on the phones.
