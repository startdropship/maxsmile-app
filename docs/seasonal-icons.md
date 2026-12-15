# Seasonal app icon

The MaxSmile icon on the phone's home screen changes by itself with the festival or season, on the
same days as the in-app theme. Nobody has to do anything: the app checks the date and switches the icon.

## How it works

| Part | File |
| --- | --- |
| Icon pictures (12 themes, iOS + Android) | `assets/icons/seasonal/` |
| Script that draws them | `tools/make-seasonal-icons.py` |
| Icon list given to the native build | `app.json`, plugin `expo-alternate-app-icons` (v11.0.0) |
| Which icon for which day | `src/lib/seasonIcon.ts` (`iconForDate`) |
| Starts the check | `src/app/_layout.tsx` (`startSeasonIcon()`) |
| Tests | `__tests__/seasonIcon.test.ts` |

1. `iconForDate(date)` asks the same function the in-app theme uses (`autoTheme` in
   `src/theme/themes.ts`), so the icon can never disagree with the theme. A festival window starts
   15 days before the festival and ends 2 days after; Navratri starts 20 days ahead and ends 10 Oct;
   Diwali runs from the day after Dussehra to 1 Nov. When two windows overlap, the nearest upcoming
   festival wins. With no festival on, the season decides (winter 1 Nov to 14 Feb, spring 15 Feb to
   31 Mar, summer 1 Apr to 15 Jun, monsoon 16 Jun to 31 Oct).
2. The theme is mapped to an icon by `SEASON_ICONS`. A theme with no icon (Sankranti, Republic Day,
   Eid, Ganesh Chaturthi, spring, Mega Deals) shows the normal red icon.
3. The icon follows the calendar only. A theme picked by hand in the App Manager, or Mega Deals, does
   not change the icon.
4. The app remembers the last icon it applied (AsyncStorage key `maxsmile.seasonIcon.applied`) and
   switches at most once per theme change.

### Icons

Default (red) stays as it is. Alternates: `Christmas`, `NewYear`, `Winter`, `Valentine`, `Holi`,
`Summer`, `Monsoon`, `Independence`, `Rakhi`, `Onam`, `Navratri`, `Diwali`. Each is the same white
MaxSmile logo on the theme's colour with one small mark (tree, firework, snowflake, heart, colour
splash, sun, rain cloud, flag, rakhi, pookalam, dandiya sticks, diya).

### What the icon shows, Dec 2026 to Jan 2028

| Dates | Icon |
| --- | --- |
| 1 Nov to 9 Dec 2026 | Winter |
| 10 to 25 Dec 2026 | Christmas |
| 26 Dec 2026 to 1 Jan 2027 | New Year |
| 2 to 28 Jan 2027 (Sankranti, Republic Day themes) | default |
| 29 Jan 2027 | Winter (one day between Republic Day and Valentine's) |
| 30 Jan to 16 Feb 2027 | Valentine |
| 17 Feb to 10 Mar 2027 (spring, Eid) | default |
| 11 to 24 Mar 2027 | Holi |
| 25 to 31 Mar 2027 (spring) | default |
| 1 Apr to 15 Jun 2027 | Summer |
| 16 Jun to 30 Jul 2027 | Monsoon |
| 31 Jul to 15 Aug 2027 | Independence |
| 16 to 19 Aug 2027 | Rakhi |
| 20 Aug to 4 Sep 2027 (Ganesh) | default |
| 5 to 12 Sep 2027 | Onam |
| 13 Sep to 10 Oct 2027 | Navratri |
| 11 Oct to 1 Nov 2027 | Diwali |
| 2 Nov to 9 Dec 2027 | Winter |
| 10 to 25 Dec 2027 | Christmas |
| 26 Dec 2027 to 3 Jan 2028 | New Year |
| after 3 Jan 2028 | season only, until new festival dates are added |

The festival dates in `FESTIVALS` (`src/theme/themes.ts`) end in January 2028. Add the next year's
dates there before then, or the app (theme and icon) falls back to seasons only.

## Platform limits

- **Store build only.** The icon can't change in Expo Go or on the web; there the code does nothing
  and logs nothing. It works in an EAS build (or `npx expo prebuild`), because the config plugin
  copies the icons into the native project at build time. Adding or changing an icon picture
  therefore needs a new store build; an over-the-air update can't add one. Changing which days use
  an existing icon is a JavaScript change only (an app update, or an over-the-air update once
  expo-updates is set up).
- **iOS.** Every change shows a system notice, "You have changed the icon for MaxSmile". Apps can't
  hide it. iOS only lets the app change its icon while it is open, so on iPhone the switch happens
  when the app starts or comes back to the front, at most once per theme change. With the 2027 calendar that is about 18 notices a
  year, counting changes back to the default icon and the one-day Winter on 29 Jan 2027.
- **Android.** The icon is switched by turning launcher entries on and off. On some launchers this
  closes the app, briefly removes the icon, or drops a home-screen shortcut the user pinned, which
  then has to be added again. To keep that out of the user's way, Android only switches when the
  app goes to the background, never while it is in use. The change can take a few seconds to show,
  depending on the launcher.
- **Store review.** Nothing special is needed for Play or the App Store. The alternate icons ship
  inside the app, and the store listing keeps the default red icon.

## Add a new festival icon

1. If the festival is new, add its date to `FESTIVALS` and its theme to `catalog.themes`
   (`src/data/catalog.json`), the same way as the in-app themes. Keep the design file and the app in
   step.
2. In `tools/make-seasonal-icons.py`, write a `m_<theme>(p, gold)` function that draws the mark with
   the helpers (`circle`, `ring`, `line`, `rect`, `poly`, `star`, `drop`) in a box about 200 units wide
   around the centre, and add it to `MARKS`. Run `python3 tools/make-seasonal-icons.py`.
3. Check the result at full size and shrunk to 60 px; the mark must stay clear and simple.
4. Add an entry to the `expo-alternate-app-icons` list in `app.json` (name in PascalCase, `ios`,
   `android.foregroundImage`, `backgroundImage`, `backgroundColor`, `monochromeImage`).
5. Add `<theme>: '<Name>'` to `SEASON_ICONS` in `src/lib/seasonIcon.ts`.
6. Run `npx tsc --noEmit` and `npx jest` (a test checks that every name in `SEASON_ICONS` is in
   `app.json` and that its files exist), then make a new store build.
