#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Static site generator. Run from the repository root:  python3 tools/build.py
Writes every HTML page, data/services.json, data/image-manifest.json, sitemap.xml, robots.txt and 404.html.
The generated site is plain HTML/CSS/JS and needs no build step on GitHub Pages; this script only exists
so the 85+ pages stay consistent when copy changes."""
import json, os, re, sys, html, hashlib, base64, datetime
sys.path.insert(0, os.path.dirname(__file__))
from content import *
from icons import sprite

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SITE_URL = "https://harishprasun.github.io/interior-demo5/"   # canonical placeholder, see README
TODAY = datetime.date.today().isoformat()
D = dict(business_name="Aaranya Interiors", tagline="Spaces shaped around you", city="Chennai", state="Tamil Nadu",
         phone="+91 90000 00000", email="hello@example.com", designer_name="Lead Designer",
         address="Studio address, Chennai, Tamil Nadu", areas="Chennai, OMR, ECR, Anna Nagar, Velachery, Tambaram")

MAN = json.load(open(os.path.join(os.path.dirname(__file__), 'manifest_raw.json')))
IMG = {m['slug']: m for m in MAN}
def imgs_for(tags, n, offset=0, exclude=()):
    pool = [m['slug'] for m in MAN if any(t in m['categories'] for t in tags) and m['slug'] not in exclude]
    if not pool: return []
    return [pool[(offset + i) % len(pool)] for i in range(min(n, len(pool)))]

esc = lambda s: html.escape(str(s), quote=True)
def fill(s): return re.sub(r'\{(\w+)\}', lambda m: D.get(m.group(1), m.group(0)), s)
def T(key, text, tag='p', cls='', extra=''):
    t = f' data-t="{esc(text)}"' if '{' in text else ''
    c = f' class="{cls}"' if cls else ''
    return f'<{tag}{c} data-k="{key}"{t}{extra}>{esc(fill(text))}</{tag}>'
def icon(n, cls='ic'): return f'<svg class="{cls}" aria-hidden="true" focusable="false"><use href="{{P}}assets/images/icons.svg#{n}"/></svg>'

SLOTS = {  # required dimensions per media slot (also used by the admin uploader)
 'hero': {'d': [1600, 900], 't': [1024, 768], 'm': [720, 900], 'p': [720, 1280]},
 'wide': {'d': [1600, 900], 't': [1024, 768], 'm': [720, 900]},
 'card': {'t': [1024, 768], 'm': [720, 900]},
}
def pic(slug, key, slot='card', alt=None, cls='media', priority=False):
    m = IMG[slug]; v = m['variants']; a = esc(alt if alt is not None else m['alt'])
    src = []
    if slot in ('hero', 'wide'):
        src.append(f'<source media="(min-width:1024px)" srcset="{{P}}{v["d"]["file"]}" width="1600" height="900">')
    src.append(f'<source media="(min-width:768px)" srcset="{{P}}{v["t"]["file"]}" width="1024" height="768">')
    mob = v['p'] if (slot == 'hero' and 'p' in v) else v['m']
    fp = ' fetchpriority="high"' if priority else ''
    return (f'<picture class="{cls}" data-img="{key}" data-slot="{slot}">' + ''.join(src) +
            f'<img src="{{P}}{mob["file"]}" width="{mob["width"]}" height="{mob["height"]}" alt="{a}" loading="eager" decoding="async"{fp}></picture>')

# ------------------------------------------------------------------ navigation model
def svc_path(g, s): return f"services/{g['slug']}/{s['slug']}/"
ABOUT_MENU = [("about/", "About Us"), ("process/", "Our Process"), ("team/", "Our Team"), ("testimonials/", "Testimonials"),
              ("pricing/", "Pricing"), ("faq/", "FAQ"), ("blog/", "Blog"), ("service-areas/", "Service Areas")]
CONTACT_MENU = [("contact/", "Contact Us"), ("privacy-policy/", "Privacy Policy"), ("terms-and-conditions/", "Terms & Conditions"), ("sitemap/", "Sitemap")]
def key_of(path): return path.strip('/') or 'home'

def header():
    megas = []
    for g in GROUPS:
        items = ''.join(f'<li data-page="{key_of(svc_path(g,s))}"><a href="{{P}}{svc_path(g,s)}">{icon(s["icon"])}<span>{esc(s["name"])}</span></a></li>' for s in g['services'])
        hero = IMG[g['hero']]['variants']['t']['file']
        megas.append(f'''<li class="nav__item has-mega" data-page="services/{g['slug']}">
 <button class="nav__trigger" type="button" aria-expanded="false" aria-controls="mega-{g['slug']}">{esc(g['name'])}{icon('chevron','ic ic--chev')}</button>
 <div class="mega" id="mega-{g['slug']}" hidden>
  <div class="mega__in">
   <a class="mega__feature" href="{{P}}services/{g['slug']}/"><img src="{{P}}{hero}" width="1024" height="768" alt="" loading="eager" decoding="async"><span class="mega__ftxt"><span class="eyebrow">Explore</span><strong>{esc(g['name'])}</strong><span class="mega__more">View all services {icon('arrow')}</span></span></a>
   <ul class="mega__grid">{items}</ul>
  </div>
 </div></li>''')
    def drop(label, key, items, id_):
        lis = ''.join(f'<li data-page="{key_of(p)}"><a href="{{P}}{p}">{esc(n)}</a></li>' for p, n in items)
        return f'''<li class="nav__item has-drop" data-page="{key}"><button class="nav__trigger" type="button" aria-expanded="false" aria-controls="drop-{id_}">{label}{icon('chevron','ic ic--chev')}</button><ul class="drop" id="drop-{id_}" hidden>{lis}</ul></li>'''
    desk = (f'<li class="nav__item" data-page="home"><a class="nav__link" href="{{P}}">Home</a></li>' +
            drop('About Us', 'about', ABOUT_MENU, 'about') + ''.join(megas) +
            '<li class="nav__item" data-page="projects"><a class="nav__link" href="{P}projects/">Projects</a></li>'
            '<li class="nav__item" data-page="gallery"><a class="nav__link" href="{P}gallery/">Gallery</a></li>' +
            drop('Contact Us', 'contact', CONTACT_MENU, 'contact'))
    # mobile drawer
    def acc(label, id_, inner, key, ic):
        return f'''<li data-page="{key}"><button class="acc__btn" type="button" aria-expanded="false" aria-controls="dr-{id_}">{icon(ic)}<span>{label}</span>{icon('plus','ic ic--plus')}</button><ul class="acc__panel" id="dr-{id_}" hidden>{inner}</ul></li>'''
    dr = f'<li data-page="home"><a class="dr__link" href="{{P}}">{icon("home")}<span>Home</span></a></li>'
    dr += acc('About Us', 'about', ''.join(f'<li data-page="{key_of(p)}"><a href="{{P}}{p}">{esc(n)}</a></li>' for p, n in ABOUT_MENU), 'about', 'user')
    for g in GROUPS:
        inner = f'<li data-page="services/{g["slug"]}"><a class="acc__all" href="{{P}}services/{g["slug"]}/">All {esc(g["name"])}</a></li>'
        inner += ''.join(f'<li data-page="{key_of(svc_path(g,s))}"><a href="{{P}}{svc_path(g,s)}">{icon(s["icon"])}{esc(s["name"])}</a></li>' for s in g['services'])
        dr += acc(g['name'], g['slug'], inner, f'services/{g["slug"]}', g['icon'])
    dr += f'<li data-page="projects"><a class="dr__link" href="{{P}}projects/">{icon("cube")}<span>Projects</span></a></li>'
    dr += f'<li data-page="gallery"><a class="dr__link" href="{{P}}gallery/">{icon("grid")}<span>Gallery</span></a></li>'
    dr += acc('Contact Us', 'contact', ''.join(f'<li data-page="{key_of(p)}"><a href="{{P}}{p}">{esc(n)}</a></li>' for p, n in CONTACT_MENU), 'contact', 'phone')
    return f'''<a class="skip" href="#main">Skip to content</a>
<header class="hdr" id="top" data-section="global.header" data-label="Header and menu">
 <div class="hdr__in">
  <a class="brand" href="{{P}}" aria-label="Home">{LOGO}<span class="brand__txt"><span class="brand__name" data-b="business_name">{esc(D['business_name'])}</span><span class="brand__tag" data-b="tagline">{esc(D['tagline'])}</span></span></a>
  <nav class="nav" aria-label="Main"><ul class="nav__list">{desk}</ul></nav>
  <a class="btn btn--accent hdr__cta" href="{{P}}contact/#book" data-k="global.header.cta" data-lk="global.header.cta">Book a Visit</a>
  <button class="burger" type="button" aria-expanded="false" aria-controls="drawer" aria-label="Open menu"><span></span><span></span><span></span></button>
 </div>
</header>
<div class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="Menu" hidden>
 <div class="drawer__head">{LOGO}<span class="brand__name" data-b="business_name">{esc(D['business_name'])}</span><button class="drawer__close" type="button" aria-label="Close menu">{icon('close')}</button></div>
 <nav aria-label="Mobile"><ul class="dr">{dr}</ul></nav>
 <div class="drawer__foot"><a class="btn btn--accent btn--block" href="#" data-href="wa">{icon('whatsapp')} WhatsApp us</a><a class="btn btn--ghost btn--block" href="tel:" data-href="tel">{icon('phone')} <span data-b="phone">{esc(D['phone'])}</span></a></div>
</div>'''

LOGO = ('<svg class="brand__mark" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><path d="M20 2 38 20 20 38 2 20Z" fill="none" stroke="currentColor" stroke-width="1.5"/>'
        '<path d="M12 30V20a8 8 0 0 1 16 0v10" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M16 30v-9a4 4 0 0 1 8 0v9" fill="var(--c-accent)" opacity=".85"/></svg>')

def footer():
    svc = ''.join(f'<li data-page="services/{g["slug"]}"><a href="{{P}}services/{g["slug"]}/">{esc(g["name"])}</a></li>' for g in GROUPS)
    svc += ''.join(f'<li data-page="{key_of(svc_path(GROUPS[0],s))}"><a href="{{P}}{svc_path(GROUPS[0],s)}">{esc(s["name"])}</a></li>' for s in HOME_SERVICES[7:9] + HOME_SERVICES[1:2])
    comp = ''.join(f'<li data-page="{key_of(p)}"><a href="{{P}}{p}">{esc(n)}</a></li>' for p, n in ABOUT_MENU[:6] + [("projects/", "Projects"), ("gallery/", "Gallery")])
    legal = ''.join(f'<li><a href="{{P}}{k}/">{esc(v[0])}</a></li>' for k, v in LEGAL.items()) + '<li><a href="{P}sitemap/">Sitemap</a></li>'
    soc = ''.join(f'<a class="soc" href="#" data-href="{s}" aria-label="{s.title()}" hidden>{icon(s)}</a>' for s in ['facebook', 'instagram', 'youtube', 'pinterest', 'linkedin'])
    return f'''<footer class="ftr" data-section="global.footer" data-label="Footer">
 <div class="ftr__pat" aria-hidden="true"></div>
 <div class="wrap ftr__top">
  <div class="ftr__brand"><a class="brand brand--light" href="{{P}}">{LOGO}<span class="brand__txt"><span class="brand__name" data-b="business_name">{esc(D['business_name'])}</span><span class="brand__tag" data-b="tagline">{esc(D['tagline'])}</span></span></a>
   {T('global.footer.about', 'Interior design and turnkey execution for homes, offices and commercial spaces across {city} and {state}.', 'p', 'ftr__about')}
   <div class="ftr__soc">{soc}</div></div>
  <div><h2 class="ftr__h">Services</h2><ul class="ftr__list">{svc}</ul></div>
  <div><h2 class="ftr__h">Company</h2><ul class="ftr__list">{comp}</ul></div>
  <div><h2 class="ftr__h">Legal</h2><ul class="ftr__list">{legal}</ul></div>
  <div class="ftr__contact"><h2 class="ftr__h">Visit or call</h2>
   <p><a href="#" data-href="map">{icon('pin')}<span data-b="address">{esc(D['address'])}</span></a></p>
   <p><a href="tel:" data-href="tel">{icon('phone')}<span data-b="phone">{esc(D['phone'])}</span></a></p>
   <p><a href="mailto:" data-href="mail">{icon('mail')}<span data-b="email">{esc(D['email'])}</span></a></p>
   <p class="ftr__hours">{icon('clock')}<span data-b="hours">Mon to Sat, 10 am to 7 pm</span></p></div>
 </div>
 <div class="wrap ftr__bot"><p>&copy; <span data-year>{TODAY[:4]}</span> <span data-b="business_name">{esc(D['business_name'])}</span>. All rights reserved.</p><p><a href="{{P}}sitemap/">Sitemap</a> · <a href="{{P}}privacy-policy/">Privacy</a> · <a href="{{P}}cookie-policy/">Cookies</a></p></div>
</footer>
<div class="dock" data-section="global.dock" data-label="Call and WhatsApp buttons">
 <a class="dock__btn dock__call" href="tel:" data-href="tel" aria-label="Call us">{icon('phone')}<span>Call</span></a>
 <a class="dock__btn dock__wa" href="#" data-href="wa" aria-label="Chat on WhatsApp">{icon('whatsapp')}<span>WhatsApp</span></a>
 <a class="dock__btn dock__book" href="{{P}}contact/#book">{icon('calendar')}<span>Book</span></a>
</div>
<dialog class="lb" aria-label="Image viewer"><button class="lb__close" type="button" aria-label="Close">{icon('close')}</button><button class="lb__nav lb__prev" type="button" aria-label="Previous image">{icon('arrow')}</button><figure><img alt="" src="data:," width="1600" height="900"><figcaption></figcaption></figure><button class="lb__nav lb__next" type="button" aria-label="Next image">{icon('arrow')}</button></dialog>'''

CSP = ("default-src 'self'; script-src 'self'{extra}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://images.unsplash.com https://raw.githubusercontent.com; "
       "media-src 'self' blob: https://raw.githubusercontent.com; font-src 'self'; frame-src https://www.google.com https://maps.google.com https://www.youtube-nocookie.com https://player.vimeo.com; "
       "connect-src 'self' https://api.github.com https://formspree.io; form-action 'self' https://formspree.io; base-uri 'self'; object-src 'none'")

PAGES = []  # (path, title, desc, priority)
def page(path, title, desc, body, crumbs=None, ld=None, og=None, cls='', robots='index,follow', sitemap=True, admin=False):
    depth = 0 if path in ('', '404.html') else path.strip('/').count('/') + 1
    P = '../' * depth
    key = key_of(path) if path != '404.html' else '404'
    og = og or 'living-arched-windows'
    url = SITE_URL + path
    t_full = f"{title} | {{business_name}}" if path else f"{{business_name}} | Interior Designers in {{city}}"
    bc = ''
    lds = []
    if crumbs:
        items = [('', 'Home')] + crumbs
        bc = '<nav class="crumbs" aria-label="Breadcrumb"><ol>' + ''.join(
            (f'<li><a href="{P}{p}">{esc(n)}</a></li>' if i < len(items) - 1 else f'<li aria-current="page">{esc(n)}</li>')
            for i, (p, n) in enumerate(items)) + '</ol></nav>'
        lds.append({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": n, "item": SITE_URL + p} for i, (p, n) in enumerate(items)]})
    if ld: lds += ld if isinstance(ld, list) else [ld]
    if bc and not cls.startswith('home'):
        body = body.replace('</section>', f'</section><div class="wrap crumbs-wrap">{bc}</div>', 1)
    if re.search(r'class="(ph|hero|soon)"', body[:600]): cls = (cls + ' has-hero').strip()
    ldhtml = ''.join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>' for x in lds)
    biz = f'<script type="application/ld+json" id="ld-business">{json.dumps(business_ld(), ensure_ascii=False)}</script>'
    ogimg = SITE_URL + IMG[og]['variants']['d']['file']
    scripts = ''.join(f'<script defer src="{P}assets/js/{s}.js"></script>' for s in ['xlsx', 'tenant', 'navigation', 'gallery', 'main'])
    out = f'''<!doctype html>
<html lang="en-IN" class="no-js" data-page="{key}" data-root="{P or './'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="{CSP.format(extra='')}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title data-t="{esc(t_full)}">{esc(fill(t_full))}</title>
<meta name="description" content="{esc(fill(desc))}" data-t="{esc(desc)}">
<meta name="robots" content="{robots}, max-image-preview:large">
<meta name="robots" content="noai, noimageai">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website"><meta property="og:locale" content="en_IN">
<meta property="og:title" content="{esc(fill(t_full))}" data-t="{esc(t_full)}"><meta property="og:description" content="{esc(fill(desc))}" data-t="{esc(desc)}">
<meta property="og:url" content="{url}"><meta property="og:image" content="{ogimg}"><meta property="og:image:width" content="1600"><meta property="og:image:height" content="900">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(fill(t_full))}" data-t="{esc(t_full)}"><meta name="twitter:description" content="{esc(fill(desc))}" data-t="{esc(desc)}"><meta name="twitter:image" content="{ogimg}">
<meta name="theme-color" content="#1c1915">
<link rel="icon" href="{P}assets/images/favicon.svg" type="image/svg+xml">
<link rel="preload" href="{P}assets/fonts/figtree.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="{P}assets/fonts/barlow-sc-500.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{P}assets/css/styles.css">
<link rel="stylesheet" href="{P}assets/css/responsive.css">
<script src="{P}assets/js/site-config.js"></script>
<script src="{P}assets/js/guard.js"></script>
{scripts}
{biz}{ldhtml}
</head>
<body class="{cls}">
<div class="lock-msg" aria-hidden="true">This design is licensed for viewing on its official address only.</div>
{header()}
<main id="main" tabindex="-1">
{body}
</main>
{footer()}
</body>
</html>'''
    out = out.replace('{P}', P)
    tel = '+91' + re.sub(r'\D', '', D['phone'])[-10:]
    out = (out.replace('href="tel:" data-href="tel"', f'href="tel:{tel}" data-href="tel"')
              .replace('href="#" data-href="wa"', f'href="https://wa.me/{tel[1:]}" data-href="wa"')
              .replace('href="mailto:" data-href="mail"', f'href="mailto:{D["email"]}" data-href="mail"')
              .replace('href="#" data-href="map"', 'href="https://www.google.com/maps/search/?api=1&amp;query=' + esc(D['address']).replace(' ', '+') + '" data-href="map"'))
    out = re.sub(r'href="#" data-href="(facebook|instagram|youtube|pinterest|linkedin)"', lambda m: f'href="{P}gallery/" data-href="{m.group(1)}"', out)
    full = os.path.join(ROOT, path if path.endswith('.html') else os.path.join(path, 'index.html'))
    os.makedirs(os.path.dirname(full), exist_ok=True)
    open(full, 'w', encoding='utf-8').write(out)
    if sitemap: PAGES.append((path, title))

def business_ld():
    return {"@context": "https://schema.org", "@type": ["LocalBusiness", "ProfessionalService"], "@id": SITE_URL + "#business",
            "name": D['business_name'], "description": fill("Interior design and turnkey execution for homes, offices and commercial spaces in {city}, {state}."),
            "url": SITE_URL, "telephone": D['phone'], "email": D['email'], "image": SITE_URL + IMG['living-arched-windows']['variants']['d']['file'],
            "address": {"@type": "PostalAddress", "streetAddress": D['address'], "addressLocality": D['city'], "addressRegion": D['state'], "addressCountry": "IN"},
            "areaServed": [{"@type": "City", "name": a.strip()} for a in D['areas'].split(',')], "priceRange": "₹₹", "sameAs": []}

def faq_ld(faqs): return {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
    {"@type": "Question", "name": fill(q), "acceptedAnswer": {"@type": "Answer", "text": fill(a)}} for q, a in faqs]}

# ------------------------------------------------------------------ shared blocks
def sec(key, label, inner, cls='', pat=''):
    p = f'<div class="pat pat--{pat}" aria-hidden="true"></div>' if pat else ''
    return f'<section class="sec {cls}" data-section="{key}" data-label="{esc(label)}">{p}{inner}</section>'

def head(key, eyebrow, title, lead=None, center=False, h='h2'):
    c = ' sh--c' if center else ''
    l = T(f'{key}.lead', lead, 'p', 'sh__lead') if lead else ''
    return f'<div class="sh{c}">{T(key+".eyebrow", eyebrow, "p", "eyebrow")}{T(key+".title", title, h, "sh__t split")}{l}</div>'

def page_hero(key, title, lead, img, eyebrow):
    return sec(f'{key}.hero', 'Page banner', f'''<div class="ph">{pic(img, key+'.hero.img', 'wide', priority=True, cls='media ph__media')}<div class="ph__shade"></div>
<div class="wrap ph__in">{T(key+'.hero.eyebrow', eyebrow, 'p', 'eyebrow eyebrow--light')}{T(key+'.hero.title', title, 'h1', 'ph__t split')}{T(key+'.hero.lead', lead, 'p', 'ph__lead') if lead else ''}</div></div>''', 'sec--flush')

def cta_band(key):
    return sec(f'{key}.cta', 'Call to action band', f'''<div class="wrap cta"><div class="cta__txt">{T(key+'.cta.title', "Let's design a space you'll love coming home to.", 'h2', 'split')}{T(key+'.cta.lead', 'Free consultation at your site or our {city} studio.', 'p')}</div>
<div class="cta__btns"><a class="btn btn--accent" href="#" data-href="wa">{icon('whatsapp')}<span data-k="{key}.cta.btn">Chat on WhatsApp</span></a><a class="btn btn--line" href="tel:" data-href="tel">{icon('phone')}<span>Call now</span></a></div></div>''', 'sec--dark', 'jali')

def gal(key, slugs, cols='g3', label='Gallery'):
    if cols == 'g3' and len(slugs) not in (2, 6, 9, 12):
        n = 12 if len(slugs) >= 12 else 9 if len(slugs) >= 9 else 6
        slugs = list(slugs)[:n]
        for extra in imgs_for(['style', 'living', 'wall'], 12, len(slugs), exclude=slugs):
            if len(slugs) >= n: break
            slugs.append(extra)
    items = ''.join(f'<li class="gi"><button class="gi__btn" type="button" data-full="{{P}}{IMG[s]["variants"]["d"]["file"]}" aria-label="View larger: {esc(IMG[s]["alt"])}">{pic(s, f"{key}.{i}")}</button></li>' for i, s in enumerate(slugs))
    return f'<ul class="grid {cols} js-lb" aria-label="{esc(label)}">{items}</ul>'

def faq_block(key, faqs, title='Questions we hear often'):
    items = ''.join(f'<details class="faq__i"><summary>{T(f"{key}.q{i}", q, "span")}{icon("plus","ic ic--plus")}</summary>{T(f"{key}.a{i}", a, "p")}</details>' for i, (q, a) in enumerate(faqs))
    return f'<div class="wrap faq">{head(key, "FAQ", title)}<div class="faq__list">{items}</div></div>'

def contact_form(key):
    opts = ''.join(f'<optgroup label="{esc(g["name"])}">' + ''.join(f'<option>{esc(s["name"])} ({esc(g["name"])})</option>' for s in g['services']) + '</optgroup>' for g in GROUPS)
    return f'''<form class="form js-enquiry" id="book" novalidate>
 <div class="form__row"><label for="f-name">Your name</label><input id="f-name" name="name" autocomplete="name" required maxlength="80"></div>
 <div class="form__row"><label for="f-phone">Phone number</label><input id="f-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required pattern="[0-9 +()-]{{8,16}}" maxlength="16"></div>
 <div class="form__row"><label for="f-svc">Service</label><select id="f-svc" name="service" required><option value="">Choose a service</option><option>Full home interior</option>{opts}</select></div>
 <div class="form__2"><div class="form__row"><label for="f-date">Preferred visit date</label><input id="f-date" name="date" type="date"></div>
 <div class="form__row"><label for="f-loc">Location</label><input id="f-loc" name="location" autocomplete="address-level2" maxlength="80"></div></div>
 <div class="form__row"><label for="f-msg">Tell us about your project</label><textarea id="f-msg" name="message" rows="3" maxlength="600"></textarea></div>
 <p class="form__note">Your enquiry opens in WhatsApp so you can send it directly to us.</p>
 <button class="btn btn--accent btn--block" type="submit">{icon('whatsapp')}<span data-k="{key}.submit">Send on WhatsApp</span></button>
 <p class="form__status" role="status" aria-live="polite"></p>
</form>'''

def map_block(key):
    return sec(key, 'Google map', f'''<div class="mapw"><div class="map" data-map><iframe title="Map showing our studio location" src="https://www.google.com/maps?q={esc(D['address'])}&amp;output=embed" width="1600" height="450" loading="eager" referrerpolicy="no-referrer-when-downgrade"></iframe></div>
<div class="map__card"><p class="eyebrow">Visit the studio</p><p class="map__addr" data-b="address">{esc(D['address'])}</p><a class="btn btn--line btn--sm" href="#" data-href="map">{icon('pin')} Open in Google Maps</a></div></div>''', 'sec--flush')

# ------------------------------------------------------------------ HOME
def home():
    k = 'home'
    hero = sec('home.hero', 'Hero showreel', f'''<div class="hero">
 <div class="hero__media">{pic('living-sunlit-lounge', 'home.hero.poster', 'hero', alt='', priority=True, cls='media hero__poster')}
  <video class="hero__vid" data-video="home.hero.video" muted playsinline loop autoplay preload="metadata" disablepictureinpicture controlslist="nodownload noplaybackrate" aria-hidden="true" data-src-d="{{P}}assets/video/hero-reel-d.mp4" data-src-m="{{P}}assets/video/hero-reel-m.mp4"></video></div>
 <div class="hero__shade"></div><div class="hero__geo" aria-hidden="true"></div>
 <div class="wrap hero__in">
  {T('home.hero.eyebrow', 'Interior design studio · {city}', 'p', 'eyebrow eyebrow--light')}
  {T('home.hero.title', 'Homes that feel like you.', 'h1', 'hero__t split')}
  <a class="btn btn--accent btn--lg" href="{{P}}projects/" data-lk="home.hero.cta"><span data-k="home.hero.cta">View Our Work</span>{icon('arrow')}</a>
 </div>
 <a class="hero__scroll" href="#work" aria-label="Scroll to featured work"><span></span></a>
</div>''', 'sec--flush')

    trust_items = ['Design and build under one roof', '3D views before execution', 'Itemised, transparent quotes', 'Factory-finished modular units', 'Dedicated project manager', 'On-time handover focus']
    tr = ''.join(f'<li>{icon("check")}<span data-k="home.trust.i{i}">{esc(t)}</span></li>' for i, t in enumerate(trust_items))
    stats = ''.join(f'<li class="stat" data-stat="{s}" hidden><strong data-count>0</strong><span>{esc(l)}</span></li>' for s, l in [('stat_projects', 'Projects completed'), ('stat_years', 'Years of practice'), ('stat_cities', 'Cities served')])
    trust = sec('home.trust', 'Trust strip', f'<div class="trust"><ul class="stats wrap">{stats}</ul><div class="marq" aria-label="Why clients choose us"><ul class="marq__t">{tr}</ul><ul class="marq__t" aria-hidden="true">{tr}</ul></div></div>', 'sec--flush')

    pf_sets = [('kitchen', 'Modular Kitchen', ['kitchen-island-white-oak', 'kitchen-l-shaped-grey', 'kitchen-grand-island']),
               ('pooja', 'Pooja Shelves', ['pooja-floating-ledge', 'wall-styled-console']),
               ('wardrobe', 'Wardrobe', ['wardrobe-mirrored-sliding', 'wardrobe-walnut-doors', 'wardrobe-open-loft-shelf']),
               ('living', 'Living', ['living-arched-windows', 'tv-timber-media-wall']),
               ('bedroom', 'Bedroom', ['bedroom-charcoal-luxe', 'bedroom-crystal-pendant'])]
    chips = '<button class="chip is-on" type="button" data-filter="all" aria-pressed="true">All</button>' + ''.join(f'<button class="chip" type="button" data-filter="{c}" aria-pressed="false">{esc(n)}</button>' for c, n, _ in pf_sets)
    cards = []; i = 0
    for c, n, ss in pf_sets:
        for s in ss:
            cards.append(f'<li class="pf__i" data-cat="{c}"><button class="gi__btn" type="button" data-full="{{P}}{IMG[s]["variants"]["d"]["file"]}" aria-label="View larger: {esc(IMG[s]["alt"])}">{pic(s, f"home.work.{i}")}<span class="pf__cap"><span class="pf__cat">{esc(n)}</span><span class="pf__ttl" data-k="home.work.t{i}">{esc(IMG[s]["alt"].split(" with ")[0])}</span></span></button></li>')
            i += 1
    work = sec('home.work', 'Portfolio preview', f'''<div class="wrap" id="work">{head('home.work', 'Featured work', 'Curated rooms, crafted to fit.', 'A small selection of kitchens, pooja shelves, wardrobes and living spaces. Tap any image to view it larger.')}
<div class="chips js-filter" role="group" aria-label="Filter portfolio">{chips}</div>
<ul class="pf js-lb js-filter-target">{''.join(cards)}</ul>
<p class="more"><a class="btn btn--line" href="{{P}}projects/">See the full portfolio {icon('arrow')}</a></p></div>''', pat='diamond')

    grp = ''.join(f'''<li class="gc"><a href="{{P}}services/{g['slug']}/">{pic(g['hero'], f'home.groups.{j}', 'card')}<span class="gc__body">{icon(g['icon'],'ic ic--lg')}<span class="gc__t" data-k="home.groups.t{j}">{esc(g['name'])}</span><span class="gc__n">{len(g['services'])} services</span><span class="gc__go">{icon('arrow')}</span></span></a></li>''' for j, g in enumerate(GROUPS))
    groups = sec('home.groups', 'What we design', f'<div class="wrap">{head("home.groups", "What we design", "Three studios. One standard.", None)}<ul class="gcs">{grp}</ul></div>', 'sec--tint')

    reel = sec('home.reel', 'Signature showreel', f'''<div class="wrap">{head('home.reel', 'Signature showreel', 'Step inside our spaces.', None, center=True)}
<div class="reel"><div class="reel__frame" data-reel data-video="home.reel.video" data-src-d="{{P}}assets/video/signature-reel-d.mp4" data-src-m="{{P}}assets/video/signature-reel-m.mp4" data-youtube="">
<picture class="media reel__poster" data-img="home.reel.poster" data-slot="wide"><source media="(min-width:768px)" srcset="{{P}}assets/images/signature-reel-poster-d.webp" width="1280" height="720"><img src="{{P}}assets/images/signature-reel-poster-m.webp" width="720" height="1280" alt="" loading="eager" decoding="async"></picture>
<button class="reel__play" type="button" aria-label="Play the showreel">{icon('play')}</button></div></div></div>''', 'sec--dark', 'arch')

    steps = ''.join(f'<li class="step"><span class="step__n">0{i+1}</span>{T(f"home.process.t{i}", t, "h3", "step__t")}{T(f"home.process.d{i}", d, "p")}</li>' for i, (t, d) in enumerate(PROCESS))
    process = sec('home.process', 'Our working process', f'<div class="wrap">{head("home.process", "How we work", "Five calm steps from idea to handover.", None)}<ol class="steps">{steps}</ol></div>')

    why = ''.join(f'<li class="why__i"><span class="why__ic">{icon(ic,"ic ic--lg")}</span>{T(f"home.why.t{i}", t, "h3")}{T(f"home.why.d{i}", d, "p")}</li>' for i, ((t, d), ic) in enumerate(zip(WHY, ['cube', 'eye' if False else 'style', 'shield', 'user'])))
    whys = sec('home.why', 'Why choose us', f'<div class="wrap why">{pic("dining-emerald-chairs", "home.why.img", "card", cls="media why__img")}<div>{head("home.why", "Why choose us", "Thoughtful design. Honest execution.", None)}<ul class="why__l">{why}</ul></div></div>', 'sec--tint', 'jali')

    tst = ''.join(f'<li class="tc"><span class="tc__tag">Sample review</span>{icon("quote","ic ic--q")}{T(f"home.testi.q{i}", q, "blockquote")}<div class="tc__who"><span class="tc__av" aria-hidden="true">{n[0]}</span><span>{T(f"home.testi.n{i}", n, "strong")}{T(f"home.testi.r{i}", r, "span")}</span></div></li>' for i, (n, r, q) in enumerate(TESTIMONIALS))
    tst += f'<li class="tc tc--video" data-video-testimonial><span class="tc__tag">Video testimonial</span>{icon("video","ic ic--lg")}{T("home.testi.vt", "Add a short video review from a client in the admin dashboard.", "p")}</li>'
    testi = sec('home.testi', 'Testimonials', f'<div class="wrap">{head("home.testi", "Client stories", "In their words.", "These are clearly marked sample placeholders. Replace them with real reviews from the admin dashboard.")}<ul class="tcs">{tst}</ul><p class="more"><a class="btn btn--line" href="{{P}}testimonials/">All testimonials {icon("arrow")}</a></p></div>')

    pr = ''.join(f'''<li class="pc{' pc--hi' if i==1 else ''}"><p class="pc__tag" data-k="home.pricing.tag{i}">{esc(tag)}</p>{T(f"home.pricing.n{i}", n, "h3", "pc__n")}<p class="pc__from">Starting from</p><p class="pc__price" data-b="{pk}">₹ on request</p>{T(f"home.pricing.d{i}", d, "p", "pc__d")}<ul>{''.join(f'<li>{icon("check")}<span data-k="home.pricing.f{i}_{j}">{esc(f)}</span></li>' for j, f in enumerate(fs))}</ul><a class="btn {'btn--accent' if i==1 else 'btn--line'} btn--block" href="#" data-href="wa">Get a quote</a></li>''' for i, (n, pk, tag, d, fs) in enumerate(PRICING))
    pricing = sec('home.pricing', 'Pricing', f'<div class="wrap">{head("home.pricing", "Packages", "Clear starting points.", "Indicative starting prices. Your final itemised quote depends on size, materials and scope.", center=True)}<ul class="pcs">{pr}</ul></div>', 'sec--tint', 'diamond')

    areas = sec('home.areas', 'Service areas', f'<div class="wrap areas">{head("home.areas", "Where we work", "Across {city} and nearby.", "We design and execute projects in these areas. Ask us if yours is not listed.")}<ul class="areas__l" data-areas>{"".join(f"<li>{icon('pin')}<span>{esc(a.strip())}</span></li>" for a in D["areas"].split(","))}</ul></div>')

    faq = sec('home.faq', 'FAQ preview', faq_block('home.faq', FAQS[:5], 'About your interior project') + f'<p class="more"><a class="btn btn--line" href="{{P}}faq/">More questions {icon("arrow")}</a></p>')

    insta = ['living-boho-mirrors', 'kitchen-brass-tap', 'bedroom-plants-sage', 'bath-blush-tub', 'living-rattan-pendant', 'dining-pendant-open', 'living-green-art', 'tv-floating-shelves']
    ig = ''.join(f'<li><a href="#" data-href="instagram" aria-label="See more on Instagram">{pic(s, f"home.insta.{i}", "card", alt=IMG[s]["alt"])}<span class="ig__ov">{icon("instagram")}</span></a></li>' for i, s in enumerate(insta))
    instag = sec('home.insta', 'Instagram gallery', f'<div class="wrap">{head("home.insta", "On Instagram", "Little details, daily.", None, center=True)}<ul class="ig">{ig}</ul></div>', 'sec--flush-b')

    contact = sec('home.contact', 'Contact and booking', f'''<div class="wrap book">{pic('living-sage-console', 'home.contact.img', 'card', cls='media book__img')}<div class="book__form">{head('home.contact', 'Book a consultation', 'Tell us about your space.', 'Share a few details and your enquiry opens in WhatsApp, ready to send.')}{contact_form('home.contact')}</div></div>''', 'sec--dark', 'jali')

    body = hero + trust + work + groups + reel + process + whys + testi + pricing + areas + faq + instag + contact + map_block('home.map')
    page('', 'Home', 'Interior designers in {city}, {state} for modular kitchens, wardrobes, pooja units, living rooms, offices and commercial spaces. Design and execution by {business_name}.', body, cls='home', ld=[faq_ld(FAQS[:5])])

# ------------------------------------------------------------------ service pages
def service_page(g, s, idx):
    key = f"svc.{g['slug']}.{s['slug']}"
    tags = s['imgs'] + ([] if g['slug'] == 'home-interior' else [g['slug'].split('-')[0]])
    imgs = imgs_for(s['imgs'], 7, idx) or imgs_for(tags, 7, idx)
    if len(imgs) < 4: imgs = (imgs + imgs_for([g['slug'].split('-')[0] if g['slug'] != 'home-interior' else 'living'], 6, idx))[:6]
    if g['slug'] != 'home-interior':
        extra = imgs_for(['office'] if g['slug'] == 'office-interior' else ['commercial'], 3, idx, exclude=imgs)
        imgs = (imgs[:4] + extra)[:6] if len(imgs) < 6 else imgs[:6]
    hero_img, intro_img, gallery = imgs[0], imgs[1 % len(imgs)], imgs[:6]
    title = f"{s['name']}" + ('' if g['slug'] == 'home-interior' else f" for {'Offices' if g['slug']=='office-interior' else 'Commercial Spaces'}")
    incl = ''.join(f'<li>{icon("check")}{T(f"{key}.inc{i}", t, "span")}</li>' for i, t in enumerate(s['includes']))
    others = [x for x in g['services'] if x['slug'] != s['slug']]
    rel = others[idx % len(others):] + others[:idx % len(others)]
    relhtml = ''.join(f'<li><a href="{{P}}{svc_path(g, r)}">{icon(r["icon"])}<span>{esc(r["name"])}</span>{icon("arrow","ic ic--go")}</a></li>' for r in rel[:4])
    if g['slug'] != 'home-interior':
        og_ = GROUPS[2] if g['slug'] == 'office-interior' else GROUPS[1]
        relhtml += f'<li><a href="{{P}}{svc_path(og_, s)}">{icon(s["icon"])}<span>{esc(s["name"])} for {esc(og_["name"])}</span>{icon("arrow","ic ic--go")}</a></li>'
    faqs = s['faqs'] + [FAQS[2]]
    lead = s['summary']
    body = page_hero(key, title, lead, hero_img, g['name'])
    body += sec(f'{key}.intro', 'Introduction', f'''<div class="wrap split2">{pic(intro_img, key+'.intro.img', 'card', cls='media split2__img')}<div>{head(key+'.intro', 'Overview', f"{s['name']} {g['ctx']} in {{city}}", None)}
{T(key+'.intro.p1', s['summary'] + f" We plan and deliver {s['name'].lower()} {g['ctx']} across {{city}} and nearby areas, with design, materials and execution handled by one team.")}
{T(key+'.intro.p2', 'Every project starts with a site visit and a conversation about how you use the space. You see layouts and finishes before anything is made, and your project manager keeps you updated until handover.')}
<a class="btn btn--accent" href="#" data-href="wa">{icon('whatsapp')} Discuss your project</a></div></div>''')
    body += sec(f'{key}.inc', 'What is included', f'<div class="wrap">{head(key+".inc", "What we deliver", "What is included", None)}<ul class="inc">{incl}</ul></div>', 'sec--tint', 'diamond')
    body += sec(f'{key}.gal', 'Image gallery', f'<div class="wrap">{head(key+".gal", "Inspiration", "Ideas and finishes", None)}{gal(key+".gal", gallery, "g3", s["name"] + " gallery")}</div>')
    steps = ''.join(f'<li class="step"><span class="step__n">0{i+1}</span>{T(f"{key}.steps.t{i}", t, "h3", "step__t")}{T(f"{key}.steps.d{i}", d, "p")}</li>' for i, (t, d) in enumerate(PROCESS[:3] + PROCESS[3:4]))
    body += sec(f'{key}.steps', 'Process', f'<div class="wrap">{head(key+".steps", "Process", "How it works", None)}<ol class="steps steps--4">{steps}</ol></div>', 'sec--dark', 'arch')
    body += sec(f'{key}.faq', 'FAQ', faq_block(key + '.faq', faqs, f"{s['name']}: common questions"))
    body += sec(f'{key}.rel', 'Related services', f'<div class="wrap">{head(key+".rel", "Related", "Related services", None)}<ul class="rel">{relhtml}</ul></div>', 'sec--tint')
    body += cta_band(key)
    page(svc_path(g, s), f"{title} in {{city}}", f"{s['summary']} {s['name']} {g['ctx']} in {{city}}, {{state}} by {{business_name}}.", body,
         crumbs=[('services/', 'Services'), (f"services/{g['slug']}/", g['name']), (svc_path(g, s), s['name'])], ld=[faq_ld(faqs)], og=hero_img)

def group_page(g, gi):
    key = f"grp.{g['slug']}"
    cards = ''.join(f'''<li class="sc"><a href="{{P}}{svc_path(g,s)}">{pic((imgs_for(s['imgs'],1,i) or [g['hero']])[0], f"{key}.c{i}")}<span class="sc__b">{icon(s['icon'],'ic ic--lg')}<span class="sc__t">{esc(s['name'])}</span><span class="sc__d">{esc(s['summary'])}</span></span></a></li>''' for i, s in enumerate(g['services']))
    body = page_hero(key, g['name'], g['intro'], g['hero'], 'Services')
    body += sec(f'{key}.list', 'Services list', f'<div class="wrap">{head(key+".list", "Our services", f"{len(g["services"])} specialist services", None)}<ul class="scs">{cards}</ul></div>', pat='diamond')
    body += cta_band(key)
    page(f"services/{g['slug']}/", f"{g['name']} Services in {{city}}", f"{g['intro']} Serving {{city}} and {{state}}.", body, crumbs=[('services/', 'Services'), (f"services/{g['slug']}/", g['name'])], og=g['hero'])

def services_index():
    key = 'services'
    blocks = ''
    for gi, g in enumerate(GROUPS):
        lis = ''.join(f'<li><a href="{{P}}{svc_path(g,s)}">{icon(s["icon"])}<span>{esc(s["name"])}</span></a></li>' for s in g['services'])
        blocks += f'''<article class="sgrp">{pic(g['hero'], f'services.g{gi}', 'card', cls='media sgrp__img')}<div class="sgrp__b"><h2 class="split" data-k="services.g{gi}.t">{esc(g['name'])}</h2>{T(f'services.g{gi}.d', g['intro'])}<ul class="sgrp__l">{lis}</ul><a class="btn btn--line" href="{{P}}services/{g['slug']}/">All {esc(g['name'])} {icon('arrow')}</a></div></article>'''
    body = page_hero(key, 'Services', 'Homes, offices and commercial spaces, designed and delivered by one team.', 'living-dining-sliding', 'What we do')
    body += sec('services.list', 'Service groups', f'<div class="wrap sgrps">{blocks}</div>')
    body += cta_band(key)
    page('services/', 'Interior Design Services in {city}', 'Home, office and commercial interior design services in {city}, {state}: modular kitchens, wardrobes, false ceilings, partitions, lighting, CCTV and more.', body, crumbs=[('services/', 'Services')])

# ------------------------------------------------------------------ other pages
def simple(path, key, title, desc, hero_img, eyebrow, lead, inner, crumbs=None, ld=None, cta=True):
    body = page_hero(key, title, lead, hero_img, eyebrow) + inner + (cta_band(key) if cta else '')
    page(path, title if '{' in title else title, desc, body, crumbs=crumbs or [(path, title)], ld=ld, og=hero_img)

def about():
    k = 'about'
    inner = sec('about.story', 'Our story', f'''<div class="wrap split2">{pic('living-terracotta-accents','about.story.img','card',cls='media split2__img')}<div>{head('about.story','Our story','Design rooted in how India lives.',None)}
{T('about.story.p1','{business_name} is an interior design and execution studio in {city}. We design homes, offices and commercial spaces that balance beauty, everyday practicality and budget.')}
{T('about.story.p2','Our approach is simple: listen first, design with care, and build with discipline. From the first sketch to the final handover, one team stays responsible for your project.')}
{T('about.story.p3','Replace this paragraph with your studio history, your founder story and the kind of projects you love doing.')}</div></div>''')
    vals = [('Listen first', 'We start with how you live and work, not with a catalogue.'), ('Honest materials', 'We specify materials that suit the room, the climate and your budget.'), ('Calm execution', 'Clear timelines, a single point of contact and a clean site.'), ('Lasting care', 'Warranty support and help long after handover.')]
    v = ''.join(f'<li class="why__i"><span class="why__ic">{icon(ic,"ic ic--lg")}</span>{T(f"about.values.t{i}",t,"h3")}{T(f"about.values.d{i}",d,"p")}</li>' for i, ((t, d), ic) in enumerate(zip(vals, ['user', 'cube', 'shield', 'check'])))
    inner += sec('about.values', 'Our values', f'<div class="wrap">{head("about.values","What we stand for","Our values",None)}<ul class="why__l why__l--4">{v}</ul></div>', 'sec--tint', 'jali')
    inner += sec('about.gal', 'Studio gallery', f'<div class="wrap">{head("about.gal","Our work","A glimpse of our design language",None)}{gal("about.gal",["living-arched-windows","kitchen-grand-island","bedroom-crystal-pendant","office-lounge-partitions","dining-garden-view","bath-round-mirror"],"g3")}</div>')
    simple('about/', 'about', 'About Us', 'About {business_name}, an interior design and execution studio in {city}, {state}.', 'living-warm-neutral', 'About', 'An interior design studio for homes, offices and commercial spaces in {city}.', inner)

def process_page():
    steps = ''.join(f'<li class="tl__i"><span class="tl__n">0{i+1}</span><div>{T(f"process.t{i}",t,"h2","tl__t")}{T(f"process.d{i}",d)}</div></li>' for i, (t, d) in enumerate(PROCESS))
    inner = sec('process.steps', 'Process steps', f'<div class="wrap">{head("process.steps","How we work","From first call to handover",None)}<ol class="tl">{steps}</ol></div>', pat='diamond')
    inner += sec('process.gal', 'Process gallery', f'<div class="wrap">{gal("process.gal",["planning-drawings","planning-blueprint","site-carpentry","kitchen-island-white-oak"],"g4")}</div>', 'sec--tint')
    simple('process/', 'process', 'Our Process', 'How {business_name} designs and delivers interiors in five clear steps.', 'planning-blueprint', 'Process', 'Five clear steps, one accountable team.', inner)

def team_pages():
    roles = [('{designer_name}', 'Lead Designer', 'team/lead-designer/'), ('Team member', 'Project Manager', None), ('Team member', '3D Visualiser', None), ('Team member', 'Site Supervisor', None)]
    cards = ''.join(f'''<li class="tm"><span class="tm__av" aria-hidden="true">{icon('user','ic ic--xl')}</span>{T(f"team.n{i}",n,"h3")}{T(f"team.r{i}",r,"p","tm__r")}{f'<a class="btn btn--line btn--sm" href="{{P}}{p}">View profile</a>' if p else ''}</li>''' for i, (n, r, p) in enumerate(roles))
    inner = sec('team.list', 'Team', f'<div class="wrap">{head("team.list","Our people","The team behind every project","Every project is led by a designer and supported by a project manager, a visualiser and a site supervisor, so you always know who to call. These are placeholder profiles: add your team names and photos from the admin dashboard.")}<ul class="tms">{cards}</ul></div>', pat='jali')
    simple('team/', 'team', 'Our Team', 'Meet the designers, project managers and site team at {business_name}.', 'office-collab-lounge', 'Team', 'Designers, project managers and craftspeople.', inner)
    inner = sec('teamd.bio', 'Profile', f'''<div class="wrap split2"><div class="tm tm--big"><span class="tm__av" aria-hidden="true">{icon('user','ic ic--xl')}</span></div><div>{head('teamd.bio','Lead Designer','{designer_name}',None)}
{T('teamd.bio.p1','Add a short biography for your lead designer here: their training, the kinds of spaces they love designing and what clients can expect when working with them.')}
{T('teamd.bio.p2','This profile is a placeholder and can be edited from the admin dashboard.')}<a class="btn btn--accent" href="#" data-href="wa">{icon('whatsapp')} Talk to the designer</a></div></div>''')
    simple('team/lead-designer/', 'teamd', 'Lead Designer', 'Profile of the lead designer at {business_name}, {city}.', 'living-gallery-sofa', 'Team', None, inner, crumbs=[('team/', 'Our Team'), ('team/lead-designer/', 'Lead Designer')])

def testimonials_page():
    tst = ''.join(f'<li class="tc"><span class="tc__tag">Sample review</span>{icon("quote","ic ic--q")}{T(f"testi.q{i}", q, "blockquote")}<div class="tc__who"><span class="tc__av" aria-hidden="true">C</span><span>{T(f"testi.n{i}", n, "strong")}{T(f"testi.r{i}", r, "span")}</span></div></li>' for i, (n, r, q) in enumerate(TESTIMONIALS * 2))
    tst += f'<li class="tc tc--video" data-video-testimonial><span class="tc__tag">Video testimonial</span>{icon("video","ic ic--lg")}{T("testi.vt", "Upload a client video review from the admin dashboard to show it here.", "p")}</li>'
    inner = sec('testi.list', 'Testimonials', f'<div class="wrap">{head("testi.list","Client stories","What our clients say","Every card below is a clearly marked placeholder. We never publish invented reviews; replace these with real client feedback.")}<ul class="tcs">{tst}</ul></div>', pat='diamond')
    simple('testimonials/', 'testi', 'Testimonials', 'Client reviews and video testimonials for {business_name}, interior designers in {city}.', 'living-cream-sectional', 'Testimonials', None, inner)

def pricing_page():
    pr = ''.join(f'''<li class="pc{' pc--hi' if i==1 else ''}"><p class="pc__tag">{esc(tag)}</p>{T(f"pricing.n{i}", n, "h2", "pc__n")}<p class="pc__from">Starting from</p><p class="pc__price" data-b="{pk}">₹ on request</p>{T(f"pricing.d{i}", d, "p", "pc__d")}<ul>{''.join(f'<li>{icon("check")}<span>{esc(f)}</span></li>' for f in fs)}</ul><a class="btn {'btn--accent' if i==1 else 'btn--line'} btn--block" href="#" data-href="wa">Get a quote</a></li>''' for i, (n, pk, tag, d, fs) in enumerate(PRICING))
    inner = sec('pricing.list', 'Packages', f'<div class="wrap">{head("pricing.list","Packages","Indicative starting prices","Prices are indicative and vary with size, materials and scope. You receive an itemised quote after the design consultation.",center=True)}<ul class="pcs">{pr}</ul></div>', 'sec--tint', 'diamond')
    inner += sec('pricing.faq', 'Pricing FAQ', faq_block('pricing.faq', [FAQS[0], FAQS[6], FAQS[7]]))
    simple('pricing/', 'pricing', 'Pricing', 'Indicative interior design package prices in {city} from {business_name}.', 'kitchen-island-white-oak', 'Pricing', 'Clear starting points for every budget.', inner, ld=[faq_ld([FAQS[0], FAQS[6], FAQS[7]])])

def faq_page():
    inner = sec('faq.list', 'FAQ list', faq_block('faq.list', FAQS, 'Everything about your interior project'), pat='jali')
    simple('faq/', 'faq', 'FAQ', 'Answers to common questions about interior design cost, timelines, materials and process with {business_name}.', 'living-bright-white', 'FAQ', 'Straight answers to the questions we hear most.', inner, ld=[faq_ld(FAQS)])

def areas_page():
    inner = sec('areas.list', 'Areas list', f'<div class="wrap areas">{head("areas.list","Service areas","Where we work","We take up projects across these areas. Contact us if your location is not listed.")}<ul class="areas__l" data-areas>{"".join(f"<li>{icon(chr(112)+chr(105)+chr(110))}<span>{esc(a.strip())}</span></li>" for a in D["areas"].split(","))}</ul></div>')
    inner += map_block('areas.map')
    simple('service-areas/', 'areas', 'Service Areas', 'Interior design services across {areas} in {state}.', 'exterior-modern-villa', 'Service areas', 'Design and execution across {city} and nearby areas.', inner)

def contact_page():
    info = f'''<ul class="ci">
<li><a href="tel:" data-href="tel">{icon('phone','ic ic--lg')}<span><strong>Call</strong><span data-b="phone">{esc(D['phone'])}</span></span></a></li>
<li><a href="#" data-href="wa">{icon('whatsapp','ic ic--lg')}<span><strong>WhatsApp</strong><span data-b="whatsapp">{esc(D['phone'])}</span></span></a></li>
<li><a href="mailto:" data-href="mail">{icon('mail','ic ic--lg')}<span><strong>Email</strong><span data-b="email">{esc(D['email'])}</span></span></a></li>
<li><a href="#" data-href="map">{icon('pin','ic ic--lg')}<span><strong>Studio</strong><span data-b="address">{esc(D['address'])}</span></span></a></li>
<li><span class="ci__x">{icon('clock','ic ic--lg')}<span><strong>Hours</strong><span data-b="hours">Mon to Sat, 10 am to 7 pm</span></span></span></li></ul>'''
    inner = sec('contact.main', 'Contact details and form', f'<div class="wrap book book--light"><div>{head("contact.main","Get in touch","We would love to hear about your space.",None)}{info}</div><div class="book__form">{contact_form("contact.main")}</div></div>', pat='diamond')
    inner += map_block('contact.map')
    simple('contact/', 'contact', 'Contact Us', 'Contact {business_name} in {city}: call, WhatsApp, email or visit the studio. Book a free interior design consultation.', 'living-sage-console', 'Contact', 'Call, WhatsApp, email or visit the studio.', inner, cta=False)

def projects_pages():
    cards = ''.join(f'''<li class="pj" data-cat="{p['cat'].split()[0].lower()}"><a href="{{P}}projects/{p['slug']}/">{pic(p['imgs'][0], f'projects.c{i}', 'card')}<span class="pj__b"><span class="pj__cat">{esc(p['cat'])} · Design concept</span><span class="pj__t">{esc(p['name'])}</span></span></a></li>''' for i, p in enumerate(PROJECTS))
    chips = '<button class="chip is-on" type="button" data-filter="all" aria-pressed="true">All</button>' + ''.join(f'<button class="chip" type="button" data-filter="{c}" aria-pressed="false">{n}</button>' for c, n in [('home', 'Home'), ('office', 'Office'), ('commercial', 'Commercial')])
    cats = ''.join(f'<li><a class="chip chip--link" href="{{P}}portfolio/{c["slug"]}/">{esc(c["name"])}</a></li>' for c in PORTFOLIO_CATS)
    inner = sec('projects.list', 'Projects', f'<div class="wrap">{head("projects.list","Portfolio","Selected design concepts","Showcase projects illustrated with licensed photography. Replace them with your own completed projects from the admin dashboard.")}<div class="chips js-filter" role="group" aria-label="Filter projects">{chips}</div><ul class="pjs js-filter-target">{cards}</ul><h2 class="h-sm">Browse by room</h2><ul class="chips chips--wrap">{cats}</ul></div>', pat='diamond')
    simple('projects/', 'projects', 'Projects', 'Interior design projects and concepts by {business_name}: homes, offices and commercial spaces in {city}.', 'living-glass-wall', 'Projects', 'Homes, offices and commercial spaces.', inner)
    for i, p in enumerate(PROJECTS):
        key = f"proj.{p['slug']}"
        facts = ''.join(f'<li><span>{a}</span>{T(f"{key}.f{j}", b, "strong")}</li>' for j, (a, b) in enumerate([('Type', p['cat']), ('Location', '{city}'), ('Scope', 'Design and execution'), ('Status', 'Design concept')]))
        nxt = PROJECTS[(i + 1) % len(PROJECTS)]
        hl = ''.join(f'<li>{icon("check")}{T(f"{key}.hl{j}", t, "span")}</li>' for j, t in enumerate(['A layout planned around daily routines and storage needs', 'A restrained palette of natural textures, warm wood and soft neutrals', 'Layered lighting: ambient, task and accent', 'Factory-finished joinery with durable, easy-care surfaces']))
        inner = sec(f'{key}.brief', 'Project brief', f'<div class="wrap split2"><div>{head(key+".brief","The brief",p["name"],None)}{T(key+".brief.p", p["brief"])}{T(key+".brief.p2", "This is a design concept illustrated with licensed photography to show our approach. Replace it with photos and details of your own completed project from the admin dashboard.")}<ul class="facts">{facts}</ul><h2 class="h-sm">Design highlights</h2><ul class="inc inc--1">{hl}</ul></div>{pic(p["imgs"][1], key+".brief.img", "card", cls="media split2__img")}</div>')
        inner += sec(f'{key}.gal', 'Project gallery', f'<div class="wrap">{gal(key+".gal", p["imgs"], "g3", p["name"]+" gallery")}</div>', 'sec--tint')
        inner += sec(f'{key}.next', 'Next project', f'<div class="wrap nextp"><a href="{{P}}projects/{nxt["slug"]}/"><span class="eyebrow">Next project</span><strong>{esc(nxt["name"])}</strong>{icon("arrow","ic ic--lg")}</a></div>')
        simple(f"projects/{p['slug']}/", key, p['name'], f"{p['name']}: {p['brief']}", p['imgs'][0], p['cat'], None, inner, crumbs=[('projects/', 'Projects'), (f"projects/{p['slug']}/", p['name'])])

def portfolio_pages():
    cards = ''.join(f'<li class="gc"><a href="{{P}}portfolio/{c["slug"]}/">{pic(imgs_for([c["tag"]],1)[0], f"portfolio.c{i}","card")}<span class="gc__body"><span class="gc__t">{esc(c["name"])}</span><span class="gc__go">{icon("arrow")}</span></span></a></li>' for i, c in enumerate(PORTFOLIO_CATS))
    inner = sec('portfolio.list', 'Categories', f'<div class="wrap">{head("portfolio.list","Portfolio","Browse by room","Kitchens, pooja shelves, wardrobes, living rooms, bedrooms, offices and commercial spaces. Choose a room to see ideas, finishes and layouts, then share the ones you like with us on WhatsApp so we can plan something similar for your space in {city}.")}<ul class="gcs gcs--4">{cards}</ul></div>', pat='jali')
    simple('portfolio/', 'portfolio', 'Portfolio by Room', 'Browse interior design ideas by room: kitchens, pooja shelves, wardrobes, living rooms, bedrooms, offices and commercial spaces.', 'living-open-plan-grey', 'Portfolio', None, inner)
    for c in PORTFOLIO_CATS:
        key = f"pf.{c['slug']}"
        ims = imgs_for([c['tag']], 12)
        note = T(key + '.note', 'We do not yet have dedicated pooja shelf photography in the library, so the closest matching images are shown. Upload your own pooja unit photos from the admin dashboard.', 'p', 'note') if c['tag'] == 'pooja' else ''
        intro = T(key + '.intro', f"Browse {c['name'].lower()} ideas that show the finishes, layouts and details we plan for clients in {{city}}. Every design is planned around how you use the space, the light it gets and the storage you need. Tap any photo to see it larger, then message us on WhatsApp with the ones you like and we will suggest how they can work in your home or workplace.", 'p', 'sh__lead')
        inner = sec(key + '.gal', 'Gallery', f'<div class="wrap">{head(key+".gal","Gallery",c["name"]+" ideas",None)}{intro}{note}{gal(key+".gal", ims, "g3", c["name"]+" gallery")}</div>')
        simple(f"portfolio/{c['slug']}/", key, f"{c['name']} Designs", f"{c['name']} interior design ideas and work by {{business_name}} in {{city}}.", ims[0], 'Portfolio', None, inner, crumbs=[('portfolio/', 'Portfolio'), (f"portfolio/{c['slug']}/", c['name'])])

def gallery_page():
    cats = [('living', 'Living'), ('kitchen', 'Kitchen'), ('bedroom', 'Bedroom'), ('bathroom', 'Bathroom'), ('dining', 'Dining'), ('office', 'Office'), ('commercial', 'Commercial')]
    chips = '<button class="chip is-on" type="button" data-filter="all" aria-pressed="true">All</button>' + ''.join(f'<button class="chip" type="button" data-filter="{c}" aria-pressed="false">{n}</button>' for c, n in cats)
    sl = [m['slug'] for m in MAN if any(c in m['categories'] for c, _ in cats)]
    items = ''.join(f'<li class="gi" data-cat="{" ".join(IMG[s]["categories"])}"><button class="gi__btn" type="button" data-full="{{P}}{IMG[s]["variants"]["d"]["file"]}" aria-label="View larger: {esc(IMG[s]["alt"])}">{pic(s, f"gallery.{i}")}</button></li>' for i, s in enumerate(sl))
    inner = sec('gallery.list', 'Gallery grid', f'<div class="wrap">{T("gallery.intro", "A visual library of living rooms, kitchens, bedrooms, bathrooms, dining spaces, offices and commercial interiors. Filter by room, tap any photo to view it larger, and send us the ones you like on WhatsApp. We will use them as a starting point for your own design consultation.", "p", "sh__lead")}<div class="chips js-filter" role="group" aria-label="Filter gallery">{chips}</div><ul class="grid g4 js-lb js-filter-target">{items}</ul></div>')
    simple('gallery/', 'gallery', 'Gallery', 'Interior design gallery: living rooms, kitchens, bedrooms, bathrooms, offices and commercial spaces.', 'living-coffered-ceiling', 'Gallery', 'Room by room inspiration.', inner)

def blog_pages():
    cards = ''.join(f'<li class="bc"><a href="{{P}}blog/{b["slug"]}/">{pic(b["img"], f"blog.c{i}","card")}<span class="bc__b"><span class="eyebrow">Guide</span><span class="bc__t">{esc(b["title"])}</span><span class="bc__d">{esc(b["intro"])}</span></span></a></li>' for i, b in enumerate(BLOG))
    inner = sec('blog.list', 'Articles', f'<div class="wrap"><ul class="bcs">{cards}</ul></div>', pat='diamond')
    simple('blog/', 'blog', 'Blog', 'Interior design guides and ideas for Indian homes from {business_name}.', 'living-plant-filled', 'Journal', 'Practical guides for planning your interiors.', inner)
    for i, b in enumerate(BLOG):
        key = f"post.{b['slug']}"
        art = ''.join(f'{T(f"{key}.h{j}", h, "h2")}{T(f"{key}.p{j}", p)}' for j, (h, p) in enumerate(b['body']))
        more = ''.join(f'<li><a href="{{P}}blog/{o["slug"]}/">{esc(o["title"])}</a></li>' for o in BLOG if o is not b)
        ld = {"@context": "https://schema.org", "@type": "Article", "headline": b['title'], "image": SITE_URL + IMG[b['img']]['variants']['d']['file'], "datePublished": TODAY, "author": {"@type": "Organization", "name": D['business_name']}}
        inner = sec(f'{key}.body', 'Article', f'<div class="wrap post"><article class="prose">{T(key+".intro", b["intro"], "p", "prose__lead")}{art}</article><aside class="post__side"><h2 class="h-sm">More guides</h2><ul>{more}</ul><a class="btn btn--accent btn--block" href="#" data-href="wa">{icon("whatsapp")} Ask a designer</a></aside></div>')
        simple(f"blog/{b['slug']}/", key, b['title'], b['intro'], b['img'], 'Guide', None, inner, crumbs=[('blog/', 'Blog'), (f"blog/{b['slug']}/", b['title'])], ld=[ld])

def legal_pages():
    for slug, (title, parts) in LEGAL.items():
        key = f"legal.{slug}"
        art = ''.join(f'{T(f"{key}.h{j}", h, "h2")}{T(f"{key}.p{j}", p)}' for j, (h, p) in enumerate(parts))
        inner = sec(f'{key}.body', title, f'<div class="wrap"><article class="prose prose--legal"><p class="muted">Last updated: {TODAY}. This template text is a starting point and should be reviewed by a legal professional.</p>{art}</article></div>')
        body = sec(f'{key}.head', 'Title', f'<div class="wrap legal-h">{T(key+".title", title, "h1", "split")}</div>', 'sec--tint sec--tight', 'diamond') + inner
        page(f"{slug}/", title, f"{title} for {{business_name}}, interior designers in {{city}}, {{state}}.", body, crumbs=[(f"{slug}/", title)])

def coming_soon():
    body = sec('soon.main', 'Coming soon', f'<div class="soon">{pic("living-arched-windows","soon.img","hero",cls="media soon__img",priority=True)}<div class="soon__shade"></div><div class="wrap soon__in">{T("soon.eyebrow","Coming soon","p","eyebrow eyebrow--light")}{T("soon.title","Something beautiful is being built.","h1","split")}{T("soon.lead","This page is being prepared. Meanwhile, chat with us on WhatsApp.","p")}<a class="btn btn--accent" href="#" data-href="wa">{icon("whatsapp")} WhatsApp us</a></div></div>', 'sec--flush')
    page('coming-soon/', 'Coming Soon', 'This page from {business_name} is coming soon.', body, crumbs=[('coming-soon/', 'Coming soon')], robots='noindex,follow', sitemap=False)

def sitemap_pages():
    groups = {}
    for p, t in PAGES:
        top = p.split('/')[0] or 'home'
        groups.setdefault(top, []).append((p, t))
    names = {'home': 'Main', 'services': 'Services', 'projects': 'Projects', 'portfolio': 'Portfolio', 'blog': 'Blog', 'team': 'Team'}
    cols = ''
    for g, items in groups.items():
        if g not in names: continue
        lis = ''.join(f'<li data-page="{key_of(p)}"><a href="{{P}}{p}">{esc(fill(t))}</a></li>' for p, t in sorted(items))
        cols += f'<div class="smap__c"><h2 class="h-sm">{names[g]}</h2><ul>{lis}</ul></div>'
    other = ''.join(f'<li data-page="{key_of(p)}"><a href="{{P}}{p}">{esc(fill(t))}</a></li>' for p, t in PAGES if (p.split('/')[0] or 'home') not in names)
    cols += f'<div class="smap__c"><h2 class="h-sm">Company and legal</h2><ul>{other}<li><a href="{{P}}sitemap/">Sitemap</a></li></ul></div>'
    body = sec('sitemap.head', 'Title', f'<div class="wrap legal-h">{T("sitemap.title","Sitemap","h1","split")}</div>', 'sec--tint sec--tight', 'diamond')
    body += sec('sitemap.list', 'All pages', f'<div class="wrap smap">{cols}</div>')
    page('sitemap/', 'Sitemap', 'All pages on the {business_name} website.', body, crumbs=[('sitemap/', 'Sitemap')])
    # XML
    urls = ''.join(f'<url><loc>{SITE_URL}{p}</loc><lastmod>{TODAY}</lastmod><priority>{"1.0" if p=="" else "0.8" if p.count("/")<=1 else "0.6"}</priority></url>\n' for p, _ in PAGES)
    open(os.path.join(ROOT, 'sitemap.xml'), 'w').write(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n')

NOTFOUND_JS = """(function(){var p=location.pathname,m=p.match(/^(.*?)\\/t\\/([a-z0-9][a-z0-9-]{1,39})\\/?$/);if(m){location.replace(m[1]+'/?t='+m[2]);return;}var b='/';if(/\\.github\\.io$/.test(location.hostname)){var s=p.split('/').filter(Boolean);if(s.length)b='/'+s[0]+'/';}document.querySelectorAll('[data-rel]').forEach(function(a){a.setAttribute('href',b+a.getAttribute('data-rel'));});})();"""
def notfound():
    h = base64.b64encode(hashlib.sha256(NOTFOUND_JS.encode()).digest()).decode()
    csp = CSP.format(extra=f" 'sha256-{h}'")
    links = ''.join(f'<a data-rel="{p}" href="/{p}">{n}</a>' for p, n in [('', 'Home'), ('services/', 'Services'), ('projects/', 'Projects'), ('gallery/', 'Gallery'), ('contact/', 'Contact'), ('sitemap/', 'Sitemap')])
    out = f'''<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="{csp}"><meta name="robots" content="noindex"><title>Page not found</title>
<style>body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#1c1915;color:#f5efe6;font:16px/1.6 system-ui,sans-serif;padding:24px;text-align:center}}h1{{font:600 clamp(64px,18vw,160px)/1 system-ui;letter-spacing:-.04em;margin:0;color:#c9a46a}}p{{max-width:32ch;margin:12px auto 28px;color:#cfc6b8}}nav{{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}}a{{color:#f5efe6;border:1px solid rgba(245,239,230,.3);padding:12px 18px;border-radius:999px;text-decoration:none;min-height:44px;box-sizing:border-box}}a:hover,a:focus-visible{{background:#b4532a;border-color:#b4532a;outline:none}}</style>
</head><body><main><h1>404</h1><p>We could not find that page. It may have moved, or the link may be incomplete.</p><nav aria-label="Helpful links">{links}</nav></main><script>{NOTFOUND_JS}</script></body></html>'''
    open(os.path.join(ROOT, '404.html'), 'w').write(out)

def data_files():
    os.makedirs(os.path.join(ROOT, 'data'), exist_ok=True)
    svc = [{"group": g['name'], "group_slug": g['slug'], "intro": g['intro'], "url": f"services/{g['slug']}/",
            "services": [{"name": s['name'], "slug": s['slug'], "url": svc_path(g, s), "summary": s['summary'], "includes": s['includes'], "faqs": [{"q": q, "a": a} for q, a in s['faqs']], "image_tags": s['imgs']} for s in g['services']]} for g in GROUPS]
    json.dump(svc, open(os.path.join(ROOT, 'data/services.json'), 'w'), indent=1, ensure_ascii=False)
    tagmap = {}
    for g in GROUPS:
        for s in g['services']:
            tagmap[svc_path(g, s)] = imgs_for(s['imgs'], 7)
    man = {"note": "All photographs are from Unsplash (https://unsplash.com/license), downloaded and stored locally in assets/images. Each image has desktop (d, 1600x900, 16:9), tablet (t, 1024x768, 4:3) and mobile (m, 720x900, 4:5) crops; hero images also have a portrait (p, 720x1280, 9:16) crop.",
           "closest_match_notes": {"pooja": "No dedicated pooja-unit photograph was available; a floating timber ledge and a styled console wall are used as the closest match.",
                                   "hvac": "No dedicated HVAC photograph; an office ceiling with exposed ducting is used.", "fire": "No dedicated fire-safety photograph; an electrical technician image is used.",
                                   "crockery": "One glass-fronted crockery cabinet image plus a shaker kitchen with glass display cabinets."},
           "slots": SLOTS, "images": [{k: v for k, v in m.items() if k != 'source'} for m in MAN], "service_images": tagmap}
    json.dump(man, open(os.path.join(ROOT, 'data/image-manifest.json'), 'w'), indent=1, ensure_ascii=False)
    # credits
    lines = ["# Image credits", "", "All photographs are from Unsplash and used under the Unsplash License (free for commercial use, no permission needed). Videos were generated from these photographs.", "", "| File | Source |", "|---|---|"]
    lines += [f"| assets/images/{m['slug']}-*.webp | {m['source_url']} |" for m in MAN]
    open(os.path.join(ROOT, 'IMAGE-CREDITS.md'), 'w').write("\n".join(lines) + "\n")
    open(os.path.join(ROOT, 'assets/images/icons.svg'), 'w').write(sprite())
    open(os.path.join(ROOT, 'assets/images/favicon.svg'), 'w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="8" fill="#1c1915"/><path d="M20 5 35 20 20 35 5 20Z" fill="none" stroke="#c9a46a" stroke-width="1.6"/><path d="M14 29V21a6 6 0 0 1 12 0v8" fill="none" stroke="#c9a46a" stroke-width="1.6"/><path d="M17 29v-7a3 3 0 0 1 6 0v7" fill="#b4532a"/></svg>')
    open(os.path.join(ROOT, '.nojekyll'), 'w').write('')
    bots = ['GPTBot', 'ChatGPT-User', 'OAI-SearchBot', 'CCBot', 'ClaudeBot', 'Claude-Web', 'anthropic-ai', 'Google-Extended', 'PerplexityBot', 'Bytespider', 'Amazonbot', 'Applebot-Extended', 'FacebookBot', 'Meta-ExternalAgent', 'cohere-ai', 'Diffbot', 'ImagesiftBot', 'Omgilibot', 'HTTrack', 'WebCopier', 'WebZIP', 'Offline Explorer', 'Teleport', 'SiteSnagger', 'wget']
    rb = "".join(f"User-agent: {b}\nDisallow: /\n\n" for b in bots)
    open(os.path.join(ROOT, 'robots.txt'), 'w').write(f"# AI crawlers and site-copying tools are not permitted.\n{rb}User-agent: *\nDisallow: /admin/\nDisallow: /content/\nDisallow: /data/\nDisallow: /tools/\nAllow: /\n\nSitemap: {SITE_URL}sitemap.xml\n")

def main():
    data_files()
    home(); about(); process_page(); team_pages(); testimonials_page(); pricing_page(); faq_page(); areas_page(); contact_page()
    services_index()
    for gi, g in enumerate(GROUPS):
        group_page(g, gi)
        for i, s in enumerate(g['services']): service_page(g, s, i + gi * 3)
    projects_pages(); portfolio_pages(); gallery_page(); blog_pages(); legal_pages(); coming_soon()
    sitemap_pages(); notfound()
    json.dump({"slots": SLOTS, "pages": [{"path": p, "key": key_of(p), "title": fill(t)} for p, t in PAGES]}, open(os.path.join(ROOT, 'data/pages.json'), 'w'), indent=1, ensure_ascii=False)
    print(len(PAGES), 'pages in sitemap')

if __name__ == '__main__':
    main()
