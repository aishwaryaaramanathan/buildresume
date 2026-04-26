"""
routes/api.py — JSON REST API for Resume Builder
Updated: split technical/soft skills + Projects support
"""
import os
from flask import (Blueprint, request, jsonify, current_app,
                   send_from_directory, abort)
from flask_login import login_required, current_user
from models import (db, Resume, Experience, Education,
                    Skill, Certification, Project)

api_bp = Blueprint("api", __name__)


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _ok(data=None, status=200):
    return jsonify({"ok": True, "data": data}), status

def _err(msg, status=400):
    return jsonify({"ok": False, "error": msg}), status

def _owned_resume(resume_id):
    res = Resume.query.filter_by(id=resume_id, user_id=current_user.id).first()
    if not res:
        abort(404)
    return res

def _replace_children(resume, data):
    """
    Sync all child rows from incoming JSON payload.
    Handles: experience, education, skills (tech+soft), certifications, projects.
    """
    # ── Experience ────────────────────────────────────────────────────────────
    Experience.query.filter_by(resume_id=resume.id).delete()
    for i, e in enumerate(data.get("experience", [])):
        resume.experience.append(Experience(
            job_title   = e.get("job_title",   ""),
            company     = e.get("company",     ""),
            date_range  = e.get("date_range",  ""),
            description = e.get("description", ""),
            sort_order  = i,
        ))

    # ── Education ─────────────────────────────────────────────────────────────
    Education.query.filter_by(resume_id=resume.id).delete()
    for i, e in enumerate(data.get("education", [])):
        resume.education.append(Education(
            degree      = e.get("degree",      ""),
            institution = e.get("institution", ""),
            date_range  = e.get("date_range",  ""),
            grade       = e.get("grade",       ""),
            sort_order  = i,
        ))

    # ── Skills (split into tech + soft) ───────────────────────────────────────
    Skill.query.filter_by(resume_id=resume.id).delete()

    # New format: separate tech_skills / soft_skills arrays of plain strings
    for i, s in enumerate(data.get("tech_skills", [])):
        name = s.get("skill_name", s) if isinstance(s, dict) else s
        resume.skills.append(Skill(skill_name=name, category="tech", sort_order=i))

    for i, s in enumerate(data.get("soft_skills", [])):
        name = s.get("skill_name", s) if isinstance(s, dict) else s
        resume.skills.append(Skill(skill_name=name, category="soft", sort_order=i))

    # Legacy fallback: flat "skills" list with no category → treat as tech
    if not data.get("tech_skills") and not data.get("soft_skills"):
        for i, s in enumerate(data.get("skills", [])):
            name = s.get("skill_name", s) if isinstance(s, dict) else s
            resume.skills.append(Skill(skill_name=name, category="tech", sort_order=i))

    # ── Certifications ────────────────────────────────────────────────────────
    Certification.query.filter_by(resume_id=resume.id).delete()
    for i, c in enumerate(data.get("certifications", [])):
        resume.certifications.append(Certification(
            cert_name  = c.get("cert_name", ""),
            issuer     = c.get("issuer",    ""),
            year       = c.get("year",      ""),
            sort_order = i,
        ))

    # ── Projects ──────────────────────────────────────────────────────────────
    Project.query.filter_by(resume_id=resume.id).delete()
    for i, p in enumerate(data.get("projects", [])):
        resume.projects.append(Project(
            proj_name   = p.get("proj_name",   ""),
            tech_stack  = p.get("tech_stack",  ""),
            date_range  = p.get("date_range",  ""),
            link        = p.get("link",        ""),
            description = p.get("description", ""),
            sort_order  = i,
        ))


# ─── List resumes ─────────────────────────────────────────────────────────────

@api_bp.route("/resumes", methods=["GET"])
@login_required
def list_resumes():
    resumes = (Resume.query
               .filter_by(user_id=current_user.id)
               .order_by(Resume.updated_at.desc())
               .all())
    return _ok([r.to_dict() for r in resumes])


# ─── Get single resume ────────────────────────────────────────────────────────

@api_bp.route("/resumes/<int:resume_id>", methods=["GET"])
@login_required
def get_resume(resume_id):
    return _ok(_owned_resume(resume_id).to_dict())


# ─── Create resume ────────────────────────────────────────────────────────────

@api_bp.route("/resumes", methods=["POST"])
@login_required
def create_resume():
    data = request.get_json(silent=True) or {}
    resume = Resume(
        user_id      = current_user.id,
        title        = data.get("title",        "My Resume"),
        template     = data.get("template",     "classic"),
        accent_color = data.get("accent_color", "#c84b31"),
        full_name    = data.get("full_name",    ""),
        job_title    = data.get("job_title",    ""),
        email        = data.get("email",        ""),
        phone        = data.get("phone",        ""),
        location     = data.get("location",     ""),
        website      = data.get("website",      ""),
        summary      = data.get("summary",      ""),
    )
    db.session.add(resume)
    db.session.flush()
    _replace_children(resume, data)
    db.session.commit()
    return _ok(resume.to_dict(), status=201)


# ─── Update resume ────────────────────────────────────────────────────────────

@api_bp.route("/resumes/<int:resume_id>", methods=["PUT"])
@login_required
def update_resume(resume_id):
    resume = _owned_resume(resume_id)
    data   = request.get_json(silent=True) or {}

    resume.title        = data.get("title",        resume.title)
    resume.template     = data.get("template",     resume.template)
    resume.accent_color = data.get("accent_color", resume.accent_color)
    resume.full_name    = data.get("full_name",    resume.full_name)
    resume.job_title    = data.get("job_title",    resume.job_title)
    resume.email        = data.get("email",        resume.email)
    resume.phone        = data.get("phone",        resume.phone)
    resume.location     = data.get("location",     resume.location)
    resume.website      = data.get("website",      resume.website)
    resume.summary      = data.get("summary",      resume.summary)

    _replace_children(resume, data)
    db.session.commit()
    return _ok(resume.to_dict())


# ─── Delete resume ────────────────────────────────────────────────────────────

@api_bp.route("/resumes/<int:resume_id>", methods=["DELETE"])
@login_required
def delete_resume_api(resume_id):
    resume = _owned_resume(resume_id)
    if resume.pdf_path and os.path.exists(resume.pdf_path):
        os.remove(resume.pdf_path)
    db.session.delete(resume)
    db.session.commit()
    return _ok({"deleted": resume_id})


# ─── Auto-save ────────────────────────────────────────────────────────────────

@api_bp.route("/resumes/autosave", methods=["POST"])
@login_required
def autosave():
    data      = request.get_json(silent=True) or {}
    resume_id = data.get("id")
    resume    = None

    if resume_id:
        try:
            resume = _owned_resume(int(resume_id))
        except Exception:
            resume = None

    if resume:
        resume.title        = data.get("title",        resume.title)
        resume.template     = data.get("template",     resume.template)
        resume.accent_color = data.get("accent_color", resume.accent_color)
        resume.full_name    = data.get("full_name",    resume.full_name)
        resume.job_title    = data.get("job_title",    resume.job_title)
        resume.email        = data.get("email",        resume.email)
        resume.phone        = data.get("phone",        resume.phone)
        resume.location     = data.get("location",     resume.location)
        resume.website      = data.get("website",      resume.website)
        resume.summary      = data.get("summary",      resume.summary)
        _replace_children(resume, data)
    else:
        resume = Resume(
            user_id      = current_user.id,
            title        = data.get("title",        "My Resume"),
            template     = data.get("template",     "classic"),
            accent_color = data.get("accent_color", "#c84b31"),
            full_name    = data.get("full_name",    ""),
            job_title    = data.get("job_title",    ""),
            email        = data.get("email",        ""),
            phone        = data.get("phone",        ""),
            location     = data.get("location",     ""),
            website      = data.get("website",      ""),
            summary      = data.get("summary",      ""),
        )
        db.session.add(resume)
        db.session.flush()
        _replace_children(resume, data)

    db.session.commit()
    return _ok({"id": resume.id, "updated_at": resume.updated_at.isoformat()})


# ─── Generate server-side PDF ─────────────────────────────────────────────────

@api_bp.route("/resumes/<int:resume_id>/pdf", methods=["POST"])
@login_required
def generate_pdf(resume_id):
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.lib import colors
        from reportlab.lib.units import mm
        from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer,
                                        HRFlowable, Table, TableStyle)
        from reportlab.lib.styles import ParagraphStyle
        from reportlab.lib.enums import TA_LEFT, TA_RIGHT
    except ImportError:
        return _err("ReportLab not installed. Run: pip install reportlab", 500)

    resume        = _owned_resume(resume_id)
    upload_folder = current_app.config["UPLOAD_FOLDER"]
    filename      = f"resume_{current_user.id}_{resume_id}.pdf"
    filepath      = os.path.join(upload_folder, filename)

    def hex_rgb(h):
        h = h.lstrip("#")
        return colors.Color(int(h[0:2],16)/255, int(h[2:4],16)/255, int(h[4:6],16)/255)

    accent = hex_rgb(resume.accent_color or "#c84b31")
    dark   = colors.Color(0.1,  0.1,  0.17)
    mid    = colors.Color(0.4,  0.4,  0.4)
    light  = colors.Color(0.6,  0.6,  0.65)
    gray   = colors.Color(0.85, 0.85, 0.85)

    W, H = A4
    doc  = SimpleDocTemplate(filepath, pagesize=A4,
                              leftMargin=15*mm, rightMargin=15*mm,
                              topMargin=10*mm, bottomMargin=12*mm)

    def sty(size=10, color=None, bold=False, italic=False,
            leading=None, space_before=0, space_after=0, alignment=TA_LEFT):
        fn = "Helvetica-BoldOblique" if (bold and italic) else \
             "Helvetica-Bold"        if bold else \
             "Helvetica-Oblique"     if italic else "Helvetica"
        return ParagraphStyle("_", fontName=fn, fontSize=size,
                               textColor=color or dark,
                               leading=leading or size*1.35,
                               alignment=alignment,
                               spaceBefore=space_before,
                               spaceAfter=space_after)

    story = []

    # ── Header ────────────────────────────────────────────────────────────────
    story.append(Paragraph(resume.full_name or "Your Name",
                            sty(size=22, bold=True, leading=26)))
    story.append(Paragraph(resume.job_title or "",
                            sty(size=11, color=mid)))
    contacts = " · ".join(filter(None, [
        resume.email, resume.phone, resume.location, resume.website]))
    if contacts:
        story.append(Paragraph(contacts, sty(size=9, color=light)))
    story.append(Spacer(1, 3*mm))
    story.append(HRFlowable(width="100%", thickness=1.5,
                             color=accent, spaceAfter=4*mm))

    def add_section(title, fn):
        story.append(Paragraph(title.upper(),
                                sty(size=8, bold=True, color=accent,
                                    space_before=4, space_after=2)))
        story.append(HRFlowable(width="100%", thickness=0.4,
                                 color=gray, spaceAfter=3))
        fn()
        story.append(Spacer(1, 3*mm))

    def entry_row(left_text, right_text):
        """Two-column row: title left, date right."""
        row = [[Paragraph(left_text,  sty(size=10, bold=True)),
                Paragraph(right_text, sty(size=9,  color=light, alignment=TA_RIGHT))]]
        t = Table(row, colWidths=[120*mm, 55*mm])
        t.setStyle(TableStyle([
            ("VALIGN",       (0,0), (-1,-1), "TOP"),
            ("LEFTPADDING",  (0,0), (-1,-1), 0),
            ("RIGHTPADDING", (0,0), (-1,-1), 0),
            ("BOTTOMPADDING",(0,0), (-1,-1), 1),
        ]))
        story.append(t)

    # ── Summary ───────────────────────────────────────────────────────────────
    if resume.summary:
        add_section("Profile", lambda: story.append(
            Paragraph(resume.summary, sty(size=9, color=mid, leading=14))))

    # ── Experience ────────────────────────────────────────────────────────────
    if resume.experience:
        def exp_fn():
            for e in resume.experience:
                entry_row(e.job_title or "", e.date_range or "")
                story.append(Paragraph(e.company or "", sty(size=9, color=mid)))
                if e.description:
                    story.append(Paragraph(
                        e.description.replace("\n","<br/>"),
                        sty(size=8.5, color=mid, leading=13)))
                story.append(Spacer(1, 2*mm))
        add_section("Experience", exp_fn)

    # ── Projects ──────────────────────────────────────────────────────────────
    if resume.projects:
        def proj_fn():
            for p in resume.projects:
                entry_row(p.proj_name or "", p.date_range or "")
                if p.tech_stack:
                    story.append(Paragraph(p.tech_stack,
                                            sty(size=9, italic=True, color=accent)))
                if p.link:
                    story.append(Paragraph(p.link,
                                            sty(size=8.5, color=colors.Color(0.3,0.4,0.7))))
                if p.description:
                    story.append(Paragraph(
                        p.description.replace("\n","<br/>"),
                        sty(size=8.5, color=mid, leading=13)))
                story.append(Spacer(1, 2*mm))
        add_section("Projects", proj_fn)

    # ── Education ─────────────────────────────────────────────────────────────
    if resume.education:
        def edu_fn():
            for e in resume.education:
                entry_row(e.degree or "", e.date_range or "")
                sub = e.institution or ""
                if e.grade: sub += f"  ·  {e.grade}"
                story.append(Paragraph(sub, sty(size=9, color=mid)))
                story.append(Spacer(1, 2*mm))
        add_section("Education", edu_fn)

    # ── Technical Skills ──────────────────────────────────────────────────────
    if resume.tech_skills:
        skill_text = "  ·  ".join(s.skill_name for s in resume.tech_skills)
        add_section("Technical Skills", lambda: story.append(
            Paragraph(skill_text, sty(size=9, color=mid))))

    # ── Soft Skills ───────────────────────────────────────────────────────────
    if resume.soft_skills:
        skill_text = "  ·  ".join(s.skill_name for s in resume.soft_skills)
        add_section("Soft Skills", lambda: story.append(
            Paragraph(skill_text, sty(size=9, color=mid))))

    # ── Certifications ────────────────────────────────────────────────────────
    if resume.certifications:
        def cert_fn():
            for c in resume.certifications:
                story.append(Paragraph(c.cert_name or "", sty(size=10, bold=True)))
                sub = c.issuer or ""
                if c.year: sub += f"  ·  {c.year}"
                story.append(Paragraph(sub, sty(size=9, color=mid)))
                story.append(Spacer(1, 2*mm))
        add_section("Certifications", cert_fn)

    doc.build(story)
    resume.pdf_path = filepath
    db.session.commit()

    return _ok({"filename": filename, "resume_id": resume_id})


# ─── Download stored PDF ──────────────────────────────────────────────────────

@api_bp.route("/resumes/<int:resume_id>/download", methods=["GET"])
@login_required
def download_pdf(resume_id):
    resume = _owned_resume(resume_id)
    if not resume.pdf_path or not os.path.exists(resume.pdf_path):
        return _err("PDF not generated yet. Call /pdf first.", 404)
    folder    = os.path.dirname(resume.pdf_path)
    filename  = os.path.basename(resume.pdf_path)
    safe_name = f"{(resume.full_name or 'resume').replace(' ','_')}_resume.pdf"
    return send_from_directory(folder, filename,
                               as_attachment=True,
                               download_name=safe_name)


# ─── Account info ─────────────────────────────────────────────────────────────

@api_bp.route("/me", methods=["GET"])
@login_required
def me():
    return _ok(current_user.to_dict())
