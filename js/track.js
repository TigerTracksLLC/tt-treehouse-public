// Visitor tracking for treehouse. Loaded on /, /sponsor.html, /drop and /privacy.
// NOT loaded on /connections, on purpose: that page holds who guests are attracted to,
// and it promises cards go to the team only. Keep Google and source tracking off it.
//
// What it does
//   1. Google Analytics 4, plus the main conversions copied to Vercel Analytics.
//   2. Remembers how someone first found the site and adds that to the waitlist and
//      sponsor forms (thTrack.source()).
// Never send names, emails, phone numbers or Instagram handles to thTrack.event():
// Google's terms ban it. If you collect something new, update privacy.html too.
(function () {
  var GA_ID = 'G-WD595DSJ3K';
  var KEEP = /^(utm_(source|medium|campaign|content|term)|gclid|fbclid|ref)$/;
  // analytics cookies need opt-in consent here, so Google runs cookieless
  var CONSENT_REGIONS = ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH'];

  var get = function (s, k) { try { return JSON.parse(s.getItem(k)); } catch (e) { return null; } };
  var set = function (s, k, v) { try { s.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var clean = function (v, n) { return String(v || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n || 100); };

  var optedOut = false;
  try { optedOut = localStorage.getItem('th_no_track') === '1'; } catch (e) {}
  var off = optedOut || navigator.globalPrivacyControl === true;

  var tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  var mayStore = !off && !/^(Europe\/|Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe))/.test(tz);

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };

  // only campaign tags survive, so an email address in a link never reaches Google
  function campaign() {
    var out = {};
    new URLSearchParams(location.search).forEach(function (v, k) {
      if (KEEP.test(k) && v.indexOf('@') === -1) out[k] = clean(v);
    });
    return out;
  }
  function refHost() {
    try {
      var h = new URL(document.referrer).hostname.replace(/^www\./, '');
      return h === location.hostname ? '' : h;
    } catch (e) { return ''; }
  }

  var tags = campaign();
  if (!off) {
    var qs = new URLSearchParams(tags).toString();
    gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', region: CONSENT_REGIONS });
    gtag('js', new Date());
    gtag('config', GA_ID, { page_location: location.origin + location.pathname + (qs ? '?' + qs : '') });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
  }

  // ---------- how they found us ----------
  function touch() {
    var from = tags.utm_source || tags.ref || (tags.fbclid ? 'facebook or instagram' : tags.gclid ? 'google ads' : '') || refHost() || 'direct';
    return { source: from, medium: tags.utm_medium || '', campaign: tags.utm_campaign || '', content: tags.utm_content || '', page: location.pathname, date: new Date().toISOString().slice(0, 10) };
  }
  var now = touch(), first = now, last = now, visits = 1;
  if (mayStore) {
    first = get(localStorage, 'th_first') || now;
    set(localStorage, 'th_first', first);
    visits = get(localStorage, 'th_visits') || 0;
    if (!get(sessionStorage, 'th_visit')) {
      visits += 1;
      set(localStorage, 'th_visits', visits);
      set(sessionStorage, 'th_visit', now);
    }
    last = get(sessionStorage, 'th_visit') || now;
  }

  var CONVERSIONS = { sign_up: 1, generate_lead: 1, click_request_invite: 1, click_sponsor_inquire: 1 };
  function event(name, data) {
    if (off) return;
    gtag('event', name, data || {});
    if (CONVERSIONS[name]) { try { window.va('event', { name: name, data: { source: last.source } }); } catch (e) {} }
  }
  function label(t) { return [t.source, t.medium, t.campaign, t.content].filter(Boolean).join(' / '); }

  window.thTrack = {
    event: event,
    // flat text fields, added to the waitlist and sponsor forms
    source: function () {
      if (off) return {};
      return {
        first_found_us: label(first) + ' (' + first.date + ', landed on ' + first.page + ')',
        this_visit: label(last),
        visit_number: String(visits),
        device: /iPad|Tablet/i.test(navigator.userAgent) ? 'tablet' : /Mobi|Android/i.test(navigator.userAgent) ? 'phone' : 'computer'
      };
    },
    isOff: function () { return off; },
    optedOut: function () { return optedOut; },
    setOptOut: function (yes) {
      try {
        if (yes) {
          localStorage.setItem('th_no_track', '1');
          localStorage.removeItem('th_first'); localStorage.removeItem('th_visits'); sessionStorage.removeItem('th_visit');
          document.cookie.split(';').forEach(function (c) {
            var n = c.split('=')[0].trim();
            if (/^_ga/.test(n)) ['', '; domain=.cliffeliz.ai', '; domain=.' + location.hostname].forEach(function (d) { document.cookie = n + '=; max-age=0; path=/' + d; });
          });
        } else localStorage.removeItem('th_no_track');
      } catch (e) {}
      location.reload();
    }
  };
  if (off) return;

  // ---------- what they do ----------
  document.addEventListener('DOMContentLoaded', function () {
    document.addEventListener('click', function (e) {
      var el = e.target.closest ? e.target : null;
      if (!el) return;
      var a = el.closest('a[href]'), text = a ? clean(a.textContent, 60) : '';
      if (el.closest('.js-rsvp')) event('click_request_invite', { link_text: text });
      if (el.closest('.sp-tier-cta')) event('click_sponsor_inquire', { link_text: clean(el.closest('.sp-tier-cta').textContent, 60) });
      if (a) {
        if (/^mailto:/i.test(a.getAttribute('href'))) event('click_email');
        else if (/^https?:$/.test(a.protocol) && a.hostname !== location.hostname) event('click_outbound', { link_domain: a.hostname, link_url: a.origin + a.pathname, link_text: text });
      }
      var pic = el.closest('.gallery-item');
      if (pic) { var g = pic.closest('section[id]') || pic.closest('[id]'); event('open_photo', { gallery: g ? g.id : '' }); }
    }, true);

    // started a form, whether or not they finished
    document.querySelectorAll('.join-form, #sp-inquiry-form').forEach(function (f) {
      f.addEventListener('focusin', function () { event('start_form', { form: f.id === 'sp-inquiry-form' ? 'sponsor' : 'waitlist' }); }, { once: true });
    });

    // which sections they reach
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          if (!en.isIntersecting) return;
          io.unobserve(en.target);
          event('view_section', { section: en.target.id });
        });
      }, { rootMargin: '-45% 0px -45% 0px' });
      document.querySelectorAll('section[id]').forEach(function (n) { io.observe(n); });
    }

    // how far down the page
    var marks = [25, 50, 75, 100];
    window.addEventListener('scroll', function () {
      var room = document.documentElement.scrollHeight - innerHeight;
      var pct = room > 0 ? (scrollY / room) * 100 : 0;
      while (marks.length && pct >= marks[0] - 1) event('scroll_depth', { percent: marks.shift() });
    }, { passive: true });

    // time with the tab actually in view
    var secs = 0, steps = [30, 60, 180];
    var timer = setInterval(function () {
      if (document.hidden) return;
      if (++secs >= steps[0]) event('time_on_page', { seconds: steps.shift() });
      if (!steps.length) clearInterval(timer);
    }, 1000);
  });
})();
