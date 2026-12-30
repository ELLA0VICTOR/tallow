# Silent Night (Franz Xaver Gruber, 1818; public domain). B flat major, 3/4, two verses of 28 bars, each ending in a four-bar echo.
N={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def m(n): # 'Bb4' -> midi
    s=n[0]; a=0; i=1
    while n[i] in 'b#': a+=1 if n[i]=='#' else -1; i+=1
    return 12*(int(n[i:])+1)+N[s]+a
def line(t,start=1):
    """'F4 1.5 G4 .5 | D4 3' -> [(beat,dur,midi)], bars of three beats, '-' is a rest"""
    out=[];b=(start-1)*3
    for bar in t.split('|'):
        k=bar.split(); q=b
        for n,d in zip(k[::2],k[1::2]):
            d=float(d)
            if n!='-': out.append((q,d,m(n)))
            q+=d
        assert abs(q-b-3)<1e-6,(bar,q-b); b+=3
    return out
MEL=line('F4 1.5 G4 .5 F4 1|D4 3|F4 1.5 G4 .5 F4 1|D4 3|C5 2 C5 1|A4 3|Bb4 2 Bb4 1|F4 3|G4 2 G4 1|Bb4 1.5 A4 .5 G4 1|F4 1.5 G4 .5 F4 1|D4 3|G4 2 G4 1|Bb4 1.5 A4 .5 G4 1|F4 1.5 G4 .5 F4 1|D4 3|C5 2 C5 1|Eb5 1.5 C5 .5 A4 1|Bb4 3|D5 3|Bb4 1 F4 1 D4 1|F4 1.5 Eb4 .5 C4 1|Bb3 3|- 3')
# the second voice, a third or a sixth below, as it is usually sung
LOW=line('D4 1.5 Eb4 .5 D4 1|Bb3 3|D4 1.5 Eb4 .5 D4 1|Bb3 3|A4 2 A4 1|F4 3|F4 2 F4 1|D4 3|Eb4 2 Eb4 1|G4 1.5 F4 .5 Eb4 1|D4 1.5 Eb4 .5 D4 1|Bb3 3|Eb4 2 Eb4 1|G4 1.5 F4 .5 Eb4 1|D4 1.5 Eb4 .5 D4 1|Bb3 3|A4 2 A4 1|C5 1.5 A4 .5 F4 1|F4 3|Bb4 3|F4 1 D4 1 Bb3 1|C4 1.5 C4 .5 A3 1|Bb3 3|- 3')
ECHO=line('Bb5 1 F5 1 D5 1|F5 1.5 Eb5 .5 C5 1|Bb4 3|- 3',25)          # "sleep in heavenly peace", once more, far away
CELLO=line('Bb3 2 C4 1|D4 3|D4 2 C4 1|Bb3 3|A3 2 Bb3 1|C4 3|D4 2 C4 1|Ab3 3|G3 2 Bb3 1|Eb4 3|D4 2 C4 1|Bb3 3|G3 2 Bb3 1|Eb4 2 C4 1|D4 2 C4 1|Bb3 3|A3 2 C4 1|Eb4 2 C4 1|D4 3|F4 2 Eb4 1|D4 3|C4 2 A3 1|Bb3 3|F3 3|D4 3|C4 2 A3 1|Bb3 3|F3 3')
FILL=line('- 3|D5 1 F5 1 Bb5 1|- 3|D6 1 Bb5 1 F5 1|- 3|C6 1 A5 1 F5 1|- 3|F5 1 Ab5 1 D6 1|- 3|- 3|- 3|F5 1 Bb5 1 D6 1|- 3|- 3|- 3|D6 1 Bb5 1 F5 1|- 3|- 3|D6 1 F6 1 D6 1|F6 1 D6 1 Bb5 1|- 3|- 3|F5 1 Bb5 1 D6 1|F6 3')
CH=dict(A='Bb Bb Bb Bb F7 F7 Bb Bb7 Eb Eb Bb Bb Eb Eb Bb Bb F7 F7 Bb Bb/D Bb/F F7 Bb Bb Bb F7 Bb Bb'.split(),
        B='Bb Bb Bb Bb F7 F7 Bb Bb7 Eb Eb Bb Bb Eb Cm Bb Bb F7 F7 Gm Bb/D Bb/F F7 Bb Bb Bb F7 Bb Bb'.split())
HARP3={'Bb':(46,53,58),'Bb7':(46,53,56),'F7':(41,51,57),'Eb':(39,46,55),'Bb/D':(38,53,58),'Bb/F':(41,53,58),'Gm':(43,50,58),'Cm':(36,48,51)}
HARP6={'Bb':(46,53,58,62,58,53),'Bb7':(46,53,56,62,56,53),'F7':(41,48,51,57,51,48),'Eb':(39,46,51,55,51,46),'Bb/D':(38,46,53,58,53,46),'Bb/F':(41,50,53,58,53,50),'Gm':(43,50,55,58,55,50),'Cm':(36,43,51,55,51,43)}
PAD={'Bb':(34,53,58,62),'Bb7':(34,53,56,62),'F7':(29,51,57,60),'Eb':(39,55,58,63),'Bb/D':(38,53,58,62),'Bb/F':(29,53,58,62),'Gm':(31,55,58,62),'Cm':(36,55,60,63)}
TRI={'Bb':(58,62,65),'Bb7':(56,62,65),'F7':(57,60,65),'Eb':(58,63,67),'Bb/D':(58,62,65),'Bb/F':(58,62,65),'Gm':(58,62,67),'Cm':(60,63,67)}
BELL={'Bb':82,'Bb7':82,'F7':77,'Eb':79,'Bb/D':82,'Bb/F':77,'Gm':79,'Cm':84}
BARS=28
SLOW={8:1.03,12:1.02,16:1.04,18:1.04,20:1.10,22:1.07,23:1.12,24:1.06,27:1.05,28:1.09}
PHRASE={**{b:0 for b in(1,2,3,4)},**{5:1.2,6:.6,7:1.2,8:.2,9:1.2,10:1.8,11:1,12:0,13:1.4,14:2,15:1,16:0,17:2.4,18:3.6,19:3,20:4,21:1.4,22:.6,23:0,24:-1,25:-3,26:-3.5,27:-4.5,28:-6}}
