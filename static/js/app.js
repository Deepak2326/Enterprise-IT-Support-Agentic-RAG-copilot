'use strict';

const byId = id => document.getElementById(id);
const chat = byId('chat');
const form = byId('chatForm');
const question = byId('question');
const workspace = byId('workspace');
const welcome = byId('welcome');
const sidebar = byId('sidebar');
const toggle = byId('toggleSidebar');
const mobile = window.matchMedia('(max-width: 760px)');
const modal = byId('uploadModal');

async function checkHealth() {
  const status = byId('health');
  try {
    const response = await fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!response.ok || (await response.json()).status !== 'ok') throw new Error();
    status.textContent = 'Online';
    status.classList.remove('unavailable');
  } catch {
    status.textContent = 'Unavailable';
    status.classList.add('unavailable');
  }
}

checkHealth();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) checkHealth();
});

function setSidebar(open) {
  const drawer = mobile.matches && open;
  document.body.classList.toggle('drawer', drawer);
  document.body.classList.toggle('collapsed', !mobile.matches && !open);
  document.querySelector('main').inert = drawer;
  byId('scrim').hidden = !drawer;
  sidebar.inert = !open;
  toggle.setAttribute('aria-expanded', String(open));
  if (drawer) byId('closeSidebar').focus();
}

function closeDrawer() {
  if (document.body.classList.contains('drawer')) {
    setSidebar(false);
    toggle.focus();
  }
}

setSidebar(!mobile.matches);
mobile.addEventListener('change', () => setSidebar(!mobile.matches));
toggle.onclick = () => setSidebar(sidebar.inert);
byId('closeSidebar').onclick = closeDrawer;
byId('scrim').onclick = closeDrawer;
document.addEventListener('keydown', event => {
  if (modal.open || event.isComposing) return;
  if (event.key === 'Escape') closeDrawer();
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.altKey && event.key.toLowerCase() === 'n') {
    event.preventDefault();
    newChat();
  } else if (event.key === '/' && !event.altKey && event.target !== question) {
    event.preventDefault();
    closeDrawer();
    question.focus();
  }
});

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function safeLink(link, url) {
  if (!/^https?:\/\//i.test(url)) {
    link.replaceWith(document.createTextNode(link.textContent));
    return;
  }
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
}

function renderMarkdown(text) {
  const content = element('div', 'response', '');
  // Keep answers readable as plain text if either local dependency fails to load.
  if (!window.marked || !window.DOMPurify?.isSupported) {
    content.textContent = text;
    content.style.whiteSpace = 'pre-wrap';
    return content;
  }
  const html = marked.parse(text, { gfm: true, breaks: true });
  const clean = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'em', 'del', 'hr', 'blockquote', 'pre', 'code',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'a',
      'table', 'thead', 'tbody', 'tr', 'th', 'td',
    ],
    ALLOWED_ATTR: ['href', 'start'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
  clean.querySelectorAll('a').forEach(link => safeLink(link, link.getAttribute('href')));
  clean.querySelectorAll('pre, table').forEach(block => { block.tabIndex = 0; });
  content.append(clean);
  return content;
}

function addSources(container, source, citations = []) {
  if (source === 'private_kb') {
    container.append(element('p', 'source', 'Company knowledge base'));
    return;
  }
  if (source === 'web_search') {
    container.append(element('p', 'source warning',
      'External web sources. Check with IT before changing company-managed systems.'));
  }
  if (!citations.length) return;
  const details = document.createElement('details');
  details.className = 'sources';
  const label = source === 'insufficient_evidence' ? 'Web results reviewed' : 'Sources';
  details.append(element('summary', '', label + ' (' + citations.length + ')'));
  const list = document.createElement('ol');
  for (const citation of citations) {
    const item = document.createElement('li');
    const link = element('a', '', citation.title || citation.url);
    item.append(link);
    safeLink(link, citation.url);
    list.append(item);
  }
  details.append(list);
  container.append(details);
}

function copyButton(text) {
  const button = byId('copyAction').content.firstElementChild.cloneNode(true);
  const label = button.querySelector('span');
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      label.textContent = 'Copied';
    } catch {
      label.textContent = 'Copy failed. Select the text to copy it.';
    }
    setTimeout(() => { label.textContent = 'Copy'; }, 2200);
  };
  return button;
}

let pendingChat = null;

function resizeInput() {
  question.style.height = 'auto';
  question.style.height = question.scrollHeight + 'px';
}

// Also remeasure wrapped text when the sidebar or viewport changes width.
let inputWidth;
new ResizeObserver(([entry]) => {
  if (entry.contentRect.width !== inputWidth) {
    inputWidth = entry.contentRect.width;
    resizeInput();
  }
}).observe(form);

function updateComposer() {
  resizeInput();
  byId('send').disabled = !!pendingChat || !question.value.trim();
  form.setAttribute('aria-busy', String(!!pendingChat));
  question.setCustomValidity('');
}

function newChat() {
  pendingChat?.abort();
  pendingChat = null;
  chat.replaceChildren();
  welcome.hidden = false;
  workspace.scrollTop = 0;
  closeDrawer();
  question.value = '';
  updateComposer();
  question.focus();
}

async function askAgent(q) {
  if (pendingChat || !q) return;
  const length = Array.from(q).length;
  if (length < 2 || length > 3000) {
    question.setCustomValidity('Enter a question between 2 and 3,000 characters.');
    question.reportValidity();
    return;
  }
  const request = new AbortController();
  pendingChat = request;
  welcome.hidden = true;
  question.value = '';
  updateComposer();
  const reply = byId('reply').content.firstElementChild.cloneNode(true);
  const answer = reply.querySelector('.answer');
  chat.append(element('article', 'user', q), reply);
  workspace.scrollTop = workspace.scrollHeight;
  if (!mobile.matches) question.focus();

  const timeout = setTimeout(() => request.abort(), 180000);
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: q }),
      signal: request.signal,
    });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (typeof data.answer !== 'string') throw new Error();
    const atBottom = workspace.scrollHeight - workspace.scrollTop - workspace.clientHeight < 4;
    answer.replaceChildren(renderMarkdown(data.answer));
    addSources(answer, data.source_used, data.citations);
    if (navigator.clipboard?.writeText) answer.append(copyButton(data.answer));
    if (atBottom) reply.scrollIntoView({ block: 'nearest' });
  } catch {
    const message = request.signal.aborted
      ? 'The request timed out. Please try again.'
      : 'I couldn’t get a response. Please try again in a moment.';
    answer.replaceChildren(element('p', 'error', message));
  } finally {
    clearTimeout(timeout);
    // An aborted request must never unlock the composer for a newer question.
    if (pendingChat === request) {
      pendingChat = null;
      updateComposer();
    }
  }
}

byId('newChat').onclick = newChat;
question.addEventListener('input', updateComposer);
question.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    if (!event.repeat && !byId('send').disabled) form.requestSubmit();
  }
});
form.addEventListener('submit', event => {
  event.preventDefault();
  askAgent(question.value.trim());
});
document.querySelectorAll('[data-question]').forEach(button => {
  button.onclick = () => askAgent(button.dataset.question);
});
updateComposer();

// Document upload
const uploadForm = byId('uploadForm');
const fileInput = byId('fileInput');
const adminKey = byId('adminKey');
const dropZone = byId('dropZone');
const fileInfo = byId('fileInfo');
const uploadBtn = byId('uploadBtn');
const uploadStatus = byId('uploadStatus');
let selectedFile = null;
let pendingUpload = null;

function updateUpload() {
  uploadBtn.disabled = !!pendingUpload || !selectedFile || !adminKey.value.trim();
  uploadBtn.textContent = pendingUpload ? 'Uploading…' : 'Upload';
  adminKey.disabled = dropZone.disabled = !!pendingUpload;
}

function feedback(message, state = '') {
  uploadStatus.className = state;
  uploadStatus.textContent = message;
}

function chooseFile(files) {
  if (pendingUpload) return;
  selectedFile = null;
  fileInfo.textContent = 'Drag and drop a file here';
  feedback('');
  if (files.length > 1) {
    feedback('Choose one file at a time.', 'error');
  } else if (files.length) {
    const file = files[0];
    if (!/\.(pdf|txt|md|docx)$/i.test(file.name)) {
      feedback('Choose a PDF, TXT, Markdown (.md), or DOCX file.', 'error');
    } else {
      selectedFile = file;
      const size = file.size < 1024 ? file.size + ' bytes' : (file.size / 1024).toFixed(1) + ' KB';
      fileInfo.textContent = file.name + ' · ' + size;
    }
  }
  updateUpload();
}

byId('openUpload').onclick = () => {
  closeDrawer();
  modal.showModal();
};
byId('cancelUpload').onclick = byId('closeUpload').onclick = () => modal.close();
modal.addEventListener('close', () => {
  pendingUpload?.abort();
  pendingUpload = null;
  uploadForm.reset();
  dropZone.classList.remove('dragging');
  chooseFile([]);
});
dropZone.onclick = () => fileInput.click();
fileInput.onchange = () => {
  chooseFile(fileInput.files);
  fileInput.value = '';
};
adminKey.oninput = updateUpload;
dropZone.ondragover = event => {
  event.preventDefault();
  if (!pendingUpload) dropZone.classList.add('dragging');
};
dropZone.ondragleave = () => dropZone.classList.remove('dragging');
dropZone.ondrop = event => {
  event.preventDefault();
  dropZone.classList.remove('dragging');
  chooseFile(event.dataTransfer.files);
};

uploadForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (uploadBtn.disabled) return;
  const request = new AbortController();
  const body = new FormData();
  body.append('file', selectedFile);
  pendingUpload = request;
  updateUpload();
  feedback('Adding document to company knowledge…');
  try {
    const response = await fetch('/api/ingest', {
      method: 'POST',
      headers: { 'X-Admin-Key': adminKey.value },
      body,
      signal: request.signal,
      redirect: 'error',
    });
    if (pendingUpload !== request) return;
    if (response.status === 401) {
      feedback('Invalid admin key. Check the key and try again.', 'error');
    } else if (response.ok) {
      const result = await response.json();
      if (pendingUpload !== request) return;
      selectedFile = null;
      fileInfo.textContent = 'Drag and drop a file here';
      feedback(result.file + ' was added to company knowledge.', 'success');
    } else {
      feedback('Could not add this document. Check the file and try again.', 'error');
    }
  } catch {
    if (pendingUpload === request) feedback('Upload failed. Please try again.', 'error');
  } finally {
    if (pendingUpload === request) {
      pendingUpload = null;
      adminKey.value = '';
      updateUpload();
    }
  }
});
