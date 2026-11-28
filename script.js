(function () {
  'use strict';

  const dataScript = document.getElementById('data');
  if (!dataScript) {
    console.error('Data script not found');
    return;
  }

  let data;
  try {
    data = JSON.parse(dataScript.textContent);
  } catch (e) {
    console.error('Failed to parse data.json:', e);
    return;
  }

  const projectsContainer = document.getElementById('projects');
  const socialContainer = document.getElementById('social');

  function createLinkItem(item, hasDescription) {
    const a = document.createElement('a');
    a.href = item.url;
    a.className = 'output-item';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'name';
    nameSpan.textContent = item.name;
    a.appendChild(nameSpan);

    if (hasDescription && item.description) {
      const descSpan = document.createElement('span');
      descSpan.className = 'desc';
      descSpan.textContent = item.description;
      a.appendChild(descSpan);
    }

    return a;
  }

  function renderProjects() {
    if (!data.projects || !Array.isArray(data.projects)) return;
    data.projects.forEach(project => {
      const item = createLinkItem(project, true);
      projectsContainer.appendChild(item);
    });
  }

  function renderSocial() {
    if (!data.social || !Array.isArray(data.social)) return;
    data.social.forEach(social => {
      const item = createLinkItem(social, false);
      socialContainer.appendChild(item);
    });
  }

  function initSupportButton() {
    const btn = document.getElementById('support-btn');
    if (!btn) return;
    btn.addEventListener('click', function (e) {
      e.preventDefault();
    });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
      }
    });
  }

  function init() {
    renderProjects();
    renderSocial();
    initSupportButton();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();