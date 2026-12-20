/* ======================================================================
   CENTRAL SITE CONFIGURATION
   ----------------------------------------------------------------------
   Per-customer business details (name, phone, WhatsApp, address, social
   links, colours, menu visibility...) live in data/tenants.xlsx, one row
   per customer. The values below are only fallbacks used when the Excel
   file cannot be read, plus site-wide technical settings.
   ====================================================================== */
(function () {
  'use strict';
  var me = document.currentScript && document.currentScript.src;
  var base = me ? me.replace(/assets\/js\/site-config\.js(\?.*)?$/, '') : '/';
  window.SITE_CONFIG = Object.freeze({
    /* Absolute URL of the site root, worked out automatically, so the site
       works at a domain root or inside a GitHub repository sub-folder. */
    base: base,

    /* Customer workbook and the tenant shown when a URL has no ?t= value. */
    tenantsWorkbook: 'data/tenants.xlsx',
    defaultTenant: 'aaranya',

    /* LICENCE LOCK: the site only renders on these hosts. Add your custom
       domain here (for example 'www.yourstudio.in'). '*.github.io' covers
       GitHub Pages. Copies opened from disk or another domain stay blank. */
    allowedHosts: ['localhost', '127.0.0.1', '*.github.io'],

    /* Optional free form service, for example 'https://formspree.io/f/abcdwxyz'.
       Leave empty to send enquiries through WhatsApp only. */
    formEndpoint: '',

    /* Media allowance per customer website (enforced by the admin dashboard). */
    quotas: { images: 200, videos: 30, bytes: 1024 * 1024 * 1024 },

    /* Fallback business details (used only if the Excel file is unavailable). */
    business: {
      business_name: 'Aaranya Interiors',
      tagline: 'Spaces shaped around you',
      designer_name: 'Lead Designer',
      phone: '+91 90000 00000',
      whatsapp: '+91 90000 00000',
      email: 'hello@example.com',
      address: 'Studio address, Chennai, Tamil Nadu',
      city: 'Chennai',
      state: 'Tamil Nadu',
      areas: 'Chennai, OMR, ECR, Anna Nagar, Velachery, Tambaram',
      google_maps_url: '',
      facebook: '', instagram: '', youtube: '', pinterest: '', linkedin: '',
      hours: 'Mon to Sat, 10 am to 7 pm'
    },

    /* Fonts available in the theme editor (files in assets/fonts). */
    fonts: {
      'Barlow Semi Condensed': '"Barlow Semi Condensed","Arial Narrow",system-ui,sans-serif',
      'Figtree': '"Figtree",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
      'Playfair Display': '"Playfair Display",Georgia,serif',
      'Cormorant Garamond': '"Cormorant Garamond",Georgia,serif',
      'DM Sans': '"DM Sans",system-ui,sans-serif',
      'Jost': '"Jost",system-ui,sans-serif',
      'Marcellus': '"Marcellus",Georgia,serif'
    }
  });
})();
