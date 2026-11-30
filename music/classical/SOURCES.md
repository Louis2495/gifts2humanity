# Classical audio

The compositions and the Mutopia score editions in this collection are in the public domain in the U.S. The recordings are new synthetic performances made with original procedural instruments. Gifts2Humanity releases the recordings under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). There are no recording samples, voice tags, or watermarks.

| Recording | Composer | Mutopia score and typesetter | Time scale |
| --- | --- | --- | ---: |
| Für Elise | Ludwig van Beethoven | [Stelios Samelis](https://github.com/MutopiaProject/MutopiaProject/blob/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/BeethovenLv/WoO59/fur_Elise_WoO59/fur_Elise_WoO59.ly) | 1 |
| Clair de Lune | Claude Debussy | [Keith OHara](https://github.com/MutopiaProject/MutopiaProject/blob/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/DebussyC/L75/debussy_Ste_Bergamesq_Clair/debussy_Ste_Bergamesq_Clair.ly) | 1 |
| Rondo alla Turca | Wolfgang Amadeus Mozart | [Rune Zedeler and Chris Sawer](https://github.com/MutopiaProject/MutopiaProject/blob/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/MozartWA/KV331/KV331_3_RondoAllaTurca/KV331_3_RondoAllaTurca-lys/KV331_3_RondoAllaTurca.ly) | 0.76 |
| Prelude in C Major | Johann Sebastian Bach | [Tobias Erbsland and Javier Ruiz-Alma](https://github.com/MutopiaProject/MutopiaProject/blob/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/BachJS/BWV846/wtk1-prelude1/wtk1-prelude1.ly) | 1 |
| Gymnopédie No. 1 | Erik Satie | [Evin Robertson](https://github.com/MutopiaProject/MutopiaProject/blob/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/SatieE/gymnopedie_1/gymnopedie_1.ly) | 1.15 |
| Eine kleine Nachtmusik · I. Allegro | Wolfgang Amadeus Mozart | [Anonymous](https://github.com/MutopiaProject/MutopiaProject/blob/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/MozartWA/KV525/eine-kleine-nachtmusik-mvt1/eine-kleine-nachtmusik-mvt1-lys/eine-kleine-nachtmusik-mvt1.ly) | 1 |
| Toccata and Fugue in D Minor | Attributed to Johann Sebastian Bach | [Anonymous](https://github.com/MutopiaProject/MutopiaProject/blob/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/BachJS/BWV565/ToccataFugue/ToccataFugue.ly) | 0.86 |

To render, compile the score's MIDI with LilyPond 2.24.4, then run `python scripts/music/render.py input.midi output.mp3 --time-scale SCALE` with Python, NumPy, mido, and FFmpeg with libmp3lame available. For *Eine kleine Nachtmusik*, use the movement’s MIDI output. The historical LilyPond source needs two compatibility changes for 2.24.4. In `functions.ly`, use `#name` in place of `#$name`. In the movement’s MIDI score, remove `\iftop` before `\unfoldRepeats` when assigning a different output basename.

## Expanded library

The 293 recordings in [the expanded music catalog](../../music-library.js) link to the exact score in the [Mutopia source revision](https://github.com/MutopiaProject/MutopiaProject/tree/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp), including typesetter credit where the source provides it. Entries use score editions marked Public Domain or CC0. They include complete pieces and complete named movements. Short works such as preludes, dances, and hymn tunes are included with their actual playing times.

For these recordings, compile the indicated edition with LilyPond 2.24.4, then pass its MIDI to `python scripts/music/render.py input.midi output.mp3 --time-scale 1 --bitrate 80k`. Shelf names refer to the instrument or ensemble in the score. The synthesized sound can differ from the original instrumentation.
