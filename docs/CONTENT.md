# Content files (src/content/*.json) - all original, tone rules in SPEC.md

UTF-8 JSON, 2-space indent. Every text is a finished text a person reads, not a note. No two texts may start with the same
four words inside one file more than 3 times. Vary rhythm. No filler ("remember that", "it is important to").

1. `tarot.json`: array of 78, ids 0-77: 0-21 majors in the 1909 Smith-Waite order (8 Strength, 11 Justice), then Wands, Cups,
   Swords, Pentacles, each Ace..Ten, Page, Knight, Queen, King. `{ id, name, suit: null|"wands"|"cups"|"swords"|"pentacles",
   keywords: [3 words], upright: 45-70 words, reversed: 35-55 words, question: one open question, picture: one sentence, what
   the 1909 drawing shows }`. The picture line must be true for that card.
2. `signs.json`: array of 12 in zodiac order `{ name, element, mode, ruler (traditional), sun: 45-60 words, moon: 45-60 words,
   rising: 45-60 words, keywords: [3] }`
3. `planets.json`: for the 10 bodies `{ body, theme: 12-20 words, what it stands for in astrology, transit: 20-30 words on a time
   when it is active, retro: null for Sun and Moon, else 25-40 words that also say retrograde is an optical effect seen from
   Earth }`; `houses.json` 12 x `{ house, area, text: 20-30 words }`; `aspects.json` 5 x `{ type, angle, text: 20-30 words }`;
   `phases.json` 8 x `{ name, text: 35-50 words, prompt: one journal question }` (New Moon, Waxing Crescent, First Quarter,
   Waxing Gibbous, Full Moon, Waning Gibbous, Last Quarter, Waning Crescent)
4. `numbers.json`: `{ "path": { "1".."9","11","22","33": { title, text: 50-70 words } }, "day": { same keys: string of 30-45 words } }`
5. `sightings.json`: 60 numbers people notice (000, 111..999, 1111, 1212, 1234, 123, 321, 1010, 2222.., 911, 1221, 2112, 369, 144,
   mirror hours such as 0101, 0202 ... 2323) `{ n: string, words: [3], text: 35-55 words, fact: one TRUE plain number fact about
   it (check the arithmetic) }`
6. `affirmations.json`: 200 strings, 6-18 words, first person, believable, no "I am a magnet", none a health or money promise.
7. `symbols.json`: 180 dream symbols `{ id, name, match: [2-8 lower-case English words or phrases incl. plurals and common verb
   forms], group: "nature"|"animal"|"people"|"place"|"object"|"action"|"body"|"event", readings: [2-3 different short readings,
   12-22 words, each a possibility], ask: one question }`. Must include water, sea, flood, flying, falling, teeth, being chased,
   house, unknown room, school, exam, late, baby, death, snake, dog, cat, bird, fire, bridge, train, car, phone, door, key, money,
   mirror, stairs, lost, naked, ex, mother, father, grandparent, stranger, wedding, mosque, church, temple, rain, moon, sun, stars,
   kite, boat, river, forest, mountain, food, blood, weapon.
8. `frequencies.json`: array `{ id, group: "solfeggio"|"schumann"|"brainwave"|"planet"|"history", name, hz: number, band: [lo,hi] or
   null, said: what tradition or its makers say, 20-35 words, known: what is really known or measured, 25-45 words, honest }`.
   Solfeggio nine (174 285 396 417 528 639 741 852 963: a modern set, Joseph Puleo, 1970s to 1999, not medieval), Schumann 7.83
   14.3 20.8 27.3 33.8 (electromagnetic, not sound), brainwave delta theta alpha beta gamma (EEG bands), planets after Hans
   Cousto (Earth day 194.18, Earth year 136.10, synodic Moon 210.42, Mercury 141.27, Venus 221.23, Mars 144.72, Jupiter 183.58,
   Saturn 147.85, Uranus 207.36, Neptune 211.44, Pluto 140.25), history: A=440, A=432 (Verdi 1884), A=435 (1859), A=415, and one
   entry "Rife" with hz 0 that tells the history (1930s, claims never confirmed, sellers of such devices convicted of health
   fraud) and gives no list.
9. `pieces.json`: nine generated soundscapes `{ id: 1-9, name, tone: one of the nine solfeggio Hz, text: 20-30 words on how it
   sounds }`; names are plain pictures of sky and weather (for example "Kite weather", "Monsoon far off"), none like another
   product's track names.
10. `guides.json`: 12 short articles for a library, `{ id, title, body: [3-6 paragraphs, together 220-320 words] }`: how to remember
    dreams; how to keep a dream journal; what tarot is and is not; a history of the 1909 deck and its artist Pamela Colman Smith;
    what sun, moon and rising mean; why the precession moved the signs; master numbers; why we notice 11:11 (frequency
    illusion); coincidence and chance; A=432 and A=440, the real history; what your voice notes can and cannot tell; keeping your
    journal private.
