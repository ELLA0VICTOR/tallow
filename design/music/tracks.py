import play,numpy as np,subprocess,soundfile as sf
def lufs(x):
    sf.write('/tmp/l.wav',x.astype(np.float32),44100,subtype='FLOAT'); r=subprocess.run(['ffmpeg','-hide_banner','-i','/tmp/l.wav','-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr; return float(r.split('I:')[-1].split('LUFS')[0])
if __name__=="__main__":
  for nm,fn in(('candle',play.candle),('warm',play.warm),('voices',play.voices),('morning',play.morning)):
      for v in "AB":
          print(nm,v,' '.join(f"{getattr(t,'inst','fx')}:{lufs(t.out()):.1f}" for t in fn(v)),flush=True)
