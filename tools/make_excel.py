#!/usr/bin/env python3
"""Creates data/tenants.xlsx, the customer configuration workbook. Run once; afterwards edit the
workbook in Excel and commit it. The website reads it directly (no conversion step)."""
import hashlib, os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
def pw(tenant, p): return hashlib.sha256(f"{tenant}:{p}".encode()).hexdigest()

COLS = [
 ("tenant_id","Unique id used in the customer's URL: lowercase letters, numbers and hyphens (e.g. kovai-living). URL: yoursite/?t=kovai-living or yoursite/t/kovai-living"),
 ("status","active or inactive. Inactive customers see a 'preview not active' message."),
 ("business_name","Business name shown in header, footer, titles"),
 ("tagline","Short tagline under the logo"),
 ("designer_name","Lead designer's name"),
 ("phone","Phone number with country code, e.g. +91 98xxx xxxxx (format the cell as Text)"),
 ("whatsapp","WhatsApp number with country code. Leave blank to use phone"),
 ("email","Email address"),
 ("address","Full studio address"),
 ("city","City"),
 ("state","State"),
 ("pincode","PIN code"),
 ("areas","Areas served, comma separated"),
 ("hours","Working hours text"),
 ("google_maps_url","Google Maps share link for the 'Open in Google Maps' buttons"),
 ("map_query","What the embedded map should show (business name + address). Blank = address"),
 ("facebook","Facebook page URL (https://...)"),
 ("instagram","Instagram URL"),
 ("youtube","YouTube channel URL"),
 ("pinterest","Pinterest URL"),
 ("linkedin","LinkedIn URL"),
 ("showreel_youtube","Optional 11-character YouTube video id for the signature showreel. Blank = built-in video"),
 ("theme_preset","Name of a row in the Themes sheet"),
 ("visible_pages","Menu items to show. 'all', or a comma list such as: about, projects, gallery, services/home-interior, services/home-interior/modular-kitchen. Prefix with - to hide, e.g. all, -blog"),
 ("hidden_sections","Optional comma list of section ids to hide by default, e.g. home.pricing, home.insta"),
 ("stat_projects","Optional real number for the trust strip, e.g. 120+ (leave blank to hide)"),
 ("stat_years","Optional years in practice"),
 ("stat_cities","Optional number of cities served"),
 ("price_1bhk","Starting price text, e.g. ₹2.5 L"),
 ("price_2bhk","Starting price text"),
 ("price_3bhk","Starting price text"),
 ("demo_watermark","yes = show a faint name watermark on photos (recommended for demos)"),
 ("demo_expires","Optional date (YYYY-MM-DD) after which the demo stops showing"),
 ("admin_password_sha256","Password hash for the admin dashboard. Generate it in admin > 'Password tool'. Default for the samples: demo1234"),
 ("github_repo","Where this customer's admin 'Publish' button saves: owner/repo (branch main). Blank = download only"),
 ("quota_images","Optional: images allowed for this customer (default 200)"),
 ("quota_videos","Optional: videos allowed (default 30)"),
 ("quota_mb","Optional: storage in MB (default 1024)"),
 ("notes","Notes. WARNING: this workbook is publicly downloadable from the website, so never put private information here"),
]
ROWS = [
 dict(tenant_id="aaranya", status="active", business_name="Aaranya Interiors", tagline="Spaces shaped around you", designer_name="Lead Designer",
      phone="+91 90000 00000", whatsapp="+91 90000 00000", email="hello@example.com", address="Studio address, Chennai, Tamil Nadu", city="Chennai", state="Tamil Nadu", pincode="600001",
      areas="Chennai, OMR, ECR, Anna Nagar, Velachery, Tambaram, Porur, Adyar", hours="Mon to Sat, 10 am to 7 pm", google_maps_url="", map_query="Chennai, Tamil Nadu",
      facebook="", instagram="", youtube="", pinterest="", linkedin="", showreel_youtube="", theme_preset="Terracotta Ivory", visible_pages="all", hidden_sections="",
      stat_projects="", stat_years="", stat_cities="", price_1bhk="₹2.5 L", price_2bhk="₹4.5 L", price_3bhk="₹6.5 L", demo_watermark="yes", demo_expires="",
      admin_password_sha256=pw("aaranya","demo1234"), github_repo="", notes="Default demo"),
 dict(tenant_id="kovai-living", status="active", business_name="Kovai Living Spaces", tagline="Interiors for modern Kovai homes", designer_name="Lead Designer",
      phone="+91 90000 00001", whatsapp="+91 90000 00001", email="studio@example.com", address="Studio address, Coimbatore, Tamil Nadu", city="Coimbatore", state="Tamil Nadu", pincode="641001",
      areas="Coimbatore, RS Puram, Saibaba Colony, Peelamedu, Saravanampatti, Singanallur", hours="Mon to Sat, 9.30 am to 6.30 pm", google_maps_url="", map_query="Coimbatore, Tamil Nadu",
      facebook="", instagram="", youtube="", pinterest="", linkedin="", showreel_youtube="", theme_preset="Emerald Brass", visible_pages="about, projects, gallery, services/home-interior, faq, pricing, testimonials", hidden_sections="home.insta",
      stat_projects="", stat_years="", stat_cities="", price_1bhk="₹2.2 L", price_2bhk="₹3.9 L", price_3bhk="₹5.8 L", demo_watermark="yes", demo_expires="",
      admin_password_sha256=pw("kovai-living","demo1234"), github_repo="", notes="Sample second customer: home interiors only, emerald theme"),
 dict(tenant_id="madurai-studio", status="active", business_name="Meenakshi Design House", tagline="Heritage meets modern", designer_name="Lead Designer",
      phone="+91 90000 00002", whatsapp="", email="design@example.com", address="Studio address, Madurai, Tamil Nadu", city="Madurai", state="Tamil Nadu", pincode="625001",
      areas="Madurai, KK Nagar, Anna Nagar Madurai, Thirunagar", hours="Mon to Sat, 10 am to 7 pm", google_maps_url="", map_query="Madurai, Tamil Nadu",
      facebook="", instagram="", youtube="", pinterest="", linkedin="", showreel_youtube="", theme_preset="Indigo Saffron", visible_pages="all, -blog, -team", hidden_sections="",
      stat_projects="", stat_years="", stat_cities="", price_1bhk="", price_2bhk="₹4 L", price_3bhk="₹6 L", demo_watermark="yes", demo_expires="",
      admin_password_sha256=pw("madurai-studio","demo1234"), github_repo="", notes="Sample third customer: serif fonts, indigo theme"),
]
THEMES = [
 ("Terracotta Ivory","#f5efe6","#fffdf9","#ece3d4","#1c1915","#62594f","#b4532a","#ffffff","#c9a46a","#1c1915","#f5efe6","Barlow Semi Condensed","Figtree"),
 ("Emerald Brass","#f3f1ea","#fffef9","#e4e6dc","#15201b","#55605a","#1f5c4a","#ffffff","#c2a15a","#11201a","#eef0e8","Barlow Semi Condensed","Figtree"),
 ("Charcoal Sand","#f2eee8","#ffffff","#e6dfd4","#18181a","#5e5b57","#8a6a43","#ffffff","#d0b48a","#18181a","#f2eee8","Jost","DM Sans"),
 ("Indigo Saffron","#f6f2ea","#fffdf8","#e9e2f0","#1b1d33","#5a5b70","#d0782a","#1b1d33","#e3b35a","#1b1d33","#f6f2ea","Playfair Display","Figtree"),
 ("Blush Walnut","#f8f1ee","#fffcfb","#f0e2dd","#2a1d19","#6e5c56","#9c5b4a","#ffffff","#c99b7d","#2a1d19","#f8f1ee","Cormorant Garamond","DM Sans"),
]
def build():
    wb = Workbook()
    hfill = PatternFill("solid", fgColor="1C1915"); hfont = Font(bold=True, color="F5EFE6")
    ws = wb.active; ws.title = "Tenants"
    ws.append([c for c, _ in COLS])
    for r in ROWS: ws.append([r.get(c, "") for c, _ in COLS])
    for i, (c, help_) in enumerate(COLS, 1):
        cell = ws.cell(1, i); cell.fill = hfill; cell.font = hfont
        ws.column_dimensions[cell.column_letter].width = max(14, min(40, len(c) + 6))
        for rr in range(2, 200): ws.cell(rr, i).number_format = "@"
    ws.freeze_panes = "B2"
    dv = DataValidation(type="list", formula1='"active,inactive"', allow_blank=True); ws.add_data_validation(dv); dv.add("B2:B500")
    dv2 = DataValidation(type="list", formula1='"yes,no"', allow_blank=True); ws.add_data_validation(dv2); dv2.add("AF2:AF500")
    dv3 = DataValidation(type="list", formula1="=Themes!$A$2:$A$50", allow_blank=True); ws.add_data_validation(dv3); dv3.add("W2:W500")
    t = wb.create_sheet("Themes")
    t.append(["name","bg","surface","tint","ink","muted","accent","accent_ink","brass","dark","dark_ink","font_heading","font_body"])
    for row in THEMES: t.append(list(row))
    for i in range(1, 14): t.cell(1, i).fill = hfill; t.cell(1, i).font = hfont; t.column_dimensions[t.cell(1, i).column_letter].width = 18
    s = wb.create_sheet("Settings")
    s.append(["key","value","help"])
    for row in [("owner_password_sha256", pw("owner","owner1234"), "Your own (website owner) admin password hash. Lets you log in to any customer and change menu visibility and quotas. Default: owner1234. CHANGE IT."),
                ("default_tenant","aaranya","Shown when the URL has no customer id")]:
        s.append(list(row))
    for i in range(1, 4): s.cell(1, i).fill = hfill; s.cell(1, i).font = hfont
    s.column_dimensions["A"].width = 26; s.column_dimensions["B"].width = 70; s.column_dimensions["C"].width = 90
    h = wb.create_sheet("Help")
    h.append(["column","what to enter"])
    for c, help_ in COLS: h.append([c, help_])
    h.column_dimensions["A"].width = 26; h.column_dimensions["B"].width = 120
    for row in h.iter_rows(min_row=2):
        row[1].alignment = Alignment(wrap_text=True)
    os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
    wb.save(os.path.join(ROOT, "data", "tenants.xlsx"))
    print("wrote data/tenants.xlsx")
if __name__ == "__main__": build()
