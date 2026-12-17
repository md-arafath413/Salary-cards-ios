# Emirates NBD credit card statement, 2023 layout (period 14-Feb-23 to 06-Mar-23), made-up customer, card and amounts:
# a purchase turned into a 12-month plan, its processing fee and the VAT on it.
import sys
from reportlab.pdfgen import canvas
c = canvas.Canvas(sys.argv[1], pagesize=(595, 842)); H = 842
t = lambda x, y, s, sz=8: (c.setFont('Helvetica', sz), c.drawString(x, H - y, s))
t(30, 260, 'Credit Card Statement', 12); t(30, 272, 'TEST CUSTOMER')
t(400, 290, 'Card Number:'); t(470, 290, '4000 XXXX XXXX 1234')
t(400, 305, 'Card Type:'); t(450, 305, 'Test Visa Card')
t(400, 320, 'Statement Period:'); t(470, 320, '14-Feb-23 to 06-Mar-23')
for x, s in [(60, 'Credit Limit'), (150, 'Available Credit Limit (AED)'), (270, 'Statement Date'), (370, 'Payment Due Date'), (470, 'Minimum Payment Due')]: t(x, 450, s)
for x, s in [(75, '10000'), (175, '8,748.55'), (275, '06/03/2023'), (375, '31/03/2023'), (490, '120.00')]: t(x, 470, s)
t(45, 520, 'Transaction Date'); t(130, 520, 'Posting Date'); t(300, 520, 'Description'); t(500, 520, 'Amount')
t(210, 540, 'Primary Card Number'); t(210, 550, 'TEST CUSTOMER: 4000 XXXX XXXX 1234')
rows = [('26/02/2023', '26/02/2023', 'CONVERSION TO INSTALLMENT 1200.0', '1,200.00CR'), ('26/02/2023', '26/02/2023', 'INSTALLMENT PLAN PROCESSING FEE', '49.00'),
        ('26/02/2023', '26/02/2023', 'VAT ON PROCESSING FEE', '2.45'), ('26/02/2023', '26/02/2023', 'JUMBO ELECTRONICS DUBAI ARE', '1,200.00')]
y = 568
for a, b_, d, m in rows: t(55, y, a); t(140, y, b_); t(205, y, d); t(500, y, m); y += 12
t(55, y + 8, '26/02/2023'); t(215, y + 8, 'INSTALLMENT PLAN EMI (01/12)'); t(505, y + 8, '100.00')
t(218, y + 20, 'JUMBO ELECTRONICS 1200.00'); t(218, y + 32, 'Remaining Principle Balance 1,100.00')
for x, s in [(35, 'Previous Statement Due (AED)'), (120, 'Purchase / Cash Advance (AED)'), (210, 'Interest/Other Charges (AED)'), (300, 'Payments/Credits (AED)'), (390, 'Total Payment Due (AED)'), (480, 'Current Balance (AED)')]: t(x, 700, s, 6)
for x, s in [(60, '0.00'), (145, '1,300.00'), (235, '51.45'), (325, '1,200.00'), (415, '151.45'), (500, '1,251.45')]: t(x, 720, s)
c.save()
