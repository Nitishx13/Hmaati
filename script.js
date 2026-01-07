const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const STORAGE_KEY = 'hmaati_leads_v1';

function nowIso() {
  return new Date().toISOString();
}

function normalizePhone(raw) {
  return (raw || '').toString().replace(/\D/g, '').slice(-10);
}

function loadLeads() {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (!val) return [];
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLeads(leads) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(leads));
}

function showToast(title, text) {
  const toast = $('#toast');
  const tTitle = $('#toastTitle');
  const tText = $('#toastText');

  tTitle.textContent = title;
  tText.textContent = text;

  toast.hidden = false;
  toast.style.opacity = '1';
  toast.style.transform = 'translateY(0)';

  window.clearTimeout(showToast._t);
  showToast._t = window.setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(6px)';
    window.setTimeout(() => {
      toast.hidden = true;
      toast.style.opacity = '1';
      toast.style.transform = 'translateY(0)';
    }, 180);
  }, 3200);
}

function getFormData(form) {
  const fd = new FormData(form);
  const obj = {};
  for (const [k, v] of fd.entries()) {
    obj[k] = typeof v === 'string' ? v.trim() : v;
  }
  return obj;
}

function setFieldError(el, message) {
  el.setCustomValidity(message);
}

function clearFieldError(el) {
  el.setCustomValidity('');
}

function validateRequired(form) {
  const fields = $$('input, select, textarea', form);
  let ok = true;

  for (const el of fields) {
    clearFieldError(el);

    if (el.hasAttribute('required')) {
      const val = (el.value || '').trim();
      if (!val) {
        setFieldError(el, 'Please fill this field');
        ok = false;
        continue;
      }
    }

    if (el.name === 'phone') {
      const p = normalizePhone(el.value);
      if (p.length !== 10) {
        setFieldError(el, 'Enter 10 digit number');
        ok = false;
      }
    }

    if (el.type === 'url' && el.value.trim()) {
      try {
        new URL(el.value.trim());
      } catch {
        setFieldError(el, 'Invalid link');
        ok = false;
      }
    }

    if (el.type === 'email' && el.value.trim()) {
      const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!re.test(el.value.trim())) {
        setFieldError(el, 'Invalid email');
        ok = false;
      }
    }
  }

  if (!ok) {
    form.reportValidity();
  }

  return ok;
}

function attachLeadForm(formId, kind, toastText) {
  const form = document.getElementById(formId);
  if (!form) return;

  form.addEventListener('input', (e) => {
    const el = e.target;
    if (!(el instanceof HTMLElement)) return;
    if ('setCustomValidity' in el) {
      try { el.setCustomValidity(''); } catch {}
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validateRequired(form)) return;

    const data = getFormData(form);
    if (data.phone) data.phone = normalizePhone(data.phone);

    const leads = loadLeads();
    leads.unshift({ kind, at: nowIso(), data });
    saveLeads(leads);

    form.reset();
    showToast('Request received', toastText);
  });
}

function formatTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

function renderLeads() {
  const root = $('#leadsList');
  if (!root) return;

  const leads = loadLeads();
  if (leads.length === 0) {
    root.innerHTML = '<div class="lead"><div class="lead-body">No submissions yet.</div></div>';
    return;
  }

  root.innerHTML = '';

  for (const lead of leads) {
    const el = document.createElement('div');
    el.className = 'lead';

    const entries = Object.entries(lead.data || {});
    const body = entries
      .map(([k, v]) => {
        const label = k.replace(/_/g, ' ');
        const val = (v ?? '').toString();
        return `<div class="lead-row"><strong>${escapeHtml(label)}</strong><span>${escapeHtml(val)}</span></div>`;
      })
      .join('');

    el.innerHTML = `
      <div class="lead-top">
        <span class="lead-kind">${escapeHtml(lead.kind)}</span>
        <span class="lead-time">${escapeHtml(formatTime(lead.at))}</span>
      </div>
      <div class="lead-body">${body}</div>
    `;

    root.appendChild(el);
  }
}

function escapeHtml(str) {
  return (str || '').replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      case "'": return '&#39;';
      default: return c;
    }
  });
}

function setupNav() {
  const toggle = $('.nav-toggle');
  const nav = $('#site-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    nav.addEventListener('click', (e) => {
      const a = e.target.closest('a');
      if (!a) return;
      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    });
  }

  const links = $$('.nav-link');
  const hrefs = links.map((a) => a.getAttribute('href')).filter(Boolean);
  const hashIds = hrefs.filter((h) => h.startsWith('#')).map((h) => h.slice(1));
  const sections = hashIds.map((id) => document.getElementById(id)).filter(Boolean);

  const pageLinks = hrefs.filter((h) => !h.startsWith('#'));
  if (pageLinks.length > 0) {
    const currentPath = (window.location.pathname || '').split('/').pop() || 'index.html';
    for (const a of links) {
      const href = a.getAttribute('href') || '';
      if (!href || href.startsWith('#')) continue;
      const linkPath = href.split('/').pop();
      const active = linkPath === currentPath;
      a.classList.toggle('active', active);
    }
  }

  if (sections.length === 0) return;

  const obs = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((x) => x.isIntersecting)
        .sort((a, b) => (b.intersectionRatio || 0) - (a.intersectionRatio || 0))[0];

      if (!visible) return;
      const id = visible.target.id;
      for (const a of links) {
        const active = a.getAttribute('href') === `#${id}`;
        a.classList.toggle('active', active);
      }
    },
    { root: null, threshold: [0.2, 0.35, 0.5], rootMargin: '-20% 0px -65% 0px' }
  );

  sections.forEach((s) => obs.observe(s));
}

function setupModal() {
  const modal = $('#leadsModal');
  if (!modal) return;

  const openBtn = $('#viewLeadsBtn');
  const closeBtn = $('#closeModalBtn');
  const closeBtn2 = $('#closeModalBtn2');
  const clearBtn = $('#clearLeadsBtn');

  const close = () => {
    try { modal.close(); } catch {}
  };

  const open = () => {
    renderLeads();
    try { modal.showModal(); } catch {}
  };

  openBtn?.addEventListener('click', open);
  closeBtn?.addEventListener('click', close);
  closeBtn2?.addEventListener('click', close);

  clearBtn?.addEventListener('click', () => {
    saveLeads([]);
    renderLeads();
    showToast('Cleared', 'Local submissions removed.');
  });

  modal.addEventListener('click', (e) => {
    const rect = modal.getBoundingClientRect();
    const inDialog = (
      rect.top <= e.clientY && e.clientY <= rect.top + rect.height &&
      rect.left <= e.clientX && e.clientX <= rect.left + rect.width
    );
    if (!inDialog) close();
  });
}

function setupYear() {
  const el = $('#year');
  if (el) el.textContent = String(new Date().getFullYear());
}

setupYear();
setupNav();
setupModal();
attachLeadForm('joinForm', 'Join', 'Your join request is received. We will reach out soon.');
attachLeadForm('shareForm', 'Share', 'Your share request is received. We will review and follow up.');
attachLeadForm('connectForm', 'Connect', 'Request received. We will connect you with the right people.');
