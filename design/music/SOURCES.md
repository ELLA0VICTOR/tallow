# Where every sound comes from

The tune is **Silent Night**, written by Franz Xaver Gruber in 1818. It is in the public domain everywhere. The arrangement in `score.py` was written for Tallow. It is played note by note on recordings of real instruments, so no one else's performance is used.

| What you hear | Recording | Author | Licence | Where it was fetched from |
|---|---|---|---|---|
| Harps, hand chimes, tubular bells, glockenspiel, sleigh bells, pipe organ, cymbal | Versilian Community Sample Library | Versilian Studios (Sam Gossner) and contributors | CC0 1.0 | github.com/sgossner/VCSL |
| Violins, violas, cellos, double bass, French horn, flute, clarinet | VSCO 2 Community Edition | Versilian Studios (Sam Gossner) and contributors | CC0 1.0 | github.com/sgossner/VSCO-2-CE |
| Fire: the steady breath and 16 snaps | Fireplace, soundbible.com/1543-Fireplace.html | ezwa | Public domain | github.com/rafaelmardojai/blanket |
| Fire: 20 more snaps | Fireplace Burning, freesound.org/s/508844 | AugustSandberg | CC0 1.0 | github.com/Aaryanverma/inkrail |
| Wind outside | Wind blowing in a field in Texas, USA, freesound.org/s/217506 | felix.blume | CC0 1.0 | github.com/rafaelmardojai/blanket |
| The match | Match - Strike and Light 02, freesound.org/s/248236 | JarredGibb | CC0 1.0 | github.com/KrishKoria/dear-sky |
| The wax seal | Wax seal, freesound.org/s/759526 | Cerise_Virtuelle | CC0 1.0 | github.com/apoapsis138/armarius |
| The flame blown out | blowing out candle, freesound.org/s/242867 | Reitanna | CC0 1.0 | github.com/joseAveleira/the-spanish-house |
| The cat | Whiskers' purr, Wikimedia Commons | Adam Cuerden | Public domain | github.com/bendikv/daylight |

On 29 December 2026 I read the licence on the original pages of both fires, the wind, the match, the seal and the candle. Two rest on other files: the purr's Commons page would not open, so its licence comes from the credits of the project I took it from, and the two instrument libraries say CC0 in their own licence files.

None of these need a credit. The page's footer names the music and Versilian Studios anyway.

The echo is worked out by a script, as in any recording studio. Nothing else is synthetic.

## Making it again

`scan.py` measures every note, `score.py` holds the tune and the harmony, `play.py` plays the four layers, `room.py` cuts the room sounds, `pack.py` levels and compresses everything into `assets/sound/`. They expect the libraries above in `/home/claude/<owner>/<name>`, and Python with numpy, scipy and soundfile.
