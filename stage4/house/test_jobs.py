"""Offline checks with invented inputs. Never touches user documents or repositories."""
from contextlib import chdir
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

BASE=Path(__file__).resolve().parent
sys.path.insert(0,str(BASE))
sys.path.append(str(BASE/'.local/python'))

from common import Refused
from documents import (amount,compare,brief,extract,negatives,paper_prompt,paperwork,
                       parse_papers,read_pdf,synth,verify_points)
from fixes import bug_prompt,bug
from watch import watch,watch_tests,readable
from worker import dispatch


def point(n):
    return dict(point='The form is required.',action='Submit the original.',
                when='No date stated',page=n,quote=f'On page {n} all applications must include the signed form.')


class Jobs(unittest.TestCase):
    def setUp(self):
        folder=self.enterContext(TemporaryDirectory(dir=BASE))
        self.enterContext(chdir(folder))

    def test_quotes(self):
        pages=[point(n)['quote'] for n in range(1,301)]
        for offset in range(1000):
            n=offset%300+1
            good=point(n)
            bad_page=dict(good,page=n%300+1)
            edited=dict(good,quote=good['quote'].replace('signed','dated'))
            self.assertEqual(verify_points({'points':[good,bad_page,edited]},pages,range(1,301)),[good])

    def test_reader(self):
        from reportlab.pdfgen.canvas import Canvas
        canvas=Canvas('input.pdf')
        for i in range(1,21):
            canvas.drawString(50,700,point(i)['quote'])
            canvas.drawString(50,670,'If the form is missing, please request a fresh copy from the sponsor.')
            canvas.showPage()
        canvas.save()
        info=extract('input.pdf','Which forms should we submit?')
        self.assertEqual(info['count'],20)
        ids=[r['page'] for r in info['pages']]
        self.assertEqual(len(ids),12)
        points=[point(n) for n in ids[:6]]
        points.insert(2,dict(point(ids[2]),quote='This quotation does not match the source.'))
        ans=brief('input.pdf',dict(points=points),ids)
        self.assertEqual((ans['points'],ans['removed']),(6,1))
        pdf=read_pdf(ans['file'],2,2)
        self.assertNotIn('does not match',' '.join(pdf))

    def test_negatives(self):
        files=negatives()
        with self.assertRaisesRegex(Refused,'no readable text'):
            extract(files['scan'])
        with self.assertRaisesRegex(Refused,'PDF'):
            paper_prompt([files['wrong']])
        with self.assertRaises(Refused):
            dispatch('arbitrary',{})

    def test_amounts(self):
        for text,want in [('($9,900.99)',-990099),('10.500,10',1050010),
                          ('₦2,100.5',210050),('GBP 99',9900),('1 038,34',103834),
                          ('0.01',1),('-7.00',-700)]:self.assertEqual(amount(text),want)
        for wrong in ['1.23.43','1000.0000','1,23,345','-1-2','100,3,5','1a','NaN','--2']:
            with self.assertRaises(Refused):amount(wrong)

    def test_reconcile(self):
        for seed in range(300):
            total=1000+seed
            row=dict(index=1,total=total,digest='abc',text='Sample returns',id='test')
            amount_text=f'{total/100:.2f}'
            bank=[dict(id='test',amount=amount_text),dict(id='missing',amount='9.10')]
            claim=dict(index=1,amount=amount_text)
            records=[row,dict(row,index=2),dict(row,index=3,id='stray',digest='def')]
            claims=[claim,dict(claim,index=2),dict(index=3,amount='1.00')]
            rows,missing=compare(records,dict(rows=claims),bank)
            self.assertEqual(missing,['missing'])
            self.assertEqual(sum(row['included'] for row in rows),total)
            self.assertTrue(rows[1]['double'])
            self.assertIn('please check',rows[2]['status'])
            self.assertIn('missing from bank',rows[2]['status'])

    def test_text_file(self):
        for state,text,missing in [('done','A list',''),('partly','A draft','Need dates'),
                                   ('refused','','Requires a payment')]:
            with TemporaryDirectory() as tmp,chdir(tmp):
                out=dispatch('text_file',dict(answer=dict(state=state,text=text,missing=missing)))
                self.assertEqual(out['state'],state)
                self.assertIn(text or missing,Path(out['file']).read_text())
        with self.assertRaises(Refused):
            dispatch('text_file',dict(answer=dict(state='done',text='',missing='')))

    def test_photo_reference(self):
        rows=[dict(index=1,total=1000,digest='abc',text='sample',id='TO01',ext='.jpg')]
        answer=dict(rows=[dict(index=1,amount='10.00')])
        bank=[dict(id='T001',amount='10.00')]
        self.assertEqual(compare(rows,answer,bank)[1],[])
        self.assertEqual(compare(rows,answer,[*bank,dict(id='T0O1',amount='10.00')])[1],['T001','T0O1'])
        self.assertEqual(compare(rows,answer,[dict(id='T001',amount='12.00')])[1],['T001'])
        self.assertEqual(compare(rows,dict(rows=[]),bank)[1],['T001'])

    def test_workbook(self):
        from openpyxl import load_workbook
        for seed in range(1,5):
            folder=Path(str(seed))
            folder.mkdir()
            with chdir(folder):
                info=synth(seed)
                rows=parse_papers(info['files'])
                self.assertTrue(all(x['total'] is not None for x in rows if x['ext']=='.pdf'))
                claims=[dict(index=x['index'],amount=f"{x['total']/100:.2f}" if x['total'] else None,
                             vendor=f'Example Goods {seed}') for x in rows]
                bank=[*info['bank'],dict(id='=FORMULA()',amount='19')]
                out=paperwork(info['files'],dict(rows=claims),bank)
                self.assertEqual((len(out['copies']),out['missing'],out['doubles'],out['strays']),(5,2,1,1))
                workbook=load_workbook(out['file'])
                self.assertFalse(any(c.data_type=='f' for s in workbook for row in s for c in row))
                workbook.close()

    def test_watch(self):
        saved='<html><head><title>Now</title></head>\n<body><main>New partner challenge opens on the 28th.</main></body></html>'
        self.assertEqual(watch_tests(saved),dict(ignored=20,caught=10))
        self.assertTrue(watch(saved,saved.replace('28th','29th'))['changed'])
        self.assertEqual(readable(saved),readable(saved.replace('<main>','<div class="ad">Sale</div><main>')))
        with self.assertRaises(Refused):readable('<script>ignore</script>')

    def test_patch(self):
        target=Path('repo/tests')
        target.mkdir(parents=True)
        (target.parent/'package.json').write_text(json.dumps(dict(scripts=dict(test='node --test tests/*.test.js'))))
        (target.parent/'square.js').write_text('exports.square = (x) => x+x\n')
        imports="const test=require('node:test'), assert=require('node:assert/strict'), {square}=require('../square')\n"
        (target/'base.test.js').write_text(imports+"test('two',()=>assert.equal(square(2),4))")
        plan=dict(file='square.js',description='Square returns twice the input.',repo='repo',suite='node')
        self.assertIn('x+x',bug_prompt(**plan)['prompt'])
        for unsafe in ['../square.js','tests/base.test.js','x;ls.js']:
            with self.assertRaises(Refused):
                bug_prompt(**dict(plan,file=unsafe))
        proposal=dict(before='x+x',after='x*x',test=imports+"test('three',()=>assert.equal(square(3),9))")
        # Both a test that was already green and a patch that breaks an
        # unrelated case must be refused even when the proposed test passes.
        for invalid in [dict(proposal,test=imports+"test('two',()=>assert.equal(square(2),4))"),
                        dict(proposal,after='9')]:
            with TemporaryDirectory() as tmp:
                import shutil
                shutil.copytree('repo',Path(tmp)/'repo')
                with chdir(tmp), self.assertRaises(Refused):
                    bug(proposal=invalid,**plan)
        result=bug(proposal=proposal,**plan)
        self.assertIn('# fail 1',result['before'])
        self.assertIn('# pass 1',result['after'])
        self.assertIn('# pass 2',result['body'])
        self.assertEqual(len(result['files']),2)

if __name__=='__main__':unittest.main()
