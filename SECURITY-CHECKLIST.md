# Security and copy-protection checklist

Tested on 20 December 2026 with headless Chrome against a local server. ✅ = tested and passing. ℹ️ = a limit of static hosting, explained honestly.

## How this site is built (why some attacks don't apply)

The website is static files on GitHub Pages. There is **no server code, no database and no SQL**, so SQL injection, database theft and server takeover have nothing to target.
The only things that change content are `data/tenants.xlsx` and `content/<id>.json`, and only someone who can write to the GitHub repository can change them.

## A. Injection and tampering

| # | Check | How it was tested | Result |
|---|---|---|---|
| 1 | Cross-site scripting (XSS) through Excel values | Added a customer whose name, tagline, email, address, city, areas and price contained `<script>`, `<img onerror>` and `<svg onload>` payloads | ✅ All shown as plain text. No script ran, no element was injected, no dialog fired |
| 2 | XSS through published admin content | `content/*.json` with script tags in text, `javascript:` button links, alt text breaking out of attributes | ✅ Text rendered literally. `javascript:` link refused, original link kept |
| 3 | Malicious media paths (path traversal / foreign files) | Media set to `../../../etc/passwd`, `https://evil…`, `javascript:`, `assets/../../x`, `data:` and `//evil` URLs | ✅ All refused. Only `assets/…` and `content/…` paths inside the site are accepted |
| 4 | Dangerous social and map links | `javascript:` Facebook link, Instagram link on another domain, `javascript:` Google Maps link | ✅ Refused or hidden. Only https links on the real platform's domain are used |
| 5 | Phone number tampering | `javascript:alert(3)` as a phone number | ✅ No link created (needs 8+ digits) |
| 6 | URL manipulation / poisoning (`?t=`) | `?t=<script>`, `?t=../../data/tenants`, `?t=AARANYA`, quotes, `#<img onerror>`, unknown ids | ✅ Strictly validated (`a-z 0-9 -`, 2–40 chars). Invalid values are ignored, unknown ids fall back to the default customer |
| 7 | Session storage poisoning | Set the stored tenant to `../../evil` in DevTools | ✅ Ignored, default customer shown |
| 8 | Theme / CSS injection | Accent colour set to `red;background:url(javascript:…)` | ✅ Refused. Only `#hex` colours are applied |
| 9 | Structured data breakout | `</script>` inside values written into JSON-LD | ✅ Written as text and `<` escaped |
| 10 | Content Security Policy | Every page has a CSP: scripts only from this site, no inline scripts (the 404 page uses one hash-pinned script), no plugins, a restricted list of frame, image and connect sources | ✅ No CSP violations in the console on any of the 82 pages |
| 11 | Clickjacking / re-skinning in another site's frame | Loaded the site inside an iframe on a different origin | ✅ Page stays blank inside foreign frames |
| 12 | Enquiry form abuse | `<` and `>` stripped, length limits, format checks. Nothing is sent to a server; it opens WhatsApp | ✅ |
| 13 | Changing content in Chrome DevTools | ℹ️ Anyone can edit what *their own* browser shows; this is true of every website. It changes nothing for other visitors, and cannot publish anything without the GitHub token | ✅ No effect on the live site |

## B. Admin dashboard

| # | Check | Result |
|---|---|---|
| 14 | Passwords stored only as SHA-256 hashes, salted with the website id | ✅ |
| 15 | Login throttling (5 wrong attempts, then 60 seconds wait) | ✅ |
| 16 | Wrong password rejected | ✅ |
| 17 | Admin page is `noindex`, blocked in robots.txt, and refuses to run inside a frame | ✅ |
| 18 | Edited text is applied as plain text only, never as HTML | ✅ |
| 19 | Publishing needs a GitHub token. The token is kept in the browser tab only and cleared on logout | ✅ |
| 20 | Publish flow (uploads, then content file, then removal of unused files) | ✅ Tested with a simulated GitHub API |
| 21 | ℹ️ **Know the limit:** on static hosting the login screen only keeps casual visitors out. The workbook, including password hashes, can be downloaded by anyone who knows its address. The real protection for publishing is the **GitHub token**. Use strong passwords (12+ characters), keep tokens private, and give each paying customer their own repository and token | Documented |

## C. Copy protection (deterrents)

| # | Measure | Result |
|---|---|---|
| 22 | **Licence lock:** pages render only on hosts listed in `site-config.js` (`*.github.io`, your domain, localhost) | ✅ Copies served from another domain show only a licence message |
| 23 | **Mirroring tools** (HTTrack, wget, "Save page as") produce `file://` copies | ✅ Opening a saved copy shows a blank page with a licence message |
| 24 | Right-click menu, image dragging, long-press save on iPhone, Ctrl/Cmd+S, Ctrl+U, Ctrl+P, F12 and Ctrl+Shift+I/J/C | ✅ Blocked (form fields still allow right-click) |
| 25 | Images protected by an invisible layer and `pointer-events:none`. Videos use `controlslist="nodownload"` and no picture-in-picture | ✅ |
| 26 | Demo watermark with the customer's name over every photo (`demo_watermark = yes`) | ✅ |
| 27 | Copying long text adds a source link | ✅ |
| 28 | `robots.txt` blocks AI crawlers (GPTBot, ClaudeBot, CCBot, Google-Extended, PerplexityBot, Bytespider…) and site-copying tools, plus `noai, noimageai` meta tags | ✅ Note that badly behaved bots can ignore robots.txt |
| 29 | ℹ️ **Honest limit:** anything a browser can display has already been downloaded to that browser, so a determined person with technical skills can still capture it, for example with screenshots or the network panel. These measures stop casual copying and make cloned copies break; no website can make copying impossible | Documented |

## D. Quality checks

| # | Check | Result |
|---|---|---|
| 30 | Broken internal links, CSS, JS and image paths across all HTML files | ✅ 0 broken |
| 31 | Console errors and failed requests on all 82 pages | ✅ 0 (the Google Map is blocked only in the test sandbox) |
| 32 | Horizontal scrolling at 320, 360, 375, 390, 393, 414, 430, 768, 820, 1024, 1280, 1366, 1440 and 1920 px | ✅ None (15 key page types × 14 widths, plus all 82 pages at 390 px) |
| 33 | Content hidden behind the fixed header | ✅ None |
| 34 | No image uses `loading="lazy"`; every image has width and height | ✅ |
| 35 | No external image domains in the HTML (all photos are local) | ✅ |
| 36 | Duplicate titles or meta descriptions | ✅ None |
| 37 | Exactly one `<h1>` per page | ✅ |
| 38 | Every JSON-LD block is valid JSON | ✅ |
| 39 | Mobile menu opens, locks background scroll, expands accordions, closes on Escape, link or close button, and restores scroll position and focus | ✅ |
| 40 | Desktop mega menu opens with keyboard (Enter, arrow keys), stays inside the screen, closes on Escape (focus returns) and on outside click | ✅ |
| 41 | Tenant switching (name, title, colours, fonts, menu, hidden sections, prices, WhatsApp link) and the tenant staying on every link | ✅ |
| 42 | Touch targets at least 40 px on mobile | ✅ |

## Before going live, please

- [ ] Change all sample passwords (`demo1234`, `owner1234`).
- [ ] Add your custom domain to `allowedHosts` in `assets/js/site-config.js`.
- [ ] Replace `YOUR-USERNAME/YOUR-REPO` in canonical tags, `sitemap.xml` and `robots.txt`.
- [ ] Put real phone numbers, addresses and social links in Excel. The samples are placeholders.
- [ ] Have a lawyer review the legal page templates.
- [ ] Give each paying customer their own repository and a fine-grained token limited to it.
- [ ] Don't put private information in the Excel *notes* column, because the workbook is public.
