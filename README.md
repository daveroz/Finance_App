# Trip planner

Plan what a trip will cost before you go: flights, stays, food, getting around, experiences and insurance. Each section
says whether you pay in your own currency or theirs, by card or in cash. The total shows in either currency, for the
whole group, a person or a day. It is built on the **Trip** tab of `Finance_Book_2.xlsx`, in a black-and-grey style
with the car's lights in its motion.

## Run it

A static web app with no build step and nothing to install.

```sh
npm start          # or: python3 -m http.server 8080
# then open http://localhost:8080
```

Opening `index.html` straight from the file system works too. Live rates and the offline cache need `http(s)`.
GitHub Pages serves it as it is: Settings, Pages, deploy from the branch root. It installs as an app (PWA) from the
browser's menu.

```sh
npm test           # the calculation and translation tests (node --test), no dependencies
```

## The Android app

`android/` wraps the planner in an APK, the same way Worldly is built. GitHub Actions builds it on every push
(`.github/workflows/build.yml`). The newest signed build is always at:

https://github.com/daveroz/Finance_App/releases/download/latest/TripPlanner.apk

Each run's APK is also attached to the run in the Actions tab.

- The planner's files are bundled into the APK, so it works offline and only goes online for rates and flags.
- Wise's live rate works in the app (Android fetches it, so the browser's CORS block doesn't apply).
- Export opens Android's "save as" screen, and import opens the file picker.
- Back closes a dialog, then returns to the plan.
- Every build's version number is the Actions run number, so each build is newer than the last.

### Icon

The icon is drawn in the app's own style by `tools/make_icon.py`: on black, an upright travel case in one light grey
line (its pull handle up, two square wheels) and the display's clay line across it, as under the plan's total. Square
ends, one colour, nothing else. The script writes the adaptive icon's layers, the legacy icons, the themed (monochrome) icon and the web app's icons:

```sh
python3 tools/make_icon.py android/app/src/main/res assets preview.png   # needs numpy and Pillow
```

### Signing, so updates install over each other

Android only installs an update that is signed with the same key as the version already on the phone. Builds are
signed with one fixed key, kept in a single repository secret, `SIGNING_KEYSTORE_BASE64` (Settings → Secrets and
variables → Actions → the **Secrets** tab; Variables, Environments, Codespaces and Dependabot secrets don't reach the
build). It holds the keystore's password, a colon, then the keystore file in base64:

```sh
printf '%s:%s' "$PASSWORD" "$(base64 -w0 trip-planner.keystore)"
```

The same secret, unchanged, signs Monthwise too ([daveroz/Finance_Manager](https://github.com/daveroz/Finance_Manager)):
one key for both apps. The key inside is called `tripplanner` and shares the keystore's password. The password travels inside the secret,
not in the workflow, because this repository is public: with the password public, anyone who came across a copy of
the keystore file could sign updates as you. (The older form, the keystore alone in `SIGNING_KEYSTORE_BASE64` and its
password in `SIGNING_KEYSTORE_PASSWORD`, still works.)

Before building, the workflow checks that the key opens, and says what to fix if it doesn't.

Without it, builds are signed with a throwaway key, can't install over an existing copy, and aren't published to
the `latest` release. Keep your own copy of the keystore and its password: GitHub never shows a secret again, and
without the key no future build can update the app on your phone. Never commit the keystore; this repository is
public, and `.gitignore` keeps `*.keystore` out.

Each run's summary prints the APK's signing certificate (SHA-1 and SHA-256), so you can check that it's your key.

### Google Drive backups

Like a chat app's backups: connect a Google account once, on the Trips page, and the app keeps a copy of every trip
in your own Google Drive, in a folder called **Trip planner**, as often as you choose (daily, weekly or monthly, on
Wi-Fi only or any network). Each backup replaces the one before, so Drive holds one file, `Trip planner backup.json`,
the same file Export makes. **Back up now** sends one straight away and **Restore** brings the Drive copy back.
Every page also has a round back-up button at the top right (on the plan, beside the +): it backs up to Drive at once,
shows a tick when the copy has landed, and says why if it failed. Until Drive is connected it opens the Trips page; in a
browser it saves a backup file.

- Android picks the moment: a backup waits for a network (Wi-Fi if you asked for it) and a battery that isn't low, and
  the schedule survives a restart.
- A fresh install that has only the sample trip never uploads on its own, so it can't overwrite a good backup. On a
  new phone, connecting the same account finds the backup and asks before it replaces anything.
- The app only ever sees the files it made itself (Google's `drive.file` permission), not the rest of your Drive.
- Android's own phone backup also keeps the last saved copy of your trips, as a second net.

Google lets an app into Drive only once the app's package and signing key are registered with a Google Cloud
project. That's a one-time setup, and the same project can serve Monthwise too:

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project (or open the one you use).
2. **APIs & Services → Library**: enable the **Google Drive API**.
3. **Google Auth Platform** (OAuth consent screen): choose *External*, fill in the app name and your email, add the
   scope `https://www.googleapis.com/auth/drive.file`, then **Publish app** so it's in production. In testing mode
   Google signs you out of the app every seven days. With only `drive.file` Google doesn't need to review it; you'll
   see an "unverified app" notice the first time, which you can go past.
4. **Clients → Create client → Android**: package name `app.tripplanner` and the SHA-1 of the signing key. For this
   repository's key that's:

   ```
   91:9B:91:9C:A5:92:C2:3E:43:61:96:1D:FE:1B:06:EE:3E:AA:04:28
   ```

   Every build's summary prints it, and so does the app itself under the Drive card until the setup is done.

No client ID or key goes into the app: Google recognises it by the package and the certificate. Until the setup is
done, connecting says so and shows the two values to register.

## What it does

- **Top of the plan:** a row of your saved trips. Tap one to switch to it, or tap + to start a new one. Below it are
  the trip total, which you can flip between your currency and the trip's, plus a person and a day. Then come people
  and days, each with − and + either side of its number, and under them the trip currency with today's rate. Tap the
  currency's row, or its **Change** button, to pick another.
- **Six sections**, each with a subtotal and two segmented controls (side by side when they fit, else one under the
  other):
  - **Currency:** your money or theirs. Switching converts the prices already typed, so the total moves only by the fee.
  - **Card or cash:** foreign card purchases add your bank's card fee (default 2%). Foreign cash uses the rate the
    exchange house gives you, which you type in. Payments in your own currency carry no fee.
  - **The cash rate**, for each trip: tap a cash section's note (or open the Rates page) and type the rate off the
    exchange house's board, for example 1 EUR = 4,550 COP. Until you do, the market rate stands in, and the note says
    so. If you take dollars instead, pick **Dollars** and type two rates: what a dollar costs at home (1 USD =
    3,980 COP) and what it gets there (1 USD = 0.86 EUR). The planner works out what each euro costs you, and the
    summary says how many dollars to take. Trips in dollars only need the first rate.
  - **Card and cash side by side:** the same screen shows what 1 unit of the trip's currency costs at the market
    rate, by card and in cash, and how far your cash rate is above the market. The **card fee** is your bank's
    foreign transaction fee on top of about the market rate.
- **Flights:** pick an airline (28 carriers) and set short- or long-haul, one way or round trip, and stops. Seats are
  estimated per flight (every take-off), checked bags for the whole trip per direction (one a person first, then a
  second each), and a cabin bag only where the airline charges for one. Every estimate can be replaced with the price
  you actually see.
- **Stays:** Airbnb, Booking.com or Hotel, each with its own cleaning fee, guest service fee and taxes (below). Add an
  optional city tax per person per night. A listing's price a night changes with the number of guests searched for,
  so the price is typed for the trip's people, and for any other number of people you look up; the plan uses the one
  for the trip's people and estimates the rest, the way most hosts charge for guests (below), until you type them.
- **Trips:** the backups first, laid out as Monthwise's Settings: Google Drive (the Android app backs up on a
  schedule, below), then a backup file to save or restore from. Under them, your saved trips: as many as you like,
  duplicate one to compare versions. Trips are kept on the device (localStorage).
- **Summary:** one card that starts with what one more day and one more person would add to the total. Under it,
  quieter, the split between what's booked from home and what's spent there (a bar, with each part's amount and
  share), and the money a person needs a day there, in the trip's currency. Below the card, the sections in two
  lists, before you go and while you're there, each in the currency it's paid in, with how it's paid and, for what's
  spent there, its part a day, a night or a person. Each saved trip shows a small bar of its own on its tile.
- **Rates:** your home currency, the rate source and its age, the card fee, the trip's cash rates, and a manual rate
  for card payments when you already know the rate your bank gives.
- **English or Spanish:** the planner speaks Spanish when the phone is set to Spanish (any region), and English
  otherwise. On Android 13 and later you can also set the app's own language in Settings, Apps, Trip planner,
  Language, and leave the phone as it is. In a browser it follows the browser's first language. Currency names come
  in Spanish too, and the currency search finds them either way ("peso", "dólar"). Amounts keep the same digits in
  both languages (1,250,000.50), and the names you type for trips and costs stay as you typed them. The sample trip
  and a new trip get their names in the language the app opens in.

## The sections

| Workbook (Trip tab)   | Planner              |
|-----------------------|----------------------|
| Flights               | **Flights**          |
| Lodging               | **Stays**            |
| Meals                 | **Food & drink**     |
| Transport             | **Getting around**   |
| Activities            | **Experiences**      |
| Insurance             | **Travel insurance** |

The sample trip ("Europe": 3 people, 15 days, euros) starts from the sheet's inputs. With the sheet's flat seat and bag
prices typed in, `tests/model.test.js` matches its flights, meals, transport, activities and insurance totals line by
line. The food check also adds the new 10% service charge. Out of the box, the sample uses Avianca's seat and bag
estimates instead. Two quirks in the sheet:

- The activities total (`D46 = SUM(D43:D44)`) leaves out the third train ride. The planner counts all three.
- `I46` reads the Meals currency flag (`$B$24`) instead of Activities' own (`$B$41`). Both are "N" in the sheet, so
  the figure doesn't change.

The sheet's lodging cleaning (2% a night) and taxes (4% a night) are replaced by the platform estimates below.

## How a line is priced

```
quantity  = count × (people, if it is for each person) × (days | nights = days − 1 | once)
by card   = price × quantity × rate × (1 + card fee)       (no fee when paid in your own currency)
in cash   = price × quantity × cash rate
cash rate = the exchange house's rate for 1 of the trip's currency, or, via dollars,
            (what 1 USD costs at home) ÷ (what 1 USD gets there)     (the market rate until you type one)
```

- **Food & drink** adds a service charge (default 10%) on top.
- **Flights:** fares are typed per person. Estimates are:
  - seats: per person, per flight. A round trip with one stop is 4 flights.
  - checked bags: a count for the whole trip, per direction, shared out one a person first. Airlines charge their
    dearer second-bag price only for a person's second bag, so with 3 people and 4 bags it's 3 first bags and 1
    second (two each at most). The first and second bag prices can each be typed.
  - cabin bag: only where the airline charges for it.

  Fees are typical USD figures for the cheapest economy fare, converted at today's rate. They are estimates and vary
  by route and date. Checked again in December 2026: the US carriers' 2026 bag fee rises, Avianca's Light fare taking
  a carry-on again on international flights (Colombian domestic Basic is still a personal item only), the Basic
  fares of Lufthansa, KLM and Air France on European flights charging for the cabin bag, and Spirit, which stopped
  flying in May 2026.
- **Stays:** the price a night for the trip's number of people × nights. A number of people with no price typed is
  estimated: between two typed prices, the line between them; past the largest of two or more, their last step again.
  Otherwise (one price typed, or fewer people than the smallest typed) it goes the way most hosts charge: the price
  covers 2 guests and each guest past them adds 10% of it a night, so from one price P for n people,
  price for m = P × (1 + 0.1 × max(0, m − 2)) / (1 + 0.1 × max(0, n − 2)). A host sets how many guests the price
  covers, most often 2, and a charge for each guest past them; about a third of Airbnb listings charge one (half of
  those that sleep 3 or more), mostly $25 a guest a night or less, around 10% of a night (BnB Facts on about 192,000
  US listings; PriceLabs' and Hospitable's guides). Then:

  | Platform    | Cleaning (once)       | Guest service fee   | Taxes |
  |-------------|-----------------------|---------------------|-------|
  | Airbnb      | about 40% of a night  | none (in the price) | 8%  |
  | Booking.com | about 15% of a night  | none                | 10%   |
  | Hotel       | included              | none                | 12%   |

  Taxes apply to nights plus cleaning. Each figure can be overridden. Airbnb has no guest fee since it moved its fee
  to the hosts (15.5%, already in the price they show; from October 2025, the last listings by October 2026). US
  listings' cleaning fees average $161 a stay against nights of $250 to $330, southern Europe's less: 40% of a night
  is the middle.

  Taxes go by the destination first, the trip's currency standing for it (`STAY_TAXES` in `js/data.js`): a rate on
  nights and cleaning for what the shown price leaves out, and a city tax a person a night. The platform's rate above
  is for a currency the table doesn't list (BRL, THB, AED and others, where the sources disagree).

  | Trip currency | Taxes added | City tax, a person a night |
  |---------------|-------------|----------------------------|
  | USD | 15% (US lodging taxes average 15.5%) | |
  | CAD | 16% (GST or HST and a city accommodation tax) | |
  | MXN | 19.5% (16% VAT and a state lodging tax) | |
  | PAB · CRC · GTQ · DOP | 10% · 13% · 22% · 28% | |
  | EUR · CHF · CZK | none (VAT is in the price) | about €4 · CHF 3 · 50 CZK |
  | GBP · Nordic · PLN · RON · BGN · AUD · NZD | none (VAT or GST is in the price) | |
  | HUF · TRY | 4% (Budapest) · 2% | |
  | JPY | none (consumption tax is in the price) | about ¥200 |
  | SGD | 19.9% (10% service charge and 9% GST) | |
  | COP · PEN · CLP · ARS · UYU | 19% · 18% · 19% · 21% · 10% for residents; none for visitors from abroad | |

  A visitor is anyone whose home currency isn't the trip's. Type the rate or the city tax you see to replace them.

## Rates

Rates come from the same sources, in the same order, as Worldly's currency converter widget (`Fetcher.java` in
Widget-App):

1. **Wise** live mid-market rate, where the browser allows it.
2. **fawazahmed0/currency-api**: the daily table via jsDelivr, or `currency-api.pages.dev` if that fails.
3. **open.er-api.com**.

The table is cached for an hour. Until the first answer arrives, the planner uses Worldly's built-in rates, so it
works offline. In a browser, Wise usually refuses requests from a web page (CORS), so the daily table is the source
you will normally see. The Android app gets Wise's live rate.

## Look and motion

Black and steps of grey for every surface, square edges, round icon buttons and bold capitals for titles. Colour
appears only where it means something, from one palette: the accent (clay, `#C18B68`) on a chosen switch and on the
open trip's name, and one colour a category on the plan's bar and each saved trip's small bar.

- **The plan's total** reads left to right like a headline, with the other currency under it: tap "≈ 13,804 EUR" to
  show every figure in that currency. Under it, a bar of where the money goes (each section in its own colour, as on
  the saved trips' small bars, named with its share in the key) and a strip with a person's and a day's part.
  People, days and the trip's currency sit together in one card below, the things that change the total.
- **Switches** step from black to grey, cell by cell; a lit frame slides to the choice. Tap a word or swipe across.
- **Subtotals** show what they are made of: the biggest parts in steps of grey, the rest together as "Other".
- **The categories' colours:** clay, slate, sage, sand, rust and taupe, one a category and fixed, on the plan's bar
  and each saved trip's small bar.

The motion (`js/motion.js`) follows the car's lights. At start-up the total counts up while the bar of where the
money goes lights up from the left, part after part; on the summary, what one more day and one more person would add
count up while the bar of before you go and while you're there lights up. Pages rise from the bottom while a light
opens along the top and glides along the tab bar. A glint runs through a switch, a light runs once round a pressed
round button, and bars light up from the left. The plan's start-up and the summary's both end 1.2 s after your finger
touches the screen: the counts' last figures and every part of the bar together. With "reduce motion" on, nothing
moves.

Buttons and switches answer with a light tick under the finger: in the app it is the phone's own touch feedback (the
kind its keyboard gives), so it follows Settings, Sound and vibration, and needs no permission. A switch ticks only
when its choice moves, and a held stepper ticks with each step.

The font is Futura 100 when it is installed on the device, and otherwise Jost (bundled, SIL OFL; see
`fonts/JOST-OFL.txt`). Futura 100 is not redistributed.

## Files

```
index.html             the shell: pages, tab bar, dialog layer
css/app.css            the planner's look: colours, type, every part
js/i18n.js             the Spanish for every phrase, and which language to show
js/data.js             sections, currencies, seed rates, airlines, stay platforms, the sample trip
js/model.js            the calculation: lines, subtotals, card fees and cash rates, totals, each category's share
js/rates.js            the rate chain and its cache
js/store.js            saved trips and settings, backup import and export
js/morph.js            patches the page in place so controls animate instead of jumping
js/motion.js           the motion: start-up, page changes, switches, round buttons, charts
js/app.js              rendering and interaction
vendor/nova/icons/     line icons from Nova (github.com/daveroz/Nova_Visuals), vendored as they are
js/icons-extra.js      extra glyphs drawn in Nova's icon style
android/               the Android app: a full-screen web view over the bundled planner (MainActivity.java),
                       and the Google Drive backups (DriveBackup.java, BackupJob.java)
.github/workflows/     builds, signs and publishes the APK
tests/model.test.js    workbook parity and calculation tests
tests/i18n.test.js     every phrase in the app has its Spanish, with the same blanks
tools/make_icon.py     draws the app icon (Android and web)
sw.js, manifest.webmanifest, assets/   offline cache and app icons
```
