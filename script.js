/* ─────────────────────────────────────────────
   CONFIG — replace with your Supabase values
   ───────────────────────────────────────────── */
const SUPABASE_URL = 'https://sgvjrhhkvlubmavkeuhc.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNndmpyaGhrdmx1Ym1hdmtldWhjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY0MDU5NzcsImV4cCI6MjA5MTk4MTk3N30.6RAc-mWS3l6-P2a_9Su0tSSij46AlXb3q5BcMnBeIIM';

/* ─────────────────────────────────────────────
   INIT
   ───────────────────────────────────────────── */
const { createClient } = supabase;
const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ─────────────────────────────────────────────
   STATE
   ───────────────────────────────────────────── */
let currentUser = null;
let editingPostId = null;
let selectedFile = null;
let pendingDeleteId = null;

/* ─────────────────────────────────────────────
   DOM REFS
   ───────────────────────────────────────────── */
const ownerToggle    = document.getElementById('ownerToggle');
const loginOverlay   = document.getElementById('loginOverlay');
const modalClose     = document.getElementById('modalClose');
const loginEmail     = document.getElementById('loginEmail');
const loginPassword  = document.getElementById('loginPassword');
const authError      = document.getElementById('authError');
const loginSubmit    = document.getElementById('loginSubmit');
const loginBtnText   = document.getElementById('loginBtnText');
const loginSpinner   = document.getElementById('loginSpinner');

const adminPanel     = document.getElementById('adminPanel');
const logoutBtn      = document.getElementById('logoutBtn');
const editBanner     = document.getElementById('editBanner');
const cancelEditBtn  = document.getElementById('cancelEdit');
const postTitleInput = document.getElementById('postTitle');
const postBodyInput  = document.getElementById('postBody');
const clearBtn       = document.getElementById('clearBtn');
const publishBtn     = document.getElementById('publishBtn');
const publishBtnText = document.getElementById('publishBtnText');
const publishSpinner = document.getElementById('publishSpinner');

const imageInput     = document.getElementById('imageInput');
const imagePreview   = document.getElementById('imagePreview');
const dropZone       = document.getElementById('dropZone');
const dropPlaceholder= document.getElementById('dropPlaceholder');
const removeImgBtn   = document.getElementById('removeImg');

const loadingState   = document.getElementById('loadingState');
const emptyState     = document.getElementById('emptyState');
const postsGrid      = document.getElementById('postsGrid');

const deleteOverlay  = document.getElementById('deleteOverlay');
const cancelDelete   = document.getElementById('cancelDelete');
const confirmDelete  = document.getElementById('confirmDelete');
const deleteBtnText  = document.getElementById('deleteBtnText');
const deleteSpinner  = document.getElementById('deleteSpinner');

/* ─────────────────────────────────────────────
   AUTH
   ───────────────────────────────────────────── */
async function checkSession() {
  const { data: { session } } = await sb.auth.getSession();
  if (session) setOwnerUI(session.user);
}

function setOwnerUI(user) {
  currentUser = user;
  ownerToggle.textContent = 'Log out';
  adminPanel.classList.add('visible');
}

function clearOwnerUI() {
  currentUser = null;
  ownerToggle.textContent = 'Owner';
  adminPanel.classList.remove('visible');
  clearForm();
  // Re-render to hide admin actions on cards
  document.querySelectorAll('.post-admin-actions').forEach(el => el.style.display = 'none');
}

ownerToggle.addEventListener('click', () => {
  if (currentUser) {
    sb.auth.signOut();
    clearOwnerUI();
  } else {
    openModal(loginOverlay);
  }
});

modalClose.addEventListener('click', () => closeModal(loginOverlay));
loginOverlay.addEventListener('click', e => { if (e.target === loginOverlay) closeModal(loginOverlay); });

loginSubmit.addEventListener('click', async () => {
  const email = loginEmail.value.trim();
  const pass  = loginPassword.value;
  authError.textContent = '';
  if (!email || !pass) { authError.textContent = 'Please fill in both fields.'; return; }

  setLoading(loginSubmit, loginBtnText, loginSpinner, 'Signing in…');

  const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });

  resetLoading(loginSubmit, loginBtnText, loginSpinner, 'Sign in');

  if (error) {
    authError.textContent = 'Wrong email or password.';
    return;
  }

  closeModal(loginOverlay);
  loginEmail.value = '';
  loginPassword.value = '';
  setOwnerUI(data.user);
  renderAdminActionsOnCards();
});

logoutBtn.addEventListener('click', async () => {
  await sb.auth.signOut();
  clearOwnerUI();
});

/* ─────────────────────────────────────────────
   IMAGE HANDLING
   ───────────────────────────────────────────── */
dropZone.addEventListener('click', () => imageInput.click());

imageInput.addEventListener('change', () => {
  if (imageInput.files[0]) loadImagePreview(imageInput.files[0]);
});

dropZone.addEventListener('dragover', e => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', e => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file && file.type.startsWith('image/')) loadImagePreview(file);
});

removeImgBtn.addEventListener('click', e => {
  e.stopPropagation();
  clearImage();
});

function loadImagePreview(file) {
  if (file.size > 5 * 1024 * 1024) { alert('Image must be under 5MB.'); return; }
  selectedFile = file;
  const reader = new FileReader();
  reader.onload = ev => {
    imagePreview.src = ev.target.result;
    imagePreview.style.display = 'block';
    dropPlaceholder.style.display = 'none';
    removeImgBtn.style.display = 'flex';
  };
  reader.readAsDataURL(file);
}

function clearImage() {
  selectedFile = null;
  imagePreview.src = '';
  imagePreview.style.display = 'none';
  dropPlaceholder.style.display = 'flex';
  removeImgBtn.style.display = 'none';
  imageInput.value = '';
}

/* ─────────────────────────────────────────────
   COMPOSE / CRUD
   ───────────────────────────────────────────── */
clearBtn.addEventListener('click', clearForm);

cancelEditBtn.addEventListener('click', () => {
  editingPostId = null;
  editBanner.style.display = 'none';
  publishBtnText.textContent = 'Publish';
  clearForm();
});

async function publishPost() {
  const title = postTitleInput.value.trim();
  const body  = postBodyInput.value.trim();
  if (!title) { postTitleInput.focus(); return; }
  if (!body)  { postBodyInput.focus(); return; }

  setLoading(publishBtn, publishBtnText, publishSpinner, editingPostId ? 'Saving…' : 'Publishing…');

  let imageUrl = null;

  // If editing and no new file chosen, keep existing image
  if (editingPostId && !selectedFile) {
    const existing = postsGrid.querySelector(`[data-id="${editingPostId}"] .post-image`);
    if (existing) imageUrl = existing.src;
  }

  // Upload new image if selected
  if (selectedFile) {
    const ext  = selectedFile.name.split('.').pop();
    const path = `${Date.now()}.${ext}`;
    const { error: upErr } = await sb.storage.from('post-images').upload(path, selectedFile, { upsert: false });
    if (upErr) { alert('Image upload failed: ' + upErr.message); resetLoading(publishBtn, publishBtnText, publishSpinner, 'Publish'); return; }
    const { data: urlData } = sb.storage.from('post-images').getPublicUrl(path);
    imageUrl = urlData.publicUrl;
  }

  if (editingPostId) {
    const { error } = await sb.from('posts').update({ title, body: body, image_url: imageUrl }).eq('id', editingPostId);
    if (error) { alert('Update failed: ' + error.message); }
  } else {
    const { error } = await sb.from('posts').insert({ title, body: body, image_url: imageUrl });
    if (error) { alert('Publish failed: ' + error.message); }
  }

  editingPostId = null;
  editBanner.style.display = 'none';
  publishBtnText.textContent = 'Publish';
  clearForm();
  resetLoading(publishBtn, publishBtnText, publishSpinner, 'Publish');
  loadPosts();
}

publishBtn.addEventListener('click', publishPost);

function clearForm() {
  postTitleInput.value = '';
  postBodyInput.value  = '';
  clearImage();
}

/* ─────────────────────────────────────────────
   POSTS — FETCH & RENDER
   ───────────────────────────────────────────── */
async function loadPosts() {
  loadingState.style.display = 'grid';
  postsGrid.innerHTML = '';
  emptyState.style.display = 'none';

  const { data: posts, error } = await sb
    .from('posts')
    .select('*')
    .order('created_at', { ascending: false });

  loadingState.style.display = 'none';

  if (error) { console.error(error); return; }
  if (!posts || posts.length === 0) { emptyState.style.display = 'block'; return; }

  posts.forEach((post, i) => {
    const card = buildCard(post, i);
    postsGrid.appendChild(card);
  });
}

function buildCard(post, index) {
  const tmpl = document.getElementById('postTemplate');
  const card = tmpl.content.cloneNode(true).querySelector('.post-card');

  card.dataset.id = post.id;
  card.style.animationDelay = `${index * 60}ms`;

  // Image
  const imgWrap = card.querySelector('.post-image-wrap');
  const img     = card.querySelector('.post-image');
  if (post.image_url) {
    img.src = post.image_url;
    img.alt = post.title;
  } else {
    imgWrap.classList.add('no-image');
    img.remove();
    imgWrap.textContent = '✦';
  }

  // Meta
  card.querySelector('.post-date').textContent = formatDate(post.created_at);
  card.querySelector('.post-title').textContent = post.title;
  card.querySelector('.post-body-text').textContent = post.body;

  // Admin actions
  if (currentUser) {
    const actions = card.querySelector('.post-admin-actions');
    actions.style.display = 'flex';

    actions.querySelector('.edit-btn').addEventListener('click', () => startEdit(post));
    actions.querySelector('.delete-btn').addEventListener('click', () => openDeleteConfirm(post.id));
  }

  return card;
}

function renderAdminActionsOnCards() {
  // After login, reload so admin actions appear
  loadPosts();
}

function startEdit(post) {
  editingPostId = post.id;
  postTitleInput.value = post.title;
  postBodyInput.value  = post.body;
  editBanner.style.display = 'flex';
  publishBtnText.textContent = 'Save changes';

  if (post.image_url) {
    imagePreview.src = post.image_url;
    imagePreview.style.display = 'block';
    dropPlaceholder.style.display = 'none';
    removeImgBtn.style.display = 'flex';
  } else {
    clearImage();
  }

  adminPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ─────────────────────────────────────────────
   DELETE
   ───────────────────────────────────────────── */
function openDeleteConfirm(id) {
  pendingDeleteId = id;
  openModal(deleteOverlay);
}

cancelDelete.addEventListener('click', () => {
  pendingDeleteId = null;
  closeModal(deleteOverlay);
});

deleteOverlay.addEventListener('click', e => {
  if (e.target === deleteOverlay) { pendingDeleteId = null; closeModal(deleteOverlay); }
});

confirmDelete.addEventListener('click', async () => {
  if (!pendingDeleteId) return;
  setLoading(confirmDelete, deleteBtnText, deleteSpinner, 'Deleting…');

  const { error } = await sb.from('posts').delete().eq('id', pendingDeleteId);

  resetLoading(confirmDelete, deleteBtnText, deleteSpinner, 'Delete');
  closeModal(deleteOverlay);
  pendingDeleteId = null;

  if (error) { alert('Delete failed: ' + error.message); return; }
  loadPosts();
});

/* ─────────────────────────────────────────────
   HELPERS
   ───────────────────────────────────────────── */
function openModal(el)  { el.classList.add('open'); }
function closeModal(el) { el.classList.remove('open'); }

function setLoading(btn, textEl, spinnerEl, text) {
  btn.disabled = true;
  textEl.textContent = text;
  spinnerEl.style.display = 'block';
}

function resetLoading(btn, textEl, spinnerEl, text) {
  btn.disabled = false;
  textEl.textContent = text;
  spinnerEl.style.display = 'none';
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/* ─────────────────────────────────────────────
   BOOT
   ───────────────────────────────────────────── */
document.getElementById('footerYear').textContent = new Date().getFullYear();
checkSession();
loadPosts();