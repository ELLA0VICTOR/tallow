from documents import transfer_total, compare

def test_heading():
    for label, value in [('NGN 375.50',37550), ('₦12,342.00',1234200), ('N1,050.95',105095)]:
        text='Transaction Receipt '+label+' Successful Reference ABC123'
        assert transfer_total(text)==value
        for bad in [text+' Fee NGN 1.50',text.replace('Successful','Failed'),
                    text.replace(label,'99.00'),text.replace(label,'₦2O.00')]:
            assert transfer_total(bad) is None
        r=dict(text=text,index=1,total=value,id='ABC123',digest='x',ext='.jpg')
        for claim,ok in [(label.replace('N1','NGN 1'),True),('12.00',False)]:
            rows,_=compare([r],{'rows':[dict(index=1,amount=claim)]},[])
            assert rows[0]['verified']==ok

if __name__=='__main__':
    test_heading()
    print('Three synthetic receipts verified. Ambiguity and mismatches withheld.')
