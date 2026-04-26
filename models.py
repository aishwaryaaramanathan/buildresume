"""
models.py — SQLAlchemy ORM models for Resume Builder
Updated: split technical/soft skills + Projects model
"""
from datetime import datetime
from flask_sqlalchemy import SQLAlchemy
from flask_login import UserMixin
from werkzeug.security import generate_password_hash, check_password_hash

db = SQLAlchemy()


# ──────────────────────────────────────────────────────────────────────────────
# User
# ──────────────────────────────────────────────────────────────────────────────
class User(UserMixin, db.Model):
    __tablename__ = "users"

    id         = db.Column(db.Integer, primary_key=True)
    full_name  = db.Column(db.String(120), nullable=False)
    email      = db.Column(db.String(180), nullable=False, unique=True)
    password   = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow,
                           onupdate=datetime.utcnow)
    is_active  = db.Column(db.Boolean, default=True)

    resumes = db.relationship("Resume", back_populates="user",
                              cascade="all, delete-orphan", lazy="select")

    def set_password(self, raw: str):
        self.password = generate_password_hash(raw)

    def check_password(self, raw: str) -> bool:
        return check_password_hash(self.password, raw)

    def to_dict(self):
        return {"id": self.id, "full_name": self.full_name, "email": self.email}


# ──────────────────────────────────────────────────────────────────────────────
# Resume
# ──────────────────────────────────────────────────────────────────────────────
class Resume(db.Model):
    __tablename__ = "resumes"

    id           = db.Column(db.Integer, primary_key=True)
    user_id      = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    title        = db.Column(db.String(120), default="My Resume")
    template     = db.Column(db.String(20),  default="classic")
    accent_color = db.Column(db.String(10),  default="#c84b31")

    full_name    = db.Column(db.String(120))
    job_title    = db.Column(db.String(120))
    email        = db.Column(db.String(180))
    phone        = db.Column(db.String(40))
    location     = db.Column(db.String(120))
    website      = db.Column(db.String(255))
    summary      = db.Column(db.Text)
    pdf_path     = db.Column(db.String(255))

    created_at   = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at   = db.Column(db.DateTime, default=datetime.utcnow,
                              onupdate=datetime.utcnow)

    user           = db.relationship("User", back_populates="resumes")
    experience     = db.relationship("Experience",    back_populates="resume",
                                     cascade="all, delete-orphan",
                                     order_by="Experience.sort_order")
    education      = db.relationship("Education",     back_populates="resume",
                                     cascade="all, delete-orphan",
                                     order_by="Education.sort_order")
    skills         = db.relationship("Skill",         back_populates="resume",
                                     cascade="all, delete-orphan",
                                     order_by="Skill.sort_order")
    certifications = db.relationship("Certification", back_populates="resume",
                                     cascade="all, delete-orphan",
                                     order_by="Certification.sort_order")
    projects       = db.relationship("Project",       back_populates="resume",
                                     cascade="all, delete-orphan",
                                     order_by="Project.sort_order")

    # ── Convenience helpers ───────────────────────────────────────────────────
    @property
    def tech_skills(self):
        return [s for s in self.skills if s.category == "tech"]

    @property
    def soft_skills(self):
        return [s for s in self.skills if s.category == "soft"]

    def to_dict(self):
        return {
            "id":           self.id,
            "title":        self.title,
            "template":     self.template,
            "accent_color": self.accent_color,
            "full_name":    self.full_name,
            "job_title":    self.job_title,
            "email":        self.email,
            "phone":        self.phone,
            "location":     self.location,
            "website":      self.website,
            "summary":      self.summary,
            "experience":        [e.to_dict() for e in self.experience],
            "education":         [e.to_dict() for e in self.education],
            # Split skills by category for the frontend
            "tech_skills":       [s.to_dict() for s in self.tech_skills],
            "soft_skills":       [s.to_dict() for s in self.soft_skills],
            # Keep legacy "skills" key for backward compatibility
            "skills":            [s.to_dict() for s in self.skills],
            "certifications":    [c.to_dict() for c in self.certifications],
            "projects":          [p.to_dict() for p in self.projects],
            "created_at":   self.created_at.isoformat() if self.created_at else None,
            "updated_at":   self.updated_at.isoformat() if self.updated_at else None,
        }


# ──────────────────────────────────────────────────────────────────────────────
# Experience
# ──────────────────────────────────────────────────────────────────────────────
class Experience(db.Model):
    __tablename__ = "experience"

    id          = db.Column(db.Integer, primary_key=True)
    resume_id   = db.Column(db.Integer, db.ForeignKey("resumes.id"), nullable=False)
    job_title   = db.Column(db.String(120))
    company     = db.Column(db.String(120))
    date_range  = db.Column(db.String(60))
    description = db.Column(db.Text)
    sort_order  = db.Column(db.Integer, default=0)

    resume = db.relationship("Resume", back_populates="experience")

    def to_dict(self):
        return {
            "id":          self.id,
            "job_title":   self.job_title,
            "company":     self.company,
            "date_range":  self.date_range,
            "description": self.description,
            "sort_order":  self.sort_order,
        }


# ──────────────────────────────────────────────────────────────────────────────
# Education
# ──────────────────────────────────────────────────────────────────────────────
class Education(db.Model):
    __tablename__ = "education"

    id          = db.Column(db.Integer, primary_key=True)
    resume_id   = db.Column(db.Integer, db.ForeignKey("resumes.id"), nullable=False)
    degree      = db.Column(db.String(120))
    institution = db.Column(db.String(120))
    date_range  = db.Column(db.String(60))
    grade       = db.Column(db.String(60))
    sort_order  = db.Column(db.Integer, default=0)

    resume = db.relationship("Resume", back_populates="education")

    def to_dict(self):
        return {
            "id":          self.id,
            "degree":      self.degree,
            "institution": self.institution,
            "date_range":  self.date_range,
            "grade":       self.grade,
            "sort_order":  self.sort_order,
        }


# ──────────────────────────────────────────────────────────────────────────────
# Skill  (category = "tech" | "soft")
# ──────────────────────────────────────────────────────────────────────────────
class Skill(db.Model):
    __tablename__ = "skills"

    id         = db.Column(db.Integer, primary_key=True)
    resume_id  = db.Column(db.Integer, db.ForeignKey("resumes.id"), nullable=False)
    skill_name = db.Column(db.String(80), nullable=False)
    # NEW: "tech" or "soft"  (existing rows will be NULL → treated as "tech")
    category   = db.Column(db.String(10), default="tech", nullable=False,
                            server_default="tech")
    sort_order = db.Column(db.Integer, default=0)

    resume = db.relationship("Resume", back_populates="skills")

    def to_dict(self):
        return {
            "id":         self.id,
            "skill_name": self.skill_name,
            "category":   self.category,
            "sort_order": self.sort_order,
        }


# ──────────────────────────────────────────────────────────────────────────────
# Certification
# ──────────────────────────────────────────────────────────────────────────────
class Certification(db.Model):
    __tablename__ = "certifications"

    id         = db.Column(db.Integer, primary_key=True)
    resume_id  = db.Column(db.Integer, db.ForeignKey("resumes.id"), nullable=False)
    cert_name  = db.Column(db.String(120))
    issuer     = db.Column(db.String(120))
    year       = db.Column(db.String(20))
    sort_order = db.Column(db.Integer, default=0)

    resume = db.relationship("Resume", back_populates="certifications")

    def to_dict(self):
        return {
            "id":         self.id,
            "cert_name":  self.cert_name,
            "issuer":     self.issuer,
            "year":       self.year,
            "sort_order": self.sort_order,
        }


# ──────────────────────────────────────────────────────────────────────────────
# Project  (NEW)
# ──────────────────────────────────────────────────────────────────────────────
class Project(db.Model):
    __tablename__ = "projects"

    id          = db.Column(db.Integer, primary_key=True)
    resume_id   = db.Column(db.Integer, db.ForeignKey("resumes.id"), nullable=False)
    proj_name   = db.Column(db.String(150))
    tech_stack  = db.Column(db.String(255))   # e.g. "Flask, React, MySQL"
    date_range  = db.Column(db.String(60))    # e.g. "Jan – Mar 2024"
    link        = db.Column(db.String(255))   # GitHub / live URL
    description = db.Column(db.Text)
    sort_order  = db.Column(db.Integer, default=0)

    resume = db.relationship("Resume", back_populates="projects")

    def to_dict(self):
        return {
            "id":          self.id,
            "proj_name":   self.proj_name,
            "tech_stack":  self.tech_stack,
            "date_range":  self.date_range,
            "link":        self.link,
            "description": self.description,
            "sort_order":  self.sort_order,
        }
