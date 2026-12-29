"""Rehearse silent, fake and real MP4s using only locally generated fixtures."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parent))
sys.dont_write_bytecode=True
import media
from common import Refused


def transcript():
    words=('What would you do with a single dollar? '
           'Here is a test of the whole video system. '
           'Each sentence ends at a point where you can pause. '
           'See how this short clip still keeps every detail visible.').split()
    return [{'word':word,'start':i*0.65,'end':i*0.65+0.55} for i,word in enumerate(words)]


class Tests(unittest.TestCase):
    def test_ranges(self):
        words=transcript()
        self.assertIn('"picks"',media.sentences(words)['prompt'])
        words[0]['word']='Um'
        with self.assertRaises(Refused): media.sentences(words)
        words=transcript()
        words[2]['start']=0
        with self.assertRaises(Refused): media.sentences(words)
        words=transcript()
        words[1]['word']=r'{\b1}bad'
        with self.assertRaises(Refused): media.sentences(words)

    def test_files(self):
        original=Path.cwd()
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            os.chdir(tmp)
            try:
                Path('fake.mp4').write_text('Made up video',encoding='utf8')
                with self.assertRaisesRegex(Refused,'read a video'):media.audio('fake.mp4')
                for src in ('anullsrc=r=16000:cl=mono','sine=frequency=380'):
                    subprocess.run([media.FFMPEG,'-loglevel','error','-f','lavfi','-i','testsrc2=size=480x270:rate=12',
                                    '-f','lavfi','-i',src,'-t','25','-c:v','libx264','-c:a','aac','-y','source.mp4'],check=True)
                    if 'anull' in src:
                        with self.assertRaisesRegex(Refused,'audible'):media.audio('source.mp4')
                self.assertEqual(media.audio('source.mp4')['seconds'],25)
                args=dict(file='source.mp4',words=transcript())
                with self.assertRaises(Refused):media.clips(**args,selection={'picks':[0,0]})
                clip=media.clips(**args,selection={'picks':[0]})['clips'][0]
                self.assertEqual(clip['wordCount'],len(transcript()))
                self.assertTrue(Path(clip['preview']).exists())
                if '--review' in sys.argv:
                    (original/'example.jpg').write_bytes(Path(clip['preview']).read_bytes())
            finally:
                os.chdir(original)

if __name__=='__main__':unittest.main(argv=[sys.argv[0]])
