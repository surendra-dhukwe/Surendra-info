
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

let profile = {};
let profilePhotoUrl = '';
let websitePhotoUrl = '';
let secretClicks = 0;
let clickTimer = null;
let isSaving = false;

const escapeHtml = value =>
  String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);

function safeUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol)
      ? url.href
      : '';
  } catch {
    return '';
  }
}

function safeWebUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    return ['http:', 'https:'].includes(url.protocol)
      ? url.href
      : '';
  } catch {
    return '';
  }
}

/* Allow only basic formatting in rich text fields */
function cleanRichHtml(html) {
  const doc = new DOMParser().parseFromString(
    String(html || ''),
    'text/html'
  );

  const allowedTags = new Set([
    'P', 'BR', 'B', 'STRONG', 'I', 'EM',
    'U', 'UL', 'OL', 'LI', 'A'
  ]);

  function cleanNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtml(node.textContent);
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return '';
    }

    const tag = node.tagName;
    const children = [...node.childNodes]
      .map(cleanNode)
      .join('');

    if (!allowedTags.has(tag)) {
      return children;
    }

    if (tag === 'BR') {
      return '<br>';
    }

    if (tag === 'A') {
      const href = safeWebUrl(node.getAttribute('href'));

      if (!href) {
        return children;
      }

      return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${children}</a>`;
    }

    return `<${tag.toLowerCase()}>${children}</${tag.toLowerCase()}>`;
  }

  return [...doc.body.childNodes]
    .map(cleanNode)
    .join('');
}

function showModal(id) {
  const modal = $('#' + id);
  if (!modal) return;

  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
}

function hideModal(id) {
  const modal = $('#' + id);
  if (!modal) return;

  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
}

function toast(message) {
  const element = $('#toast');
  if (!element) return;

  element.textContent = message;
  element.classList.add('show');

  setTimeout(() => {
    element.classList.remove('show');
  }, 2500);
}

async function responseData(response) {
  let data = {};

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(
      data.error || `Request failed (${response.status})`
    );
  }

  return data;
}

/* =========================
   PUBLIC PORTFOLIO RENDER
========================= */

function render(input) {
  const p = input || {};
  profile = p;

  const name = p.name || 'Your Name';

  $('#name').innerHTML =
    `${escapeHtml(name)}<span>.</span>`;

  $('#navName').textContent = p.name || 'Surendra';
  $('#footerName').textContent = name;
  $('#role').textContent = p.role || 'Your professional role';

  $('#tagline').textContent =
    p.tagline || 'A short professional introduction will appear here.';

  $('#about').innerHTML = p.about
    ? cleanRichHtml(p.about)
    : 'Your professional summary will appear here.';

  /* Profile photo */
  if (p.photo && safeWebUrl(p.photo)) {
    $('#photo').src = p.photo;
    $('#photo').hidden = false;
    $('#photoPlaceholder').hidden = true;
  } else {
    $('#photo').hidden = true;
    $('#photoPlaceholder').hidden = false;
  }

  /* Skills */
  const skills = Array.isArray(p.skills) ? p.skills : [];

  $('#skills').innerHTML = skills.length
    ? skills.map(skill =>
        `<span class="chip">${escapeHtml(skill)}</span>`
      ).join('')
    : '<span class="muted">Add your skills in edit mode.</span>';

  /* Experience */
  const experience = Array.isArray(p.experience)
    ? p.experience
    : [];

  $('#experience').innerHTML = experience.length
    ? experience.map(item => `
        <div class="timeline-item">
          <h4 class="item-title">${escapeHtml(item.title)}</h4>
          <div class="item-meta">
            ${escapeHtml(item.company)}
            ${item.period ? ' · ' + escapeHtml(item.period) : ''}
          </div>
          <div class="item-desc">
            ${cleanRichHtml(item.description || '')}
          </div>
        </div>
      `).join('')
    : 'Your work experience will appear here.';

  /* Education */
  const education = Array.isArray(p.education)
    ? p.education
    : [];

  $('#education').innerHTML = education.length
    ? education.map(item => `
        <div class="info-card">
          <h4>${escapeHtml(item.degree)}</h4>
          <p>
            ${escapeHtml(item.institute)}
            ${item.year ? ' · ' + escapeHtml(item.year) : ''}
          </p>
          <div class="item-desc">
            ${cleanRichHtml(item.details || '')}
          </div>
        </div>
      `).join('')
    : 'Your education details will appear here.';


  /* Projects */
  const projects = Array.isArray(p.projects) ? p.projects : [];

  $('#projectsList').innerHTML = projects.length
    ? projects.map(item => {
        const projectUrl = safeWebUrl(item.url);
        const imageUrl = safeWebUrl(item.image);

        return `
          <article class="project-card">
            ${imageUrl
  ? `
    <img
      class="project-image"
      src="${escapeHtml(imageUrl)}"
      data-full="${escapeHtml(imageUrl)}"
      data-link="${escapeHtml(projectUrl)}"
      alt="${escapeHtml(item.title || 'Project image')}"
      loading="lazy"
      title="Click to preview • Double-click to visit"
      tabindex="0"
    >

    <p class="project-image-hint">
      <span>↗</span> Click to preview · Double-click to visit
    </p>
  `
  : ''
}

            <h4>${escapeHtml(item.title || 'Project')}</h4>

            <div class="item-desc">
              ${escapeHtml(item.description || '')}
            </div>

            ${projectUrl
              ? `<p>
                  <a class="text-link"
                    href="${escapeHtml(projectUrl)}"
                    target="_blank"
                    rel="noopener noreferrer">
                    View project ↗
                  </a>
                </p>`
              : ''
            }
          </article>
        `;
      }).join('')
    : 'Your projects and website links will appear here.';

  /* Featured website */
  const featured = !!(
    p.websiteUrl ||
    p.websitePhoto ||
    p.websiteCaption
  );

  $('#websiteFeature').hidden = !featured;

  if (featured) {
    const websiteImage = safeWebUrl(p.websitePhoto);
    const websiteLink = safeWebUrl(p.websiteUrl);

    $('#websitePhoto').hidden = !websiteImage;

    if (websiteImage) {
      $('#websitePhoto').src = websiteImage;
    } else {
      $('#websitePhoto').removeAttribute('src');
    }

    $('#websiteCaption').textContent =
      p.websiteCaption || 'Featured website';

    $('#websiteUrl').hidden = !websiteLink;

    if (websiteLink) {
      $('#websiteUrl').href = websiteLink;
    }
  }

  /* Contact links */
  const links = [];

  if (p.phone) {
    links.push([
      '☎',
      'Phone',
      `tel:${p.phone.replace(/[^\d+]/g, '')}`
    ]);
  }

  if (p.whatsapp) {
    links.push([
      '◉',
      'WhatsApp',
      `https://wa.me/${p.whatsapp.replace(/\D/g, '')}`
    ]);
  }

  if (p.email) {
    links.push(['✉', 'Gmail', `mailto:${p.email}`]);
  }

  if (p.github && safeWebUrl(p.github)) {
    links.push(['⌘', 'GitHub', safeWebUrl(p.github)]);
  }

  if (p.websiteUrl && safeWebUrl(p.websiteUrl)) {
    links.push(['↗', 'Website', safeWebUrl(p.websiteUrl)]);
  }

  if (p.location) {
    links.push(['⌖', 'Location', null, p.location]);
  }

  $('#contactLinks').innerHTML = links.length
    ? links.map(([icon, label, url, plain]) => {
        if (!url) {
          return `
            <span class="contact-link">
              ${icon} ${escapeHtml(plain)}
            </span>
          `;
        }

        const isExternal =
          url.startsWith('http://') ||
          url.startsWith('https://');

        return `
          <a class="contact-link"
             href="${escapeHtml(url)}"
             target="${isExternal ? '_blank' : '_self'}"
             rel="noopener noreferrer">
            ${icon} ${label}
          </a>
        `;
      }).join('')
    : '<span class="muted">Contact details will appear here.</span>';

  $('#year').textContent = new Date().getFullYear();
}

/* =========================
   LOAD PROFILE
========================= */

async function load() {
  try {
    const response = await fetch('/api/profile');
    const data = await responseData(response);

    render(data);
  } catch (error) {
    console.error('Profile loading error:', error);
    toast('Could not connect to server. Check MongoDB.');
  }
}

/* =========================
   SECRET ADMIN BUTTON
========================= */

$('#secretButton').addEventListener('click', () => {
  secretClicks++;
  clearTimeout(clickTimer);

  clickTimer = setTimeout(() => {
    secretClicks = 0;
  }, 1200);

  if (secretClicks >= 3) {
    secretClicks = 0;
    showModal('loginModal');

    setTimeout(() => {
      $('#password').focus();
    }, 100);
  }
});

/* =========================
   MODAL CLOSE
========================= */

$$('[data-close]').forEach(button => {
  button.addEventListener('click', () => {
    hideModal(button.dataset.close);
  });
});

$$('.modal').forEach(modal => {
  modal.addEventListener('click', event => {
    if (event.target === modal) {
      hideModal(modal.id);
    }
  });
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    $$('.modal.open').forEach(modal => {
      hideModal(modal.id);
    });
  }
});

/* =========================
   ADMIN LOGIN
========================= */

$('#loginForm').addEventListener('submit', async event => {
  event.preventDefault();

  $('#loginError').textContent = '';

  const loginButton = $('#loginForm button[type="submit"]');
  loginButton.disabled = true;

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        password: $('#password').value
      })
    });

    await responseData(response);

    hideModal('loginModal');
    $('#password').value = '';

    await openEditor();

  } catch (error) {
    $('#loginError').textContent =
      error.message || 'Login failed.';

  } finally {
    loginButton.disabled = false;
  }
});

/* =========================
   OPEN EDITOR
========================= */

async function openEditor() {
  try {
    const response = await fetch('/api/auth');

    if (!response.ok) {
      showModal('loginModal');
      return;
    }

    fillEditor(profile);
    showModal('editorModal');

  } catch (error) {
    console.error('Editor authentication error:', error);
    toast('Could not verify admin session.');
  }
}

function setVal(name, value) {
  const element = $(`[name="${name}"]`);

  if (element) {
    element.value = value ?? '';
  }
}

/* =========================
   FILL EDITOR
========================= */

function fillEditor(p = {}) {
  [
    'name',
    'role',
    'tagline',
    'phone',
    'whatsapp',
    'email',
    'github',
    'location',
    'websiteUrl',
    'websiteCaption'
  ].forEach(key => {
    setVal(key, p[key]);
  });

  $('#aboutEditor').innerHTML =
    p.about ? cleanRichHtml(p.about) : '';

  profilePhotoUrl = p.photo || '';
  websitePhotoUrl = p.websitePhoto || '';

  preview('#profilePreview', profilePhotoUrl);
  preview('#websitePreview', websitePhotoUrl);

  $('#skillsEditor').innerHTML = '';
  (Array.isArray(p.skills) ? p.skills : [])
    .forEach(addSkillRow);

  $('#experienceEditor').innerHTML = '';
  (Array.isArray(p.experience) ? p.experience : [])
    .forEach(addExperienceRow);

  $('#educationEditor').innerHTML = '';
  (Array.isArray(p.education) ? p.education : [])
    .forEach(addEducationRow);

  $('#projectsEditor').innerHTML = '';
  (Array.isArray(p.projects) ? p.projects : [])
    .forEach(addProjectRow);

  if (!(p.skills || []).length) {
    addSkillRow('');
  }
}

/* =========================
   IMAGE PREVIEW
========================= */

function preview(selector, url) {
  const element = $(selector);
  const validUrl = safeWebUrl(url);

  element.innerHTML = validUrl
    ? `<img src="${escapeHtml(validUrl)}" alt="Preview">`
    : 'No image selected';
}

/* =========================
   DELETE BUTTON
========================= */

function removeButton() {
  return `
    <button type="button" class="delete-item">
      Delete
    </button>
  `;
}

function wireDelete(element) {
  const button = $('.delete-item', element);

  if (!button) return;

  button.addEventListener('click', () => {
    element.remove();
  });
}

/* =========================
   SKILLS
========================= */

function addSkillRow(value = '') {
  const element = document.createElement('div');

  element.className = 'repeat-item';

  element.innerHTML = `
    <input
      class="wide skill-value"
      placeholder="Skill name"
      value="${escapeHtml(value)}"
    >
    ${removeButton()}
  `;

  $('#skillsEditor').append(element);
  wireDelete(element);
}

/* =========================
   EXPERIENCE
========================= */

function addExperienceRow(item = {}) {
  const element = document.createElement('div');

  element.className = 'repeat-item';

  element.innerHTML = `
    <input
      class="exp-title"
      placeholder="Job title / role"
      value="${escapeHtml(item.title || '')}"
    >

    <input
      class="exp-company"
      placeholder="Company"
      value="${escapeHtml(item.company || '')}"
    >

    <input
      class="exp-period"
      placeholder="Period"
      value="${escapeHtml(item.period || '')}"
    >

    <textarea
      class="wide exp-desc"
      rows="2"
      placeholder="Description (bold/italic HTML supported)"
    >${escapeHtml(item.description || '')}</textarea>

    ${removeButton()}
  `;

  $('#experienceEditor').append(element);
  wireDelete(element);
}

/* =========================
   EDUCATION
========================= */

function addEducationRow(item = {}) {
  const element = document.createElement('div');

  element.className = 'repeat-item';

  element.innerHTML = `
    <input
      class="edu-degree"
      placeholder="Degree / course"
      value="${escapeHtml(item.degree || '')}"
    >

    <input
      class="edu-institute"
      placeholder="Institute"
      value="${escapeHtml(item.institute || '')}"
    >

    <input
      class="edu-year"
      placeholder="Year"
      value="${escapeHtml(item.year || '')}"
    >

    <textarea
      class="wide edu-details"
      rows="2"
      placeholder="Details"
    >${escapeHtml(item.details || '')}</textarea>

    ${removeButton()}
  `;

  $('#educationEditor').append(element);
  wireDelete(element);
}

/* =========================
   PROJECTS - MULTIPLE ROW FIX
========================= */


function addProjectRow(x = {}) {
  const d = document.createElement('div');
  d.className = 'repeat-item project-repeat-item';
  d.dataset.imageUrl = x.image || '';

  d.innerHTML = `
    <input class="project-title"
      placeholder="Project title"
      value="${escapeHtml(x.title || '')}">

    <input class="project-url"
      placeholder="Website / GitHub URL"
      value="${escapeHtml(x.url || '')}">

    <textarea class="wide project-desc"
      rows="2"
      placeholder="Project description">${escapeHtml(x.description || '')}</textarea>

    <div class="wide project-upload-row">
      <label class="project-file-label">
        Project image
        <input class="project-image-file"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif">
      </label>

      <div class="project-image-preview">
        ${x.image
          ? `<img src="${escapeHtml(x.image)}" alt="Project preview">`
          : '<span>No image selected</span>'}
      </div>
    </div>

    ${removeButton()}
  `;

  $('#projectsEditor').append(d);
  wireDelete(d);

  const fileInput = $('.project-image-file', d);

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast('Image must be under 5 MB.');
      fileInput.value = '';
      return;
    }

    const previewBox = $('.project-image-preview', d);
    previewBox.innerHTML = '<span>Uploading image...</span>';

    try {
      const fd = new FormData();
      fd.append('image', file);

      const response = await fetch('/api/upload', {
        method: 'POST',
        body: fd
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Image upload failed.');
      }

      d.dataset.imageUrl = result.url;

      previewBox.innerHTML = `
        <img src="${escapeHtml(result.url)}"
          alt="Project preview"
          onerror="this.style.display='none';this.parentElement.textContent='Preview unavailable';">
      `;

      toast('Project image uploaded successfully.');
      fileInput.value = '';

    } catch (error) {
      previewBox.textContent = 'Upload failed. Please try again.';
      toast(error.message || 'Image upload failed.');
    }
  });
}


/* =========================
   ADD BUTTONS
========================= */

$('#addSkill').addEventListener('click', () => {
  addSkillRow('');
});

$('#addExperience').addEventListener('click', () => {
  addExperienceRow();
});

$('#addEducation').addEventListener('click', () => {
  addEducationRow();
});

$('#addProject').addEventListener('click', () => {
  addProjectRow();

  /* Bring the new project card into view */
  const cards = $$('.project-repeat-item', $('#projectsEditor'));
  const latestCard = cards[cards.length - 1];

  if (latestCard) {
    latestCard.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest'
    });

    $('.project-title', latestCard).focus();
  }
});

/* =========================
   EDITOR TABS
========================= */

$$('.tab').forEach(button => {
  button.addEventListener('click', () => {
    $$('.tab').forEach(tab => {
      tab.classList.toggle('active', tab === button);
    });

    $$('.tab-panel').forEach(panel => {
      panel.classList.toggle(
        'active',
        panel.id === button.dataset.tab
      );
    });
  });
});

/* =========================
   ABOUT TEXT FORMATTING
========================= */

$$('[data-format]').forEach(button => {
  button.addEventListener('click', () => {
    const command = button.dataset.format;

    $('#aboutEditor').focus();

    document.execCommand(command, false, null);
  });
});

/* =========================
   IMAGE UPLOAD
========================= */

async function upload(input, previewSel) {
  const file = input.files?.[0];
  if (!file) return '';

  if (!file.type.startsWith('image/')) {
    toast('Please select a valid image.');
    input.value = '';
    return '';
  }

  if (file.size > 5 * 1024 * 1024) {
    toast('Image must be under 5 MB.');
    input.value = '';
    return '';
  }

  try {
    const fd = new FormData();
    fd.append('image', file);

    const r = await fetch('/api/upload', {
      method: 'POST',
      body: fd,
      credentials: 'include'
    });

    const d = await r.json().catch(() => ({}));

    if (!r.ok) {
      throw new Error(d.error || `Upload failed (${r.status})`);
    }

    const imageUrl = d.url || d.secure_url;

    if (!imageUrl || !/^https:\/\/res\.cloudinary\.com\//i.test(imageUrl)) {
      throw new Error('Server did not return a valid Cloudinary image URL.');
    }

    preview(previewSel, imageUrl);
    toast('Image uploaded successfully.');
    return imageUrl;

  } catch (error) {
    toast(error.message || 'Image upload failed.');
    throw error;
  }
}

$('#profileUpload').addEventListener('change', async () => {
  try {
    const url = await upload(
      $('#profileUpload'),
      '#profilePreview'
    );

    if (url) {
      profilePhotoUrl = url;
      toast("Profile photo uploaded successfully.");
    }
  } catch (err) {
    toast(err.message);
    console.error(err);
  }
});

$('#websiteUpload').addEventListener('change', async () => {
  try {
    const uploadedUrl = await upload(
      $('#websiteUpload'),
      '#websitePreview'
    );

    if (uploadedUrl) {
      websitePhotoUrl = uploadedUrl;
    }
  } catch (error) {
    console.error(error);
    toast(error.message || 'Website image upload failed.');
  }
});

/* =========================
   SAVE PORTFOLIO
========================= */

$('#editorForm').addEventListener('submit', async event => {
  event.preventDefault();

  if (isSaving) return;

  isSaving = true;

  const saveButton = $('#editorForm button[type="submit"]');

  saveButton.disabled = true;
  $('#saveStatus').textContent = 'Saving…';

  const val = name => {
    const element = $(`[name="${name}"]`);
    return element ? element.value.trim() : '';
  };

  const data = {};

  [
    'name',
    'role',
    'tagline',
    'phone',
    'whatsapp',
    'email',
    'github',
    'location',
    'websiteUrl',
    'websiteCaption'
  ].forEach(key => {
    data[key] = val(key);
  });

  /* Personal information */
  data.about = cleanRichHtml($('#aboutEditor').innerHTML);
  data.photo = profilePhotoUrl;
  data.websitePhoto = websitePhotoUrl;

  /* Skills */
  data.skills = $$('.skill-value', $('#skillsEditor'))
    .map(element => element.value.trim())
    .filter(Boolean);

  /* Experience */
  data.experience = $$('.repeat-item', $('#experienceEditor'))
    .map(element => ({
      title: $('.exp-title', element).value.trim(),
      company: $('.exp-company', element).value.trim(),
      period: $('.exp-period', element).value.trim(),
      description: cleanRichHtml(
        $('.exp-desc', element).value
      )
    }))
    .filter(item =>
      item.title || item.company || item.period || item.description
    );

  /* Education */
  data.education = $$('.repeat-item', $('#educationEditor'))
    .map(element => ({
      degree: $('.edu-degree', element).value.trim(),
      institute: $('.edu-institute', element).value.trim(),
      year: $('.edu-year', element).value.trim(),
      details: cleanRichHtml(
        $('.edu-details', element).value
      )
    }))
    .filter(item =>
      item.degree || item.institute || item.year || item.details
    );

  /* Projects - IMPORTANT: only project-repeat-item rows */
 
  data.projects = $$('.repeat-item', $('#projectsEditor'))
  .map(d => ({
    title: $('.project-title', d).value.trim(),
    url: $('.project-url', d).value.trim(),
    description: $('.project-desc', d).value.trim(),
    image: d.dataset.imageUrl || ''
  }))
  .filter(x => x.title || x.description || x.url || x.image);


  try {
    const response = await fetch('/api/profile', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(data)
    });

    const result = await responseData(response);

    render(result.profile || result);

    $('#saveStatus').textContent = 'Saved';
    toast('Portfolio updated successfully.');

  } catch (error) {
    console.error('Portfolio save error:', error);

    $('#saveStatus').textContent =
      error.message || 'Save failed';

    toast(error.message || 'Could not save portfolio.');

  } finally {
    isSaving = false;
    saveButton.disabled = false;
  }
});

/* =========================
   LOGOUT
========================= */

$('#logoutButton').addEventListener('click', async () => {
  try {
    const response = await fetch('/api/logout', {
      method: 'POST'
    });

    if (!response.ok) {
      throw new Error('Logout failed.');
    }

    hideModal('editorModal');
    toast('Signed out.');

  } catch (error) {
    toast(error.message || 'Could not sign out.');
  }
});

/* =========================
   START APPLICATION
========================= */
/* =========================
   RESUME PDF DOWNLOAD
========================= */

function resumePlainText(value) {
  const doc = new DOMParser().parseFromString(
    String(value || ''),
    'text/html'
  );

  return (doc.body.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function generateResumePDF(p) {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    throw new Error('PDF library load nahi hui. Page refresh karke try karo.');
  }

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  let y = 20;

  function checkSpace(height = 10) {
    if (y + height > pageHeight - 18) {
      pdf.addPage();
      y = 20;
    }
  }

  function addText(value, options = {}) {
    const text = String(value || '').trim();
    if (!text) return;

    const fontSize = options.size || 10;
    const fontStyle = options.bold ? 'bold' : 'normal';

    pdf.setFont('helvetica', fontStyle);
    pdf.setFontSize(fontSize);

    const lines = pdf.splitTextToSize(text, contentWidth);
    const lineHeight = fontSize * 0.48;

    checkSpace(lines.length * lineHeight + 3);

    pdf.text(lines, margin, y);
    y += lines.length * lineHeight + (options.gap ?? 3);
  }

  function addSection(title) {
    checkSpace(14);

    y += 3;
    pdf.setDrawColor(40, 90, 130);
    pdf.setLineWidth(0.5);
    pdf.line(margin, y, pageWidth - margin, y);

    y += 7;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.setTextColor(25, 55, 85);
    pdf.text(title.toUpperCase(), margin, y);

    y += 7;
    pdf.setTextColor(40, 40, 40);
  }

  /* Name and professional role */
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(23);
  pdf.setTextColor(20, 45, 75);

  const name = p.name || 'My Resume';
  const nameLines = pdf.splitTextToSize(name, contentWidth);

  pdf.text(nameLines, margin, y);
  y += nameLines.length * 10;

  addText(p.role, { size: 12, bold: true, gap: 3 });
  addText(p.tagline, { size: 10, gap: 3 });

  /* Contact details */
  const contacts = [
    p.phone,
    p.email,
    p.location,
    p.github
  ].filter(Boolean);

  if (contacts.length) {
    addText(contacts.join(' | '), { size: 9, gap: 4 });
  }

  /* About */
  if (p.about) {
    addSection('Professional Summary');
    addText(resumePlainText(p.about));
  }

  /* Skills */
  if (Array.isArray(p.skills) && p.skills.length) {
    addSection('Technical Skills');
    addText(p.skills.join('  |  '));
  }

  /* Experience */
  if (Array.isArray(p.experience) && p.experience.length) {
    addSection('Work Experience');

    p.experience.forEach(item => {
      addText(item.title, { size: 11, bold: true, gap: 1 });
      addText(
        [item.company, item.period].filter(Boolean).join(' | '),
        { size: 9, gap: 2 }
      );
      addText(resumePlainText(item.description), {
        size: 9,
        gap: 5
      });
    });
  }

  /* Education */
  if (Array.isArray(p.education) && p.education.length) {
    addSection('Education');

    p.education.forEach(item => {
      addText(item.degree, { size: 11, bold: true, gap: 1 });
      addText(
        [item.institute, item.year].filter(Boolean).join(' | '),
        { size: 9, gap: 2 }
      );
      addText(resumePlainText(item.details), {
        size: 9,
        gap: 5
      });
    });
  }

  /* Projects */
  if (Array.isArray(p.projects) && p.projects.length) {
    addSection('Projects');

    p.projects.forEach(item => {
      addText(item.title, { size: 11, bold: true, gap: 1 });
      addText(resumePlainText(item.description), {
        size: 9,
        gap: 2
      });

      if (item.url) {
        addText(item.url, { size: 9, gap: 5 });
      }
    });
  }

  /* Page numbers */
  const totalPages = pdf.internal.getNumberOfPages();

  for (let page = 1; page <= totalPages; page++) {
    pdf.setPage(page);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(120, 120, 120);
    pdf.text(
      `Page ${page} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  const safeName = (p.name || 'Resume')
    .replace(/[^a-z0-9_-]/gi, '_');

  pdf.save(`${safeName}_Resume.pdf`);
}


/* Download latest saved profile - ADMIN ONLY */
const downloadResumeButton = $('#downloadResume');

if (downloadResumeButton) {
  downloadResumeButton.addEventListener('click', async () => {
    const status = $('#resumeStatus');

    try {
      downloadResumeButton.disabled = true;

      if (status) {
        status.textContent = 'Preparing your latest resume...';
      }

      const response = await fetch('/api/resume', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include'
      });

      const result = await responseData(response);

      if (!result.profile) {
        throw new Error('Resume profile data not found.');
      }

      profile = result.profile;

      generateResumePDF(result.profile);

      if (status) {
        status.textContent = 'Resume downloaded successfully.';
      }

      toast('Resume PDF downloaded successfully.');

    } catch (error) {
      console.error('Resume download error:', error);

      if (status) {
        status.textContent = error.message || 'Resume download failed.';
      }

      toast(error.message || 'Could not download resume.');

    } finally {
      downloadResumeButton.disabled = false;
    }
  });
}


/* =========================
   PROJECT IMAGE LIGHTBOX
========================= */

let projectClickTimer = null;

function closeProjectLightbox() {
  const lightbox = $('#projectLightbox');
  if (lightbox) {
    lightbox.remove();
  }
}

function openProjectLightbox(imageUrl, projectUrl) {
  closeProjectLightbox();

  const lightbox = document.createElement('div');
  lightbox.id = 'projectLightbox';
  lightbox.className = 'project-lightbox';

  lightbox.innerHTML = `
    <div class="lightbox-content">
      <button type="button" class="lightbox-close"
        aria-label="Close image">×</button>

      <img src="${escapeHtml(imageUrl)}" alt="Project preview">

      ${projectUrl ? `
        <a class="button primary lightbox-visit"
          href="${escapeHtml(projectUrl)}"
          target="_blank"
          rel="noopener noreferrer">
          Visit Project ↗
        </a>
      ` : ''}
    </div>
  `;

  document.body.appendChild(lightbox);

  lightbox.addEventListener('click', event => {
    if (
      event.target === lightbox ||
      event.target.closest('.lightbox-close')
    ) {
      closeProjectLightbox();
    }
  });
}

/* Single click = preview, double click = website */
$('#projectsList').addEventListener('click', event => {
  const image = event.target.closest('.project-image');
  if (!image) return;

  clearTimeout(projectClickTimer);

  projectClickTimer = setTimeout(() => {
    openProjectLightbox(
      image.dataset.full,
      image.dataset.link
    );
  }, 280);
});

$('#projectsList').addEventListener('dblclick', event => {
  const image = event.target.closest('.project-image');
  if (!image) return;

  clearTimeout(projectClickTimer);

  const projectUrl = safeWebUrl(image.dataset.link);

  if (projectUrl) {
    window.open(projectUrl, '_blank', 'noopener,noreferrer');
  } else {
    toast('This project has no website link.');
  }
});

/* Keyboard support */
$('#projectsList').addEventListener('keydown', event => {
  const image = event.target.closest('.project-image');
  if (!image) return;

  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();

    openProjectLightbox(
      image.dataset.full,
      image.dataset.link
    );
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    closeProjectLightbox();
  }
});

load();
