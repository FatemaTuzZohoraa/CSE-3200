import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Rectangle
import os
out = os.path.dirname(os.path.abspath(__file__))

def box(ax, x, y, w, h, text, fc="#dbeafe", fs=9):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02", fc=fc, ec="#1e3a8a", lw=1.2))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=fs)

def arrow(ax, p, q, text=None):
    ax.annotate("", xy=q, xytext=p, arrowprops=dict(arrowstyle="<->", color="#374151", lw=1.3))
    if text:
        ax.text((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.12, text, ha="center", fontsize=8, color="#374151")

# ---- Fig: architecture
fig, ax = plt.subplots(figsize=(10, 5.2)); ax.axis("off"); ax.set_xlim(0, 10); ax.set_ylim(0, 5.2)
box(ax, 0.2, 2.0, 2.2, 1.4, "Browser\nReact 18 + Vite SPA\nTailwind CSS, Recharts\nReact Router, Context", "#fef3c7")
box(ax, 3.7, 1.4, 2.6, 2.6, "Express 5 REST API (Node, TypeScript)\n\nhelmet | cors | rate-limit\nJWT auth middleware\nRole guards (admin /\nclub president / manager)\nRoute modules", "#dbeafe")
box(ax, 7.6, 3.3, 2.2, 1.2, "PostgreSQL (Neon)\nusers, clubs, events,\npayments ...", "#dcfce7")
box(ax, 7.6, 1.8, 2.2, 1.0, "Cloudinary\nlogos and posters", "#fce7f3")
box(ax, 7.6, 0.4, 2.2, 1.0, "SMTP (Nodemailer)\nverification and OTP mail", "#ede9fe")
box(ax, 3.7, 0.2, 2.6, 0.8, "Socket.IO server\nreal-time notifications", "#ffedd5")
arrow(ax, (2.4, 2.7), (3.7, 2.7), "HTTPS / JSON + JWT")
arrow(ax, (6.3, 3.6), (7.6, 3.9), "SQL (pg)")
arrow(ax, (6.3, 2.8), (7.6, 2.3), "upload")
arrow(ax, (6.3, 2.0), (7.6, 1.0), "mail")
arrow(ax, (5.0, 1.4), (5.0, 1.0))
ax.annotate("", xy=(1.3, 2.0), xytext=(3.7, 0.6), arrowprops=dict(arrowstyle="<->", color="#c2410c", lw=1.3, ls="--"))
ax.text(2.0, 1.0, "WebSocket", fontsize=8, color="#c2410c")
ax.text(5, 4.95, "Hosting: Vercel (frontend)  |  Render (backend)  |  Neon (database)", ha="center", fontsize=9, style="italic")
fig.savefig(os.path.join(out, "architecture.png"), dpi=170, bbox_inches="tight"); plt.close(fig)

# ---- Fig: module interaction
fig, ax = plt.subplots(figsize=(10, 5)); ax.axis("off"); ax.set_xlim(0, 10); ax.set_ylim(0, 5)
mods = {
 "Auth":(0.3,3.6),"Clubs":(2.9,3.6),"Memberships":(5.5,3.6),"Events":(2.9,1.9),
 "Payments":(5.5,1.9),"Attendance &\nCertificates":(8.0,1.9),"Notifications":(5.5,0.3),
 "Analytics &\nRecommendations":(8.0,3.6),"Admin / DSW":(0.3,1.9),"Achievements":(0.3,0.3)}
for k,(x,y) in mods.items(): box(ax,x,y,1.8,0.9,k,"#e0f2fe")
for a,b in [("Auth","Clubs"),("Clubs","Memberships"),("Clubs","Events"),("Events","Payments"),("Memberships","Payments"),
            ("Events","Attendance &\nCertificates"),("Admin / DSW","Clubs"),("Admin / DSW","Achievements"),
            ("Events","Notifications"),("Memberships","Notifications"),("Payments","Notifications"),
            ("Events","Analytics &\nRecommendations"),("Clubs","Achievements")]:
    (x1,y1),(x2,y2)=mods[a],mods[b]
    ax.annotate("",xy=(x2+0.9,y2+0.45),xytext=(x1+0.9,y1+0.45),arrowprops=dict(arrowstyle="->",color="#6b7280",lw=1.1,shrinkA=22,shrinkB=22))
fig.savefig(os.path.join(out, "modules.png"), dpi=170, bbox_inches="tight"); plt.close(fig)

# ---- Fig: ER
fig, ax = plt.subplots(figsize=(11, 7)); ax.axis("off"); ax.set_xlim(0, 11); ax.set_ylim(0, 7)
ents = {
 "users":(0.2,4.6,"users\nid PK, name, email, password_hash,\nrole, is_verified"),
 "clubs":(4.2,4.9,"clubs\nid PK, name, category, advisor_*,\nstatus, membership_fee"),
 "club_members":(4.2,3.1,"club_members\n(club_id, user_id) PK,\nmember_role, position, left_at"),
 "club_leaderships":(8.2,3.1,"club_leaderships\nclub_id, user_id, started_at,\nended_at (one current president)"),
 "membership_applications":(8.2,5.0,"membership_applications\nclub_id, user_id, status, phone"),
 "events":(4.2,1.2,"events\nid PK, title, venue, start_at,\ncapacity, fee, status, audience"),
 "event_clubs":(8.2,1.2,"event_clubs\n(event_id, club_id) PK, is_primary"),
 "event_registrations":(0.2,2.4,"event_registrations\nevent_id, user_id (unique),\nstatus, attended_at"),
 "payments":(0.2,0.3,"payments\nregistration_id, amount, method,\ntransaction_id, status"),
 "notifications":(0.2,6.0,"notifications  user_id FK"),
 "achievements":(8.2,6.2,"achievements  club_id, user_id,\nstatus, verified_by"),
 "history":(8.2,0.1,"club_status_history\nclub_id, acted_by, action"),
}
pos={}
for k,(x,y,t) in ents.items():
    w=3.0 if k not in("notifications",) else 2.4
    h=1.0 if k!="notifications" else 0.5
    box(ax,x,y,w,h,t,"#fef9c3" if k in("users","clubs","events") else "#e0f2fe",fs=7.5); pos[k]=(x+w/2,y+h/2)
for a,b in [("users","club_members"),("clubs","club_members"),("club_members","club_leaderships"),("clubs","membership_applications"),
            ("users","membership_applications"),("clubs","event_clubs"),("events","event_clubs"),("events","event_registrations"),
            ("users","event_registrations"),("event_registrations","payments"),("users","notifications"),("clubs","achievements"),
            ("clubs","history"),("clubs","events")]:
    ax.annotate("",xy=pos[b],xytext=pos[a],arrowprops=dict(arrowstyle="-",color="#6b7280",lw=1,shrinkA=0,shrinkB=0),zorder=0)
fig.savefig(os.path.join(out, "er.png"), dpi=170, bbox_inches="tight"); plt.close(fig)

# ---- Fig: Gantt
tasks=[("Requirement analysis & planning",0,2),("Database design (schema)",1,3),("Auth & user management",2,5),
 ("Club module & admin approval",4,7),("Membership & applications",6,9),("Events, registration, bKash payments",8,12),
 ("Attendance, PDF/CSV export, certificates",11,14),("Notifications (Socket.IO) & announcements",12,15),
 ("Analytics & recommendations",14,17),("DSW verification, handover, deletion",15,18),("Testing (pytest e2e) & fixes",16,19),
 ("Deployment (Neon/Render/Vercel)",18,20),("Report & documentation",18,21)]
fig,ax=plt.subplots(figsize=(10,5))
for i,(n,s,e) in enumerate(tasks):
    ax.barh(len(tasks)-i,e-s,left=s,color="#2563eb" if i%2==0 else "#0ea5e9",edgecolor="white")
ax.set_yticks(range(len(tasks),0,-1)); ax.set_yticklabels([t[0] for t in tasks],fontsize=8)
ax.set_xticks(range(0,22,2)); ax.set_xticklabels([f"W{w+1}" for w in range(0,22,2)],fontsize=8)
ax.set_xlabel("Project week (late Sep 2026 to early Dec 2026)"); ax.grid(axis="x",alpha=.3)
fig.savefig(os.path.join(out, "gantt.png"), dpi=170, bbox_inches="tight"); plt.close(fig)

# ---- Fig: use-case roles
fig, ax = plt.subplots(figsize=(10, 4.4)); ax.axis("off"); ax.set_xlim(0,10); ax.set_ylim(0,4.4)
box(ax,0.2,1.6,1.8,1.0,"Student","#fef3c7"); box(ax,0.2,0.1,1.8,1.0,"Club Leader\n(President/Manager)","#fef3c7"); box(ax,0.2,3.1,1.8,1.0,"Admin / DSW","#fef3c7")
uc=["Register, verify, login, reset password","Browse clubs, apply, join, leave","Register for events, pay, get ticket/certificate",
    "Create club, edit profile, manage members","Create events, review payments, mark attendance","Approve/suspend clubs, verify achievements, analytics"]
for i,t in enumerate(uc):
    box(ax,3.4,3.7-i*0.68,6.2,0.55,t,"#dbeafe",fs=8)
for y,tg in [(2.1,[0,1,2]),(0.6,[0,1,2,3,4]),(3.6,[0,5,3])]:
    for j in tg: ax.annotate("",xy=(3.4,3.97-j*0.68),xytext=(2.0,y),arrowprops=dict(arrowstyle="->",color="#9ca3af",lw=0.9))
fig.savefig(os.path.join(out, "usecase.png"), dpi=170, bbox_inches="tight"); plt.close(fig)
print("done")
