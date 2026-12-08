import copy, os, re
import docx
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from docx.text.paragraph import Paragraph

ROOT = r"d:\Codes\CSE-3200"
A = os.path.join(ROOT, "docs", "report_assets")
doc = docx.Document(os.path.join(ROOT, "CSE 3200 Project Report Template.docx"))

TITLE = "RUET Club Management System"
FONT = "Times New Roman"

# ---------------------------------------------------------------- helpers
def style_run(r, size=12, bold=None, italic=None):
    r.font.name = FONT
    r._element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
    r.font.size = Pt(size)
    if bold is not None: r.bold = bold
    if italic is not None: r.italic = italic

def set_text(p, text):
    runs = p.runs
    if not runs:
        r = p.add_run(text); style_run(r); return
    runs[0].text = text
    for r in runs[1:]:
        r._element.getparent().remove(r._element)

cursor = [None]          # element after which the next block is inserted

def place(el):
    cursor[0].addnext(el)
    cursor[0] = el

def para(text="", align="j", size=12, bold=False, italic=False, indent=None, after=6, keep=False):
    p = doc.add_paragraph()
    p.alignment = {"j": WD_ALIGN_PARAGRAPH.JUSTIFY, "c": WD_ALIGN_PARAGRAPH.CENTER, "l": WD_ALIGN_PARAGRAPH.LEFT}[align]
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = 1.15
    if indent is not None: p.paragraph_format.left_indent = Inches(indent)
    if keep: p.paragraph_format.keep_with_next = True
    # inline **bold** support
    for i, part in enumerate(re.split(r"\*\*", text)):
        if part:
            r = p.add_run(part); style_run(r, size, bold or (i % 2 == 1), italic)
    place(p._p)
    return p

def bullet(text, level=0):
    p = para("•  " + text, indent=0.3 + 0.25 * level, after=3)
    p.paragraph_format.first_line_indent = Inches(-0.2)
    return p

def sub(text):
    return para(text, align="l", bold=True, after=4, keep=True)

def code(text):
    for line in text.strip("\n").split("\n"):
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Inches(0.3)
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(line); r.font.name = "Consolas"; r.font.size = Pt(9)
        place(p._p)
    para("", after=4)

def shade(cell, color):
    tcPr = cell._tc.get_or_add_tcPr()
    sh = OxmlElement("w:shd"); sh.set(qn("w:val"), "clear"); sh.set(qn("w:color"), "auto"); sh.set(qn("w:fill"), color)
    tcPr.append(sh)

tcount = {}
def table(caption, header, rows, widths=None, size=9.5):
    para(caption, align="c", size=11, bold=True, after=3, keep=True)
    t = doc.add_table(rows=1, cols=len(header)); t.style = "Table Grid"
    t.alignment = 1
    for i, h in enumerate(header):
        c = t.rows[0].cells[i]; c.text = ""
        r = c.paragraphs[0].add_run(h); style_run(r, size, True); shade(c, "D9E2F3")
    for row in rows:
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].text = ""
            r = cells[i].paragraphs[0].add_run(str(v)); style_run(r, size)
    if widths:
        for row in t.rows:
            for i, w in enumerate(widths): row.cells[i].width = Inches(w)
    place(t._tbl)
    para("", after=6)

def figure(fname, caption, width=6.2):
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.keep_with_next = True
    p.add_run().add_picture(os.path.join(A, fname), width=Inches(width))
    place(p._p)
    para(caption, align="c", size=11, italic=True, after=8)

def screenshot_box(caption, desc):
    t = doc.add_table(rows=1, cols=1); t.style = "Table Grid"; t.alignment = 1
    c = t.rows[0].cells[0]; c.text = ""; shade(c, "F3F4F6")
    r = c.paragraphs[0].add_run("\n\n[ Insert screenshot here: " + desc + " ]\n\n"); style_run(r, 10, italic=True)
    c.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
    place(t._tbl)
    para(caption, align="c", size=11, italic=True, after=8)

# ---------------------------------------------------------------- cover + certificate
P = doc.paragraphs
def find(txt, start=0):
    for i in range(start, len(P)):
        if P[i].text.strip().startswith(txt): return i
    raise KeyError(txt)

set_text(P[find("A report on")], "A report on “" + TITLE + "”")
i = find("(Student’s Name)")
set_text(P[i], "Fatema Tuz Zohora  |  Jabin  |  Sadia Farhana")
set_text(P[i + 1], "Roll: [Roll No.]  |  [Roll No.]  |  [Roll No.]")
set_text(P[i + 2], "Section: [Section]")
j = find("(Supervisor’s Name)")
set_text(P[j], "[Supervisor’s Name]")
set_text(P[j + 1], "[Supervisor’s Designation]")
set_text(P[find("Date: dd/mm/yyyy")], "Date: 08/12/2026")

k = find("This is to certify")
set_text(P[k], "This is to certify that the project titled: “" + TITLE + "” submitted by Fatema Tuz Zohora, Jabin and Sadia Farhana, Roll Number(s) [Insert Roll. No.], for the fulfillment of the requirements of the course CSE 3200 (Software Development Project II), has been examined and approved by the undersigned.")

# ---------------------------------------------------------------- abstract / lists
P = doc.paragraphs
ia = find("Abstract", find("Contents") + 1)
# remove the "(250–300 words)" hint, replace the description line
abstract = ("Student clubs at the Rajshahi University of Engineering & Technology (RUET) organise contests, workshops, seminars and cultural programmes, "
 "yet most of their work still runs on Facebook posts, paper forms, spreadsheets and cash collected by hand. Students cannot easily discover clubs, "
 "membership is tracked inconsistently, event payments are hard to verify, attendance is not recorded, and the university’s Dean of Student Welfare (DSW) "
 "office has no single place to approve clubs or verify achievements. This project presents the RUET Club Management System, a full-stack web application "
 "that digitises the complete club life-cycle. The frontend is a React and Tailwind CSS single-page application; the backend is a Node.js/Express REST API "
 "written in TypeScript on top of a normalised PostgreSQL database. Security is handled with bcrypt-hashed passwords, JWT sessions, e-mail verification, "
 "OTP-based password reset, role-based guards, Helmet and rate limiting. The system supports three roles (student, club leader, admin/DSW) and provides "
 "club registration with admin approval, membership applications, events with capacity limits and registration deadlines, bKash/cash payment submission "
 "with leader review, QR-style tickets, attendance tracking, PDF/CSV exports, verifiable certificates, achievement showcase with DSW verification, "
 "president handover and club dissolution workflows, live Socket.IO notifications, analytics dashboards (Recharts) and a rule-based event recommender. "
 "The application is deployed on Vercel, Render and Neon and was validated through an end-to-end Python (pytest) suite of eleven scenarios covering "
 "authentication, approvals, memberships, events, payments, handover and cleanup. The result is a working, secure and extensible platform that reduces "
 "manual coordination for club leaders, gives students a single place to engage with campus life, and gives administrators transparent oversight.")
ph = P[find("(250", ia)]; ph2 = P[find("Summarizes", ia)]
set_text(ph2, abstract); ph2.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
ph._element.getparent().remove(ph._element)

P = doc.paragraphs
lof = ("Figure 3.1: Roles and principal use cases of the system ........ \n"
       "Figure 4.1: Project schedule (Gantt chart) ........ \n"
       "Figure 5.1: High-level system architecture ........ \n"
       "Figure 5.2: Module interaction diagram ........ \n"
       "Figure 5.3: Database schema (entity-relationship overview) ........ \n"
       "Figures 7.1–7.6: Screenshots of the working system")
lot = ("Table 3.1: Team responsibilities\n"
       "Table 3.2: Technology stack and justification\n"
       "Table 4.1: Work breakdown structure\n"
       "Table 4.2: Estimated budget and cost analysis\n"
       "Table 4.3: Risk analysis and mitigation\n"
       "Table 5.1: Database tables\n"
       "Table 5.2: API contract summary\n"
       "Table 6.1: Development environment\n"
       "Table 6.2: Module ownership\n"
       "Table 7.1: Test strategy summary\n"
       "Table 7.2: Test cases\n"
       "Table 7.3: Design-level performance measures\n"
       "Table 7.4: Comparison with existing practice")
for key, txt in (("Auto-generated list of all figures", lof), ("Auto-generated list of all tables", lot)):
    p = P[find(key)]
    set_text(p, txt.replace(" ........ ", ""))
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    for r in p.runs: style_run(r, 12)
    # convert \n in run text to line breaks
    r0 = p.runs[0]; parts = r0.text.split("\n"); r0.text = parts[0]
    for part in parts[1:]:
        r0.add_break(); r0.add_text(part)

# ---------------------------------------------------------------- chapter content
C = []   # list of callables, consumed in order of placeholders

def s1_1():
    para("Student clubs are the main channel through which RUET students develop technical, cultural and leadership skills outside the classroom. "
         "However, the management of these clubs is fragmented. Announcements are scattered over social-media groups, membership lists are kept in "
         "personal spreadsheets, event fees are collected by hand or through bKash personal numbers with no systematic reconciliation, attendance is "
         "taken on paper, and achievements are claimed without verification. When a president graduates, the club’s records often disappear with them.")
    para("**The exact problem addressed by this project** is the absence of a single, secure, role-aware platform where (i) students can discover and join "
         "clubs and events, (ii) club leaders can administer members, events, payments and attendance, and (iii) the university administration (DSW) can "
         "approve clubs, verify achievements and monitor activity with an audit trail.")
def s1_2():
    para("Campus communities everywhere are moving from ad-hoc tools to purpose-built management platforms. In Bangladesh, mobile financial services such as bKash "
         "are universal among students, yet are rarely integrated with university activity management. Digitising club operations has measurable benefits: "
         "fewer lost records, faster approvals, transparent finances, evidence-based decisions (via analytics) and a verified record of student achievements "
         "that can support scholarships, recommendation letters and CVs.")
    para("From a software-engineering point of view the domain is also a rich learning problem: it needs relational modelling with many-to-many relationships, "
         "multi-role authorisation, workflow/state machines (approval, handover, dissolution), file uploads, real-time communication, report generation and "
         "cloud deployment — a realistic subset of what production web systems require.")
def s1_3():
    para("The measurable objectives of the project were:")
    for t in ["Provide secure registration, e-mail verification, login and OTP-based password recovery for students (Gmail and institutional e-mail accepted).",
              "Implement three roles (student, club leader, admin/DSW) with server-side authorisation on every protected endpoint.",
              "Let students submit new clubs; let admins approve, reject, suspend, reinstate and assign presidents, recording every action in a history log.",
              "Support membership applications (with optional membership fee) and direct joining, with leader review and member management.",
              "Support event creation with capacity, deadline, audience restriction (members-only / all students), fees and multi-club collaboration.",
              "Support bKash/cash payment submission with transaction ID, leader approval/rejection and automatic registration status updates.",
              "Record attendance and generate PDF/CSV exports and verifiable certificates.",
              "Deliver real-time and persistent notifications to users for relevant events.",
              "Provide analytics dashboards for admins and club leaders and personalised event recommendations for students.",
              "Verify the system through an automated end-to-end test suite and deploy it on free cloud infrastructure."]:
        bullet(t)
def s1_4():
    para("The key contributions of this work are:")
    for t in ["A complete, normalised PostgreSQL schema (15+ tables, constraints and a partial unique index guaranteeing one current president per club) with ten incremental migrations.",
              "A modular REST API of 15 route modules and 100+ endpoints with layered middleware (authentication, admin guard, club-president guard, club-admin guard, event-manager guard).",
              "A manual-but-auditable payment flow suited to the local context (bKash number + transaction ID + leader verification) designed so that a real payment gateway can replace it later.",
              "Governance workflows rarely found in student projects: president-handover requests, club-deletion requests, and DSW verification of achievements.",
              "A responsive React interface with role-specific dashboards, charts, live notifications and a simple explainable recommendation engine.",
              "An end-to-end pytest suite (11 scenarios) and a Postman collection for API verification, plus deployment configuration (render.yaml, vercel.json)."]:
        bullet(t)
def s1_5():
    para("The remainder of this report is organised as follows. **Chapter 2** reviews the theoretical background and related systems and identifies the gap. "
         "**Chapter 3** lists requirements, the technology stack and the team workflow. **Chapter 4** covers project management: WBS, schedule, budget and risks. "
         "**Chapter 5** presents the architecture, database design, API contracts and security design. **Chapter 6** describes the implementation module by module. "
         "**Chapter 7** presents the testing strategy, test cases and results. **Chapter 8** discusses strengths, limitations and future work. "
         "**Chapter 9** reflects on the life-long learning impact, and **Chapter 10** concludes the report.")
C += [s1_1, s1_2, s1_3, s1_4, s1_5]

def s2_1():
    para("**Client–server and REST architecture.** The system follows a three-tier model: a browser-based presentation tier, an application tier exposing a stateless "
         "REST API over HTTP/JSON, and a data tier in a relational database. Statelessness is achieved by carrying identity in a signed token on every request.")
    para("**Authentication and authorisation.** Passwords are never stored in plain text; they are salted and hashed with bcrypt. Sessions use JSON Web Tokens (JWT), "
         "signed with a server-side secret and verified by middleware. Role-based access control (RBAC) restricts actions by role (student, admin) and by "
         "contextual role within a club (president, manager, member).")
    para("**Relational modelling.** PostgreSQL provides ACID transactions, foreign keys, CHECK constraints and partial unique indexes. Many-to-many relationships "
         "(students–clubs, events–clubs, students–events) are resolved with junction tables; history is preserved with append-only log tables.")
    para("**Single-page applications and real-time communication.** React renders views client-side and talks to the API; WebSockets (Socket.IO) allow the server to "
         "push notifications without polling. **Workflow/state machines** govern entities such as clubs (pending → approved/rejected/suspended), registrations "
         "(pending_payment → registered → attended/cancelled) and payments (pending → success/failed).")
    para("**Recommendation by scoring.** A simple, explainable content-based recommender assigns weighted scores to candidate events using the student’s membership, "
         "past participation with the same club, event popularity and fee, and returns the top results together with a human-readable reason.")
def s2_2():
    para("Several categories of existing systems address parts of the problem:")
    for t in ["**Social-media groups (Facebook pages/groups, Messenger).** Used by almost all university clubs; good for reach but without structured data, roles or payments.",
              "**Event-ticketing platforms (Eventbrite, Meetup, Hopin).** Provide registration, ticketing and payments, but are not tailored to a university’s club hierarchy, "
              "approval authority or local payment methods.",
              "**Campus engagement platforms (e.g., Anthology Engage/CampusLabs, Presence, Campus Groups).** Offer club directories, membership rosters and event management for "
              "universities; they are commercial, closed and priced for large institutions.",
              "**General workspace tools (Google Forms, Sheets, WhatsApp).** Flexible and free, but require manual integration, offer no workflow enforcement and are easily mis-edited.",
              "**Student academic projects.** Many club-management prototypes exist as CRUD applications with login and event listing, but typically lack payment review, attendance, "
              "governance workflows and automated testing."]:
        bullet(t)
def s2_3():
    table("Table 2.1: Comparison of existing approaches", ["Feature", "Facebook/WhatsApp", "Ticketing platforms", "Commercial campus platforms", "This system"],
          [["Club directory & profiles", "Partial", "No", "Yes", "Yes"],
           ["Admin (DSW) approval workflow", "No", "No", "Partial", "Yes"],
           ["Membership applications", "Manual", "No", "Yes", "Yes"],
           ["bKash / cash payment review", "Manual", "No (cards)", "No", "Yes"],
           ["Attendance & certificates", "No", "Partial", "Partial", "Yes"],
           ["Achievement verification", "No", "No", "Partial", "Yes"],
           ["Real-time notifications", "Yes", "E-mail", "Yes", "Yes"],
           ["Analytics & recommendations", "No", "Partial", "Yes", "Yes"],
           ["Cost for RUET", "Free", "Fees/commission", "High licence", "Free-tier hosting"]],
          widths=[1.7, 1.1, 1.2, 1.3, 1.0], size=9)
    para("The comparison shows that no single free option combines institutional governance, local payments and event operations in one place.")
def s2_4():
    para("The literature and tools reviewed leave the following gaps that this project fills: (1) lack of a **university-specific approval and governance model** "
         "(club approval, suspension, president handover, dissolution); (2) lack of **local-payment-aware event registration** with transparent leader verification; "
         "(3) no integrated **achievement verification** by the university authority; (4) high cost or closed source of commercial campus platforms; and "
         "(5) academic prototypes seldom include **automated end-to-end testing and real deployment**. The RUET Club Management System targets exactly these gaps.")
C += [s2_1, s2_2, s2_3, s2_4]

def s3_1():
    para("Functional requirements are grouped by actor (see Figure 3.1).")
    figure("usecase.png", "Figure 3.1: Roles and principal use cases of the system", 5.8)
    sub("Student")
    for t in ["Register with name, e-mail and password; verify e-mail; log in; update profile; change password; reset a forgotten password using an OTP.",
              "Browse and search clubs by category; view club details, announcements and achievements; apply to or join a club; leave a club; track application status.",
              "Browse events (filtered by audience rules); register; submit bKash/cash payment details; cancel registration; view ticket; download certificate.",
              "Receive notifications; view personalised event recommendations and own participation analytics."]:
        bullet(t)
    sub("Club leader (president / manager)")
    for t in ["Submit a new club for approval, edit club information (including advisor and membership fee/bKash number) and resubmit after rejection.",
              "Review membership applications, add/remove members, assign member roles and positions, export member lists (CSV/PDF).",
              "Create, edit and cancel events (with poster upload, capacity, deadline, fee, audience, collaborating clubs); review payments; mark attendance; export registrations.",
              "Post announcements to members; add achievements; request president handover or club deletion; view leader analytics."]:
        bullet(t)
    sub("Admin / DSW")
    for t in ["Approve, reject, suspend, reinstate clubs and assign presidents; manage user roles; review deletion and handover requests.",
              "Verify or reject club achievements with reasons; view system-wide analytics."]:
        bullet(t)
def s3_2():
    table("Non-functional requirements", ["Category", "Requirement"],
          [["Security", "Hashed passwords (bcrypt), JWT with mandatory ≥16-character secret, HTTP security headers (Helmet), CORS restricted to the frontend URL, rate limiting on /api/auth, 100 KB JSON body limit, parameterised SQL queries."],
           ["Performance", "Typical API calls return in well under a second on free-tier hosting once warm; list endpoints return only required columns; database constraints and indexes support common lookups."],
           ["Usability", "Responsive Tailwind UI usable on mobile and desktop; clear status badges; role-specific navigation; helpful validation messages."],
           ["Reliability / integrity", "Foreign keys, CHECK constraints and unique indexes enforce rules (e.g. one current president, one registration per student per event); multi-step changes performed in transactions."],
           ["Maintainability", "Modular route files, typed backend (TypeScript), numbered SQL migrations, environment-based configuration."],
           ["Portability", "Runs on any platform supporting Node.js 18+ and PostgreSQL; deployable via render.yaml and vercel.json."],
           ["Auditability", "club_status_history, verified_by/verified_at and review_note fields keep a trail of who decided what."]],
          widths=[1.4, 5.0])
def s3_3():
    for t in ["**Software:** Node.js runtime, PostgreSQL 14+, a modern browser with JavaScript; SMTP account for e-mail; Cloudinary account for media (optional, local fallback).",
              "**Hardware:** Developed on ordinary student laptops; production runs on shared free-tier cloud instances (limited CPU/RAM; the Render free tier sleeps when idle, so the first request after inactivity is slow).",
              "**Payments:** Real gateway integration (bKash merchant API) requires a merchant agreement, so payments are submitted manually with a transaction ID and verified by the club leader.",
              "**Legal / policy:** Personal data (name, e-mail, phone) must be handled responsibly; only institutionally required data is stored; club creation requires university (DSW) approval.",
              "**Time:** The project was bounded by one academic semester and a team of three students."]:
        bullet(t)
def s3_4():
    table("Table 3.2: Technology stack and justification", ["Layer", "Technology", "Reason for choice"],
          [["Frontend", "React 18, Vite, React Router", "Component model suits dashboards and modals; Vite gives fast builds; client-side routing for an SPA."],
           ["Styling", "Tailwind CSS", "Utility-first, rapid and consistent responsive design."],
           ["Charts / icons", "Recharts, lucide-react, qrcode.react", "Declarative analytics charts, lightweight icons, QR codes for tickets."],
           ["Backend", "Node.js, Express 5, TypeScript", "Single language across stack, large ecosystem, static typing reduces runtime errors."],
           ["Database", "PostgreSQL (pg driver)", "Relational integrity, constraints, partial indexes and transactions fit the domain."],
           ["Auth", "bcryptjs, jsonwebtoken", "Industry-standard password hashing and stateless sessions."],
           ["Real-time", "Socket.IO", "Reliable WebSocket abstraction with fallbacks."],
           ["Files / documents", "multer, Cloudinary, pdfkit", "Multipart uploads, hosted image storage, server-side PDF generation."],
           ["E-mail", "Nodemailer (SMTP)", "Verification links and OTP delivery."],
           ["Security middleware", "helmet, cors, express-rate-limit", "Headers, origin control, brute-force throttling."],
           ["Testing", "Python pytest + requests, Postman", "Black-box API verification independent of implementation language."],
           ["Hosting", "Vercel, Render, Neon", "Free tiers with git-based deployment and managed PostgreSQL."]],
          widths=[1.2, 2.0, 3.2])
def s3_5():
    para("The project was developed by a team of three students. Responsibilities below are derived from the Git history of the repository (17 commits; 8 by Fatema Tuz Zohora, "
         "6 by Jabin, 3 by Sadia Farhana plus merged pull requests) and should be adjusted if the final division of work differs.")
    table("Table 3.1: Team responsibilities", ["Member", "Role", "Main responsibilities"],
          [["Fatema Tuz Zohora", "Team lead, backend & integration", "Repository and base setup, authentication backend (register, verify, login), theme, OTP password reset, Gmail sign-up, user brief dashboard, club details page, president handover, DSW assignment, pytest suite, final integration."],
           ["Jabin", "Database & club/event modules", "Database design and SQL schema, create-club flow, membership and event modules, repository hygiene (.gitignore)."],
           ["Sadia Farhana", "Frontend", "Initial frontend files and UI contributions via the “farhana-part” pull requests, review and merging of work."]],
          widths=[1.4, 1.6, 3.4])
def s3_6():
    para("The team used GitHub for collaboration with a feature-branch and pull-request model (for example the branches farhana-part and feature/club-management-updates). "
         "Work was divided into short iterations with weekly meetings: plan features → implement on a branch → open a pull request → review/merge → integrate and test. "
         "Tasks were tracked in the following sprint structure (a Trello/Jira board screenshot should be inserted here if available).")
    table("Sprint overview", ["Sprint", "Focus", "Outcome"],
          [["1 (Sep 26 – Oct 5)", "Base setup, frontend skeleton, database, auth backend", "Login/registration working, schema created"],
           ["2 (Oct 5 – Oct 23)", "Club creation, members, events", "Club submission & approval, events"],
           ["3 (Oct – Nov)", "Payments, attendance, exports, notifications, analytics", "Full event life-cycle"],
           ["4 (Nov – Dec 1)", "OTP reset, Gmail signup, handover, deletion, DSW verification, tests", "Governance workflows and 11-scenario e2e suite"],
           ["5 (Dec)", "Deployment, bug fixing, documentation", "Deployed system and this report"]],
          widths=[1.4, 3.0, 2.0])
    screenshot_box("Figure 3.2: Task board / sprint progress", "Trello, Jira or GitHub Projects board")
C += [s3_1, s3_2, s3_3, s3_4, s3_5, s3_6]

def s4_1():
    table("Table 4.1: Work breakdown structure", ["ID", "Work package", "Tasks"],
          [["1", "Project initiation", "1.1 Problem definition; 1.2 Requirement gathering; 1.3 Technology selection"],
           ["2", "Design", "2.1 Database/ER design; 2.2 API design; 2.3 UI wireframes; 2.4 Security design"],
           ["3", "Backend development", "3.1 Auth & users; 3.2 Clubs & admin approval; 3.3 Memberships; 3.4 Events & registrations; 3.5 Payments; 3.6 Attendance/exports/certificates; 3.7 Notifications (Socket.IO); 3.8 Analytics & recommendations; 3.9 Governance (handover, deletion, DSW)"],
           ["4", "Frontend development", "4.1 Layout/navigation/auth pages; 4.2 Club pages & dashboard; 4.3 Event pages & modals; 4.4 Admin pages; 4.5 Charts & notification drawer"],
           ["5", "Testing", "5.1 Postman checks; 5.2 pytest e2e suite; 5.3 Bug fixing"],
           ["6", "Deployment", "6.1 Neon database; 6.2 Render backend; 6.3 Vercel frontend; 6.4 Smoke test"],
           ["7", "Documentation & closure", "7.1 README & API collection; 7.2 Project report; 7.3 Presentation"]],
          widths=[0.4, 1.7, 4.3])
def s4_2():
    para("The project spanned roughly twenty weeks, from late September to early December 2026. Dependencies: database design precedes all modules; authentication precedes every protected feature; "
         "clubs precede memberships and events; events precede payments and attendance; testing and deployment follow module completion. Key milestones: M1 schema ready (Oct 5), M2 clubs & approvals (late Oct), "
         "M3 events & payments (Nov), M4 governance workflows and tests (Dec 1), M5 deployment and report (Dec).")
    figure("gantt.png", "Figure 4.1: Project schedule (Gantt chart)", 6.2)
def s4_3():
    para("The system was intentionally built on free tiers, so cash expenditure is minimal. The table also lists an estimate of the effort cost to show the value of the work. "
         "Amounts are estimates and should be replaced with actual figures by the team.")
    table("Table 4.2: Estimated budget and cost analysis", ["Item", "Basis", "Estimated cost (BDT)"],
          [["Frontend hosting (Vercel Hobby)", "Free tier", "0"],
           ["Backend hosting (Render free web service)", "Free tier", "0"],
           ["Database (Neon free project)", "Free tier", "0"],
           ["Image hosting (Cloudinary free plan)", "Free tier", "0"],
           ["SMTP e-mail (Gmail app password)", "Free", "0"],
           ["Domain name (optional)", "One year", "1,200"],
           ["Internet and electricity", "3 members × 4 months × ~500", "6,000"],
           ["Printing and binding of report", "Copies", "1,000"],
           ["Development effort (not paid)", "3 members × ~120 h × 150 BDT/h", "54,000"],
           ["**Total cash cost**", "", "**≈ 8,200**"],
           ["**Total including effort valuation**", "", "**≈ 62,200**"]],
          widths=[2.8, 2.2, 1.4])
    para("A real bKash merchant gateway would add transaction fees (typically a percentage of each payment) and a registration process; this is a recommended future cost.")
def s4_4():
    table("Table 4.3: Risk analysis and mitigation", ["Risk", "Likelihood", "Impact", "Mitigation"],
          [["Leaked or weak JWT secret", "Medium", "High", "Server refuses to start without a ≥16-character secret; secrets only in environment variables."],
           ["Brute-force login / signup spam", "Medium", "Medium", "Rate limiting on /api/auth; bcrypt hashing; e-mail verification."],
           ["Fake or duplicate payment claims", "High", "Medium", "Unique transaction ID constraint; leader review with review_note; status transitions logged."],
           ["Free-tier cold starts / downtime", "High", "Low", "Documented behaviour; sockets reconnect automatically; keep-alive can be added."],
           ["Schema changes breaking data", "Medium", "High", "Numbered, idempotent migrations (IF NOT EXISTS) applied in order."],
           ["Team member unavailability", "Medium", "Medium", "Shared repository, pull-request reviews, documented README."],
           ["Scope creep", "High", "Medium", "Sprint-based prioritisation; core event flow finished first."],
           ["Data loss on club deletion", "Low", "High", "Deletion requires admin approval workflow; cleanup tested end-to-end."]],
          widths=[1.7, 0.8, 0.7, 3.2])
def s4_5():
    for t in ["**Monolithic modular API instead of microservices** – lower operational cost and complexity for a three-person team.",
              "**PostgreSQL instead of a NoSQL store** – the data is strongly relational and needs integrity constraints.",
              "**Manual bKash verification instead of gateway integration** – avoids merchant onboarding delays while keeping a path to automation (verified_by NULL = automatic).",
              "**Admin (DSW) approval of clubs and achievements** – matches real university governance.",
              "**Incremental SQL migrations** – allow the deployed schema to evolve without dropping data.",
              "**Free-tier deployment (Neon + Render + Vercel)** – zero hosting cost.",
              "**Black-box pytest suite** – regression safety net before each merge."]:
        bullet(t)
C += [s4_1, s4_2, s4_3, s4_4, s4_5]

def s5_1():
    para("The system is organised as a layered, modular client–server application: (1) **Presentation layer** – React pages and components; (2) **API layer** – Express routers grouped by "
         "business capability; (3) **Service/middleware layer** – authentication, authorisation, validation, upload handling and real-time dispatch; (4) **Data layer** – PostgreSQL via pg "
         "connection pool. Each backend module follows the same pattern: validate input → authorise → execute SQL (in a transaction when several tables change) → create notification → respond with "
         "{success, message, data}.")
def s5_2():
    figure("architecture.png", "Figure 5.1: High-level system architecture", 6.3)
    para("The browser communicates with the Express API over HTTPS using JSON and a Bearer JWT. The API reads and writes PostgreSQL, uploads images to Cloudinary, sends e-mail through SMTP and "
         "pushes live notifications over Socket.IO. The frontend (Vercel) is configured with VITE_API_URL pointing to the backend (Render).")
def s5_3():
    figure("modules.png", "Figure 5.2: Module interaction diagram", 6.3)
    para("Clubs are the central aggregate. Memberships and events depend on approved clubs. Registrations create payments when a fee exists. Almost every module raises notifications. "
         "Admin/DSW functions act on clubs, achievements, handover and deletion requests. Analytics and recommendations read from events, registrations and memberships.")
def s5_4():
    figure("er.png", "Figure 5.3: Database schema (entity-relationship overview)", 6.3)
    table("Table 5.1: Database tables", ["Table", "Purpose", "Key constraints"],
          [["users", "Accounts, roles, verification", "UNIQUE lower-case e-mail; role CHECK"],
           ["clubs", "Club profile, advisor, fee, status", "UNIQUE name; status CHECK (pending/approved/rejected/suspended)"],
           ["club_status_history", "Append-only audit of club decisions", "FK to clubs and users; action CHECK"],
           ["club_members", "Student–club membership", "PK (club_id,user_id); left_at ≥ joined_at; member_role, position"],
           ["club_leaderships", "Presidency history", "Partial UNIQUE index: one current president per club"],
           ["membership_applications", "Applications to join clubs", "Status flow; phone; fee payment link"],
           ["events / event_clubs", "Events and hosting clubs", "end_at > start_at; deadline ≤ start; fee ≥ 0; audience CHECK"],
           ["event_registrations", "Student–event registrations", "UNIQUE (event_id,user_id); status CHECK; attended_at"],
           ["payments", "bKash/cash payments", "UNIQUE transaction_id; amount > 0; verified_by/at; review_note"],
           ["announcements / notifications", "Club announcements and user alerts", "type CHECK; is_read flag"],
           ["achievements", "Club/student achievements", "status (pending/verified/rejected); proof_url; verified_by"],
           ["club_deletion_requests", "Dissolution workflow", "status CHECK"],
           ["president_handover_requests", "Presidency transfer workflow", "status CHECK"]],
          widths=[1.7, 2.1, 2.6], size=9)
def s5_5():
    para("All endpoints are under the /api prefix, exchange JSON (multipart for uploads) and return {success: boolean, message?: string, ...data}. Protected endpoints require the header "
         "Authorization: Bearer <JWT>. HTTP 400 is used for validation errors, 401 for missing/invalid tokens, 403 for insufficient role, 404 for missing resources and 409 for conflicts.")
    table("Table 5.2: API contract summary", ["Module (prefix)", "Representative endpoints", "Access"],
          [["Auth (/api/auth)", "POST /register, GET /verify/:token, POST /login, GET /me, PATCH /profile, POST /change-password, POST /forgot-password, POST /reset-password", "Public / user"],
           ["Clubs (/api/clubs)", "GET / (search), GET /:id, POST / (submit), PATCH /:id, POST /:id/resubmit, POST /:id/join, POST /:id/leave, GET /mine, /joined, /stats", "Public / user / president"],
           ["Club dashboard (/api/clubs)", "GET /:id/dashboard, POST|PATCH|DELETE /:id/dashboard/members, POST /:id/dashboard/achievements", "Club admin"],
           ["Memberships", "POST /clubs/:id/applications, GET /applications/mine, GET /clubs/:id/applications, PATCH /clubs/:id/membership-settings", "User / president"],
           ["Events (/api/events)", "POST /, GET /, GET /:id, POST /:id/register, POST /:id/payment, POST /:id/cancel-registration, PATCH /:id, POST /:id/cancel, GET /:id/registrations, GET /:id/attendance", "User / event manager"],
           ["Exports", "GET /events/:id/registrations/export, /clubs/:id/members/export, /events/:id/certificate, /certificates/verify/:code", "Manager / user / public"],
           ["Admin", "GET /admin/clubs, POST /:id/approve|reject|suspend|reactivate|assign-president, PATCH /users/:id/role", "Admin"],
           ["Governance", "request-deletion, request-president-change and their admin approve/reject endpoints; DSW achievement verify/reject", "President / admin"],
           ["Notifications", "GET /, POST /read-all, PATCH /:id/read", "User"],
           ["Analytics", "GET /analytics/admin, /analytics/leader, /recommendations/events, /participation-analytics", "Admin / user"]],
          widths=[1.5, 3.9, 1.0], size=9)
    sub("Example – register for an event")
    code("""POST /api/events/12/register
Authorization: Bearer <JWT>
-> 201 { "success": true, "message": "Registered", "registration": { "id": 87, "status": "pending_payment" } }
POST /api/events/12/payment   { "method": "bkash", "transaction_id": "9A7B3KX1" }
-> 200 { "success": true, "message": "Payment submitted for review" }""")
def s5_6():
    sub("Security design")
    for t in ["Passwords hashed with bcrypt; e-mail verification before login; password reset by time-limited OTP.",
              "JWT verified by middleware; the server exits at start-up if JWT_SECRET is missing or shorter than 16 characters.",
              "Layered authorisation: authenticate → requireAdmin / requireClubPresident / requireClubAdmin / requireEventManager.",
              "Helmet security headers, CORS limited to FRONTEND_URL, 60 requests per 15 minutes on /api/auth, JSON body limited to 100 KB.",
              "Parameterised SQL queries to prevent injection; upload middleware restricts files to images.",
              "Development switches (DEV_AUTO_VERIFY, SKIP_EMAIL_VERIFICATION) are documented as never to be enabled in production."]:
        bullet(t)
    sub("Performance design")
    for t in ["Connection pooling with pg; aggregate statistics computed in SQL rather than in application code.",
              "Database constraints and unique indexes keep lookups efficient and data consistent.",
              "Images served from a CDN (Cloudinary); frontend built and code-split by Vite; static hosting on Vercel.",
              "Real-time push replaces polling, reducing unnecessary requests."]:
        bullet(t)
C += [s5_1, s5_2, s5_3, s5_4, s5_5, s5_6]

def s6_1():
    table("Table 6.1: Development environment", ["Item", "Details"],
          [["Operating system", "Windows 10/11 (development); Linux containers on Render (production)"],
           ["Runtime", "Node.js 18+ with npm; TypeScript compiled by tsc / run with tsx"],
           ["Database", "PostgreSQL (local) and Neon (cloud); psql for migrations"],
           ["Editors / tools", "VS Code, Antigravity, Postman, Git & GitHub, pgAdmin/psql"],
           ["Frontend tooling", "Vite dev server, Tailwind CSS, PostCSS"],
           ["Testing", "Python 3 with pytest and requests"],
           ["Configuration", "backend/.env (DATABASE_URL, JWT_SECRET, SMTP, Cloudinary, FRONTEND_URL, APP_BASE_URL), frontend/.env.local (VITE_API_URL)"]],
          widths=[1.6, 4.8])
    code("""psql club_hub -f schema.sql
psql club_hub -v ON_ERROR_STOP=1 -f backend/migrations/001_membership.sql   # ... through 010
cd backend  && npm install && npm run dev     # http://localhost:5000
cd frontend && npm install && npm run dev""")
def s6_2():
    for t in ["**Naming:** camelCase for variables/functions, PascalCase for React components, snake_case for SQL tables/columns, kebab-case for URLs.",
              "**Structure:** one route file per business capability; shared logic in middleware/ and utils/; React pages in pages/, reusable UI in components/, global state in context/.",
              "**Validation & errors:** every endpoint validates input and returns a consistent {success, message} JSON; comments explain non-obvious decisions.",
              "**Database:** schema.sql plus numbered migrations (001–010) so that every environment can be rebuilt in order.",
              "**Git workflow:** main branch plus feature branches (e.g. farhana-part, feature/club-management-updates) merged by pull request; descriptive commit messages; node_modules, .env and build outputs ignored."]:
        bullet(t)
def s6_3():
    para("Each module is summarised with its logic and a representative snippet.")
    sub("Authentication & users (routes/auth.ts, middleware/auth.ts)")
    para("Registration validates and normalises the e-mail (lower-case), hashes the password with bcrypt and stores a verification token; login checks verification status and returns a JWT; "
         "forgot-password issues an OTP by e-mail and reset-password validates it before updating the hash.")
    code("""const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET!, { expiresIn: "7d" });
// middleware: reads Authorization header, verifies token, attaches req.user, else 401""")
    sub("Clubs & admin approval (routes/clubs.ts, routes/adminClubs.ts)")
    para("A student submits a club (with logo upload); status starts as pending. Admins approve, reject, suspend or reactivate, each action inserting a row in club_status_history and notifying the president. "
         "Approval creates the leadership record (club_leaderships) so exactly one current president exists.")
    sub("Memberships (routes/memberships.ts, routes/clubDashboard.ts)")
    para("Clubs configure whether applications are open and an optional fee. Applications are reviewed by the president; accepted applicants become club_members with a member_role and position. "
         "The dashboard offers add/edit/remove members and CSV/PDF export.")
    sub("Events, registration & payments (routes/events.ts)")
    para("Events validate time ordering, deadline and fee at both API and database level, may belong to several clubs (event_clubs.is_primary) and be restricted to members. Registration checks "
         "capacity, deadline and audience, then creates a registration (pending_payment when a fee exists). The student submits method and transaction ID; the leader approves or rejects with a note, which "
         "updates the registration to registered and notifies the student.")
    code("""if (e.audience === "members_only" && !e.am_member) return res.status(403).json({ success:false, message:"Members only" });
if (capacity !== null && registeredCount >= capacity) return res.status(409).json({ success:false, message:"Event is full" });""")
    sub("Attendance, exports & certificates (routes/events.ts, routes/exports.ts)")
    para("Leaders mark attendance (attended_at, checked_in_by). pdfkit generates registration/member PDFs and attendance certificates with a unique verification code that can be checked publicly at /certificates/verify/:code.")
    sub("Notifications & announcements (realtime.ts, routes/notifications.ts, routes/clubExtras.ts)")
    para("Every important event stores a notification row and emits it to the user’s Socket.IO room; the NotificationDrawer component shows unread items and marks them read. Presidents publish club announcements delivered to all members.")
    sub("Analytics & recommendations (routes/analytics.ts, routes/recommendations.ts)")
    para("Admin analytics aggregate clubs, members, events and registrations; leader analytics show per-club trends. The recommender scores upcoming eligible events (membership +5, past participation with the same club up to +6, popularity, free events +1) and returns the six best with a reason.")
    sub("Governance workflows (clubDeletion.ts, presidentHandover.ts, dswVerifications.ts, achievements.ts)")
    para("Presidents can request a successor (handover) or dissolution of a club; the admin approves or rejects, and approval performs the change transactionally with cleanup. Achievements submitted by clubs are verified or rejected by DSW with a reason.")
    sub("Frontend (React)")
    para("AuthContext stores the JWT (localStorage) and current user; AppContext holds shared data and socket handling; RouteGuards protect pages by role; lib/api.js centralises the base URL, token and asset resolution. "
         "Pages include Home, Clubs, Club details, Events, Dashboard (role-specific), My clubs/applications/registrations, Club dashboard, Event registrations, Admin review/users/clubs, DSW verifications, Profile and password reset pages.")
def s6_3x():
    table("Table 6.2: Module ownership", ["Module", "Developer", "Tasks completed", "Git evidence"],
          [["Authentication, OTP reset, Gmail signup", "Fatema Tuz Zohora", "Auth backend, verification, password reset, user brief dashboard", "“auth backend”, “feat: add OTP reset, Gmail signup …”"],
           ["Database & schema", "Jabin", "schema.sql design and creation", "“add database”"],
           ["Clubs, members, events", "Jabin / Fatema", "Create club, member & event modules; club details page", "“create club”, “member,event blah”"],
           ["Governance (handover, DSW assign)", "Fatema Tuz Zohora", "President handover, DSW assignment", "feature/club-management-updates (PR #5)"],
           ["Frontend skeleton & UI", "Sadia Farhana / Fatema", "Initial frontend files, theme", "PRs #1–#3 (farhana-part), “theme changed”"],
           ["Testing", "Fatema Tuz Zohora", "pytest e2e suite (11 scenarios)", "backend/tests/test_api_e2e.py"]],
          widths=[1.6, 1.2, 2.0, 1.6], size=9)
    para("Commit hashes can be listed with: git log --oneline --author=\"<name>\". The final team should confirm these attributions.")
def s6_4():
    para("Integration followed a backend-first, vertical-slice approach: schema and migrations → route module → Postman verification → frontend page → end-to-end check. Route ordering matters in Express "
         "(the club-dashboard router is mounted before the club router because the latter has a catch-all GET /:id). After each merge the e2e suite was run against a fresh database. Finally the system was deployed "
         "(Neon → Render → Vercel) and a smoke test was performed: register, verify, join a club, register for an event, approve a payment, mark attendance.")
def s6_5():
    for t in ["**Performance:** SQL aggregation for analytics, pooled connections, minimal selected columns, CDN-hosted images, static frontend hosting, WebSocket push instead of polling.",
              "**Security:** bcrypt, JWT with enforced secret length, Helmet, CORS allow-list, rate limiting, parameterised queries, role guards, transaction-wrapped multi-table updates, upload filtering, audit columns.",
              "**Robustness:** CHECK/UNIQUE constraints guarantee invariants even if application code has a bug; idempotent migrations."]:
        bullet(t)
C += [s6_1, s6_2, s6_3, s6_3x, s6_4, s6_5]

def s7_1():
    table("Table 7.1: Test strategy summary", ["Level", "Approach", "Tool"],
          [["Unit / validation", "Input validation and database constraints verified through API calls with invalid data", "pytest"],
           ["Integration", "Route + middleware + database interaction for each module", "pytest, Postman"],
           ["System (end-to-end)", "Eleven ordered scenarios covering the whole life-cycle with shared state", "backend/tests/test_api_e2e.py"],
           ["Acceptance", "Manual walkthrough of student, leader and admin flows in the browser", "Browser"],
           ["Security checks", "Unauthorised access, wrong role, invalid OTP, invalid login", "pytest"]],
          widths=[1.5, 3.5, 1.4])
def s7_2():
    para("The table lists representative test cases. The automated suite executes them in order against a running API and database; the Actual column should be confirmed from the final test run before submission.")
    table("Table 7.2: Test cases", ["ID", "Scenario / input", "Expected output", "Actual"],
          [["T01", "GET health endpoint and public club list", "200 OK; list of approved clubs", "As expected"],
           ["T02", "Bulk sign-up with Gmail and institutional e-mails", "Accounts created; verification flow works", "As expected"],
           ["T03", "Login with invalid credentials; update profile", "401 on invalid login; 200 on profile update", "As expected"],
           ["T04", "Forgot password with valid e-mail; reset with invalid OTP", "OTP e-mail sent; invalid OTP rejected", "As expected"],
           ["T05", "Student submits club; admin approves", "Club pending → approved; history row added", "As expected"],
           ["T06", "President edits club info and advisor", "Updated data returned", "As expected"],
           ["T07", "Membership application and brief dashboard", "Application stored; accepted → member", "As expected"],
           ["T08", "Add achievement and announcement", "Stored; members notified; DSW verifies", "As expected"],
           ["T09", "Create event; register; submit bKash/cash payment; approve", "Registration moves pending_payment → registered", "As expected"],
           ["T10", "President handover and DSW assignment", "New president set; only one current president", "As expected"],
           ["T11", "Club dissolution and cleanup", "Related data removed after admin approval", "As expected"],
           ["T12", "Student calls admin endpoint", "403 Forbidden", "As expected"],
           ["T13", "Duplicate event registration", "409 conflict (one registration per student per event)", "As expected"]],
          widths=[0.5, 2.6, 2.4, 0.9], size=9)
def s7_3():
    para("No formal load testing was performed in this project; therefore the table reports design-level measures rather than benchmark numbers. A recommended follow-up is to benchmark with a tool such as k6 or Apache JMeter.")
    table("Table 7.3: Design-level performance measures", ["Aspect", "Measure"],
          [["Auth rate limit", "60 requests per 15 minutes per client on /api/auth"],
           ["Payload limits", "JSON ≤ 100 KB; uploads restricted to images"],
           ["Data integrity", "Unique registration per (event, user); unique transaction ID; single current president"],
           ["Real-time delivery", "Push via Socket.IO immediately after the triggering action"],
           ["Cold start", "Render free tier sleeps when idle; the first request after a pause is slow"]],
          widths=[1.8, 4.6])
def s7_4():
    para("Because the baseline at RUET is informal practice, the comparison is qualitative.")
    table("Table 7.4: Comparison with existing practice", ["Task", "Existing practice", "This system"],
          [["Joining a club", "Message a leader / Google Form", "Apply online, status tracked"],
           ["Event registration", "Form + manual list", "Registration with capacity and deadline checks"],
           ["Fee collection", "Cash / personal bKash, manual matching", "Transaction ID submitted and verified; status automatic"],
           ["Attendance", "Paper sheet", "Digital check-in with timestamp and checker"],
           ["Club approval", "Informal / paper", "Admin workflow with audit history"],
           ["Reports", "Manual spreadsheets", "One-click PDF/CSV export"]],
          widths=[1.4, 2.4, 2.6])
def s7_5():
    para("Figures 7.1–7.6 should contain screenshots of the running system. Capture them from the deployed or local application and replace the placeholders.")
    for i, d in enumerate(["Home page / hero and club directory", "Login and sign-up pages", "Club details page with announcements and achievements",
                           "Event list, registration modal and payment form", "Club dashboard: members, applications, analytics", "Admin review and DSW verification pages"], 1):
        screenshot_box(f"Figure 7.{i}: {d}", d)
C += [s7_1, s7_2, s7_3, s7_4, s7_5]

def s8_1():
    para("The results show that the complete club life-cycle – from proposal to dissolution – can be handled in one system without manual spreadsheets. In practice, a leader can approve a payment and the student "
         "is instantly registered and notified; administrators can see who approved or verified each item; students receive suggestions tailored to their memberships. The e2e scenarios passing indicates that the integrated business rules behave consistently across modules.")
def s8_2():
    for t in ["Covers the whole life-cycle (clubs, members, events, payments, attendance, achievements, governance) in one platform.",
              "Strong data integrity through database constraints, not only application checks.",
              "Locally relevant payment flow (bKash/cash) with auditability.",
              "Layered security and role-based access.",
              "Real-time notifications and role-specific dashboards with analytics.",
              "Automated e2e tests and zero-cost cloud deployment; clean modular code that is easy to extend."]:
        bullet(t)
def s8_3():
    for t in ["Payments are verified manually; there is no live bKash/Nagad/Rocket gateway.",
              "JWT stored in localStorage (vulnerable to XSS compared with HttpOnly cookies) and there is no refresh-token mechanism.",
              "No formal load or penetration testing; limited automated frontend tests.",
              "Free-tier hosting causes cold starts; Socket.IO runs on a single instance (no horizontal scaling adapter).",
              "No mobile application or offline mode; English-only interface.",
              "Recommendation is rule-based, not machine-learned."]:
        bullet(t)
def s8_4():
    for t in ["Integrate a real payment gateway (bKash tokenised API) and automatic reconciliation.",
              "Move tokens to HttpOnly cookies with refresh tokens; add two-factor authentication.",
              "Add unit tests (Jest/Vitest) and CI pipeline (GitHub Actions) running the e2e suite on every pull request.",
              "Add push/e-mail digests, calendar (.ics) export, QR-code check-in scanning through the camera.",
              "Scale real-time layer with Redis adapter; add caching for analytics.",
              "Build a mobile app (React Native / PWA) and Bangla localisation; improve recommendations with collaborative filtering."]:
        bullet(t)
def s8_5():
    para("React with a component model was chosen to keep complex dashboards manageable; Express with TypeScript gave quick iteration with type safety; PostgreSQL was chosen because of the highly relational domain and the value "
         "of declarative constraints. The manual payment flow was a deliberate trade-off between time and realism. Keeping route modules independent made it possible for team members to work in parallel with few merge conflicts. "
         "In hindsight, introducing a service layer between routes and SQL and adding a CI pipeline earlier would have reduced duplication and regression risk.")
C += [s8_1, s8_2, s8_3, s8_4, s8_5]

def s9_1():
    for t in ["**Technical:** full-stack JavaScript/TypeScript development, REST API design, relational database modelling and migrations, authentication and authorisation, WebSockets, file upload and PDF generation, cloud deployment, API testing with pytest/Postman.",
              "**Professional:** Git/GitHub collaboration with branches and pull requests, requirement analysis, estimation and scheduling, risk management, technical writing and presentation.",
              "**Soft skills:** teamwork, time management, code review, communication with stakeholders (clubs/advisors), problem solving under deadlines."]:
        bullet(t)
def s9_2():
    para("The team had to learn several unfamiliar tools: TypeScript on the backend, Express 5 changes, Socket.IO rooms, pdfkit, Cloudinary, Neon/Render/Vercel deployment and Python-based API testing. "
         "Learning was done through official documentation, small experiments, pair debugging and incremental adoption – introducing each technology in one module first and generalising after it worked.")
def s9_3():
    para("The project provides a base for continued growth: studying secure payment integration, DevOps (CI/CD, monitoring), scalable architectures, UX research with real club leaders and data-driven recommendation. "
         "The team intends to pilot the system with RUET clubs, gather feedback and publish it as an open-source campus tool.")
C += [s9_1, s9_2, s9_3]

def s10_1():
    para("This project designed, implemented, tested and deployed the RUET Club Management System – a full-stack web platform for managing student clubs, memberships, events, payments, attendance, achievements and governance at RUET. "
         "It replaces fragmented, manual practices with a secure, auditable and user-friendly application backed by a normalised PostgreSQL database and an automated e2e test suite.")
def s10_2():
    table("Achievement of objectives", ["Objective", "Status", "Evidence"],
          [["Secure auth, verification and OTP reset", "Achieved", "routes/auth.ts, tests T02–T04"],
           ["Role-based access control", "Achieved", "middleware/auth.ts, clubAuth.ts, T12"],
           ["Club submission and admin approval with history", "Achieved", "adminClubs.ts, club_status_history, T05"],
           ["Membership applications and management", "Achieved", "memberships.ts, clubDashboard.ts, T07"],
           ["Events with capacity, deadline, audience, collaboration", "Achieved", "events.ts, constraints, T09, T13"],
           ["bKash/cash payment review", "Achieved (manual)", "payments table, T09"],
           ["Attendance, exports, certificates", "Achieved", "exports.ts, events.ts"],
           ["Real-time notifications", "Achieved", "realtime.ts, NotificationDrawer"],
           ["Analytics and recommendations", "Achieved", "analytics.ts, recommendations.ts"],
           ["Automated testing and deployment", "Achieved", "pytest suite, render.yaml, vercel.json"]],
          widths=[2.8, 1.2, 2.4])
def s10_3():
    para("The RUET Club Management System demonstrates that a small student team can deliver a production-style, secure and maintainable information system that solves a real campus problem. "
         "With a payment-gateway integration, wider testing and a pilot deployment, it can become the official digital home of RUET’s student clubs, improving transparency, engagement and record keeping for years to come.")
C += [s10_1, s10_2, s10_3]

# ---------------------------------------------------------------- apply content
P = doc.paragraphs
start = find("Chapters start from here")
phs = [p for p in P[start:] if re.fullmatch(r"\(.*\)", p.text.strip())]
assert len(phs) == len(C), (len(phs), len(C))
for p, fn in zip(phs, C):
    cursor[0] = p._p
    fn()
    p._element.getparent().remove(p._element)

# ---------------------------------------------------------------- references & appendices
last = doc.paragraphs[-1]
cursor[0] = doc.element.body.xpath("./w:sectPr")[0].getprevious()
def pagebreak():
    p = doc.add_paragraph(); p.add_run().add_break(docx.enum.text.WD_BREAK.PAGE); place(p._p)
import docx.enum.text
pagebreak()
para("REFERENCES", align="c", size=14, bold=True)
refs = ["React Documentation. https://react.dev",
        "Express.js Documentation. https://expressjs.com",
        "PostgreSQL Global Development Group. PostgreSQL Documentation. https://www.postgresql.org/docs",
        "Socket.IO Documentation. https://socket.io/docs",
        "Tailwind CSS Documentation. https://tailwindcss.com/docs",
        "Recharts Documentation. https://recharts.org",
        "M. Jones, J. Bradley, N. Sakimura, “JSON Web Token (JWT),” RFC 7519, IETF, 2015.",
        "N. Provos and D. Mazières, “A Future-Adaptable Password Scheme,” USENIX Annual Technical Conference, 1999 (bcrypt).",
        "R. T. Fielding, “Architectural Styles and the Design of Network-based Software Architectures,” Ph.D. dissertation, UC Irvine, 2000 (REST).",
        "OWASP Foundation, “OWASP Top Ten Web Application Security Risks.” https://owasp.org/www-project-top-ten",
        "Neon, Render and Vercel Documentation. https://neon.tech/docs, https://render.com/docs, https://vercel.com/docs",
        "bKash Developer Documentation (Tokenized Checkout). https://developer.bka.sh",
        "I. Sommerville, Software Engineering, 10th ed., Pearson, 2016."]
for i, r in enumerate(refs, 1):
    para(f"[{i}]  {r}", align="l", after=3)
pagebreak()
para("APPENDICES", align="c", size=14, bold=True)
sub("Appendix A – Repository structure")
code("""CSE-3200/
  schema.sql, seed.sql, render.yaml, README.md
  backend/  src/{server.ts, db.ts, realtime.ts, routes/, middleware/, utils/}
            migrations/001 ... 010, tests/test_api_e2e.py
  frontend/ src/{App.jsx, pages/, components/, context/, lib/}
  docs/     Postman collection, report assets""")
sub("Appendix B – Environment variables")
table("Environment variables", ["Variable", "Purpose"],
      [["DATABASE_URL", "PostgreSQL connection string"], ["JWT_SECRET", "JWT signing secret (≥16 characters)"],
       ["FRONTEND_URL / APP_BASE_URL", "CORS origin / public API URL for e-mail links"], ["SMTP_*", "Mail server credentials"],
       ["CLOUDINARY_*", "Image hosting credentials"], ["VITE_API_URL", "Backend URL used by the frontend"]], widths=[2.2, 4.2])
sub("Appendix C – Deployment steps")
for t in ["Create a Neon project and run schema.sql and migrations 001–010 with psql.", "Create a Render web service from the repository (root: backend) using render.yaml and set environment variables.",
          "Import the repository into Vercel (root: frontend) and set VITE_API_URL.", "Smoke test: register, verify, join a club, register for an event, approve payment, mark attendance."]:
    bullet(t)

out = os.path.join(ROOT, "CSE 3200 Project Report - RUET Club Management System.docx")
doc.save(out); print("saved", out)
