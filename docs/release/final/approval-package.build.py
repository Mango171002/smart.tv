# Regenerates docs/release/final/approval-package.xlsx: python3 docs/release/final/approval-package.build.py . docs/release/final/approval-package.xlsx DD/MM/YYYY
import csv,re,sys,pathlib,openpyxl
from openpyxl.styles import Font,Alignment,PatternFill
R=pathlib.Path(sys.argv[1]); OUT=sys.argv[2]; DATE=sys.argv[3]
LANGS=['fr','de','es','it','nl','sv','nb']
def table(md,start,stop=r'^## '):
    rows=[];on=False
    for line in md.split('\n'):
        if re.search(start,line): on=True; continue
        if on and re.match(stop,line): break
        if on and line.startswith('|') and not re.match(r'^\|\s*-',line):
            cells=[c.strip() for c in line.strip().strip('|').split('|')]
            rows.append(cells)
    return rows[1:] if rows else []
native=[];legal=[];applied=[]
for l in LANGS:
    md=(R/f'docs/i18n/final-p1p3/{l}.md').read_text()
    wb={r['ID']:r for r in csv.DictReader(open(R/f'docs/i18n/review-workbooks/review-{l}.csv',encoding='utf-8-sig'))}
    app=table(md,r'Owner decisions applied')
    done=set()
    for a in app:
        ids=re.findall(r'[A-Z]{2}-P\d-\d{3}',a[1]); done.update(ids)
        # expand « / 086 / 096 » shorthand
        for m in re.finditer(r'([A-Z]{2}-P\d-)(\d{3})((?:\s*/\s*-?\d{3})+)',a[1]):
            for n in re.findall(r'\d{3}',m.group(3)): done.add(m.group(1)+n)
        if a[0].startswith('L'): applied.append((l,a))
    for q in table(md,r'Not changed'):
        ids=re.findall(r'[A-Z]{2}-P\d-\d{3}',q[0])
        if not ids or all(i in done for i in ids): continue
        w=wb.get(ids[0],{})
        flags=w.get('Flags','')
        isleg=bool(re.search(r'legal|contractual|privacy|consent',flags+q[1]+q[2],re.I)) or 'counsel' in q[2].lower() or 'Legal' in q[3]
        row=[l,q[0],w.get('Key',q[1]),w.get('English reference',''),w.get('Current translation',''),q[2],q[3],flags]
        (legal if isleg else native).append(row)
wbk=openpyxl.Workbook()
def sheet(name,head,rows,widths):
    ws=wbk.create_sheet(name); ws.append(head)
    for c in ws[1]: c.font=Font(bold=True,color='FFFFFF'); c.fill=PatternFill('solid',fgColor='1F3A5F')
    for r in rows: ws.append(r)
    for i,wd in enumerate(widths): ws.column_dimensions[chr(65+i)].width=wd
    for row in ws.iter_rows(min_row=2):
        for c in row: c.alignment=Alignment(wrap_text=True,vertical='top')
    ws.freeze_panes='A2'; ws.auto_filter.ref=ws.dimensions
ws=wbk.active; ws.title='Read me'
for line in [
 'SYGMA TV+ — final approval package (Version A, 8 languages)',
 f'Prepared {DATE}. Candidate 2a856d8 (branch claude/final-l10n); staging Worker 774bd786-ed45-4d54-a728-9f7e1a48db59.',
 f'Owner visual verification of the final private staging: COMPLETED AND APPROVED by the owner ({DATE}).',
 'Nothing in this package is a native-speaker sign-off or a legal approval. Those must come from named reviewers / counsel.',
 '',
 '1. Native reviewers (7): open review-<lang>.xlsx, sheet « Strings », filter Priority = P1, P2, P3; fill Decision / Proposed text / Comment / Name / Date; sign the « Sign-off » sheet. Rows of sheet « Native – open » below need a decision first.',
 '2. Counsel: sheet « Legal » (open questions + draft wording already applied on staging that needs approval).',
 '3. Owner: sheet « Owner » records the decisions already taken (register A5-D, A5-Q).',
 '4. Return the signed workbooks and counsel answers; engineering applies corrections → CI → staging → owner authorizes production.',
]: ws.append([line])
ws.column_dimensions['A'].width=150
sheet('Native – open',['Lang','ID','Key','English','Current translation','Question','Recommendation','Flags'],native,[6,18,30,40,45,50,45,20])
lg=[[r[0],r[1],r[2],r[3],r[4],r[5],r[6],'open question'] for r in legal]
for l,a in applied:
    new=a[3]; note=a[4] if len(a)>4 else ''
    if l=='nb' and a[0]=='L3' and 'NB-P1-069' in a[1]:
        lg.append([l,a[1],'','',a[2],'Not applied (reverted: 155-character limit). Native/counsel to choose a wording.','« gratis prøveperiode » if the text can be shortened elsewhere','decide']); continue
    if new.strip().lower() in ('unchanged','not changed'):
        lg.append([l,a[1],'','',a[2],f'Owner decision {a[0]}: wording NOT changed — needs counsel decision',note,'decide'])
    else:
        lg.append([l,a[1],'','',new,f'Draft wording applied by owner decision {a[0]} (was: {a[2]})',note,'approve / amend'])
sheet('Legal',['Lang','ID / key','Key','English','Current wording','Question','Recommendation / note','Counsel action'],lg,[6,30,25,35,50,55,45,16])
own=[
 ['Version A (8 languages) selected; Version B not to be deployed','Owner','decided'],
 ['A5-D: L1–L7 (draft, counsel pending), C1–C4, N1–N5 applied on 01/12/2026','Owner','applied'],
 ['C3: human help e-mail only during prelaunch; WhatsApp support to be confirmed before reopening (B1)','Owner','applied / pending B1'],
 ['Visual verification of final private staging (2a856d8, Worker 774bd786…)','Owner',f'approved {DATE}'],
 ['Production deployment of the candidate after A5 sign-offs and counsel answers','Owner','PENDING — explicit authorization'],
]
sheet('Owner',['Decision','By','Status'],own,[110,10,30])
wbk.save(OUT); print('native',len(native),'legal open',len(legal),'legal draft',len(applied))
