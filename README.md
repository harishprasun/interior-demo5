# Aaranya Interiors – multi-customer interior design website

A premium, mobile-first interior design website built with plain **HTML5, CSS3 and vanilla JavaScript**.
It runs on **GitHub Pages** with no build step, server or database, and one copy serves many customers:
each customer gets a unique link, and the business details change automatically from an Excel sheet.

"Aaranya Interiors" is a placeholder business name. Every customer's real details come from `data/tenants.xlsx`.

---

## 1. What is included

| Area | Details |
|---|---|
| Pages | 84 HTML pages (81 in the sitemap): home, about, process, team and profile, testimonials, pricing, FAQ, service areas, contact, services index, 3 service hubs, 40 service pages (14 home, 13 office, 13 commercial), projects and 6 project pages, portfolio and 7 room galleries, gallery, blog and 4 guides, 6 legal pages (privacy, terms, cookies, disclaimer, refund and return, HTML sitemap), coming soon, 404, and the admin dashboard |
| Media | 123 Unsplash photos stored locally. Each has a desktop crop (1600×900, 16:9), a tablet crop (1024×768, 4:3) and a mobile crop (720×900, 4:5). Hero photos also have a tall phone crop (720×1280, 9:16). There are 2 showreels, each made in 16:9 and 9:16 versions |
| Multi-tenancy | `data/tenants.xlsx`, one row per customer. Links look like `yoursite/?t=customer-id` or `yoursite/t/customer-id` |
| Admin | `/admin/`: a visual click-to-edit editor with per-section undo and redo (3 steps), section on/off switches, a theme and font editor, business details, media upload with size checks and auto-crop, quota meters, menu visibility and Publish to GitHub |
| SEO | Unique titles and descriptions, canonical tags, Open Graph and Twitter cards, LocalBusiness and ProfessionalService, Breadcrumb, FAQ and Article schema, `sitemap.xml`, `robots.txt`, breadcrumbs, internal links between related services |
| Protection | Licence lock (renders only on your domains), anti-framing, right-click, drag, save and view-source shortcuts blocked, demo watermark, AI crawlers and site copiers blocked in robots.txt. See `SECURITY-CHECKLIST.md` |

## 2. Folder structure

```text
index.html                 home page
about/ process/ team/ testimonials/ pricing/ faq/ service-areas/ contact/
services/                  services index, 3 hubs and 40 service pages
projects/  portfolio/  gallery/  blog/
privacy-policy/ terms-and-conditions/ cookie-policy/ disclaimer/ refund-and-return-policy/ sitemap/
coming-soon/  404.html
admin/                     site editor (noindex)
assets/
  css/   styles.css  responsive.css  admin.css  admin-frame.css
  js/    site-config.js  guard.js  xlsx.js  tenant.js  navigation.js  gallery.js  main.js  admin.js
  images/  fonts/  video/
data/
  tenants.xlsx             customer configuration (edit this)
  services.json            all service information
  image-manifest.json      which image belongs to which service, plus crop sizes
  pages.json               page list used by the admin editor
content/                   published edits per customer (written by the admin Publish button)
tools/                     optional generator scripts (not needed to run the site)
sitemap.xml  robots.txt  .nojekyll  IMAGE-CREDITS.md  SECURITY-CHECKLIST.md
```

## 3. Publish on GitHub Pages

1. Create a repository and upload **the contents** of this folder (not the folder itself).
2. Go to **Settings → Pages**, choose *Deploy from a branch*, branch `main`, folder `/ (root)`.
3. Your site will be at `https://YOUR-USERNAME.github.io/YOUR-REPO/`. The site works inside a repository sub-folder, because every link is relative.
4. Open `assets/js/site-config.js` and add your custom domain to `allowedHosts` if you use one. `*.github.io` is already allowed.
5. Replace `https://YOUR-USERNAME.github.io/YOUR-REPO/` in `sitemap.xml`, `robots.txt` and the canonical tags. You can run `python3 tools/build.py` after changing `SITE_URL` at the top of `tools/build.py`, or use find-and-replace.

> **Testing on your computer:** the licence lock deliberately stops the site rendering from `file://`, which is how mirroring tools save copies.
> To preview locally, run a tiny server in the folder (`python3 -m http.server 8080`) and open `http://localhost:8080/`.

## 4. Add a customer (multi-tenancy)

1. Open `data/tenants.xlsx` and add a row on the **Tenants** sheet. The **Help** sheet explains each column.
2. `tenant_id` becomes the customer's link: `https://…/YOUR-REPO/?t=kovai-living`, or the shorter `https://…/YOUR-REPO/t/kovai-living`.
3. Commit the workbook. The site reads the Excel file directly in the browser, so nothing needs converting.
4. Useful columns:
   * `visible_pages` decides which menu items this demo shows. Use `all`, or a list such as `about, projects, gallery, services/home-interior, faq`. To hide something from "all", prefix it with `-`: `all, -blog, -team`.
   * `hidden_sections` hides home sections by default, for example `home.pricing, home.insta`.
   * `theme_preset` takes a row from the **Themes** sheet. All colours and fonts live there, and you can add your own presets.
   * `demo_watermark` set to `yes` overlays the business name on photos.
   * `demo_expires` is a date after which the demo link stops working.
   * `status` set to `inactive` switches a customer's link off.
   * `stat_projects`, `stat_years` and `stat_cities` are shown only when you enter real numbers.
   * `quota_images`, `quota_videos` and `quota_mb` override the default 200 images, 30 videos and 1 GB.

Three sample customers are included: `aaranya` (default), `kovai-living` (home interiors only, emerald theme) and `madurai-studio` (serif fonts, indigo theme).

## 5. Admin dashboard (for your customers)

Open `https://…/YOUR-REPO/admin/?t=customer-id`.

* **Sample logins:** website id `aaranya`, `kovai-living` or `madurai-studio`, with password `demo1234`.
  The owner password (you, any customer) is `owner1234`. **Change all of these before going live.**
  Use *Create a password hash* on the login screen and paste the result into `admin_password_sha256`
  (or `owner_password_sha256` on the Settings sheet).
* **Edit like Elementor:** click any heading, paragraph, button, image or video in the live preview. Text can be typed straight into the page. Switch between Phone, Tablet and Laptop previews.
* **Sections:** turn any section on or off. Each section has its own undo and redo history of up to 3 steps. Business details, theme and menu have their own history too.
* **Images:** upload one photo and the editor shows the exact sizes needed for desktop, tablet and mobile. It crops all three for you, with sliders to move the crop. Photos that are too small or the wrong shape get a clear message and a fix (Canva, Squoosh, phone crop tool).
* **Videos:** desktop (16:9, 1280×720) and mobile (9:16, 720×1280) versions are checked for shape, size, length and file size. The fix instructions cover HandBrake, CapCut and ffmpeg.
* **Quota:** meters show images out of 200, videos out of 30 and storage out of 1 GB. Uploads beyond the plan are blocked with a "billed extra" message.
* **Theme:** presets, 10 colour pickers, heading and body fonts, and a live contrast checker.
* **Menu (owner only):** tick which pages each demo shows.
* **Publish:** saves to the GitHub repository using the customer's own token, and the live site updates in about a minute. Changes are kept in the browser until published. *Download changes* and *Import changes* work as a backup, or as a way to send edits to you.

### Creating a GitHub token for Publish
GitHub → Settings → Developer settings → **Fine-grained tokens** → *Generate new token* →
Repository access: **Only select repositories** (this site) → Permissions: **Contents: Read and write**.
Give this token only to the customer who owns that repository.

> **Important:** a GitHub token gives write access to the whole repository. If several customers share one repository, any of them could edit the others' files.
> For paying customers, give each one **their own copy of the repository** (use *Use this template* or a fork).
> One shared repository is fine for your own demos.

## 6. Storage limits (please read)

GitHub recommends repositories stay under **1 GB** and blocks files over **100 MB**. One shared repository therefore cannot hold 1 GB of media for every customer.
Give each customer their own repository (recommended), or later move media to an external store such as Cloudflare R2 or Cloudinary.
The admin dashboard counts each customer's own uploads against their quota. The built-in demo photos are not counted.

## 7. Contact form

The form never pretends to send email. It writes a neat WhatsApp message and opens WhatsApp, and phone, email and WhatsApp buttons work immediately.
To also receive form submissions by email, create a free form at formspree.io and put its URL in `formEndpoint` in `assets/js/site-config.js`.

## 8. Editing page copy for all customers

Page text lives in `tools/content.py`. Change it and run `python3 tools/build.py` (Python 3.8+, no packages needed) to regenerate every page, `sitemap.xml`, `services.json` and `image-manifest.json`.
`python3 tools/make_excel.py` recreates a fresh sample workbook. **It overwrites `data/tenants.xlsx`**, so back the file up first.

## 9. Requirements I resolved differently (and why)

* **Lazy loading:** the brief asked for it in one place and banned it in another. Images load eagerly (`loading="eager"`) with explicit sizes, and phones download small mobile crops through `<picture>`, which keeps mobile fast.
* **Image sources:** no image website of your own was provided, so freely licensed Unsplash photos are stored locally (see `IMAGE-CREDITS.md` and `data/image-manifest.json`). There was no exact photo for pooja units, HVAC or fire safety, so the closest matches are used and noted in the manifest.
* **Testimonials, awards and counts:** no reviews or figures were supplied, so testimonials are clearly marked *Sample review* placeholders, and stats stay hidden until real numbers are entered.
* **Opening `index.html` directly:** this conflicts with the anti-copy lock, which blanks `file://` copies on purpose. Use the local server described above.
* **ZIP name:** "petclinic" in the brief looked like a copy-paste slip, so the ZIP is named `aaranya-interiors-interior-static-site.zip`.

## 10. Credits

Photography: Unsplash (Unsplash License). Fonts: Figtree, Barlow Semi Condensed, Playfair Display, Cormorant Garamond, DM Sans, Jost and Marcellus (SIL Open Font License), self-hosted.
Icons and patterns are original SVG.
