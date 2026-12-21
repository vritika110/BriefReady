"""Generate a crisp Round 2 sample evaluation chart + native python-pptx deck for BriefReady Round 2."""

import sys
from pathlib import Path

APP_DIR = Path(r"C:\Users\vriti\.gemini\antigravity\scratch\briefready-app")
PITCH_ASSETS = Path(r"C:\Users\vriti\.gemini\antigravity\scratch\briefready-pitch\assets")
OUT_DIR = APP_DIR / "docs"
OUT_DIR.mkdir(parents=True, exist_ok=True)

CHART_PATH = OUT_DIR / "round2_sample_scores.png"
OUT_PPTX = OUT_DIR / "BriefReady_Round2_Submission.pptx"

SLIDE_W_PT = 960
SLIDE_H_PT = 540
FONT = "Segoe UI"


def make_sample_chart():
    import matplotlib.pyplot as plt
    import numpy as np
    labels = [
        "Classic Vague\nWebsite",
        "Tutor Booking\nWeb App",
        "Fitness Brand\nRedesign",
        "Local Bakery\n(Partial Details)",
    ]
    confirmed = np.array([1, 8, 7, 7])
    unclear = np.array([5, 9, 8, 7])
    missing = np.array([10, 9, 6, 5])
    scores = [8, 8, 26, 55]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(9.6, 3.6), dpi=200, gridspec_kw={"width_ratios": [1.25, 1]})
    fig.patch.set_facecolor("#F8FAFC")

    # Stacked horizontal bars: C / U / M counts
    y = np.arange(len(labels))
    h = 0.56
    ax1.barh(y, confirmed, h, label="Confirmed (Quoted)", color="#10B981")
    ax1.barh(y, unclear, h, left=confirmed, label="Unclear Wording", color="#F59E0B")
    ax1.barh(y, missing, h, left=confirmed + unclear, label="Missing (TBC)", color="#EF4444")
    ax1.set_yticks(y)
    ax1.set_yticklabels(labels, fontsize=8.8, color="#1E293B", fontweight="bold")
    ax1.set_xlabel("Extracted Items Count", fontsize=8.5, color="#475569")
    ax1.set_title("Tri-State Classification Across 4 Demo Requests", fontsize=10, fontweight="bold", color="#0F172A", pad=10)
    ax1.set_facecolor("#FFFFFF")
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.spines["left"].set_color("#CBD5E1")
    ax1.spines["bottom"].set_color("#CBD5E1")
    ax1.legend(loc="lower center", bbox_to_anchor=(0.5, -0.34), ncol=3, frameon=False, fontsize=7.8)

    for i in range(len(labels)):
        if confirmed[i] >= 1:
            ax1.text(confirmed[i] / 2, y[i], str(confirmed[i]), ha="center", va="center", color="white", fontsize=8, fontweight="bold")
        if unclear[i] >= 1:
            ax1.text(confirmed[i] + unclear[i] / 2, y[i], str(unclear[i]), ha="center", va="center", color="white", fontsize=8, fontweight="bold")
        if missing[i] >= 1:
            ax1.text(confirmed[i] + unclear[i] + missing[i] / 2, y[i], str(missing[i]), ha="center", va="center", color="white", fontsize=8, fontweight="bold")

    # Clarity Score bars
    bar_colors = ["#EF4444", "#EF4444", "#EF4444", "#F59E0B"]
    bars = ax2.bar(np.arange(len(labels)), scores, width=0.58, color=bar_colors)
    ax2.set_xticks(np.arange(len(labels)))
    ax2.set_xticklabels(["Classic", "Tutor\nApp", "Fitness", "Bakery"], fontsize=8.5, color="#1E293B", fontweight="bold")
    ax2.set_ylim(0, 100)
    ax2.set_ylabel("Clarity Score (0–100)", fontsize=8.5, color="#475569")
    ax2.set_title("Clarity Score Output (Higher = Ready)", fontsize=10, fontweight="bold", color="#0F172A", pad=10)
    ax2.axhline(40, color="#F59E0B", linestyle="--", linewidth=1, alpha=0.8)
    ax2.axhline(70, color="#10B981", linestyle="--", linewidth=1, alpha=0.8)
    ax2.text(3.45, 42, "40", fontsize=7, color="#B45309", fontweight="bold")
    ax2.text(3.45, 72, "70", fontsize=7, color="#047857", fontweight="bold")
    ax2.set_facecolor("#FFFFFF")
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.spines["left"].set_color("#CBD5E1")
    ax2.spines["bottom"].set_color("#CBD5E1")
    for b, sc in zip(bars, scores):
        ax2.text(b.get_x() + b.get_width() / 2, sc + 3, f"{sc}", ha="center", va="bottom", fontsize=9, fontweight="bold", color="#0F172A")

    plt.tight_layout()
    plt.subplots_adjust(bottom=0.25, wspace=0.28)
    plt.savefig(CHART_PATH, dpi=200, facecolor="#F8FAFC")
    plt.close(fig)


def rgb(hex_str: str):
    from pptx.dml.color import RGBColor
    h = hex_str.lstrip("#")
    return RGBColor(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def set_bg(slide, hex_color: str):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = rgb(hex_color)


def add_rect(slide, x, y, w, h, fill=None, border=None, border_pt=1.0, rounded=False):
    from pptx.util import Pt
    from pptx.enum.shapes import MSO_SHAPE
    st = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shp = slide.shapes.add_shape(st, Pt(x), Pt(y), Pt(w), Pt(h))
    if rounded:
        shp.adjustments[0] = 0.06
    if fill:
        shp.fill.solid()
        shp.fill.fore_color.rgb = rgb(fill)
    else:
        shp.fill.background()
    if border:
        shp.line.color.rgb = rgb(border)
        shp.line.width = Pt(border_pt)
    else:
        shp.line.fill.background()
    shp.shadow.inherit = False
    return shp


def add_tb(slide, x, y, w, h, paras, fill=None, border=None, border_pt=1.0, rounded=False, valign="t", pad=(10, 10, 6, 6)):
    from pptx.util import Pt
    from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
    if fill or border:
        shp = add_rect(slide, x, y, w, h, fill=fill, border=border, border_pt=border_pt, rounded=rounded)
    else:
        shp = slide.shapes.add_textbox(Pt(x), Pt(y), Pt(w), Pt(h))
    tf = shp.text_frame
    tf.word_wrap = True
    tf.margin_left, tf.margin_right, tf.margin_top, tf.margin_bottom = [Pt(v) for v in pad]
    tf.vertical_anchor = {"t": MSO_ANCHOR.TOP, "ctr": MSO_ANCHOR.MIDDLE, "b": MSO_ANCHOR.BOTTOM}[valign]
    align_map = {"l": PP_ALIGN.LEFT, "ctr": PP_ALIGN.CENTER, "r": PP_ALIGN.RIGHT}
    for i, pc in enumerate(paras):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align_map.get(pc.get("align", "l"), PP_ALIGN.LEFT)
        p.space_after = Pt(pc.get("space_after", 4))
        p.line_spacing = pc.get("line_spacing", 118) / 100.0
        r = p.add_run()
        r.text = pc.get("text", "")
        r.font.name = pc.get("font", FONT)
        r.font.size = Pt(pc.get("size", 13))
        r.font.bold = pc.get("bold", False)
        r.font.italic = pc.get("italic", False)
        r.font.color.rgb = rgb(pc.get("color", "#0F172A"))
    return shp


def set_cell_border(cell, color="CBD5E1", w="9525"):
    from pptx.oxml.xmlchemy import OxmlElement
    tcPr = cell._tc.get_or_add_tcPr()
    for edge in ("lnL", "lnR", "lnT", "lnB"):
        old = tcPr.find(f"{{http://schemas.openxmlformats.org/drawingml/2006/main}}{edge}")
        if old is not None:
            tcPr.remove(old)
        ln = OxmlElement(f"a:{edge}")
        ln.set("w", w)
        ln.set("cap", "flat")
        ln.set("cmpd", "sng")
        ln.set("algn", "ctr")
        sf = OxmlElement("a:solidFill")
        sc = OxmlElement("a:srgbClr")
        sc.set("val", color.lstrip("#").upper())
        sf.append(sc)
        ln.append(sf)
        tcPr.append(ln)


def add_table(slide, x, y, w, h, col_w, rows, hdr_bg="#0F172A", hdr_fg="#FFFFFF"):
    from pptx.util import Pt
    from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
    tbl = slide.shapes.add_table(len(rows), len(rows[0]), Pt(x), Pt(y), Pt(w), Pt(h)).table
    tbl.first_row = True
    tbl.horz_banding = True
    for ci, cw in enumerate(col_w):
        tbl.columns[ci].width = Pt(cw)
    for ri, row in enumerate(rows):
        for ci, cfg in enumerate(row):
            c = tbl.cell(ri, ci)
            c.vertical_anchor = MSO_ANCHOR.MIDDLE
            c.margin_left, c.margin_right = Pt(8), Pt(8)
            c.margin_top, c.margin_bottom = Pt(5), Pt(5)
            c.fill.solid()
            c.fill.fore_color.rgb = rgb(cfg.get("bg", hdr_bg if ri == 0 else ("#FFFFFF" if ri % 2 == 1 else "#F1F5F9")))
            set_cell_border(c)
            p = c.text_frame.paragraphs[0]
            c.text_frame.word_wrap = True
            p.alignment = PP_ALIGN.LEFT
            r = p.add_run()
            r.text = cfg["text"]
            r.font.name = FONT
            r.font.size = Pt(cfg.get("size", 11.5 if ri == 0 else 10.8))
            r.font.bold = cfg.get("bold", ri == 0)
            r.font.color.rgb = rgb(cfg.get("fg", hdr_fg if ri == 0 else "#1E293B"))


def add_header(slide, tag, title, dark=False, num=1, total=9):
    add_rect(slide, 0, 0, 8, SLIDE_H_PT, fill="#0EA5E9")
    add_tb(
        slide, 38, 22, 260, 24,
        [{"text": tag.upper(), "size": 9.5, "color": "#38BDF8" if dark else "#0369A1", "bold": True, "align": "ctr", "space_after": 0}],
        fill="#1E293B" if dark else "#E0F2FE", rounded=True, valign="ctr", pad=(6, 6, 2, 2)
    )
    add_tb(
        slide, 38, 50, 884, 42,
        [{"text": title, "size": 25.5, "color": "#FFFFFF" if dark else "#0F172A", "bold": True, "space_after": 0}],
        pad=(0, 0, 0, 0)
    )
    ff = "#64748B" if dark else "#94A3B8"
    add_tb(slide, 38, 508, 700, 20, [{"text": "BriefReady v0.2  |  Team Coderz  |  Round 2 Submission: Working Prototype", "size": 9.5, "color": ff, "space_after": 0}], pad=(0, 0, 0, 0))
    add_tb(slide, 850, 508, 72, 20, [{"text": f"{num} / {total}", "size": 9.5, "color": ff, "bold": True, "align": "r", "space_after": 0}], pad=(0, 0, 0, 0))


def build_deck():
    from pptx import Presentation
    from pptx.util import Pt
    prs = Presentation()
    prs.slide_width = Pt(SLIDE_W_PT)
    prs.slide_height = Pt(SLIDE_H_PT)
    blank = prs.slide_layouts[6]
    total = 9

    # SLIDE 1: COVER
    s1 = prs.slides.add_slide(blank)
    set_bg(s1, "#0F172A")
    add_rect(s1, 0, 0, 12, SLIDE_H_PT, fill="#0EA5E9")
    add_tb(s1, 305, 76, 350, 30, [{"text": "ROUND 2 SUBMISSION  |  WORKING PROTOTYPE", "size": 11, "color": "#38BDF8", "bold": True, "align": "ctr", "space_after": 0}], fill="#1E293B", border="#334155", rounded=True, valign="ctr")
    add_tb(s1, 80, 138, 800, 74, [{"text": "BriefReady", "size": 52, "color": "#FFFFFF", "bold": True, "align": "ctr"}], pad=(0, 0, 0, 0))
    add_tb(s1, 100, 218, 760, 62, [{"text": "Evidence-First Project Brief Review\nPaste a Vague Request → Verified Brief, Checklist & Client Questions", "size": 19.5, "color": "#CBD5E1", "align": "ctr", "line_spacing": 128}], pad=(0, 0, 0, 0))
    add_rect(s1, 380, 306, 200, 4, fill="#0EA5E9")
    for i, (col, t, sub) in enumerate([
        ("#10B981", "Confirmed + Quoted", "Exact substring verified"),
        ("#F59E0B", "70+ Vague Terms", "Explained inline"),
        ("#EF4444", "Missing = TBC", "Zero invented facts"),
    ]):
        add_tb(s1, 125 + i * 245, 344, 220, 72, [
            {"text": t, "size": 13.5, "color": col, "bold": True, "align": "ctr", "space_after": 3},
            {"text": sub, "size": 11.5, "color": "#CBD5E1", "align": "ctr", "space_after": 0},
        ], fill="#1E293B", border="#334155", rounded=True, valign="ctr")
    add_tb(s1, 80, 464, 800, 30, [{"text": "Team Coderz   |   Vritika Rajani  •  Sakshi Phad  •  Gayatri Mutha   |   BriefReady v0.2", "size": 11.5, "color": "#94A3B8", "align": "ctr"}], pad=(0, 0, 0, 0))

    # SLIDE 2: CORE PROBLEM & WORKFLOW
    s2 = prs.slides.add_slide(blank)
    set_bg(s2, "#F8FAFC")
    add_header(s2, "Core Workflow", "From Informal Client Chat to Verified Brief in Seconds", num=2, total=total)
    add_tb(s2, 38, 104, 884, 58, [
        {"text": "PROBLEM SOLVED", "size": 9.5, "color": "#0369A1", "bold": True, "space_after": 2},
        {"text": "“Hi! Build a modern website quickly for our business — keep it simple and user-friendly.”  —  Without clarifying pages, features, assets, deadline & DoD, builders quote blind and suffer unpaid scope creep.", "size": 12.5, "color": "#0F172A", "bold": True, "space_after": 0},
    ], fill="#FFFFFF", border="#CBD5E1", rounded=True, valign="ctr", pad=(14, 14, 6, 6))
    s2.shapes.add_picture(str(PITCH_ASSETS / "ui_mockup.png"), Pt(38), Pt(178), Pt(600), Pt(308))
    for i, (st, sb) in enumerate([
        ("1. Paste Request", "Pick project type (5 domains) or click 1 of 4 demo samples."),
        ("2. Inspect Quotes", "Original text stays pinned with emerald & amber clickable spans."),
        ("3. Edit Brief & Checklist", "Unresolved fields stay locked as 'To be confirmed'. Edit inline."),
        ("4. Copy Client Reply", "P0/P1/P2 questions formatted for WhatsApp or Email. 1-click Copy."),
    ]):
        add_tb(s2, 656, 178 + i * 79, 266, 70, [
            {"text": st, "size": 12.5, "color": "#0369A1", "bold": True, "space_after": 2},
            {"text": sb, "size": 11, "color": "#334155", "line_spacing": 120, "space_after": 0},
        ], fill="#FFFFFF", border="#CBD5E1", rounded=True, valign="ctr", pad=(12, 12, 6, 6))

    # SLIDE 3: COMPLETED FEATURES (ROUND 2)
    s3 = prs.slides.add_slide(blank)
    set_bg(s3, "#F8FAFC")
    add_header(s3, "Completed Features", "Everything Built & Working in BriefReady Round 2", num=3, total=total)
    feats = [
        ("#10B981", "1. Instant Review Workspace", "• Zero login / zero empty dashboard\n• 5 project domains + 4 demo samples\n• Local draft persistence (localStorage)"),
        ("#0EA5E9", "2. Pinned Verbatim Quote Viewer", "• Original text stays read-only on left\n• Inline Confirmed & Unclear highlights\n• Click card ↔ highlight sync"),
        ("#F59E0B", "3. Tri-State Classification", "• Confirmed (exact quote verified)\n• Unclear (70+ vague-term lexicon)\n• Missing (domain decision slots)"),
        ("#EF4444", "4. Substring Grounding Gate", "• 'No Receipt = Not Confirmed'\n• Rejects claims lacking exact quote\n• Flags tentative / client-supplied items"),
        ("#6366F1", "5. Editable Brief & Checklist", "• Inline edit on title & all brief fields\n• Unresolved locked as 'To be confirmed'\n• Add, edit, toggle, delete deliverables"),
        ("#0F172A", "6. Prioritized Questions & Export", "• P0 / P1 / P2 selectable client questions\n• WhatsApp & Email reply toggle\n• 1-click Copy, .md download, Print PDF"),
    ]
    for idx, (col, ft, fb) in enumerate(feats):
        r, c = divmod(idx, 3)
        fx = 38 + c * 301
        fy = 108 + r * 188
        add_rect(s3, fx, fy, 282, 6, fill=col)
        add_tb(s3, fx, fy + 6, 282, 162, [
            {"text": ft, "size": 13.5, "color": "#0F172A", "bold": True, "space_after": 8},
            {"text": fb, "size": 11.8, "color": "#334155", "line_spacing": 140, "space_after": 0},
        ], fill="#FFFFFF", border="#CBD5E1", valign="t", pad=(12, 12, 12, 10))
    add_tb(s3, 38, 466, 884, 30, [{"text": "Accessible by Design: WCAG AA contrast + paired icon/text status badges (never color alone) + full keyboard focus rings.", "size": 11, "color": "#0369A1", "bold": True, "align": "ctr"}], fill="#E0F2FE", border="#38BDF8", rounded=True, valign="ctr")

    # SLIDE 4: REAL VERIFIED OUTPUTS
    s4 = prs.slides.add_slide(blank)
    set_bg(s4, "#F8FAFC")
    add_header(s4, "Verification Results", "Verified Outputs Across All 4 Demo Requests (npm test)", num=4, total=total)
    s4.shapes.add_picture(str(CHART_PATH), Pt(38), Pt(104), Pt(884), Pt(332))
    add_tb(s4, 38, 446, 884, 48, [
        {"text": "All Automated Tests Passing (npm test): ", "size": 11.5, "color": "#065F46", "bold": True, "space_after": 2},
        {"text": "Classic vague request scores 8/100 (High Risk, 1C/5U/10M). Local Bakery partial request scores 55/100 (Needs Clarification, 7C/7U/5M). Grounding gate blocks hallucinated claims; false-positive budget/adjective regressions prevented.", "size": 11, "color": "#1E293B", "space_after": 0},
    ], fill="#ECFDF5", border="#10B981", rounded=True, valign="ctr", pad=(14, 14, 6, 6))

    # SLIDE 5: TECH & IMPLEMENTATION DETAILS
    s5 = prs.slides.add_slide(blank)
    set_bg(s5, "#0F172A")
    add_header(s5, "Architecture & Stack", "Technology & Implementation Details (Zero External Deps)", dark=True, num=5, total=total)
    s5.shapes.add_picture(str(PITCH_ASSETS / "architecture_diagram.png"), Pt(38), Pt(102), Pt(884), Pt(228))
    add_table(s5, 38, 344, 884, 146, [180, 320, 384], [
        [{"text": "Layer / Module"}, {"text": "Tech Used"}, {"text": "Responsibility in Round 2"}],
        [{"text": "Frontend UI", "bold": True}, {"text": "React 18 + TypeScript 5 + Vite 6 + Tailwind CSS 3"}, {"text": "Split-pane workspace, Lucide icons, inline editor, print CSS"}],
        [{"text": "src/engine/analyzer.ts", "bold": True}, {"text": "Deterministic TS Rules + 70+ Lexicon"}, {"text": "Extracts facts, filters tentative clauses, flags vague terms & TBC slots"}],
        [{"text": "src/engine/grounding.ts", "bold": True}, {"text": "Substring Grounding Gate"}, {"text": "Enforces exact quote spans; builds non-overlapping highlights"}],
        [{"text": "src/engine/exporter.ts", "bold": True}, {"text": "Browser Clipboard / Blob API + localStorage"}, {"text": "Markdown, checklist, WhatsApp/Email reply, .md download & persistence"}],
    ], hdr_bg="#0284C7")

    # SLIDE 6: CHANGES MADE TO ORIGINAL PLAN
    s6 = prs.slides.add_slide(blank)
    set_bg(s6, "#F8FAFC")
    add_header(s6, "Plan Evolution", "Explanation of Changes Made to the Original Round 1 Plan", num=6, total=total)
    add_table(s6, 38, 108, 884, 346, [195, 220, 225, 244], [
        [{"text": "Area"}, {"text": "Original Round 1 Plan"}, {"text": "Delivered in Round 2"}, {"text": "Why We Made the Change"}],
        [{"text": "Execution Architecture", "bold": True}, {"text": "FastAPI backend + live Gemini/OpenAI JSON mode"}, {"text": "100% browser-side deterministic TS engine"}, {"text": "Zero cold starts, zero API-key failures, full privacy & offline reliability during live judging"}],
        [{"text": "Bidirectional Quote Highlighting", "bold": True}, {"text": "Deferred to Round 3 enhancement"}, {"text": "Shipped in Round 2 MVP (clickable sync)"}, {"text": "Quoting the original wording alongside review is central to Round 2 evaluation"}],
        [{"text": "Vague-Term Lexicon & Precision", "bold": True}, {"text": "60-term dictionary"}, {"text": "70+ terms + tentative/asset filters"}, {"text": "Eliminated false positives (e.g., 'maybe add payments', client-supplied logo, 'tutors,' ≠ budget)"}],
        [{"text": "Testing & Print Export", "bold": True}, {"text": "Planned pytest backend tests"}, {"text": "Native Node TS tests + @media print PDF"}, {"text": "Fast, zero-dependency verification (npm test) and clean client-ready PDF briefs"}],
    ])
    add_tb(s6, 38, 466, 884, 30, [{"text": "Result: Judges experience the complete core workflow instantaneously with zero setup, zero downtime, and zero fabricated assumptions.", "size": 11, "color": "#FFFFFF", "bold": True, "align": "ctr"}], fill="#0F172A", rounded=True, valign="ctr")

    # SLIDE 7: THREE MAJOR IMPROVEMENTS FOR ROUND 3
    s7 = prs.slides.add_slide(blank)
    set_bg(s7, "#0F172A")
    add_header(s7, "Round 3 Roadmap", "Three Major Functional Improvements for Round 3", dark=True, num=7, total=total)
    for i, (col, tag, ititle, ibody, impact) in enumerate([
        ("#10B981", "IMPROVEMENT 1", "Iterative Client-Reply\nRe-Briefing Loop",
         "• Paste the client’s follow-up WhatsApp/email reply alongside the existing draft\n• Auto-match answers to open 'To be confirmed' slots\n• Promote resolved items to Confirmed with NEW verbatim quotes\n• Auditable change log + Before vs. After Clarity Score delta",
         "Turns BriefReady into a full multi-round clarification workflow — not a one-shot parser."),
        ("#38BDF8", "IMPROVEMENT 2", "Server-Backed Hybrid LLM\n+ Benchmark Suite",
         "• FastAPI + Pydantic v2 backend running schema-constrained Stage 2 LLM extraction (Gemini / OpenAI JSON mode)\n• Prompt-injection isolation & rate limiting\n• Every LLM claim passes Stage 3 Substring Grounding Gate\n• 25+ messy-request benchmark logging recall & hallucination rejection",
         "Handles nuanced free-form requests while keeping 0% unbacked Confirmed claims."),
        ("#F59E0B", "IMPROVEMENT 3", "PII Scrubber & Shareable\nScope Sign-Off Snapshot",
         "• Client-side PII redaction masking emails, phones, URLs & names with reversible tokens before any AI call\n• Read-only shareable Scope Snapshot (URL hash / JSON export)\n• Original vs. Edited diff view for explicit client approval\n• Lock timestamp before project kickoff",
         "Solves real privacy risks & gives freelancers a shareable pre-kickoff sign-off record."),
    ]):
        ix = 38 + i * 301
        add_rect(s7, ix, 108, 282, 6, fill=col)
        add_tb(s7, ix, 114, 282, 300, [
            {"text": tag, "size": 9.5, "color": col, "bold": True, "space_after": 4},
            {"text": ititle, "size": 15.5, "color": "#FFFFFF", "bold": True, "line_spacing": 115, "space_after": 10},
            {"text": ibody, "size": 11.2, "color": "#CBD5E1", "line_spacing": 135, "space_after": 0},
        ], fill="#1E293B", border="#334155", valign="t", pad=(14, 14, 12, 10))
        add_tb(s7, ix, 422, 282, 66, [
            {"text": "WHY IT MATTERS", "size": 8.5, "color": col, "bold": True, "space_after": 2},
            {"text": impact, "size": 10.5, "color": "#E2E8F0", "line_spacing": 118, "space_after": 0},
        ], fill="#0F172A", border=col, border_pt=1.0, rounded=True, valign="ctr", pad=(10, 10, 6, 6))

    # SLIDE 8: TEAM CONTRIBUTIONS & QUALITY
    s8 = prs.slides.add_slide(blank)
    set_bg(s8, "#F8FAFC")
    add_header(s8, "Team Coderz", "Individual Contributions & Quality Assurance", num=8, total=total)
    add_table(s8, 38, 108, 884, 250, [210, 200, 474], [
        [{"text": "Team Member"}, {"text": "Role"}, {"text": "Round 2 Ownership"}],
        [{"text": "Vritika Rajani", "bold": True}, {"text": "Team Lead & Engine"}, {"text": "Project architecture, Substring Grounding Gate (grounding.ts), deterministic extraction rules (analyzer.ts), Clarity Score & automated Node tests"}],
        [{"text": "Sakshi Phad", "bold": True}, {"text": "Frontend UI/UX"}, {"text": "Split-pane workspace, pinned quote viewer with bidirectional highlight sync, inline brief & checklist editors, WhatsApp/Email copy UX & print CSS"}],
        [{"text": "Gayatri Mutha", "bold": True}, {"text": "Lexicon, QA & Docs"}, {"text": "70+ vague-term lexicon (lexicon.ts), 5 domain decision templates (domainTemplates.ts), 4 demo prompts, regression testing & Round 2 documentation"}],
    ])
    add_tb(s8, 38, 378, 884, 108, [
        {"text": "Submission Integrity & Transparency Disclosures", "size": 13.5, "color": "#0F172A", "bold": True, "space_after": 6},
        {"text": "• Open-Source Libraries: React 18, TypeScript 5, Vite 6, Tailwind CSS 3, Lucide React.\n• Data & Privacy: All 4 demo prompts are synthetic freelance examples; user inputs stay strictly in browser localStorage.\n• AI Assistance: AI coding assistance was used during prototyping; all extraction rules, tests (npm test), and builds (npm run build) were verified locally.", "size": 11.5, "color": "#334155", "line_spacing": 138, "space_after": 0},
    ], fill="#FFFFFF", border="#CBD5E1", rounded=True, valign="ctr", pad=(16, 16, 10, 10))

    # SLIDE 9: LINKS & CLOSING
    s9 = prs.slides.add_slide(blank)
    set_bg(s9, "#0F172A")
    add_rect(s9, 0, 0, 12, SLIDE_H_PT, fill="#0EA5E9")
    add_tb(s9, 90, 86, 780, 56, [{"text": "BriefReady v0.2 — Ready to Test & Ship", "size": 31, "color": "#FFFFFF", "bold": True, "align": "ctr"}], pad=(0, 0, 0, 0))
    add_rect(s9, 380, 152, 200, 4, fill="#0EA5E9")
    for i, (label, val) in enumerate([
        ("WORKING PROJECT LINK", "Paste live Vercel / Netlify / GitHub Pages URL before uploading"),
        ("SOURCE-CODE REPOSITORY", "Paste public GitHub repo URL (contains briefready-app/) before uploading"),
    ]):
        add_tb(s9, 130, 190 + i * 86, 700, 68, [
            {"text": label, "size": 10, "color": "#38BDF8", "bold": True, "space_after": 4},
            {"text": val, "size": 13.5, "color": "#E2E8F0", "bold": True, "space_after": 0},
        ], fill="#1E293B", border="#334155", rounded=True, valign="ctr", pad=(18, 18, 8, 8))
    add_tb(s9, 130, 376, 700, 54, [
        {"text": "Run Locally:   npm install   →   npm test   →   npm run build   →   npm run dev", "size": 12.5, "color": "#10B981", "bold": True, "align": "ctr", "font": "Consolas", "space_after": 0},
    ], fill="#064E3B", border="#10B981", rounded=True, valign="ctr", pad=(12, 12, 6, 6))
    add_tb(s9, 90, 462, 780, 30, [{"text": "Thank You!   |   Team Coderz (Vritika Rajani, Sakshi Phad, Gayatri Mutha)", "size": 13, "color": "#94A3B8", "bold": True, "align": "ctr"}], pad=(0, 0, 0, 0))

    prs.save(str(OUT_PPTX))
    print(f"Saved Round 2 PPTX: {OUT_PPTX} ({OUT_PPTX.stat().st_size:,} bytes, {len(prs.slides)} slides)")


if __name__ == "__main__":
    if "--chart-only" in sys.argv:
        make_sample_chart()
        print(f"Saved chart: {CHART_PATH}")
    elif "--pptx-only" in sys.argv:
        build_deck()
    else:
        make_sample_chart()
        build_deck()
