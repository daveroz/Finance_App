# Trip planner

Plan what a trip will cost before you go: flights, stays, food, getting around, experiences and insurance. Each section
says whether you pay in your own currency or theirs, by card or in cash. The total shows in either currency, for the
whole group, a person or a day. It is built on the **Trip** tab of `Finance_Book_2.xlsx` and dressed in
[Nova](https://github.com/daveroz/Nova_Visuals), Worldly's visual language.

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

The icon is drawn the same way as Worldly's, by `tools/make_icon.py` (adapted from Worldly's own generator): a
crystal ball on deep space, with an icy glint at its top left and a warm one at its bottom right. Where Worldly's ball
holds a widget, this one holds a suitcase cut in clear glass, with its luggage tag turned and lit in Nova's ice light.
The script writes the adaptive icon's layers, the legacy icons, the themed (monochrome) icon and the web app's icons:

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

The key inside is called `tripplanner` and shares the keystore's password. The password travels inside the secret,
not in the workflow, because this repository is public: with the password public, anyone who came across a copy of
the keystore file could sign updates as you. (The older form, the keystore alone in `SIGNING_KEYSTORE_BASE64` and its
password in `SIGNING_KEYSTORE_PASSWORD`, still works.)

Before building, the workflow checks that the key opens, and says what to fix if it doesn't.

Without it, builds are signed with a throwaway key, can't install over an existing copy, and aren't published to
the `latest` release. Keep your own copy of the keystore and its password: GitHub never shows a secret again, and
without the key no future build can update the app on your phone. Never commit the keystore; this repository is
public, and `.gitignore` keeps `*.keystore` out.

Each run's summary prints the APK's signing certificate (SHA-256), so you can check that it's your key.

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
- **Flights:** pick an airline (29 carriers) and set short- or long-haul, one way or round trip, and stops. Seats are
  estimated per flight (every take-off), checked bags per direction, and a cabin bag only where the airline charges
  for one. Every estimate can be replaced with the price you actually see.
- **Stays:** Airbnb, Booking.com or Hotel, each with its own cleaning fee, guest service fee and taxes (below). Add an
  optional city tax per person per night.
- **Trips:** save as many as you like, duplicate one to compare versions, and export or import a JSON backup. Trips
  are kept in this browser (localStorage).
- **Summary:** a donut of the trip's costs, one slice a category, clockwise from the top. Each slice carries its share
  in a badge, and the trip total sits in the middle. Tap a slice, or a category in the legend, to lift it out, dim the
  rest and show its amount in the middle. The category list below it is the table view, with totals and per-person
  figures. Each saved trip shows a small donut on its tile.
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
  - checked bags: per person, per direction (first and second bag priced apart).
  - cabin bag: only where the airline charges for it.

  Fees are typical USD figures for the cheapest economy fare, converted at today's rate. They are estimates and vary
  by route and date.
- **Stays:** nightly price × nights, then:

  | Platform    | Cleaning (once)       | Guest service fee | Taxes |
  |-------------|-----------------------|-------------------|-------|
  | Airbnb      | about 40% of a night  | 14.2%             | 8%    |
  | Booking.com | about 15% of a night  | none              | 10%   |
  | Hotel       | included              | none              | 12%   |

  Taxes apply to nights plus cleaning. Each figure can be overridden.

## Rates

Rates come from the same sources, in the same order, as Worldly's currency converter widget (`Fetcher.java` in
Widget-App):

1. **Wise** live mid-market rate, where the browser allows it.
2. **fawazahmed0/currency-api**: the daily table via jsDelivr, or `currency-api.pages.dev` if that fails.
3. **open.er-api.com**.

The table is cached for an hour. Until the first answer arrives, the planner uses Worldly's built-in rates, so it
works offline. In a browser, Wise usually refuses requests from a web page (CORS), so the daily table is the source
you will normally see. The Android app gets Wise's live rate.

## Nova

`vendor/nova/` is copied unchanged from Nova_Visuals: tokens, light, icons, face and flags. What the planner takes from
it:

- the black room, navy glass cards with icy rims, one light (ice key `#8FCBFF`) and chrome big figures
- bold, spaced capitals for labels and actions
- one face per screen
- one light pill at a time, the frosted tab bar, and dialogs that close on a tap outside or Escape

Some choices follow Nova's rules:

- **Segmented controls, not switches:** each control states both of its choices, the way Nova's switches do.
- **The donut, in Nova's terms:** thick slices on the navy glass with even gaps between them, a soft sheen across the
  ring, a dotted inner circle, shares in small glass discs with icy rims, and the total in chrome in the middle. The
  chosen slice is lifted out of the ring and glows, while the others dim, the way Nova lights one thing at a time.
- **The chart's colours:** each category has its own hue (blue, magenta, yellow, violet, aqua, orange), the one place
  the planner adds colours to Nova. Nova's green and amber are left out, because they are its status signals. The
  hues were checked on the glass for colour-blind separation, and are ordered so the two pairs that look alike to
  colour-blind eyes sit three places apart. Each slice is also named in the legend and the list below, so colour is
  never the only label.

- **Reading size:** Nova's small text (section titles, rows, values, labels, notes and hints) is drawn at 1.25 times
  its size, and the words on controls (segmented controls, chips, buttons, the tab bar) at 1.12, so a phone reads it
  without squinting. Big figures keep Nova's sizes. The two numbers are `--ts` and `--tc` at the top of `css/app.css`.

The font is Futura 100 when it is installed on the device, and otherwise Jost (bundled, SIL OFL; see
`fonts/JOST-OFL.txt`). Futura 100 is not redistributed.

## Files

```
index.html             the shell: pages, tab bar, dialog layer
css/app.css            the planner's parts, on top of vendor/nova/tokens/nova.css
js/i18n.js             the Spanish for every phrase, and which language to show
js/data.js             sections, currencies, seed rates, airlines, stay platforms, the sample trip
js/model.js            the calculation: lines, subtotals, card fees and cash rates, totals, the donut's shares
js/rates.js            the rate chain and its cache
js/store.js            saved trips and settings, backup import and export
js/morph.js            patches the page in place so controls animate instead of jumping
js/app.js              rendering and interaction
js/icons-extra.js      extra glyphs drawn in Nova's icon style
android/               the Android app: a full-screen web view over the bundled planner (MainActivity.java)
.github/workflows/     builds, signs and publishes the APK
tests/model.test.js    workbook parity and calculation tests
tests/i18n.test.js     every phrase in the app has its Spanish, with the same blanks
tools/make_icon.py     draws the app icon (Android and web)
sw.js, manifest.webmanifest, assets/   offline cache and app icons
```
