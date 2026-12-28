# Gravitational Harp

[Play Gravitational Harp](https://davidfreeborn.github.io/interactive-visualizers/gravitational-harp/).

Gravitational Harp is an orbital music box. A planet plucks a tuned string when its path crosses the segment between the two anchors. Play a preset, build a system by hand, or compile a repeating score into planetary orbits.

## Play and edit

- **Listen** offers nine year-round pieces (including short arrangements of My Love, Seasons in the Sun, Consider Yourself and 星月神话 on page two of All year), a [41-piece Christmas collection](https://davidfreeborn.github.io/interactive-visualizers/gravitational-harp/?collection=christmas) and a [24-piece Christmas party set](https://davidfreeborn.github.io/interactive-visualizers/gravitational-harp/?collection=party). Piece details count distinct orbits, planets, strings and plucks per loop. Brighter strings are shared by planets on different orbits. Browse the collections without interrupting the current piece. Play, pause, restart, step to the next pluck, scrub the playhead, change speed and volume, or toggle looping. Speed changes the time between plucks while preserving pitch. The instrument can expand to fill the viewport.
- **Orbits** lets you add, remove and position planets with circular, elliptical or driven spiral trajectories. Select a string to drag either anchor. The inspector gives precise control over the star, orbital elements, anchor coordinates, string diameter, material and tension. Turn off the tuning lock to hear the pitch change with length.
- **Score** is a four-part piano roll. Set the metre, tempo, subdivisions and number of bars. A column can contain chords or independent attacks from different parts. Empty cells make rests. The grid represents onsets, with each pluck decaying naturally. Play builds any changed score before starting. Build orbits shows the resulting system.
- **Open** and **Save** read and write versioned .harp.json files containing the drawn system and draft score. Undo and redo cover edits during the current page session. The last project is restored on the same browser and origin where local storage is available. The application uses no accounts, analytics or external assets.

The Christmas garland, glass ornaments and snowfall are on by default. The Decorations button above the instrument switches the theme, and the browser remembers the choice. The snowfall stays still when reduced motion is enabled.

Space plays and pauses outside form controls. In the piano roll, arrow keys move between cells, Enter or Space edits the current cell, and Page Up and Page Down select a bar. Tab reaches the labelled controls. Movement and trails respond to the operating system's reduced-motion preference. Playback pauses when the tab becomes hidden.

## Scientific model

Bound orbits solve the two-body problem in the test-particle limit. The star stays at one focus and each orbit conserves energy and angular momentum. The semimajor axis and stellar mass determine the period. The drawing uses AU and a configurable display time for one 1 AU reference year. A driven spiral adds prescribed radial and tangential accelerations so its logarithmic radial rate stays constant. The spiral ends at 0.055 or 8 AU. Marker sizes are symbolic. String and planet interactions are one-way triggering events.

The compiler detects exact cyclic canons and repeating subsets within voices. It tests circular orbits with commensurate periods and evenly spaced co-orbital planets whose group repeats at the score boundary. A matching solver pairs compatible same-pitch attacks within a ring and across adjacent rings. Further candidates allow a radial segment to serve three or more consecutive rings. Auto prefers a compact canon or multiple orbits within a small string budget. Within those candidates it weighs a string as one unit and a planet as half a unit. It checks MIDI pitch, part, timbre, onset and the exact crossing count over two loops, then checks that the planets return to their group’s original configuration. Individual planets may trade positions within a group.

Strings use an acoustic scale independent of the AU scale and obey the fixed-end ideal-string equation. The string material and diameter determine linear density. Default note pitches follow twelve-tone equal temperament at A4 = 440 Hz. A local bank of concert-harp and music-box recordings supplies natural attacks and decays. The bank measures each sample’s fundamental and the engine retunes playback to the calculated string frequency. Position-dependent harmonic modes, damping, stereo placement and a small room response follow the crossings. The ideal string equation sets the fundamental. The recorded timbres include the real instrument’s body and its departures from an ideal string.

The [FreePats Concert Harp bank](https://freepats.zenvoid.org/OrchestralStrings/harp.html) uses K. Smith’s recordings for the Versilian Community Sample Library. The [MusicalBoxSingleNotes pack](https://freesound.org/people/rbnuser/packs/19724/) was recorded by rbnuser. Both are [CC0](https://creativecommons.org/publicdomain/zero/1.0/). `scripts/build-pluck-bank.py` rebuilds the bundled mono MP3 and tuning table from the FreePats SFZ/FLAC samples and the Freesound high-quality Ogg previews, named by sound ID. The synthesized voice also works when the bank is unavailable.

## Run and publish

Use Node 22 or later for the tooling. The site itself is static and has no runtime package dependencies.

    npm start

Open http://localhost:8000. GitHub Pages serves [docs/gravitational-harp](../../docs/gravitational-harp) from the repository’s configured /docs publishing source. All runtime paths work from the repository subdirectory.

For an offline edition, run npm ci and npm run standalone. Open dist/gravitational-harp.html directly in a browser. The edition embeds the application, fonts and sample bank, and supports project downloads.

## Verification

    npm test
    npm ci
    npx playwright-core install chromium firefox webkit
    npm run test:browser

Set HARP_BROWSER to firefox or webkit to repeat the browser suite in that engine. HARP_CHROMIUM_PATH accepts a local Chromium executable. HARP_QA_ARTIFACTS saves screenshots for review. HARP_STANDALONE adds a check of the self-contained HTML over file URLs.

The model suite covers Kepler residuals, orbital invariants, analytic and driven crossings, loop boundaries, exact pitches, project validation and the matching solver against exhaustive search. Browser checks cover listening, modal tuning, drag and numeric editing, keyboard score writing, import/export, viewport reflow, reduced-motion playback, automated WCAG checks and rendered audio.

## Repertoire and sources

First Light is an original miniature. The other settings adapt the traditional French round Frère Jacques, Pachelbel's Canon in D, the traditional Japanese melody Sakura Sakura and Beethoven's Ode to Joy. The page links to scores and model references in its methodology section.

The Christmas collection includes traditional melodies, early choral music and themes from the concert repertoire. The settings use historic melodies with new plucked accompaniments. Some use a verse, refrain or excerpt and adapt the cadence to loop. Some regroup the metre on the piano roll while preserving the rhythmic proportions. In Christmas Is Coming, four phase-shifted planets share one set of strings. In Shchedryk, one C5 string is plucked fourteen times by planets on three orbits. In Gabriel’s Message, each beat in the roll represents a dotted-quarter pulse.

- Leontovych’s [Shchedryk](https://imslp.org/wiki/Carol_of_the_Bells_(Leontovych,_Mykola)) and Tchaikovsky’s [The Nutcracker](https://imslp.org/wiki/The_Nutcracker_(ballet),_Op.71_(Tchaikovsky,_Pyotr)).
- Corelli’s [Christmas Concerto](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=298) and Handel’s [Messiah](https://imslp.org/wiki/Messiah,_HWV_56_(Handel,_George_Frideric)).
- [Handel’s Hallelujah Chorus](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=459) uses the vocal pitches and attacks from bars 4–7 and 91–94 in D major, arranged as a four-part loop.
- The early collections [Piae Cantiones](https://urresearch.rochester.edu/institutionalPublicationPublicView.action?institutionalItemId=25148) and [Cancionero de Uppsala](https://imslp.org/wiki/Cancionero_de_Upsala_(Various)), and Holst’s [setting of Personent Hodie](https://imslp.org/wiki/Christmas_Song_(Holst,_Gustav)).
- The traditional tune references include the [John Chambers ABC collection](https://trillian.mit.edu/~jc/music/abc/) and [Paul Hardy’s Xmas Tunebook](https://www.pghardy.net/tunebooks/). The source link for the selected Christmas piece appears in the page’s methodology section.

The Party collection adds dance settings of traditional tunes, excerpts from stage music and two originals, Snowball Boogie and Reindeer Polka. The swing settings place two eighths on three equal subdivisions in a 2:1 ratio. The Party repertoire uses a walking bass, offbeat chords and bell replies as separate parts. Sources include [Victor Herbert’s 1903 piano score](https://www.sfsma.org/march-of-the-toys/) and [Frederic Austin’s 1909 score](https://imslp.org/wiki/12_Days_of_Christmas_(Austin,_Frederic)).

The pop arrangements add disco, gospel funk, electro funk and boogie. Carol of the Bells places Leontovych’s three-beat figure over a four-beat bass. The Nutcracker March uses Tchaikovsky’s opening eight bars, retaining the fanfare triplets and moving the answering line’s short pickups onto a shuffle grid. Parade of the Wooden Soldiers sets the first eight bars of Jessel’s chorus to a boogie bass. [Tchaikovsky’s 1892 suite score](https://imslp.org/wiki/The_Nutcracker_(suite),_Op.71a_(Tchaikovsky,_Pyotr)#IMSLP231707) · [Jessel’s 1923 sheet music](https://commons.wikimedia.org/wiki/File:Parade_of_the_Wooden_Soldiers.pdf).

The contemporary Party tracks are instrumental harp arrangements of original recordings. Their parts use excerpts, quantised onsets and new voicings. The composer, source and licence are shown on the app and included when saving these pieces.

- **Chiron Beta Prime** (2006) by Jonathan Coulton. Chorus excerpt shifted up an octave, with bell and harp accompaniment. [Original release](https://www.jonathancoulton.com/2006/02/17/thing-a-week-21-chiron-beta-prime/) · [Artist’s licensing statement](https://www.jonathancoulton.com/faq/) · [CC BY-NC 3.0](https://creativecommons.org/licenses/by-nc/3.0/).
- **The Magic Season** (2024) by Otis Galloway. Opening keyboard figure with the original ii–V–I motion and a new harp backing. [Original release](https://otisgallowayog.bandcamp.com/track/the-magic-season) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Snow Globe People** (2026) by Holizna. Opening synth chords arranged for bells, bass and harp replies. [Original release](https://holiznacc0.bandcamp.com/track/snow-globe-people) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The locally bundled EB Garamond and Inter fonts ship with their SIL Open Font Licences in the harp’s asset directory.
