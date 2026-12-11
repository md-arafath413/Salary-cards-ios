# A test PDF laid out like Emirates NBD's 2023–2024 account statement (from the user's screenshot): DDMONYY dates,
# description lines BELOW the date line, the amounts on the row's last line, "Debits/Credits" headers, Cr balances.
import sys
from reportlab.pdfgen import canvas
c = canvas.Canvas(sys.argv[1], pagesize=(595, 842))
def hdr(y):
    c.setFont('Helvetica', 8); c.drawString(45, y, 'Date'); c.drawString(170, y, 'Description'); c.drawString(340, y, 'Debits'); c.drawString(430, y, 'Credits'); c.drawString(510, y, 'Balance')
def t(x, y, s, right=False):
    c.setFont('Courier', 7)
    (c.drawRightString if right else c.drawString)(x, y, s)
c.setFont('Helvetica', 9); c.drawString(40, 800, 'Statement of Account'); c.drawString(40, 780, 'Statement Details')
c.drawString(40, 765, 'Statement Period'); c.drawString(40, 752, 'From'); t(80, 752, '02/03/2023'); c.drawString(140, 752, 'to'); t(160, 752, '01/04/2023')
c.drawString(40, 735, 'Account No.'); t(120, 735, '1015836563401'); c.drawString(40, 720, 'Account type'); t(120, 720, 'CURRENT ACCOUNT')
c.drawString(40, 705, 'Currency'); t(120, 705, 'UAE DIRHAM'); c.drawString(40, 690, 'Branch'); t(120, 690, 'EMIRATES NBD AL QOUZ BRANCH')
hdr(650)
y = 625
def row(date, lines, debit=None, credit=None, bal=None):
    global y
    t(45, y, date)
    for i, s in enumerate(lines):
        t(100, y, s)
        if i == len(lines) - 1:
            if debit: t(395, y, debit, True)
            if credit: t(475, y, credit, True)
            if bal: t(560, y, bal, True)
        y -= 12
    y -= 6
t(45, y, '01MAR23'); t(100, y, 'BROUGHT FORWARD'); t(560, y, '0.00', True); y -= 18
row('03MAR23', ['SALARY CREDIT', 'SALARY FROM 000-XXX12-XXX-58', 'FOR THE MONTH 022023', 'FOR026230303150856.PRC', '03/03/2023 09:04:46 AM', 'BULK'], credit='2,500.00', bal='2,500.00Cr')
row('03MAR23', ['UAE SWITCH WDL', 'CARD NO. 498778XXXXXX5599', '000000004629 03-03-2023', '20:55:01 FUJAIRAH AE', 'N4000211'], debit='800.00', bal='1,700.00Cr')
row('03MAR23', ['SERVICE CHGS-ATM', 'CARD NO. 498778XXXXXX5599', '000000004629 03-03-2023', '20:55:01 FUJAIRAH AE', 'N4000211'], debit='2.00', bal='1,698.00Cr')
y -= 40; t(100, y, 'CARRIED FORWARD'); t(560, y, '1,698.00Cr', True)
c.setFont('Helvetica', 6); c.drawString(60, 90, 'Confirmation of the correctness of the statement as rendered will be assumed if no notice')
c.showPage()
hdr(780); y = 750
t(45, y, '03MAR23'); t(100, y, 'BROUGHT FORWARD'); t(560, y, '1,698.00Cr', True); y -= 18
row('04MAR23', ['POS-PURCHASE', 'CARD NO. 498778XXXXXX5599', 'ALMASA CAFETERIA', 'DUBAI AE 10345974', '04-03-2023'], debit='20.00', bal='1,678.00Cr')
row('05MAR23', ['POS-PURCHASE', 'CARD NO. 4987-7XXX-XXXX-5599', 'WEST ZONE FRESH SUPERMARK', 'DUBAI:AE 6.25,AED 361041', '03-03-2023', 'VALUE DATE:03-03-2023'], debit='6.25', bal='1,671.75Cr')
row('05MAR23', ['POS-PURCHASE', 'CARD NO. 4987-7XXX-XXXX-5599', 'ETISALAT DIGITAL APP ABU', 'DHABI:AE 10.00,AED 576691', '04-03-2023', 'VALUE DATE:04-03-2023'], debit='10.00', bal='1,661.75Cr')
# a row that runs onto the next page: its amounts line sits under that page's BROUGHT FORWARD
t(45, y, '06MAR23'); t(100, y, 'POS-PURCHASE'); y -= 12; t(100, y, 'CARD NO. 498778XXXXXX5599'); y -= 12; t(100, y, 'CARREFOUR MOE')
y -= 40; t(100, y, 'CARRIED FORWARD'); t(560, y, '1,661.75Cr', True)
c.showPage()
hdr(780); y = 750
t(45, y, '06MAR23'); t(100, y, 'BROUGHT FORWARD'); t(560, y, '1,661.75Cr', True); y -= 18
t(100, y, 'DUBAI AE 123456'); y -= 12; t(100, y, '06-03-2023'); t(395, y, '50.00', True); t(560, y, '1,611.75Cr', True)
c.showPage(); c.save()
