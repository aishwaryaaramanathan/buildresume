"""
routes/resume.py — Resume CRUD pages (dashboard, builder, delete)
"""
from flask import (Blueprint, render_template, redirect, url_for,
                   request, flash, abort)
from flask_login import login_required, current_user
from models import db, Resume

resume_bp = Blueprint("resume", __name__)


# ── Home / Landing ────────────────────────────────────────────────────────────
@resume_bp.route("/")
def index():
    if current_user.is_authenticated:
        return redirect(url_for("resume.dashboard"))
    return render_template("index.html")


# ── Dashboard ─────────────────────────────────────────────────────────────────
@resume_bp.route("/dashboard")
@login_required
def dashboard():
    resumes = (Resume.query
               .filter_by(user_id=current_user.id)
               .order_by(Resume.updated_at.desc())
               .all())
    return render_template("dashboard.html", resumes=resumes)


# ── Builder — new resume ───────────────────────────────────────────────────────
@resume_bp.route("/builder/new")
@login_required
def builder_new():
    return render_template("builder.html", resume=None, resume_id=None, hide_nav=True)


# ── Builder — edit existing ────────────────────────────────────────────────────
@resume_bp.route("/builder/<int:resume_id>")
@login_required
def builder_edit(resume_id):
    res = Resume.query.filter_by(id=resume_id,
                                  user_id=current_user.id).first_or_404()
    return render_template("builder.html", resume=res, resume_id=resume_id, hide_nav=True)


# ── Delete resume ─────────────────────────────────────────────────────────────
@resume_bp.route("/resume/<int:resume_id>/delete", methods=["POST"])
@login_required
def delete_resume(resume_id):
    res = Resume.query.filter_by(id=resume_id,
                                  user_id=current_user.id).first_or_404()
    import os, flask
    if res.pdf_path and os.path.exists(res.pdf_path):
        os.remove(res.pdf_path)
    db.session.delete(res)
    db.session.commit()
    flash("Resume deleted.", "info")
    return redirect(url_for("resume.dashboard"))