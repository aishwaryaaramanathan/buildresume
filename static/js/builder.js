/* ============================================================
   builder.js — Resume Builder editor logic
   v2: split technical/soft skills + projects section
   ============================================================ */

"use strict";

// ── State ─────────────────────────────────────────────────────────────────────
const STATE = {
  resumeId:    null,
  template:    "classic",
  accentColor: "#c84b31",
  fontScale:   100,
  dirty:       false,
  saveTimer:   null,
};

let zoomLevel = 75;

// ── Boot ──────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", async () => {
  const meta = document.getElementById("resume-meta");
  STATE.resumeId = meta.dataset.resumeId || null;

  document.querySelectorAll(".sb-tab").forEach(btn =>
    btn.addEventListener("click", () => switchTab(btn.dataset.tab)));

  // Step 1: Try reading from the inline <script type="application/json"> tag.
  // This is injection-safe and avoids HTML attribute escaping issues.
  let loaded = false;
  try {
    const scriptTag = document.getElementById("resume-data-script");
    if (scriptTag && scriptTag.textContent.trim() !== "{}") {
      const saved = JSON.parse(scriptTag.textContent);
      if (saved && saved.id) {
        loadFromData(saved);
        loaded = true;
      }
    }
  } catch (e) {
    console.warn("Inline JSON parse failed, will try API fallback:", e);
  }

  // Step 2: If inline data was empty/failed AND we have a resume ID,
  // fetch fresh data from the API as a guaranteed fallback.
  if (!loaded && STATE.resumeId) {
    try {
      setSaveStatus("saving"); // show loading indicator
      const res  = await fetch(`/api/resumes/${STATE.resumeId}`);
      const data = await res.json();
      if (data.ok && data.data && data.data.id) {
        loadFromData(data.data);
        loaded = true;
      }
    } catch (e) {
      console.error("API fallback also failed:", e);
    }
  }

  updatePreview();
  setSaveStatus("saved");
});

// ── Tab switching ─────────────────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll(".sb-tab").forEach(b =>
    b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".sb-panel").forEach(p =>
    p.classList.toggle("active", p.id === `panel-${tab}`));
}

// ── Load saved data into form ─────────────────────────────────────────────────
function loadFromData(d) {
  // Pause auto-save triggers while we're bulk-populating the form
  // so we don't fire a premature save halfway through loading.
  STATE._loading = true;

  STATE.resumeId    = d.id           || null;
  STATE.template    = d.template     || "classic";
  STATE.accentColor = d.accent_color || "#c84b31";

  setVal("r-title",    d.title     || "");
  setVal("r-name",     d.full_name || "");
  setVal("r-role",     d.job_title || "");
  setVal("r-email",    d.email     || "");
  setVal("r-phone",    d.phone     || "");
  setVal("r-location", d.location  || "");
  setVal("r-website",  d.website   || "");
  setVal("r-summary",  d.summary   || "");

  // Sync template UI
  document.querySelectorAll(".tpl-opt").forEach(o =>
    o.classList.toggle("active", o.dataset.tpl === STATE.template));
  // Sync accent color UI
  document.querySelectorAll(".cp-dot").forEach(dot =>
    dot.classList.toggle("active", dot.dataset.color === STATE.accentColor));
  const cc = document.getElementById("custom-color");
  if (cc) cc.value = STATE.accentColor;

  // Clear all lists before re-populating (prevents duplicates on re-load)
  ["exp-list","edu-list","cert-list","proj-list"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = "";
  });
  ["tech-skills-cloud","soft-skills-cloud"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = "";
  });

  // Populate entries
  (d.experience     || []).forEach(e => addEntry("exp",  e));
  (d.education      || []).forEach(e => addEntry("edu",  e));
  (d.certifications || []).forEach(c => addEntry("cert", c));
  (d.projects       || []).forEach(p => addEntry("proj", p));

  // Populate skills — support new split format and legacy flat list
  (d.tech_skills || []).forEach(s => addSkillTag("tech", s.skill_name || s));
  (d.soft_skills || []).forEach(s => addSkillTag("soft", s.skill_name || s));
  if (!(d.tech_skills || []).length && !(d.soft_skills || []).length) {
    (d.skills || []).forEach(s => addSkillTag("tech", s.skill_name || s));
  }

  // Done loading — re-enable dirty tracking
  STATE._loading = false;
  STATE.dirty = false;
  clearTimeout(STATE.saveTimer);
}

// ── Entry cards ───────────────────────────────────────────────────────────────
function addEntry(type, data = {}) {
  const list = document.getElementById(`${type}-list`);
  if (!list) return;
  const card = document.createElement("div");
  card.className = "entry-card";

  if (type === "exp") {
    card.innerHTML = `
      <button class="ec-remove" onclick="removeCard(this)">×</button>
      <label class="sb-field-label">Job Title</label>
      <input class="sb-input exp-jobtitle" placeholder="Software Engineer" oninput="markDirty()" value="${esc(data.job_title||'')}">
      <div class="sb-row2" style="margin-top:8px">
        <div>
          <label class="sb-field-label">Company</label>
          <input class="sb-input exp-company" placeholder="Acme Corp" oninput="markDirty()" value="${esc(data.company||'')}">
        </div>
        <div>
          <label class="sb-field-label">Date Range</label>
          <input class="sb-input exp-date" placeholder="2021 – Present" oninput="markDirty()" value="${esc(data.date_range||'')}">
        </div>
      </div>
      <label class="sb-field-label" style="margin-top:8px">Description</label>
      <textarea class="sb-textarea exp-desc" rows="3"
        placeholder="Key responsibilities and achievements..." oninput="markDirty()">${esc(data.description||'')}</textarea>`;

  } else if (type === "edu") {
    card.innerHTML = `
      <button class="ec-remove" onclick="removeCard(this)">×</button>
      <label class="sb-field-label">Degree / Qualification</label>
      <input class="sb-input edu-degree" placeholder="B.Sc. Computer Science" oninput="markDirty()" value="${esc(data.degree||'')}">
      <div class="sb-row2" style="margin-top:8px">
        <div>
          <label class="sb-field-label">Institution</label>
          <input class="sb-input edu-school" placeholder="MIT" oninput="markDirty()" value="${esc(data.institution||'')}">
        </div>
        <div>
          <label class="sb-field-label">Date Range</label>
          <input class="sb-input edu-date" placeholder="2018 – 2022" oninput="markDirty()" value="${esc(data.date_range||'')}">
        </div>
      </div>
      <label class="sb-field-label" style="margin-top:8px">GPA / Grade (optional)</label>
      <input class="sb-input edu-grade" placeholder="GPA: 3.8" oninput="markDirty()" value="${esc(data.grade||'')}">`;

  } else if (type === "cert") {
    card.innerHTML = `
      <button class="ec-remove" onclick="removeCard(this)">×</button>
      <label class="sb-field-label">Certification Name</label>
      <input class="sb-input cert-name" placeholder="AWS Solutions Architect" oninput="markDirty()" value="${esc(data.cert_name||'')}">
      <div class="sb-row2" style="margin-top:8px">
        <div>
          <label class="sb-field-label">Issuing Organization</label>
          <input class="sb-input cert-org" placeholder="Amazon" oninput="markDirty()" value="${esc(data.issuer||'')}">
        </div>
        <div>
          <label class="sb-field-label">Year</label>
          <input class="sb-input cert-year" placeholder="2023" oninput="markDirty()" value="${esc(data.year||'')}">
        </div>
      </div>`;

  } else if (type === "proj") {
    card.innerHTML = `
      <button class="ec-remove" onclick="removeCard(this)">×</button>
      <label class="sb-field-label">Project Name</label>
      <input class="sb-input proj-name" placeholder="e.g. Online Resume Builder" oninput="markDirty()" value="${esc(data.proj_name||'')}">
      <div class="sb-row2" style="margin-top:8px">
        <div>
          <label class="sb-field-label">Tech Stack / Role</label>
          <input class="sb-input proj-tech" placeholder="Flask, React, MySQL" oninput="markDirty()" value="${esc(data.tech_stack||'')}">
        </div>
        <div>
          <label class="sb-field-label">Duration / Year</label>
          <input class="sb-input proj-date" placeholder="Jan – Mar 2024" oninput="markDirty()" value="${esc(data.date_range||'')}">
        </div>
      </div>
      <label class="sb-field-label" style="margin-top:8px">Project Link (optional)</label>
      <input class="sb-input proj-link" placeholder="github.com/you/project" oninput="markDirty()" value="${esc(data.link||'')}">
      <label class="sb-field-label" style="margin-top:8px">Description</label>
      <textarea class="sb-textarea proj-desc" rows="3"
        placeholder="What did you build, what problem did it solve, what was your impact?" oninput="markDirty()">${esc(data.description||'')}</textarea>`;
  }

  list.appendChild(card);
  markDirty();
}

function removeCard(btn) {
  btn.closest(".entry-card").remove();
  markDirty();
}

// ── Skills ────────────────────────────────────────────────────────────────────
function addSkill(category) {
  const inputId = category === "tech" ? "tech-skill-input" : "soft-skill-input";
  const inp = document.getElementById(inputId);
  const val = inp.value.trim();
  if (!val) return;
  addSkillTag(category, val);
  inp.value = "";
  markDirty();
}

function addSkillTag(category, name) {
  const cloudId = category === "tech" ? "tech-skills-cloud" : "soft-skills-cloud";
  const cloud = document.getElementById(cloudId);
  if (!cloud) return;
  const tag = document.createElement("div");
  tag.className = `skill-tag skill-tag-${category}`;
  tag.dataset.category = category;
  tag.innerHTML = `<span>${esc(name)}</span><button onclick="this.parentElement.remove();markDirty()">×</button>`;
  cloud.appendChild(tag);
}

function getSkillsByCategory(category) {
  const cloudId = category === "tech" ? "tech-skills-cloud" : "soft-skills-cloud";
  return [...document.querySelectorAll(`#${cloudId} .skill-tag span`)]
    .map(s => s.textContent);
}

// ── Template / Accent / Font ──────────────────────────────────────────────────
function setTemplate(tpl, el) {
  STATE.template = tpl;
  document.querySelectorAll(".tpl-opt").forEach(o =>
    o.classList.toggle("active", o.dataset.tpl === tpl));
  updatePreview();
  markDirty();
}

function setAccent(color, el) {
  STATE.accentColor = color;
  if (el) {
    document.querySelectorAll(".cp-dot").forEach(d =>
      d.classList.toggle("active", d.dataset.color === color));
  }
  const cc = document.getElementById("custom-color");
  if (cc && el) cc.value = color;
  updatePreview();
  markDirty();
}

function setFontScale(v) {
  STATE.fontScale = parseInt(v);
  document.getElementById("font-scale-label").textContent = v + "%";
  updatePreview();
  markDirty();
}

// ── Zoom ──────────────────────────────────────────────────────────────────────
function zoom(delta) {
  zoomLevel = Math.max(40, Math.min(130, zoomLevel + delta));
  document.getElementById("zoom-label").textContent = zoomLevel + "%";
  document.getElementById("resume-wrap").style.transform = `scale(${zoomLevel / 100})`;
}

// ── Dirty / Auto-save ─────────────────────────────────────────────────────────
function markDirty() {
  // Ignore dirty signals fired while loadFromData() is populating the form
  if (STATE._loading) return;
  STATE.dirty = true;
  setSaveStatus("dirty");
  clearTimeout(STATE.saveTimer);
  STATE.saveTimer = setTimeout(autoSave, 1800);
  updatePreview();
}

function setSaveStatus(status) {
  const el = document.getElementById("save-status");
  if (!el) return;
  el.className = "sb-save-status " + status;
  el.textContent = {
    dirty:  "Unsaved changes…",
    saving: "Saving…",
    saved:  "All changes saved",
    error:  "Save failed — retrying",
  }[status] || "";
}

async function autoSave() {
  if (!STATE.dirty) return;
  setSaveStatus("saving");
  try {
    const res  = await fetch("/api/resumes/autosave", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(collectPayload()),
    });
    const data = await res.json();
    if (data.ok) {
      STATE.resumeId = data.data.id;
      STATE.dirty    = false;
      setSaveStatus("saved");
    } else {
      setSaveStatus("error");
    }
  } catch {
    setSaveStatus("error");
  }
}

async function saveNow() {
  clearTimeout(STATE.saveTimer);
  await autoSave();
}

// ── Collect form data ─────────────────────────────────────────────────────────
function collectPayload() {
  const exp  = [...document.querySelectorAll("#exp-list .entry-card")].map(c => ({
    job_title:   c.querySelector(".exp-jobtitle")?.value || "",
    company:     c.querySelector(".exp-company")?.value  || "",
    date_range:  c.querySelector(".exp-date")?.value     || "",
    description: c.querySelector(".exp-desc")?.value     || "",
  }));

  const edu  = [...document.querySelectorAll("#edu-list .entry-card")].map(c => ({
    degree:      c.querySelector(".edu-degree")?.value || "",
    institution: c.querySelector(".edu-school")?.value || "",
    date_range:  c.querySelector(".edu-date")?.value   || "",
    grade:       c.querySelector(".edu-grade")?.value  || "",
  }));

  const cert = [...document.querySelectorAll("#cert-list .entry-card")].map(c => ({
    cert_name: c.querySelector(".cert-name")?.value || "",
    issuer:    c.querySelector(".cert-org")?.value  || "",
    year:      c.querySelector(".cert-year")?.value || "",
  }));

  const proj = [...document.querySelectorAll("#proj-list .entry-card")].map(c => ({
    proj_name:   c.querySelector(".proj-name")?.value || "",
    tech_stack:  c.querySelector(".proj-tech")?.value || "",
    date_range:  c.querySelector(".proj-date")?.value || "",
    link:        c.querySelector(".proj-link")?.value || "",
    description: c.querySelector(".proj-desc")?.value || "",
  }));

  return {
    id:             STATE.resumeId,
    title:          gv("r-title")    || "My Resume",
    template:       STATE.template,
    accent_color:   STATE.accentColor,
    full_name:      gv("r-name"),
    job_title:      gv("r-role"),
    email:          gv("r-email"),
    phone:          gv("r-phone"),
    location:       gv("r-location"),
    website:        gv("r-website"),
    summary:        gv("r-summary"),
    experience:     exp,
    education:      edu,
    certifications: cert,
    projects:       proj,
    tech_skills:    getSkillsByCategory("tech"),
    soft_skills:    getSkillsByCategory("soft"),
  };
}

// ── PDF download via server ───────────────────────────────────────────────────
async function downloadServerPDF() {
  const btn = document.getElementById("pdf-btn");
  btn.textContent = "Generating…";
  btn.disabled = true;
  try {
    await autoSave();
    if (!STATE.resumeId) { alert("Please save your resume first."); return; }
    const r = await fetch(`/api/resumes/${STATE.resumeId}/pdf`, { method: "POST" });
    const d = await r.json();
    if (d.ok) {
      window.location.href = `/api/resumes/${STATE.resumeId}/download`;
    } else {
      downloadClientPDF();
    }
  } catch {
    downloadClientPDF();
  } finally {
    btn.textContent = "↓ Download PDF";
    btn.disabled = false;
  }
}

// ── Client-side PDF fallback (jsPDF) ─────────────────────────────────────────
function downloadClientPDF() {
  if (!window.jspdf) { alert("PDF library not loaded."); return; }
  const { jsPDF } = window.jspdf;

  const name     = gv("r-name") || "Your Name";
  const role     = gv("r-role") || "";
  const email    = gv("r-email");
  const phone    = gv("r-phone");
  const location = gv("r-location");
  const website  = gv("r-website");
  const summary  = gv("r-summary");
  const [ar, ag, ab] = hexRGB(STATE.accentColor);

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  let y = 0;

  // Header
  pdf.setFillColor(26, 26, 46);
  pdf.rect(0, 0, 210, 38, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(20); pdf.setFont("helvetica", "bold");
  pdf.text(name, 14, 14);
  pdf.setFontSize(10); pdf.setFont("helvetica", "normal");
  pdf.text(role, 14, 21);
  pdf.setFontSize(8.5); pdf.setTextColor(200, 200, 210);
  const contacts = [email, phone, location, website].filter(Boolean).join("  ·  ");
  if (contacts) pdf.text(contacts, 14, 28);
  y = 46;

  function section(title, fn) {
    if (y > 262) { pdf.addPage(); y = 14; }
    pdf.setFontSize(8); pdf.setFont("helvetica", "bold");
    pdf.setTextColor(ar, ag, ab);
    pdf.text(title.toUpperCase(), 14, y); y += 3.5;
    pdf.setDrawColor(ar, ag, ab); pdf.setLineWidth(0.4);
    pdf.line(14, y, 196, y); y += 4.5;
    pdf.setTextColor(50, 50, 50);
    fn();
    y += 3;
  }

  if (summary) {
    section("Profile", () => {
      pdf.setFontSize(9); pdf.setFont("helvetica", "normal"); pdf.setTextColor(80, 80, 80);
      pdf.splitTextToSize(summary, 178).forEach(l => { pdf.text(l, 14, y); y += 4.8; });
    });
  }

  const exps = [...document.querySelectorAll("#exp-list .entry-card")]
    .map(c => ({
      job_title:   c.querySelector(".exp-jobtitle")?.value || "",
      company:     c.querySelector(".exp-company")?.value  || "",
      date_range:  c.querySelector(".exp-date")?.value     || "",
      description: c.querySelector(".exp-desc")?.value     || "",
    })).filter(e => e.job_title);

  if (exps.length) {
    section("Experience", () => {
      exps.forEach(e => {
        if (y > 262) { pdf.addPage(); y = 14; }
        pdf.setFontSize(10); pdf.setFont("helvetica", "bold"); pdf.setTextColor(26, 26, 46);
        pdf.text(e.job_title, 14, y);
        if (e.date_range) { pdf.setFontSize(8.5); pdf.setFont("helvetica","normal"); pdf.setTextColor(150,150,160); pdf.text(e.date_range, 196, y, {align:"right"}); }
        y += 4.5;
        pdf.setFontSize(9); pdf.setFont("helvetica","normal"); pdf.setTextColor(100,100,100);
        pdf.text(e.company, 14, y); y += 4.5;
        if (e.description) {
          pdf.setFontSize(8.5); pdf.setTextColor(80, 80, 80);
          pdf.splitTextToSize(e.description, 178).forEach(l => { pdf.text(l, 14, y); y += 4.2; });
        }
        y += 2;
      });
    });
  }

  const projs = [...document.querySelectorAll("#proj-list .entry-card")]
    .map(c => ({
      proj_name:   c.querySelector(".proj-name")?.value || "",
      tech_stack:  c.querySelector(".proj-tech")?.value || "",
      date_range:  c.querySelector(".proj-date")?.value || "",
      link:        c.querySelector(".proj-link")?.value || "",
      description: c.querySelector(".proj-desc")?.value || "",
    })).filter(p => p.proj_name);

  if (projs.length) {
    section("Projects", () => {
      projs.forEach(p => {
        if (y > 262) { pdf.addPage(); y = 14; }
        pdf.setFontSize(10); pdf.setFont("helvetica","bold"); pdf.setTextColor(26, 26, 46);
        pdf.text(p.proj_name, 14, y);
        if (p.date_range) { pdf.setFontSize(8.5); pdf.setFont("helvetica","normal"); pdf.setTextColor(150,150,160); pdf.text(p.date_range, 196, y, {align:"right"}); }
        y += 4.5;
        if (p.tech_stack) {
          pdf.setFontSize(8.5); pdf.setFont("helvetica","italic"); pdf.setTextColor(ar, ag, ab);
          pdf.text(p.tech_stack, 14, y); y += 4.2;
        }
        if (p.link) {
          pdf.setFontSize(8.5); pdf.setFont("helvetica","normal"); pdf.setTextColor(80,100,180);
          pdf.text(p.link, 14, y); y += 4.2;
        }
        if (p.description) {
          pdf.setFontSize(8.5); pdf.setFont("helvetica","normal"); pdf.setTextColor(80, 80, 80);
          pdf.splitTextToSize(p.description, 178).forEach(l => { pdf.text(l, 14, y); y += 4.2; });
        }
        y += 2;
      });
    });
  }

  const edus = [...document.querySelectorAll("#edu-list .entry-card")]
    .map(c => ({
      degree:      c.querySelector(".edu-degree")?.value || "",
      institution: c.querySelector(".edu-school")?.value || "",
      date_range:  c.querySelector(".edu-date")?.value   || "",
      grade:       c.querySelector(".edu-grade")?.value  || "",
    })).filter(e => e.degree);

  if (edus.length) {
    section("Education", () => {
      edus.forEach(e => {
        if (y > 262) { pdf.addPage(); y = 14; }
        pdf.setFontSize(10); pdf.setFont("helvetica","bold"); pdf.setTextColor(26, 26, 46);
        pdf.text(e.degree, 14, y);
        if (e.date_range) { pdf.setFontSize(8.5); pdf.setFont("helvetica","normal"); pdf.setTextColor(150,150,160); pdf.text(e.date_range, 196, y, {align:"right"}); }
        y += 4.5;
        pdf.setFontSize(9); pdf.setFont("helvetica","normal"); pdf.setTextColor(100,100,100);
        pdf.text(e.institution + (e.grade ? "  ·  " + e.grade : ""), 14, y); y += 7;
      });
    });
  }

  const techSkills = getSkillsByCategory("tech");
  const softSkills = getSkillsByCategory("soft");

  if (techSkills.length) {
    section("Technical Skills", () => {
      pdf.setFontSize(9); pdf.setFont("helvetica","normal"); pdf.setTextColor(70, 70, 70);
      pdf.splitTextToSize(techSkills.join("  ·  "), 178).forEach(l => { pdf.text(l, 14, y); y += 4.8; });
    });
  }

  if (softSkills.length) {
    section("Soft Skills", () => {
      pdf.setFontSize(9); pdf.setFont("helvetica","normal"); pdf.setTextColor(70, 70, 70);
      pdf.splitTextToSize(softSkills.join("  ·  "), 178).forEach(l => { pdf.text(l, 14, y); y += 4.8; });
    });
  }

  const certs = [...document.querySelectorAll("#cert-list .entry-card")]
    .map(c => ({
      cert_name: c.querySelector(".cert-name")?.value || "",
      issuer:    c.querySelector(".cert-org")?.value  || "",
      year:      c.querySelector(".cert-year")?.value || "",
    })).filter(c => c.cert_name);

  if (certs.length) {
    section("Certifications", () => {
      certs.forEach(c => {
        pdf.setFontSize(10); pdf.setFont("helvetica","bold"); pdf.setTextColor(26, 26, 46);
        pdf.text(c.cert_name, 14, y); y += 4.5;
        pdf.setFontSize(9); pdf.setFont("helvetica","normal"); pdf.setTextColor(100,100,100);
        pdf.text(c.issuer + (c.year ? "  ·  " + c.year : ""), 14, y); y += 7;
      });
    });
  }

  pdf.save(`${(name || "resume").replace(/\s+/g, "_")}_resume.pdf`);
}

// ── Live preview renderer ─────────────────────────────────────────────────────
function updatePreview() {
  const doc = document.getElementById("resume-doc");
  if (!doc) return;
  doc.className = "resume-doc " + STATE.template;
  doc.style.setProperty("--ra", STATE.accentColor);
  doc.innerHTML = buildHTML();
}

function buildHTML() {
  const name     = gv("r-name")     || "Your Name";
  const role     = gv("r-role")     || "";
  const email    = gv("r-email")    || "";
  const phone    = gv("r-phone")    || "";
  const location = gv("r-location") || "";
  const website  = gv("r-website")  || "";
  const summary  = gv("r-summary")  || "";
  const fs       = STATE.fontScale;
  const initials = name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase() || "AB";

  const contactItems = [email, phone, location, website].filter(Boolean);
  const contactHTML  = contactItems
    .map((c, i) => `${i > 0 ? '<span class="cdot">·</span>' : ""}${esc(c)}`).join("");

  const exps  = getEntryData("exp-list",  ["exp-jobtitle","exp-company","exp-date","exp-desc"]);
  const edus  = getEntryData("edu-list",  ["edu-degree","edu-school","edu-date","edu-grade"]);
  const certs = getEntryData("cert-list", ["cert-name","cert-org","cert-year"]);
  const projs = getEntryData("proj-list", ["proj-name","proj-tech","proj-date","proj-link","proj-desc"]);
  const techSkills = getSkillsByCategory("tech");
  const softSkills = getSkillsByCategory("soft");

  const expHTML = exps.filter(e => e["exp-jobtitle"]).map(e => `
    <div class="r-entry">
      <div class="r-etitle">${esc(e["exp-jobtitle"])}<span class="r-edate">${esc(e["exp-date"])}</span></div>
      <div class="r-eorg">${esc(e["exp-company"])}</div>
      ${e["exp-desc"] ? `<div class="r-edesc">${esc(e["exp-desc"]).replace(/\n/g,"<br>")}</div>` : ""}
    </div>`).join("");

  const eduHTML = edus.filter(e => e["edu-degree"]).map(e => `
    <div class="r-entry">
      <div class="r-etitle">${esc(e["edu-degree"])}<span class="r-edate">${esc(e["edu-date"])}</span></div>
      <div class="r-eorg">${esc(e["edu-school"])}${e["edu-grade"] ? " · " + esc(e["edu-grade"]) : ""}</div>
    </div>`).join("");

  const certHTML = certs.filter(c => c["cert-name"]).map(c => `
    <div class="r-entry">
      <div class="r-etitle">${esc(c["cert-name"])}</div>
      <div class="r-eorg">${esc(c["cert-org"])}${c["cert-year"] ? " · " + esc(c["cert-year"]) : ""}</div>
    </div>`).join("");

  const projHTML = projs.filter(p => p["proj-name"]).map(p => `
    <div class="r-entry r-proj">
      <div class="r-etitle">${esc(p["proj-name"])}<span class="r-edate">${esc(p["proj-date"])}</span></div>
      ${p["proj-tech"] ? `<div class="r-proj-tech">${esc(p["proj-tech"])}</div>` : ""}
      ${p["proj-link"] ? `<div class="r-proj-link">${esc(p["proj-link"])}</div>` : ""}
      ${p["proj-desc"] ? `<div class="r-edesc">${esc(p["proj-desc"]).replace(/\n/g,"<br>")}</div>` : ""}
    </div>`).join("");

  const techSkillsBlockLeft = techSkills.length ? `
    <div class="r-blk">
      <div class="r-sec">Technical Skills</div>
      ${techSkills.map(s=>`<div class="r-skill r-skill-tech">${esc(s)}</div>`).join("")}
    </div>` : "";
  const softSkillsBlockLeft = softSkills.length ? `
    <div class="r-blk">
      <div class="r-sec">Soft Skills</div>
      ${softSkills.map(s=>`<div class="r-skill r-skill-soft">${esc(s)}</div>`).join("")}
    </div>` : "";

  const techSkillsInline = techSkills.map(s=>`<span class="r-skill r-skill-tech">${esc(s)}</span>`).join("");
  const softSkillsInline = softSkills.map(s=>`<span class="r-skill r-skill-soft">${esc(s)}</span>`).join("");

  // ── Classic ──
  if (STATE.template === "classic") {
    return `
      <div class="r-hdr">
        <div class="r-name">${esc(name)}</div>
        <div class="r-jobtitle">${esc(role)}</div>
        <div class="r-contacts">${contactHTML}</div>
      </div>
      <div class="r-body">
        <div class="r-left">
          ${techSkillsBlockLeft}
          ${softSkillsBlockLeft}
          ${certHTML ? `<div class="r-blk"><div class="r-sec">Certifications</div>${certHTML}</div>` : ""}
        </div>
        <div class="r-right" style="font-size:${fs}%">
          ${summary  ? `<div class="r-summary">${esc(summary).replace(/\n/g,"<br>")}</div>` : ""}
          ${expHTML  ? `<div class="r-sec">Experience</div>${expHTML}`  : ""}
          ${projHTML ? `<div class="r-sec">Projects</div>${projHTML}`   : ""}
          ${eduHTML  ? `<div class="r-sec">Education</div>${eduHTML}`   : ""}
        </div>
      </div>`;
  }

  // ── Modern ──
  if (STATE.template === "modern") {
    return `
      <div class="r-hdr">
        <div class="r-avatar">${initials}</div>
        <div>
          <div class="r-name">${esc(name)}</div>
          <div class="r-jobtitle">${esc(role)}</div>
          <div class="r-contacts">${contactHTML}</div>
        </div>
      </div>
      <div class="r-body" style="font-size:${fs}%">
        <div>
          ${summary  ? `<div class="r-sec">Profile</div><div class="r-summary">${esc(summary).replace(/\n/g,"<br>")}</div>` : ""}
          ${expHTML  ? `<div class="r-sec">Experience</div>${expHTML}`  : ""}
          ${projHTML ? `<div class="r-sec">Projects</div>${projHTML}`   : ""}
          ${eduHTML  ? `<div class="r-sec">Education</div>${eduHTML}`   : ""}
        </div>
        <div>
          ${techSkills.length ? `<div class="r-rblk"><div class="r-sec" style="margin-top:0">Technical Skills</div>${techSkillsInline}</div>` : ""}
          ${softSkills.length ? `<div class="r-rblk"><div class="r-sec" style="margin-top:0">Soft Skills</div>${softSkillsInline}</div>`      : ""}
          ${certHTML ? `<div class="r-rblk"><div class="r-sec" style="margin-top:0">Certifications</div>${certHTML}</div>` : ""}
        </div>
      </div>`;
  }

  // ── Minimal ──
  if (STATE.template === "minimal") {
    return `
      <div class="r-hdr">
        <div class="r-name">${esc(name)}</div>
        <div class="r-jobtitle">${esc(role)}</div>
        <div class="r-contacts">${contactHTML}</div>
      </div>
      <div class="r-body" style="font-size:${fs}%">
        ${summary ? `<div class="r-full"><div class="r-sec">Profile</div><div class="r-summary">${esc(summary).replace(/\n/g,"<br>")}</div></div>` : ""}
        <div>
          ${expHTML  ? `<div class="r-sec">Experience</div>${expHTML}` : ""}
          ${projHTML ? `<div class="r-sec">Projects</div>${projHTML}`  : ""}
          ${techSkills.length ? `<div class="r-sec">Technical Skills</div><div class="r-skills-wrap">${techSkillsInline}</div>` : ""}
        </div>
        <div>
          ${eduHTML  ? `<div class="r-sec">Education</div>${eduHTML}`  : ""}
          ${certHTML ? `<div class="r-sec">Certifications</div>${certHTML}` : ""}
          ${softSkills.length ? `<div class="r-sec">Soft Skills</div><div class="r-skills-wrap">${softSkillsInline}</div>` : ""}
        </div>
      </div>`;
  }

  return "";
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function gv(id) { return document.getElementById(id)?.value || ""; }
function setVal(id, val) { const el = document.getElementById(id); if (el) el.value = val; }

function esc(str) {
  return String(str || "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function getEntryData(listId, fields) {
  return [...document.querySelectorAll(`#${listId} .entry-card`)].map(card => {
    const obj = {};
    fields.forEach(f => { obj[f] = card.querySelector("." + f)?.value || ""; });
    return obj;
  });
}

function hexRGB(hex) {
  hex = hex.replace("#", "");
  return [parseInt(hex.slice(0,2),16), parseInt(hex.slice(2,4),16), parseInt(hex.slice(4,6),16)];
}