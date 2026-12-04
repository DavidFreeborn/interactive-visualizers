# Gravitational Harp

[Play Gravitational Harp](https://davidfreeborn.github.io/interactive-visualizers/gravitational-harp/).

Gravitational Harp is an orbital music box. A planet plucks a tuned string when its path crosses the segment between the two anchors. Play a preset, build a system by hand, or compile a repeating score into planetary orbits.

## Play and edit

- **Listen** offers five year-round pieces, a [40-piece Christmas collection](https://davidfreeborn.github.io/interactive-visualizers/gravitational-harp/?collection=christmas) and a [15-piece Christmas party set](https://davidfreeborn.github.io/interactive-visualizers/gravitational-harp/?collection=party). Browse the collections without interrupting the current piece. Play, pause, restart, step to the next pluck, scrub the playhead, change speed and volume, or toggle looping. Speed changes the time between plucks while preserving pitch. The instrument can expand to fill the viewport.
- **Orbits** lets you add, remove and position planets with circular, elliptical or driven spiral trajectories. Select a string to drag either anchor. The inspector gives precise control over the star, orbital elements, anchor coordinates, string diameter, material and tension. Turn off the tuning lock to hear the pitch change with length.
- **Score** is a four-part piano roll. Set the metre, tempo, subdivisions and number of bars. A column can contain chords or independent attacks from different parts. Empty cells make rests. The grid represents onsets, with each pluck decaying naturally. Play builds any changed score before starting. Build orbits shows the resulting system.
- **Open** and **Save** read and write versioned .harp.json files containing the drawn system and draft score. Undo and redo cover edits during the current page session. The last project is restored on the same browser and origin where local storage is available. The application uses no accounts, analytics or external assets.

The Christmas garland, glass ornaments and snowfall are on by default. The Decorations button above the instrument switches the theme, and the browser remembers the choice. The snowfall stays still when reduced motion is enabled.

Space plays and pauses outside form controls. In the piano roll, arrow keys move between cells, Enter or Space edits the current cell, and Page Up and Page Down select a bar. Tab reaches the labelled controls. Movement and trails respond to the operating system's reduced-motion preference. Playback pauses when the tab becomes hidden.

## Scientific model

Bound orbits solve the two-body problem in the test-particle limit. The star stays at one focus and each orbit conserves energy and angular momentum. The semimajor axis and stellar mass determine the period. The drawing uses AU and a configurable display time for one 1 AU reference year. A driven spiral adds prescribed radial and tangential accelerations so its logarithmic radial rate stays constant. The spiral ends at 0.055 or 8 AU. Marker sizes are symbolic. String and planet interactions are one-way triggering events.

The compiler tests part partitions with commensurate periods and detects exact cyclic canons. It builds a graph of compatible pairs of same-pitch attacks in each ring. A maximum matching gives the largest number of two-crossing strings in that ring, subject to clearance from the star and neighbouring orbits. Auto chooses the fewest combined planets and strings among the candidate layouts and prefers fewer planets on a tie. Every built score passes an independent check of MIDI pitch, part, onset and extra plucks across two loops. The candidate family is described on the page.

Strings use an acoustic scale independent of the AU scale and obey the fixed-end ideal-string equation. The string material and diameter determine linear density. Default note pitches follow twelve-tone equal temperament at A4 = 440 Hz. The sound uses damped triangular-pluck modes with stereo placement and an algorithmic room response. The acoustic model omits stiffness, inharmonicity and sympathetic resonances.

## Run and publish

Use Node 22 or later for the tooling. The site itself is static and has no runtime package dependencies.

    npm start

Open http://localhost:8000. GitHub Pages serves [docs/gravitational-harp](../../docs/gravitational-harp) from the repository’s configured /docs publishing source. All runtime paths work from the repository subdirectory.

For an offline edition, run npm ci and npm run standalone. Open dist/gravitational-harp.html directly in a browser. The edition embeds the application and fonts and also supports project downloads.

## Verification

    npm test
    npm ci
    npx playwright-core install chromium firefox webkit
    npm run test:browser

Set HARP_BROWSER to firefox or webkit to repeat the browser suite in that engine. HARP_CHROMIUM_PATH accepts a local Chromium executable. HARP_QA_ARTIFACTS saves screenshots for review. HARP_STANDALONE adds a check of the self-contained HTML over file URLs.

The model suite covers Kepler residuals, orbital invariants, analytic and driven crossings, loop boundaries, exact pitches, project validation and the matching solver against exhaustive search. Browser checks cover listening, modal tuning, drag and numeric editing, keyboard score writing, import/export, viewport reflow, reduced-motion playback, automated WCAG checks and rendered audio.

## Repertoire and sources

First Light is an original miniature. The other settings adapt the traditional French round Frère Jacques, Pachelbel's Canon in D, the traditional Japanese melody Sakura Sakura and Beethoven's Ode to Joy. The page links to scores and model references in its methodology section.

The Christmas collection includes traditional melodies, early choral music and themes from the concert repertoire. The settings use historic melodies with new plucked accompaniments. Some use a verse, refrain or excerpt and adapt the cadence to loop. Some regroup the metre on the piano roll while preserving the rhythmic proportions. In Christmas Is Coming, four phase-shifted planets share one set of strings. In Gabriel’s Message, each beat in the roll represents a dotted-quarter pulse.

- Leontovych’s [Shchedryk](https://imslp.org/wiki/Carol_of_the_Bells_(Leontovych,_Mykola)) and Tchaikovsky’s [The Nutcracker](https://imslp.org/wiki/The_Nutcracker_(ballet),_Op.71_(Tchaikovsky,_Pyotr)).
- Corelli’s [Christmas Concerto](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=298) and Handel’s [Messiah](https://imslp.org/wiki/Messiah,_HWV_56_(Handel,_George_Frideric)).
- The early collections [Piae Cantiones](https://urresearch.rochester.edu/institutionalPublicationPublicView.action?institutionalItemId=25148) and [Cancionero de Uppsala](https://imslp.org/wiki/Cancionero_de_Upsala_(Various)), and Holst’s [setting of Personent Hodie](https://imslp.org/wiki/Christmas_Song_(Holst,_Gustav)).
- The traditional tune references include the [John Chambers ABC collection](https://trillian.mit.edu/~jc/music/abc/) and [Paul Hardy’s Xmas Tunebook](https://www.pghardy.net/tunebooks/). The source link for the selected Christmas piece appears in the page’s methodology section.

The Party collection adds dance settings of traditional tunes, excerpts from stage music and two originals, Snowball Boogie and Reindeer Polka. The swing settings place two eighths on three equal subdivisions in a 2:1 ratio. The Party repertoire uses a walking bass, offbeat chords and bell replies as separate parts. Sources include [Victor Herbert’s 1903 piano score](https://www.sfsma.org/march-of-the-toys/) and [Frederic Austin’s 1909 score](https://imslp.org/wiki/12_Days_of_Christmas_(Austin,_Frederic)).

The locally bundled EB Garamond and Inter fonts ship with their SIL Open Font Licences in the harp’s asset directory.
