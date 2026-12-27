<img src="public/kite.svg" width="88" alt="A paper kite in an open sky">

# Muktakash

মুক্তাকাশ is Bangla for *open, free sky*. It is one free Android app for your dreams, cards, numbers, the real sky and sound.
No account, no adverts, no paid part, no server. What you write stays on your phone.

<p><img src="docs/screens/today.webp" width="200" alt="First page: the sky over your town right now, with a kite"> <img src="docs/screens/night.webp" width="200" alt="The same page at night with stars and planets"> <img src="docs/screens/chart.webp" width="200" alt="Birth chart wheel"> <img src="docs/screens/sound.webp" width="200" alt="Nine pieces of generated music"></p>

## Get it

Download the APK from the [releases](../../releases) page and open it on a phone with Android 8 or newer. Android asks once whether your
browser may install apps. The SHA-256 of each file is written next to it.

## What is inside

| | |
|---|---|
| **Today** | the sky over your town at this minute, a card of the day, the Moon, planets that look backward, your day number, a line to carry |
| **Cards** | all 78 cards of the 1909 deck by Pamela Colman Smith; one, three or five at a time; your own question |
| **Journal** | dreams with 20 feelings and 180 dream signs, coincidences, numbers, good things; search, "on this day", backup and restore |
| **What keeps coming back** | counts what returns in your journal and says what chance alone would give |
| **Sound** | nine pieces of endless music made live on the phone at A = 432 Hz, a mixer for up to twelve tones, 35 known frequencies with what is claimed and what is known, radio from a public directory |
| **Voice** | which of the twelve notes your voice spends its time on. The recording never leaves the phone |
| **Retune** | moves a recording between A = 440 and A = 432 with the same speed and length |
| **You** | Sun, Moon and rising sign, the whole chart, life path, the year ahead |
| **Library** | twelve short articles, the dream signs, sixty numbers people notice |

Everything works without internet, except radio and an AI reading, which is off until you enter a service of your own.

## Honest by design

- Planet positions are astronomy. Seventy of them, from 1931 to 2049, were compared with NASA JPL Horizons: the largest difference was
  18 arc seconds, a two-hundredth of a degree. Run it yourself: `npx vite-node tests/nasa.check.ts`.
- What a card or a planet *means* is tradition. The app says so, and never predicts, diagnoses or promises.
- A pattern in a journal is compared with chance, more strictly the more things are checked. Two things inside one dream are never sold to you
  as a coincidence. See [`src/core/patterns.ts`](src/core/patterns.ts).
- The retuner was measured: a 440 Hz tone comes out at 432.00 Hz, sixty seconds stay sixty seconds. Nobody has shown that one tuning heals,
  and the app tells you that too.

## Permissions

| Permission | Why |
|---|---|
| Internet | radio, and your own AI service if you set one up |
| Microphone | only when you press "Start recording" |
| Notifications | the Stop button while sound plays, and a morning reminder if you want one |

Android's automatic cloud backup is switched off for this app, because a dream journal should not travel by itself. Take a copy under
You, Settings.

## Build it

Node 24, JDK 21, Android SDK 37.

```sh
npm install
npm test                 # unit tests
npm run dev              # in a browser
npm run apk              # android/app/build/outputs/apk/debug/app-debug.apk
```

`src/core` holds the sums (no screen, no clock), `src/audio` the sound, `src/content` every text as JSON, `src/ui` the pages, `android` the shell.
`tests/walk.mjs` walks through every page at phone size, `tests/sound-walk.mjs` measures real sound in a real browser.

## Help

Better words, a translation, a bug, a kinder reading for a card: all welcome. A text must be your own, name tradition as tradition, and promise
nothing. For Bangla the letters are already on board. Please open an issue first for anything large.

## Licence

The code and the texts are under the [MIT licence](LICENSE). Parts made by others are listed in [THIRD-PARTY.md](THIRD-PARTY.md). Muktakash is
an independent work and is not connected with any other app or website.
