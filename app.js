// Simple local-storage based Kaipai Expense Tracker
const SUPABASE_URL = 'https://daszesysybinvfhkixdo.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRhc3plc3lzeWJpbnZmaGtpeGRvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjUzNjQ1NTgsImV4cCI6MjA4MDk0MDU1OH0.cfT_NOcH1qMaY0J4ShSZPDWdXGZKheYtwF4TaOqzvqg';
const supabaseClient = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const STORAGE_KEYS = {
  USER: 'kaipai_user',
  SETTINGS: 'kaipai_settings',
  TX: 'kaipai_transactions',
  THEME: 'kaipai_theme',
};

const DEFAULT_SETTINGS = {
  incomeCategories: ['Salary', 'Bonus', 'Interest', 'Other'],
  expenseCategories: ['Food', 'Rent', 'Transport', 'Shopping', 'Bills', 'Other'],
  country: 'IN',
  language: 'en',
  customLanguages: [],
};

let state = {
  user: null,
  settings: { ...DEFAULT_SETTINGS },
  transactions: [],
  charts: {
    bar: null,
  },
};

// ---------- STORAGE HELPERS (Supabase + local cache) ----------

async function loadState() {
  // If Supabase is not available, fall back to old local-only behaviour
  if (!supabaseClient) {
    try {
      const user = JSON.parse(localStorage.getItem(STORAGE_KEYS.USER) || 'null');
      const settings = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || 'null');
      const tx = JSON.parse(localStorage.getItem(STORAGE_KEYS.TX) || '[]');
      state.user = user;
      state.settings = settings || { ...DEFAULT_SETTINGS };
      state.transactions = Array.isArray(tx) ? tx : [];
    } catch (e) {
      console.error('Failed to load stored data (local only)', e);
    }
    return;
  }

  try {
    const { data: userRes, error: userErr } = await supabaseClient.auth.getUser();
    if (userErr) {
      console.error('Supabase getUser error', userErr);
    }
    const user = userRes && userRes.user;

    if (!user) {
      // Not logged in – keep defaults and stay on login screen
      state.user = null;
      state.settings = { ...DEFAULT_SETTINGS };
      state.transactions = [];
      return;
    }

    // Load profile
    const { data: profileRows, error: profileErr } = await supabaseClient
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .limit(1);

    if (profileErr) {
      console.error('Supabase profile error', profileErr);
    }

    const profile = profileRows && profileRows[0];

    state.user = {
      id: user.id,
      email: user.email || (profile && profile.email) || '',
      firstName: (profile && profile.first_name) || '',
      lastName: (profile && profile.last_name) || '',
      username: (profile && profile.username) || (user.email || ''),
      phone: (profile && profile.phone) || '',
      language: (profile && profile.language) || DEFAULT_SETTINGS.language,
    };

    // Load settings
    const { data: settingsRows, error: settingsErr } = await supabaseClient
      .from('settings')
      .select('*')
      .eq('user_id', user.id)
      .limit(1);

    if (settingsErr) {
      console.error('Supabase settings error', settingsErr);
    }

    const s = settingsRows && settingsRows[0];
    state.settings = {
      ...DEFAULT_SETTINGS,
      ...(s
        ? {
            incomeCategories: s.income_categories || DEFAULT_SETTINGS.incomeCategories,
            expenseCategories: s.expense_categories || DEFAULT_SETTINGS.expenseCategories,
            country: s.country || DEFAULT_SETTINGS.country,
            language: s.language || (profile && profile.language) || DEFAULT_SETTINGS.language,
            customLanguages: s.custom_languages || DEFAULT_SETTINGS.customLanguages,
          }
        : {}),
    };

    // Load transactions
    const { data: txRows, error: txErr } = await supabaseClient
      .from('transactions')
      .select('*')
      .eq('user_id', user.id)
      .order('date', { ascending: false });

    if (txErr) {
      console.error('Supabase transactions error', txErr);
      state.transactions = [];
    } else {
      state.transactions = (txRows || []).map((row) => ({
        id: row.id,
        kind: row.kind,
        amount: Number(row.amount) || 0,
        date: row.date,
        category: row.category,
        note: row.note || '',
      }));
    }

    // Cache locally as well (optional)
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(state.user));
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
    localStorage.setItem(STORAGE_KEYS.TX, JSON.stringify(state.transactions));
  } catch (e) {
    console.error('Failed to load data from Supabase', e);
  }
}

function buildKaipaiCategoryTables() {
  if (!kaipaiInwardCategoryBody || !kaipaiOutwardCategoryBody) return;

  kaipaiInwardCategoryBody.innerHTML = '';
  kaipaiOutwardCategoryBody.innerHTML = '';

  const incomeCats = state.settings.incomeCategories || DEFAULT_SETTINGS.incomeCategories;
  const expenseCats = state.settings.expenseCategories || DEFAULT_SETTINGS.expenseCategories;

  incomeCats.forEach((name) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input type="checkbox" data-kaipai-cat="${name}" data-kind="in" /></td>
      <td>${name}</td>
    `;
    kaipaiInwardCategoryBody.appendChild(tr);
  });

  expenseCats.forEach((name) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input type="checkbox" data-kaipai-cat="${name}" data-kind="out" /></td>
      <td>${name}</td>
    `;
    kaipaiOutwardCategoryBody.appendChild(tr);
  });

  // Sync checkboxes with current selection
  const selected = getKaipaiSelectedCategories();
  const inputs = [
    ...kaipaiInwardCategoryBody.querySelectorAll('input[type="checkbox"]'),
    ...kaipaiOutwardCategoryBody.querySelectorAll('input[type="checkbox"]'),
  ];
  inputs.forEach((cb) => {
    const cat = cb.getAttribute('data-kaipai-cat');
    cb.checked = selected.length === 0 || selected.includes(cat);
  });

  if (kaipaiInwardAll) {
    kaipaiInwardAll.checked = true;
  }
  if (kaipaiOutwardAll) {
    kaipaiOutwardAll.checked = true;
  }
}

// Kaipai category modal open/close helpers
function openKaipaiCategoryModal() {
  if (!kaipaiCategoryModal) return;

  // Ensure tables reflect latest categories & current selection
  buildKaipaiCategoryTables();

  kaipaiCategoryModal.classList.remove('hidden');
}

function closeKaipaiCategoryModal() {
  if (!kaipaiCategoryModal) return;
  kaipaiCategoryModal.classList.add('hidden');
}

async function persistState() {
  // Always keep a local cache for offline / old behaviour
  localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(state.user));
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
  localStorage.setItem(STORAGE_KEYS.TX, JSON.stringify(state.transactions));

  if (!supabaseClient || !state.user || !state.user.id) return;

  try {
    // Upsert settings
    await supabaseClient.from('settings').upsert({
      user_id: state.user.id,
      income_categories: state.settings.incomeCategories,
      expense_categories: state.settings.expenseCategories,
      country: state.settings.country,
      language: state.settings.language,
      custom_languages: state.settings.customLanguages,
    });

    // Simplest approach: replace all transactions for this user
    await supabaseClient.from('transactions').delete().eq('user_id', state.user.id);
    if (state.transactions.length) {
      const rows = state.transactions.map((t) => ({
        id: t.id,
        user_id: state.user.id,
        kind: t.kind,
        amount: t.amount,
        date: t.date,
        category: t.category,
        note: t.note || '',
      }));
      await supabaseClient.from('transactions').insert(rows);
    }
  } catch (e) {
    console.error('Failed to persist to Supabase', e);
  }
}

// ---------- UTILITIES ----------

function formatCurrency(v) {
  if (!v) return '₹0';
  return '₹' + Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function todayDateInput() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function thisMonthInput() {
  const d = new Date();
  return d.toISOString().slice(0, 7);
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(16).slice(2);
}

// ---------- DOM GETTERS ----------

const qs = (sel) => document.querySelector(sel);
const qsa = (sel) => Array.from(document.querySelectorAll(sel));

// Screens
const screenLogin = qs('#screen-login');
const screenMain = qs('#screen-main');

// Login / Signup
const authModeGroup = qs('#auth-mode-group');
const loginForm = qs('#login-form');
const loginUsernameInput = qs('#login-username');
const loginPinInput = qs('#login-pin');
const signupForm = qs('#signup-form');
const signupFirstNameInput = qs('#signup-first-name');
const signupLastNameInput = qs('#signup-last-name');
const signupUsernameInput = qs('#signup-username');
const signupPinInput = qs('#signup-pin');
const signupPhoneInput = qs('#signup-phone');
const signupEmailInput = qs('#signup-email');
const signupLanguageSelect = qs('#signup-language');

// Top
const topUsername = qs('#top-username');
const btnLangEnglish = qs('#btn-lang-english');

// Tabs & nav
const tabInward = qs('#tab-inward');
const tabOutward = qs('#tab-outward');
const tabKaipai = qs('#tab-kaipai');
const bottomNav = qs('.bottom-nav');

// Inward
const formInward = qs('#form-inward');
const inwardAmount = qs('#inward-amount');
const inwardDate = qs('#inward-date');
const inwardCategory = qs('#inward-category');
const inwardNote = qs('#inward-note');
const listInward = qs('#list-inward');
const totalInwardEl = qs('#total-inward');

// Outward
const formOutward = qs('#form-outward');
const outwardAmount = qs('#outward-amount');
const outwardDate = qs('#outward-date');
const outwardCategory = qs('#outward-category');
const outwardNote = qs('#outward-note');
const listOutward = qs('#list-outward');
const totalOutwardEl = qs('#total-outward');
const outwardKindSelect = qs('#outward-kind');
const expenseFields = qs('.expense-fields');
const investmentFields = qs('.investment-fields');
const invSymbolOutward = qs('#inv-symbol-outward');
const invQtyOutward = qs('#inv-qty-outward');
const invBuyOutward = qs('#inv-buy-outward');
const invDateOutward = qs('#inv-date-outward');

// Kaipai
const rangeGroup = qs('#kaipai-range-group');
const inputMonth = qs('#kaipai-month');
const kpiInward = qs('#kpi-inward');
const kpiOutward = qs('#kpi-outward');
const kpiNet = qs('#kpi-net');
const kaipaiCategoryFilter = qs('#kaipai-category-filter');
const kaipaiShowGraph = qs('#kaipai-show-graph');
const kaipaiSelectedChips = qs('#kaipai-selected-chips');
const kpiInwardRange = qs('#kpi-inward-range');
const kpiOutwardRange = qs('#kpi-outward-range');
const kpiNetRange = qs('#kpi-net-range');
const kaipaiCategoryModal = qs('#kaipai-category-modal');
const kaipaiOpenCategoryPopup = qs('#kaipai-open-category-popup');
const kaipaiCategoryClose = qs('#kaipai-category-close');
const kaipaiCategoryCancel = qs('#kaipai-category-cancel');
const kaipaiCategoryApply = qs('#kaipai-category-apply');
const kaipaiInwardCategoryBody = qs('#kaipai-inward-category-body');
const kaipaiOutwardCategoryBody = qs('#kaipai-outward-category-body');
const kaipaiInwardAll = qs('#kaipai-inward-all');
const kaipaiOutwardAll = qs('#kaipai-outward-all');

// Transaction edit modal
const txEditModal = qs('#tx-edit-modal');
const txEditForm = qs('#tx-edit-form');
const txEditIdInput = qs('#tx-edit-id');
const txEditAmountInput = qs('#tx-edit-amount');
const txEditDateInput = qs('#tx-edit-date');
const txEditCategoryInput = qs('#tx-edit-category');
const txEditNoteInput = qs('#tx-edit-note');
const txEditCloseBtn = qs('#tx-edit-close');

// Export / Import
const btnExportCsv = qs('#btn-export-csv');
const btnExportPdf = qs('#btn-export-pdf');
const inputImportCsv = qs('#input-import-csv');
const importModal = qs('#import-confirm-modal');
const importPreviewCount = qs('#import-preview-count');
const importPreviewBody = qs('#import-preview-body');
const btnImportConfirm = qs('#btn-import-confirm');
const btnImportCancel = qs('#btn-import-cancel');

// Settings / signout
const btnOpenSettings = qs('#btn-open-settings');
const screenSettings = qs('#screen-settings');
const btnCloseSettings = qs('#btn-close-settings');
const btnSignout = qs('#btn-signout');
const btnDeleteAccount = qs('#btn-delete-account');

// Settings: region & language
const settingCountry = qs('#setting-country');
const settingLanguage = qs('#setting-language');
const settingLanguageManual = qs('#setting-language-manual');
const btnAddLanguage = qs('#btn-add-language');
const settingLanguageCustomList = qs('#setting-language-custom');

// Settings: profile
const formProfile = qs('#form-profile');
const profileNameInput = qs('#profile-name');
const profilePhoneInput = qs('#profile-phone');
const profileEmailInput = qs('#profile-email');

// Settings: income / expense category config
const formAddIncomeCategory = qs('#form-add-income-category');
const inputIncomeCategory = qs('#input-income-category');
const listIncomeCategories = qs('#list-income-categories');
const formAddExpenseCategory = qs('#form-add-expense-category');
const inputExpenseCategory = qs('#input-expense-category');
const listExpenseCategories = qs('#list-expense-categories');

// Charts
const barCanvas = qs('#chart-bar');
const kaipaiGraphsContainer = qs('#kaipai-graphs-container');

// ---------- CATEGORY DROPDOWNS ----------

function initCategoryDropdowns() {
  if (inwardCategory) {
    inwardCategory.innerHTML = '';
    (state.settings.incomeCategories || DEFAULT_SETTINGS.incomeCategories).forEach((name) => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      inwardCategory.appendChild(opt);
    });
  }

  if (outwardCategory) {
    outwardCategory.innerHTML = '';
    (state.settings.expenseCategories || DEFAULT_SETTINGS.expenseCategories).forEach((name) => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      outwardCategory.appendChild(opt);
    });
  }
}

function initKaipaiCategoryFilter() {
  if (!kaipaiCategoryFilter) return;

  kaipaiCategoryFilter.innerHTML = '';

  const allOpt = document.createElement('option');
  allOpt.value = '__all__';
  allOpt.textContent = 'All';
  kaipaiCategoryFilter.appendChild(allOpt);

  const incomeCats = state.settings.incomeCategories || DEFAULT_SETTINGS.incomeCategories;
  const expenseCats = state.settings.expenseCategories || DEFAULT_SETTINGS.expenseCategories;

  const txCats = state.transactions.map((t) => t.category).filter(Boolean);

  const all = Array.from(new Set([...incomeCats, ...expenseCats, ...txCats]));

  all.forEach((name) => {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    kaipaiCategoryFilter.appendChild(opt);
  });

  // By default, treat "All" as selected (no filter)
  allOpt.selected = true;

  // Also refresh popup tables if present
  buildKaipaiCategoryTables();
}

function getKaipaiSelectedCategories() {
  if (!kaipaiCategoryFilter) return [];
  const selected = Array.from(kaipaiCategoryFilter.selectedOptions);
  const hasAll = selected.some((o) => o.value === '__all__');

  // If only All is selected, treat as no category filter
  if (hasAll && selected.length === 1) return [];

  return selected
    .filter((o) => o.value !== '__all__')
    .map((o) => o.value);
}

// ---------- AUTH ----------

function showScreenLogin() {
  if (!screenLogin || !screenMain) return;
  screenLogin.classList.add('active');
  screenMain.classList.remove('active');
}

function showScreenMain() {
  if (!screenLogin || !screenMain) return;
  screenLogin.classList.remove('active');
  screenMain.classList.add('active');
}

function applyUserToUI() {
  if (state.user && topUsername) {
    const name = [state.user.firstName, state.user.lastName].filter(Boolean).join(' ') || state.user.username;
    topUsername.textContent = name;
  }
}

if (authModeGroup) {
  authModeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;

    const mode = btn.getAttribute('data-auth-mode');
    qsa('#auth-mode-group .chip').forEach((b) => b.classList.remove('chip-active'));
    btn.classList.add('chip-active');

    if (mode === 'login') {
      loginForm.classList.add('auth-pane-active');
      signupForm.classList.remove('auth-pane-active');
    } else {
      signupForm.classList.add('auth-pane-active');
      loginForm.classList.remove('auth-pane-active');
    }
  });
}

if (signupForm) {
  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const firstName = signupFirstNameInput.value.trim();
    const lastName = signupLastNameInput.value.trim();
    const username = signupUsernameInput.value.trim();
    const pin = signupPinInput.value.trim();
    const phone = signupPhoneInput.value.trim();
    const email = signupEmailInput.value.trim();
    const language = signupLanguageSelect.value || 'en';

    if (!email) {
      alert('Please enter a valid email.');
      return;
    }

    if (!username || !pin || pin.length !== 6 || !/^[0-9]{6}$/.test(pin)) {
      alert('Please enter a valid username and 6 digit PIN.');
      return;
    }

    if (!supabaseClient) {
      alert('Supabase client not available.');
      return;
    }

    try {
      // Create auth user with email + PIN
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password: pin,
      });
      if (error) {
        alert('Signup failed: ' + error.message);
        return;
      }
      const user = data.user;
      if (!user) {
        alert('Signup failed: no user returned.');
        return;
      }

      // Create profile row
      await supabaseClient.from('profiles').upsert({
        id: user.id,
        username,
        first_name: firstName,
        last_name: lastName,
        phone,
        language,
      });

      // Create default settings row
      await supabaseClient.from('settings').upsert({
        user_id: user.id,
        income_categories: DEFAULT_SETTINGS.incomeCategories,
        expense_categories: DEFAULT_SETTINGS.expenseCategories,
        country: DEFAULT_SETTINGS.country,
        language,
        custom_languages: DEFAULT_SETTINGS.customLanguages,
      });

      state.user = {
        id: user.id,
        firstName,
        lastName,
        username,
        phone,
        email,
        language,
      };

      state.settings = { ...DEFAULT_SETTINGS, language };
      state.transactions = [];

      await persistState();
      applyUserToUI();
      applyLanguage();
      showScreenMain();
    } catch (err) {
      console.error('Signup error', err);
      alert('Signup failed. Please try again.');
    }
  });
}

if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = loginUsernameInput.value.trim();
    const pin = loginPinInput.value.trim();

    if (!username || !pin) {
      alert('Please enter username and PIN.');
      return;
    }

    if (!supabaseClient) {
      alert('Supabase client not available.');
      return;
    }

    try {
      // Find profile by username to get the email
      const { data: profiles, error: profErr } = await supabaseClient
        .from('profiles')
        .select('*')
        .eq('username', username)
        .limit(1);

      if (profErr) {
        console.error('Profile lookup error', profErr);
        alert('Login failed.');
        return;
      }

      const profile = profiles && profiles[0];
      if (!profile) {
        alert('No user found with that username. Please sign up.');
        return;
      }

      const email = profile.email || profile.username; // username might be email if you chose that

      const { data: signInData, error: signInErr } = await supabaseClient.auth.signInWithPassword({
        email,
        password: pin,
      });

      if (signInErr) {
        console.error('Sign-in error', signInErr);
        alert('Invalid username or PIN.');
        return;
      }

      if (!signInData.user) {
        alert('Login failed.');
        return;
      }

      // Reload full state (user, settings, transactions) from Supabase
      await loadState();

      applyUserToUI();
      applyLanguage();
      renderTransactions();
      showScreenMain();
    } catch (err) {
      console.error('Login error', err);
      alert('Login failed. Please try again.');
    }
  });
}

// ---------- NAVIGATION ----------

if (bottomNav) {
  bottomNav.addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-item');
    if (!btn) return;
    const target = btn.getAttribute('data-target');

    qsa('.bottom-nav .nav-item').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');

    [tabInward, tabOutward, tabKaipai].forEach((t) => t && t.classList.remove('active'));
    if (target === 'inward') tabInward.classList.add('active');
    else if (target === 'outward') tabOutward.classList.add('active');
    else if (target === 'kaipai') tabKaipai.classList.add('active');
  });
}

// ---------- TRANSACTIONS ----------

function renderTransactions() {
  let totalIn = 0;
  let totalOut = 0;
  listInward.innerHTML = '';
  listOutward.innerHTML = '';

  const sorted = [...state.transactions].sort((a, b) => new Date(b.date) - new Date(a.date));

  sorted.forEach((t) => {
    const li = document.createElement('li');
    li.className = 'tx-item';
    li.innerHTML = `
      <div class="tx-main">
        <div class="tx-row1">
          <span class="tx-amount">${formatCurrency(t.amount)}</span>
          <span class="tx-date">${t.date}</span>
        </div>
        <div class="tx-row2">
          <span class="tx-cat">${t.category}</span>
          <span class="tx-note">${t.note || ''}</span>
        </div>
      </div>
      <div class="tx-actions">
        <button type="button" class="icon-button tx-edit" data-id="${t.id}">✏️</button>
        <button type="button" class="icon-button tx-delete" data-id="${t.id}">🗑️</button>
      </div>
    `;

    if (t.kind === 'in') {
      totalIn += t.amount;
      listInward.appendChild(li);
    } else {
      totalOut += t.amount;
      listOutward.appendChild(li);
    }
  });

  totalInwardEl.textContent = formatCurrency(totalIn);
  totalOutwardEl.textContent = formatCurrency(totalOut);

  updateKaipai();
  initKaipaiCategoryFilter();
}

function openTxEditModal(id) {
  if (!txEditModal || !txEditForm) return;
  const tx = state.transactions.find((t) => t.id === id);
  if (!tx) return;

  txEditIdInput.value = tx.id;
  txEditAmountInput.value = tx.amount;
  txEditDateInput.value = tx.date;
  txEditCategoryInput.value = tx.category;
  txEditNoteInput.value = tx.note || '';

  txEditModal.classList.remove('hidden');
}

function closeTxEditModal() {
  if (!txEditModal) return;
  txEditModal.classList.add('hidden');
}

if (txEditCloseBtn) {
  txEditCloseBtn.addEventListener('click', () => {
    closeTxEditModal();
  });
}

if (txEditForm) {
  txEditForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = txEditIdInput.value;
    const tx = state.transactions.find((t) => t.id === id);
    if (!tx) {
      closeTxEditModal();
      return;
    }

    const amount = Number(txEditAmountInput.value);
    const date = txEditDateInput.value || todayDateInput();
    const category = txEditCategoryInput.value.trim() || 'Other';
    const note = txEditNoteInput.value.trim();

    if (!amount || amount <= 0) {
      alert('Please enter a valid amount.');
      return;
    }

    tx.amount = amount;
    tx.date = date;
    tx.category = category;
    tx.note = note;

    persistState();
    renderTransactions();
    closeTxEditModal();
  });
}

[listInward, listOutward].forEach((ul) => {
  if (!ul) return;
  ul.addEventListener('click', (e) => {
    const editBtn = e.target.closest('.tx-edit');
    if (editBtn) {
      const id = editBtn.getAttribute('data-id');
      openTxEditModal(id);
      return;
    }

    const deleteBtn = e.target.closest('.tx-delete');
    if (deleteBtn) {
      const id = deleteBtn.getAttribute('data-id');
      state.transactions = state.transactions.filter((t) => t.id !== id);
      persistState();
      renderTransactions();
    }
  });
});

if (formInward) {
  formInward.addEventListener('submit', (e) => {
    e.preventDefault();
    const amount = Number(inwardAmount.value);
    const date = inwardDate.value || todayDateInput();
    const category = inwardCategory.value || 'Other';
    const note = inwardNote.value.trim();

    if (!amount || amount <= 0) {
      alert('Please enter a valid amount.');
      return;
    }

    state.transactions.push({
      id: uid(),
      kind: 'in',
      amount,
      date,
      category,
      note,
    });

    persistState();
    formInward.reset();
    inwardDate.value = date;
    renderTransactions();
  });
}

if (formOutward) {
  formOutward.addEventListener('submit', (e) => {
    e.preventDefault();
    const mode = (outwardKindSelect && outwardKindSelect.value) || 'expense';
    const date = outwardDate.value || todayDateInput();
    let amount;
    let category;
    const note = outwardNote.value.trim();

    if (mode === 'investment') {
      const qty = Number(invQtyOutward && invQtyOutward.value);
      const buy = Number(invBuyOutward && invBuyOutward.value);
      amount = Number(outwardAmount.value) || (qty && buy ? qty * buy : 0);
      const symbol = (invSymbolOutward && invSymbolOutward.value.trim()) || 'Investment';
      category = `Investment - ${symbol}`;
    } else {
      amount = Number(outwardAmount.value);
      category = outwardCategory.value || 'Other';
    }

    if (!amount || amount <= 0) {
      alert('Please enter a valid amount.');
      return;
    }

    state.transactions.push({
      id: uid(),
      kind: 'out',
      amount,
      date,
      category,
      note,
    });

    persistState();
    formOutward.reset();
    outwardDate.value = date;
    renderTransactions();
  });
}

if (outwardKindSelect) {
  outwardKindSelect.addEventListener('change', () => {
    const mode = outwardKindSelect.value;
    if (expenseFields && investmentFields) {
      if (mode === 'investment') {
        expenseFields.classList.add('hidden');
        investmentFields.classList.remove('hidden');
      } else {
        expenseFields.classList.remove('hidden');
        investmentFields.classList.add('hidden');
      }
    }
  });
}

// ---------- KAIPAI ANALYTICS (simplified) ----------

function filterForKaipai() {
  const monthVal = (inputMonth && inputMonth.value) || thisMonthInput();
  const [yearStr, monthStr] = monthVal.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);

  const activeRangeBtn = rangeGroup && rangeGroup.querySelector('.chip-active');
  const range = (activeRangeBtn && activeRangeBtn.getAttribute('data-range')) || 'month';

  return state.transactions.filter((t) => {
    const d = new Date(t.date);
    if (Number.isNaN(d.getTime())) return false;

    const matchesRange =
      range === 'year'
        ? d.getFullYear() === year
        : d.getFullYear() === year && d.getMonth() + 1 === month;

    // Category selections should NOT filter the base set here;
    // they only control how outward amounts are broken down later.
    return matchesRange;
  });
}

function updateKaipai() {
  if (!inputMonth) return;
  if (!inputMonth.value) inputMonth.value = thisMonthInput();

  const filtered = filterForKaipai();
  let sumInFiltered = 0;
  let sumOutFiltered = 0;

  const perCategoryOut = {};

  const selectedCategories = getKaipaiSelectedCategories();

  filtered.forEach((t) => {
    if (t.kind === 'in') {
      // Inward for the view ignores category filter: always count
      sumInFiltered += t.amount;
    } else {
      // Outward respects category filter (if any)
      if (!selectedCategories.length || selectedCategories.includes(t.category)) {
        sumOutFiltered += t.amount;
        const key = t.category || 'Other';
        perCategoryOut[key] = (perCategoryOut[key] || 0) + t.amount;
      }
    }
  });

  let totalIn = 0;
  let totalOut = 0;
  state.transactions.forEach((t) => {
    if (t.kind === 'in') totalIn += t.amount;
    else totalOut += t.amount;
  });

  if (kpiInward) kpiInward.textContent = formatCurrency(totalIn);
  if (kpiOutward) kpiOutward.textContent = formatCurrency(totalOut);
  if (kpiNet) kpiNet.textContent = formatCurrency(totalIn - totalOut);

  if (kpiInwardRange) kpiInwardRange.textContent = formatCurrency(sumInFiltered);
  if (kpiOutwardRange) kpiOutwardRange.textContent = formatCurrency(sumOutFiltered);
  if (kpiNetRange) kpiNetRange.textContent = formatCurrency(sumInFiltered - sumOutFiltered);

  if (kaipaiSelectedChips) {
    kaipaiSelectedChips.innerHTML = '';

    const rangeLabelChip = document.createElement('span');
    rangeLabelChip.className = 'chip-pill';
    const activeRangeBtn = rangeGroup && rangeGroup.querySelector('.chip-active');
    const rangeLabel = (activeRangeBtn && activeRangeBtn.textContent.trim()) || 'Monthly';
    rangeLabelChip.textContent = rangeLabel;
    kaipaiSelectedChips.appendChild(rangeLabelChip);

    const periodChip = document.createElement('span');
    periodChip.className = 'chip-pill';
    periodChip.textContent = inputMonth.value;
    kaipaiSelectedChips.appendChild(periodChip);

    if (selectedCategories.length) {
      selectedCategories.forEach((name) => {
        const catChip = document.createElement('span');
        catChip.className = 'chip-pill';

        catChip.textContent = `${name} ×`;
        catChip.setAttribute('data-category', name);
        kaipaiSelectedChips.appendChild(catChip);
      });
    } else {
      const catChip = document.createElement('span');
      catChip.className = 'chip-pill';

      catChip.textContent = 'All categories';
      kaipaiSelectedChips.appendChild(catChip);
    }
  }

  // Handle graph visibility
  if (kaipaiShowGraph && !kaipaiShowGraph.checked) {
    if (barCanvas) barCanvas.classList.add('hidden');
    if (state.charts.bar && state.charts.bar.destroy) {
      state.charts.bar.destroy();
      state.charts.bar = null;
    }
    return;
  }

  if (!barCanvas || !kaipaiGraphsContainer) return;
  barCanvas.classList.remove('hidden');

  // Decide which categories appear on the combined graph
  const activeCats = getKaipaiSelectedCategories();
  const outwardCats = Object.keys(perCategoryOut);

  // Only show categories that actually have outward amounts.
  // If some selected categories are income-only (no outward), they won't appear as bars.
  let graphCategories = [];
  if (activeCats.length) {
    graphCategories = activeCats.filter((name) => outwardCats.includes(name));
  }
  if (!graphCategories.length) {
    graphCategories = outwardCats;
  }

  if (!graphCategories.length) {
    if (state.charts.bar && state.charts.bar.destroy) {
      state.charts.bar.destroy();
      state.charts.bar = null;
    }
    return;
  }

  // Build labels and data: first bar = Inward (green), then one red bar per category
  const labels = ['Inward', ...graphCategories];
  const data = [sumInFiltered, ...graphCategories.map((name) => perCategoryOut[name] || 0)];

  // Percentages: inward = 100% (when > 0), outward = (out / inward) * 100
  const percents = data.map((val, idx) => {
    if (idx === 0) return sumInFiltered > 0 ? 100 : 0;
    if (!sumInFiltered) return 0;
    return (val / sumInFiltered) * 100;
  });

  state.charts.bar = renderBarChart(barCanvas, labels, data, percents);
}

if (inputMonth) {
  inputMonth.addEventListener('change', updateKaipai);
}

if (rangeGroup) {
  rangeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;

    qsa('#kaipai-range-group .chip').forEach((b) => b.classList.remove('chip-active'));
    btn.classList.add('chip-active');
    updateKaipai();
  });
}

if (kaipaiCategoryFilter) {
  kaipaiCategoryFilter.addEventListener('change', updateKaipai);
}

if (kaipaiSelectedChips && kaipaiCategoryFilter) {
  kaipaiSelectedChips.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-category]');
    if (!chip) return;

    const cat = chip.getAttribute('data-category');
    const opt = Array.from(kaipaiCategoryFilter.options).find((o) => o.value === cat);
    if (opt) {
      opt.selected = false;
    }

    // If nothing selected after removal, revert to All
    if (!kaipaiCategoryFilter.selectedOptions.length) {
      const allOption = Array.from(kaipaiCategoryFilter.options).find((o) => o.value === '__all__');
      if (allOption) allOption.selected = true;
    }

    updateKaipai();
  });
}

if (kaipaiShowGraph) {
  kaipaiShowGraph.addEventListener('change', updateKaipai);
}

// ---------- KAIPAI CATEGORY MODAL EVENTS ----------

// Expose open helper for inline onclick in HTML
if (typeof window !== 'undefined') {
  window.openKaipaiCategoryModal = openKaipaiCategoryModal;
}

// Wire up open button (in case we want JS-based open later)
if (kaipaiOpenCategoryPopup) {
  kaipaiOpenCategoryPopup.addEventListener('click', (e) => {
    e.preventDefault();
    openKaipaiCategoryModal();
  });
}

// Close / cancel buttons
if (kaipaiCategoryClose) {
  kaipaiCategoryClose.addEventListener('click', () => {
    closeKaipaiCategoryModal();
  });
}

if (kaipaiCategoryCancel) {
  kaipaiCategoryCancel.addEventListener('click', () => {
    closeKaipaiCategoryModal();
  });
}

// Select-all checkboxes: toggle all rows in each table
if (kaipaiInwardAll && kaipaiInwardCategoryBody) {
  kaipaiInwardAll.addEventListener('change', () => {
    const checked = kaipaiInwardAll.checked;
    kaipaiInwardCategoryBody.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.checked = checked;
    });
  });
}

if (kaipaiOutwardAll && kaipaiOutwardCategoryBody) {
  kaipaiOutwardAll.addEventListener('change', () => {
    const checked = kaipaiOutwardAll.checked;
    kaipaiOutwardCategoryBody.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.checked = checked;
    });
  });
}

// Apply button: sync checked categories back to hidden select & refresh Kaipai
if (kaipaiCategoryApply && kaipaiCategoryFilter) {
  kaipaiCategoryApply.addEventListener('click', () => {
    const inputs = [
      ...kaipaiInwardCategoryBody.querySelectorAll('input[type="checkbox"]'),
      ...kaipaiOutwardCategoryBody.querySelectorAll('input[type="checkbox"]'),
    ];

    const selectedNames = inputs
      .filter((cb) => cb.checked)
      .map((cb) => cb.getAttribute('data-kaipai-cat'))
      .filter(Boolean);

    // Clear existing selection
    Array.from(kaipaiCategoryFilter.options).forEach((opt) => {
      opt.selected = false;
    });

    if (!selectedNames.length) {
      // When nothing selected, treat as All
      const allOpt = Array.from(kaipaiCategoryFilter.options).find((o) => o.value === '__all__');
      if (allOpt) allOpt.selected = true;
    } else {
      // Ensure the select has options for these categories (it should, but be defensive)
      selectedNames.forEach((name) => {
        let opt = Array.from(kaipaiCategoryFilter.options).find((o) => o.value === name);
        if (!opt) {
          opt = document.createElement('option');
          opt.value = name;
          opt.textContent = name;
          kaipaiCategoryFilter.appendChild(opt);
        }
        opt.selected = true;
      });
    }

    updateKaipai();
    closeKaipaiCategoryModal();
  });
}

function renderBarChart(canvasEl, labels, data, percents) {
  if (!canvasEl || !window.Chart) return null;

  if (state.charts.bar && state.charts.bar.destroy) {
    state.charts.bar.destroy();
  }

  const chart = new Chart(canvasEl, {
    type: 'bar',
    data: {
      // First bar = Inward (green), rest = Outward per category (red)
      labels,
      datasets: [
        {
          label: 'Inward / Outward',
          data,
          backgroundColor: data.map((_, idx) => (idx === 0 ? '#22c55e' : '#ef4444')),
          borderRadius: 8,
        },
      ],
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false } },
        y: { ticks: { display: false }, grid: { color: 'rgba(55,65,81,0.5)' } },
      },
    },
    plugins: [
      {
        id: 'kaipaiValueLabels',
        afterDatasetsDraw(c) {
          const { ctx } = c;
          const dataset = c.data.datasets[0];
          if (!dataset) return;

          ctx.save();
          ctx.fillStyle = '#e5e7eb';
          ctx.font = '10px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';

          dataset.data.forEach((v, i) => {
            const meta = c.getDatasetMeta(0).data[i];
            if (!meta || !meta.x || !meta.y) return;

            const p = Array.isArray(percents) ? percents[i] : null;
            const label = p != null ? `${p.toFixed(1)}%` : '';
            if (!label) return;

            ctx.fillText(label, meta.x, meta.y - 4);
          });

          ctx.restore();
        },
      },
    ],
  });
  return chart;
}

// ---------- EXPORT / IMPORT ----------

if (btnExportCsv) {
  btnExportCsv.addEventListener('click', () => {
    if (!state.transactions.length) {
      alert('No data to export');
      return;
    }
    const header = ['Type', 'Amount', 'Date', 'Category', 'Note'];
    const rows = state.transactions.map((t) => [
      t.kind === 'in' ? 'Inward' : 'Outward',
      t.amount,
      t.date,
      t.category,
      t.note || '',
    ]);

    const csv = [header, ...rows]
      .map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kaipai-expenses.csv';
    a.click();
    URL.revokeObjectURL(url);
  });
}

if (btnExportPdf) {
  btnExportPdf.addEventListener('click', () => {
    if (!state.transactions.length) {
      alert('No data to export');
      return;
    }
    const { jsPDF } = window.jspdf || {};
    if (!jsPDF) {
      alert('PDF library failed to load');
      return;
    }
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text('Kaipai Expense Report', 14, 16);
    doc.setFontSize(10);
    doc.text(new Date().toLocaleString(), 14, 22);

    const rows = state.transactions.map((t) => [
      t.kind === 'in' ? 'Inward' : 'Outward',
      formatCurrency(t.amount),
      new Date(t.date).toLocaleDateString('en-IN'),
      t.category,
      t.note || '',
    ]);

    let y = 30;
    doc.setFontSize(9);
    doc.text('Type', 14, y);
    doc.text('Amount', 40, y);
    doc.text('Date', 80, y);
    doc.text('Category', 110, y);
    doc.text('Note', 150, y);
    y += 4;
    doc.setLineWidth(0.2);
    doc.line(14, y, 196, y);
    y += 4;

    rows.forEach((row) => {
      if (y > 280) {
        doc.addPage();
        y = 20;
      }
      doc.text(String(row[0]), 14, y);
      doc.text(String(row[1]), 40, y);
      doc.text(String(row[2]), 80, y);
      doc.text(String(row[3]), 110, y);
      doc.text(String(row[4]).slice(0, 40), 150, y);
      y += 5;
    });

    doc.save('kaipai-expenses.pdf');
  });
}

let pendingImportRows = [];

if (inputImportCsv) {
  inputImportCsv.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (lines.length <= 1) {
        alert('No rows found in CSV');
        return;
      }
      const dataLines = lines.slice(1);
      const rows = [];
      dataLines.forEach((line) => {
        const cols = line.split(',').map((c) => c.replace(/^"|"$/g, ''));
        if (cols.length < 4) return;
        const [type, amountStr, dateStr, category, note] = cols;
        const amount = Number(amountStr);
        if (!amount || !dateStr) return;
        rows.push({
          kind: /inward/i.test(type) ? 'in' : 'out',
          amount,
          date: dateStr,
          category: category || 'Other',
          note: note || '',
        });
      });

      if (!rows.length) {
        alert('No valid rows found');
        return;
      }
      pendingImportRows = rows;

      if (importPreviewCount) {
        importPreviewCount.textContent = `Found ${rows.length} rows ready to import.`;
      }
      if (importPreviewBody) {
        importPreviewBody.innerHTML = '';
        rows.forEach((row) => {
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td>${row.kind === 'in' ? 'Inward' : 'Outward'}</td>
            <td>${formatCurrency(row.amount)}</td>
            <td>${row.date}</td>
            <td>${row.category}</td>
            <td>${row.note}</td>
          `;
          importPreviewBody.appendChild(tr);
        });
      }

      if (importModal) importModal.classList.remove('hidden');
    };
    reader.readAsText(file);
  });
}

if (btnImportCancel && importModal) {
  btnImportCancel.addEventListener('click', () => {
    importModal.classList.add('hidden');
    pendingImportRows = [];
  });
}

if (btnImportConfirm && importModal) {
  btnImportConfirm.addEventListener('click', () => {
    if (!pendingImportRows.length) {
      importModal.classList.add('hidden');
      return;
    }
    pendingImportRows.forEach((r) => {
      state.transactions.push({
        id: uid(),
        ...r,
      });
    });
    pendingImportRows = [];
    persistState();
    renderTransactions();
    importModal.classList.add('hidden');
  });
}

// ---------- SETTINGS / SIGN OUT ----------

if (btnOpenSettings && screenSettings) {
  btnOpenSettings.addEventListener('click', () => {
    screenSettings.classList.remove('hidden');
  });
}

if (btnCloseSettings && screenSettings) {
  btnCloseSettings.addEventListener('click', () => {
    screenSettings.classList.add('hidden');
  });
}

if (btnSignout) {
  btnSignout.addEventListener('click', async () => {
    if (supabaseClient) {
      await supabaseClient.auth.signOut();
    }
    state.user = null;
    state.transactions = [];
    state.settings = { ...DEFAULT_SETTINGS };
    await persistState();
    showScreenLogin();
  });
}

if (btnDeleteAccount) {
  btnDeleteAccount.addEventListener('click', () => {
    if (!confirm('This will delete your saved user and all transactions on this browser. Continue?')) {
      return;
    }
    state.user = null;
    state.transactions = [];
    state.settings = { ...DEFAULT_SETTINGS };
    persistState();
    initCategoryDropdowns();
    renderTransactions();
    showScreenLogin();
  });
}

// ---------- SETTINGS: REGION & LANGUAGE ----------

const COUNTRY_OPTIONS = [
  { code: 'IN', name: 'India' },
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'SG', name: 'Singapore' },
];

const LANGUAGE_OPTIONS = [
  { code: 'en', name: 'English' },
  { code: 'ta', name: 'Tamil' },
  { code: 'hi', name: 'Hindi' },
  { code: 'es', name: 'Spanish' },
  { code: 'ar', name: 'Arabic' },
  { code: 'ml', name: 'Malayalam' },
];

function renderRegionLanguageSettings() {
  if (settingCountry) {
    settingCountry.innerHTML = '';
    COUNTRY_OPTIONS.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.code;
      opt.textContent = c.name;
      if (state.settings.country === c.code) opt.selected = true;
      settingCountry.appendChild(opt);
    });
  }

  if (settingLanguage) {
    settingLanguage.innerHTML = '';
    LANGUAGE_OPTIONS.forEach((l) => {
      const opt = document.createElement('option');
      opt.value = l.code;
      opt.textContent = l.name;
      if (state.settings.language === l.code) opt.selected = true;
      settingLanguage.appendChild(opt);
    });
  }

  if (settingLanguageCustomList) {
    settingLanguageCustomList.innerHTML = '';
    (state.settings.customLanguages || []).forEach((name) => {
      const li = document.createElement('li');
      li.className = 'chip-pill';
      li.innerHTML = `<span>${name}</span>`;
      settingLanguageCustomList.appendChild(li);
    });
  }
}

if (settingCountry) {
  settingCountry.addEventListener('change', () => {
    state.settings.country = settingCountry.value || 'IN';
    persistState();
  });
}

if (settingLanguage) {
  settingLanguage.addEventListener('change', () => {
    state.settings.language = settingLanguage.value || 'en';
    persistState();
    applyLanguage();
  });
}

if (btnAddLanguage && settingLanguageManual) {
  btnAddLanguage.addEventListener('click', () => {
    const val = settingLanguageManual.value.trim();
    if (!val) return;
    const list = state.settings.customLanguages || [];
    if (!list.includes(val)) {
      list.push(val);
      state.settings.customLanguages = list;
      persistState();
      renderRegionLanguageSettings();
    }
    settingLanguageManual.value = '';
  });
}

// ---------- SETTINGS: PROFILE ----------

function renderProfileSettings() {
  if (!state.user) return;
  if (profileNameInput) profileNameInput.value = [state.user.firstName, state.user.lastName].filter(Boolean).join(' ');
  if (profilePhoneInput) profilePhoneInput.value = state.user.phone || '';
  if (profileEmailInput) profileEmailInput.value = state.user.email || '';
}

if (formProfile) {
  formProfile.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.user) return;

    const name = (profileNameInput && profileNameInput.value.trim()) || '';
    const [firstName, ...rest] = name.split(' ');
    const lastName = rest.join(' ').trim();

    state.user.firstName = firstName || state.user.firstName;
    state.user.lastName = lastName;
    if (profilePhoneInput) state.user.phone = profilePhoneInput.value.trim();
    if (profileEmailInput) state.user.email = profileEmailInput.value.trim();

    if (supabaseClient && state.user.id) {
      try {
        await supabaseClient.from('profiles').upsert({
          id: state.user.id,
          username: state.user.username,
          first_name: state.user.firstName,
          last_name: state.user.lastName,
          phone: state.user.phone,
          language: state.settings.language,
        });
      } catch (err) {
        console.error('Profile upsert error', err);
      }
    }

    await persistState();
    applyUserToUI();
    alert('Profile saved');
  });
}

// ---------- SETTINGS: CATEGORIES ----------

function renderCategorySettingsLists() {
  if (listIncomeCategories) {
    listIncomeCategories.innerHTML = '';
    (state.settings.incomeCategories || DEFAULT_SETTINGS.incomeCategories).forEach((name) => {
      const li = document.createElement('li');
      li.className = 'chip-pill';
      li.textContent = name;
      listIncomeCategories.appendChild(li);
    });
  }

  if (listExpenseCategories) {
    listExpenseCategories.innerHTML = '';
    (state.settings.expenseCategories || DEFAULT_SETTINGS.expenseCategories).forEach((name) => {
      const li = document.createElement('li');
      li.className = 'chip-pill';
      li.textContent = name;
      listExpenseCategories.appendChild(li);
    });
  }
}

if (formAddIncomeCategory && inputIncomeCategory) {
  formAddIncomeCategory.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = inputIncomeCategory.value.trim();
    if (!val) return;
    const list = state.settings.incomeCategories || [...DEFAULT_SETTINGS.incomeCategories];
    if (!list.includes(val)) {
      list.push(val);
      state.settings.incomeCategories = list;
      persistState();
      initCategoryDropdowns();
      renderCategorySettingsLists();
    }
    inputIncomeCategory.value = '';
  });
}

if (formAddExpenseCategory && inputExpenseCategory) {
  formAddExpenseCategory.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = inputExpenseCategory.value.trim();
    if (!val) return;
    const list = state.settings.expenseCategories || [...DEFAULT_SETTINGS.expenseCategories];
    if (!list.includes(val)) {
      list.push(val);
      state.settings.expenseCategories = list;
      persistState();
      initCategoryDropdowns();
      renderCategorySettingsLists();
    }
    inputExpenseCategory.value = '';
  });
}

// ---------- LANGUAGE (minimal hook) ----------

const TRANSLATIONS = {
  en: {
    inwardTab: 'Inward (Income)',
    outwardTab: 'Outward (Expense)',
    kaipaiTab: 'Kaipai Overview',
    incomeVsExpenses: 'Income vs Expenses',
    appTitle: 'Kaipai Expense Tracker',
    navInward: 'Inward',
    navOutward: 'Outward',
    navKaipai: 'Kaipai',
    labelAmount: 'Amount',
    labelDate: 'Date',
    labelIncomeCategory: 'Income Category',
    labelExpenseCategory: 'Expense Category',
    labelNote: 'Note (optional)',
    btnAddInward: 'Add Inward',
    btnAddOutward: 'Add Outward',
    totalInward: 'Total Inward',
    totalOutward: 'Total Outward',
    netKaipai: 'Net Kaipai',
  },
};

function applyLanguage() {
  const lang = (state.settings && state.settings.language) || 'en';
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;

  const inwardTitle = qs('#tab-inward .tab-title');
  const outwardTitle = qs('#tab-outward .tab-title');
  const kaipaiTitle = qs('#tab-kaipai .tab-title');
  const incomeVsTitle = qs('#tab-kaipai .card:nth-of-type(2) .card-title');

  const navInBtn = qs('.bottom-nav .nav-item[data-target="inward"] .nav-label');
  const navOutBtn = qs('.bottom-nav .nav-item[data-target="outward"] .nav-label');
  const navKaiBtn = qs('.bottom-nav .nav-item[data-target="kaipai"] .nav-label');

  const inAmountLabel = qs('label[for="inward-amount"]');
  const inDateLabel = qs('label[for="inward-date"]');
  const inCatLabel = qs('label[for="inward-category"]');
  const inNoteLabel = qs('label[for="inward-note"]');
  const inBtn = qs('#form-inward button[type="submit"]');

  const outAmountLabel = qs('label[for="outward-amount"]');
  const outDateLabel = qs('label[for="outward-date"]');
  const outCatLabel = qs('label[for="outward-category"]');
  const outNoteLabel = qs('label[for="outward-note"]');
  const outBtn = qs('#form-outward button[type="submit"]');

  const totalInLabel = qs('#tab-inward .list-header h4');
  const totalOutLabel = qs('#tab-outward .list-header h4');
  const netLabel = qs('#tab-kaipai .summary-card.blue .label');

  if (inwardTitle) inwardTitle.textContent = t.inwardTab;
  if (outwardTitle) outwardTitle.textContent = t.outwardTab;
  if (kaipaiTitle) kaipaiTitle.textContent = t.kaipaiTab;
  if (incomeVsTitle) incomeVsTitle.textContent = t.incomeVsExpenses;
  if (navInBtn) navInBtn.textContent = t.navInward;
  if (navOutBtn) navOutBtn.textContent = t.navOutward;
  if (navKaiBtn) navKaiBtn.textContent = t.navKaipai;

  if (inAmountLabel) inAmountLabel.textContent = t.labelAmount;
  if (inDateLabel) inDateLabel.textContent = t.labelDate;
  if (inCatLabel) inCatLabel.textContent = t.labelIncomeCategory;
  if (inNoteLabel) inNoteLabel.textContent = t.labelNote;
  if (inBtn) inBtn.textContent = t.btnAddInward;

  if (outAmountLabel) outAmountLabel.textContent = t.labelAmount;
  if (outDateLabel) outDateLabel.textContent = t.labelDate;
  if (outCatLabel) outCatLabel.textContent = t.labelExpenseCategory;
  if (outNoteLabel) outNoteLabel.textContent = t.labelNote;
  if (outBtn) outBtn.textContent = t.btnAddOutward;

  if (totalInLabel) totalInLabel.textContent = t.totalInward;
  if (totalOutLabel) totalOutLabel.textContent = t.totalOutward;
  if (netLabel) netLabel.textContent = t.netKaipai;
}

// ---------- THEME & INIT ----------

const themeToggleButtons = [qs('#btn-theme-toggle'), qs('#btn-theme-toggle-main')].filter(Boolean);

if (themeToggleButtons.length) {
  themeToggleButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const isLight = document.body.classList.toggle('light-theme');
      localStorage.setItem(STORAGE_KEYS.THEME, isLight ? 'light' : 'dark');
    });
  });
}

function init() {
  // init can be async because we call it from DOMContentLoaded
  // but we don't block the whole UI; we await critical data first
  (async () => {
    await loadState();
    initCategoryDropdowns();
    initKaipaiCategoryFilter();

    // Sync settings UI with stored state
    renderRegionLanguageSettings();
    renderProfileSettings();
    renderCategorySettingsLists();

    // Ensure outward section matches current kind (expense / investment)
    if (outwardKindSelect && expenseFields && investmentFields) {
      const mode = outwardKindSelect.value || 'expense';
      if (mode === 'investment') {
        expenseFields.classList.add('hidden');
        investmentFields.classList.remove('hidden');
      } else {
        expenseFields.classList.remove('hidden');
        investmentFields.classList.add('hidden');
      }
    }

    if (inwardDate) inwardDate.value = todayDateInput();
    if (outwardDate) outwardDate.value = todayDateInput();
    if (inputMonth) inputMonth.value = thisMonthInput();

    const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || 'dark';
    if (savedTheme === 'light') {
      document.body.classList.add('light-theme');
    } else {
      document.body.classList.remove('light-theme');
    }

    applyUserToUI();
    applyLanguage();
    renderTransactions();

    // If a user already exists, go directly to main screen; otherwise show login
    if (state.user) {
      showScreenMain();
    } else {
      showScreenLogin();
    }
  })();
}

window.addEventListener('DOMContentLoaded', init);
