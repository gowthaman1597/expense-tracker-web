// Simple local-storage based Kaipai Expense Tracker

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
    pieIn: null,
    pieOut: null,
    ring: null,
  },
};

// ---------- STORAGE HELPERS ----------

function loadState() {
  try {
    const user = JSON.parse(localStorage.getItem(STORAGE_KEYS.USER) || 'null');
    const settings = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || 'null');
    const tx = JSON.parse(localStorage.getItem(STORAGE_KEYS.TX) || '[]');
    state.user = user;
    state.settings = settings || { ...DEFAULT_SETTINGS };
    state.transactions = Array.isArray(tx) ? tx : [];
  } catch (e) {
    console.error('Failed to load stored data', e);
  }
}

function persistState() {
  localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(state.user));
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
  localStorage.setItem(STORAGE_KEYS.TX, JSON.stringify(state.transactions));
}

// ---------- UTILITIES ----------

function formatCurrency(v) {
  if (!v) return '₹0';
  return '₹' + Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function byMonthYear(dateStr, monthInput) {
  const d = new Date(dateStr);
  const [y, m] = monthInput.split('-').map(Number);
  return d.getFullYear() === y && d.getMonth() + 1 === m;
}

function byYear(dateStr, yearStr) {
  const d = new Date(dateStr);
  return d.getFullYear() === Number(yearStr);
}

function todayDateInput() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function thisMonthInput() {
  const d = new Date();
  return d.toISOString().slice(0, 7);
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
const signupUsernameInput = qs('#signup-username');
const signupPinInput = qs('#signup-pin');
const signupPhoneInput = qs('#signup-phone');
const signupEmailInput = qs('#signup-email');
const signupCountrySelect = null;

// Top
const topUsername = qs('#top-username');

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

// Kaipai
const rangeGroup = qs('#kaipai-range-group');
const inputMonth = qs('#kaipai-month');
const kpiInward = qs('#kpi-inward');
const kpiOutward = qs('#kpi-outward');
const kpiNet = qs('#kpi-net');
const kaipaiCategoryFilter = qs('#kaipai-category-filter');
const kaipaiSelectedChips = qs('#kaipai-selected-chips');

// Charts canvases
const barCanvas = qs('#chart-bar');
const pieInCanvas = qs('#chart-pie-inward');
const pieOutCanvas = qs('#chart-pie-outward');
const ringCanvas = qs('#chart-ring');
const ringInPercentEl = qs('#ring-in-percent');
const ringOutPercentEl = qs('#ring-out-percent');

// Export
const btnExportCsv = qs('#btn-export-csv');
const btnExportPdf = qs('#btn-export-pdf');
const btnExportEmail = qs('#btn-export-email');

// Settings
const screenSettings = qs('#screen-settings');
const btnOpenSettings = qs('#btn-open-settings');
const btnCloseSettings = qs('#btn-close-settings');
const btnSignout = qs('#btn-signout');
const btnDeleteAccount = qs('#btn-delete-account');
const formProfile = qs('#form-profile');
const profileName = qs('#profile-name');
const profilePhone = qs('#profile-phone');
const profileEmail = qs('#profile-email');
const formRegion = qs('#form-region');
const settingCountry = qs('#setting-country');
const settingLanguage = qs('#setting-language');
const settingLanguageManual = qs('#setting-language-manual');
const btnAddLanguage = qs('#btn-add-language');
const settingLanguageCustomList = qs('#setting-language-custom');

const formAddIncomeCat = qs('#form-add-income-category');
const inputIncomeCat = qs('#input-income-category');
const listIncomeCats = qs('#list-income-categories');

const formAddExpenseCat = qs('#form-add-expense-category');
const inputExpenseCat = qs('#input-expense-category');
const listExpenseCats = qs('#list-expense-categories');

// ---------- AUTH MODE TOGGLE ----------

if (authModeGroup) {
  authModeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    const mode = btn.getAttribute('data-auth-mode');
    qsa('#auth-mode-group .chip').forEach((c) => c.classList.remove('chip-active'));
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

// ---------- LOGIN FLOW (USERNAME + PIN) ----------

loginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const username = loginUsernameInput.value.trim();
  const pin = loginPinInput.value.trim();

  if (!username) {
    alert('Enter a username');
    return;
  }
  if (!/^\d{6}$/.test(pin)) {
    alert('PIN must be exactly 6 digits');
    return;
  }

  const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.USER) || 'null');

  if (!stored || !stored.username || !stored.pin) {
    alert('No user found. Please use "New user signup" first.');
    return;
  }

  if (stored.username !== username) {
    alert('Username not matching existing account in this browser.');
    return;
  }
  if (stored.pin !== pin) {
    alert('Wrong PIN. Please try again.');
    return;
  }

  state.user = stored;

  persistState();
  enterApp();
});

// ---------- SIGNUP FLOW ----------

if (signupForm) {
  signupForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const username = signupUsernameInput.value.trim();
    const pin = signupPinInput.value.trim();
    const phone = signupPhoneInput.value.trim();
    const email = signupEmailInput.value.trim();

    if (!username || !pin || !phone || !email) {
      alert('Please fill all fields');
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      alert('PIN must be exactly 6 digits');
      return;
    }
    if (!/^\d{7,15}$/.test(phone)) {
      alert('Enter a valid phone number');
      return;
    }

    state.user = {
      username,
      pin,
      name: username,
      phone,
      email,
    };

    persistState();
    enterApp();
  });
}

// ---------- APP NAVIGATION ----------

function enterApp() {
  screenLogin.classList.remove('active');
  screenMain.classList.add('active');
  topUsername.textContent = state.user ? `Hi, ${state.user.name}` : '';
  fillProfileForm();
  renderCategoryDropdowns();
  renderCategoryChips();
  renderTransactions();
  updateKaipai();
}

function switchTab(id) {
  qsa('.tab').forEach((t) => t.classList.remove('active'));
  if (id === 'inward') tabInward.classList.add('active');
  if (id === 'outward') tabOutward.classList.add('active');
  if (id === 'kaipai') tabKaipai.classList.add('active');

  qsa('.nav-item').forEach((b) => b.classList.remove('active'));
  qsa(`.nav-item[data-target="${id}"]`)[0]?.classList.add('active');
}

bottomNav.addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-item');
  if (!btn) return;
  const target = btn.getAttribute('data-target');
  switchTab(target);
});

// ---------- SETTINGS ----------

btnOpenSettings.addEventListener('click', () => {
  screenSettings.classList.remove('hidden');
  fillProfileForm();
  fillRegionForm();
  renderCategoryChips();
});

btnCloseSettings.addEventListener('click', () => {
  screenSettings.classList.add('hidden');
});

if (btnSignout) {
  btnSignout.addEventListener('click', () => {
    // Keep stored user and data, just go back to login screen
    screenSettings.classList.add('hidden');
    screenMain.classList.remove('active');
    screenLogin.classList.add('active');
  });
}

if (btnDeleteAccount) {
  btnDeleteAccount.addEventListener('click', () => {
    if (!confirm('Delete account and all Kaipai entries from this browser?')) return;
    state.user = null;
    state.transactions = [];
    localStorage.removeItem(STORAGE_KEYS.USER);
    localStorage.removeItem(STORAGE_KEYS.TX);
    persistState();
    screenSettings.classList.add('hidden');
    screenMain.classList.remove('active');
    screenLogin.classList.add('active');
  });
}

function fillProfileForm() {
  if (!state.user) return;
  profileName.value = state.user.name || state.user.username || '';
  profilePhone.value = state.user.phone || '';
  profileEmail.value = state.user.email || '';
}

function fillRegionForm() {
  if (!settingCountry || !settingLanguage) return;

  const COUNTRY_OPTIONS = [
    { code: 'IN', name: 'India' },
    { code: 'US', name: 'United States' },
    { code: 'AE', name: 'United Arab Emirates' },
    { code: 'GB', name: 'United Kingdom' },
    { code: 'CA', name: 'Canada' },
    { code: 'AU', name: 'Australia' },
    { code: 'SG', name: 'Singapore' },
    { code: 'DE', name: 'Germany' },
    { code: 'FR', name: 'France' },
    { code: 'ES', name: 'Spain' },
    { code: 'BR', name: 'Brazil' },
    { code: 'JP', name: 'Japan' },
    { code: 'CN', name: 'China' },
  ];

  const LANGUAGE_OPTIONS = [
    { code: 'en', name: 'English' },
    { code: 'ta', name: 'Tamil' },
    { code: 'hi', name: 'Hindi' },
    { code: 'es', name: 'Spanish' },
    { code: 'ar', name: 'Arabic' },
    { code: 'ml', name: 'Malayalam' },
    { code: 'fr', name: 'French' },
    { code: 'de', name: 'German' },
    { code: 'pt', name: 'Portuguese' },
    { code: 'zh', name: 'Chinese' },
    { code: 'ja', name: 'Japanese' },
  ];

  // populate countries once
  if (!settingCountry.options.length) {
    COUNTRY_OPTIONS.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.code;
      opt.textContent = c.name;
      settingCountry.appendChild(opt);
      if (signupCountrySelect) {
        const opt2 = document.createElement('option');
        opt2.value = c.code;
        opt2.textContent = c.name;
        signupCountrySelect.appendChild(opt2);
      }
    });
  }

  const currentCountry = state.settings.country || 'IN';
  settingCountry.value = currentCountry;
  if (signupCountrySelect) signupCountrySelect.innerHTML = '';

  // merge base languages with custom languages
  const custom = Array.isArray(state.settings.customLanguages) ? state.settings.customLanguages : [];
  const allLangsMap = new Map();
  LANGUAGE_OPTIONS.forEach((l) => allLangsMap.set(l.code, l));
  custom.forEach((l) => {
    if (!allLangsMap.has(l.code)) allLangsMap.set(l.code, l);
  });

  const allLangs = Array.from(allLangsMap.values());

  // populate languages
  settingLanguage.innerHTML = '';
  allLangs.forEach((l) => {
    const opt = document.createElement('option');
    opt.value = l.code;
    opt.textContent = l.name;
    settingLanguage.appendChild(opt);
  });

  const currentLang = state.settings.language || 'en';
  settingLanguage.value = currentLang;

  renderCustomLanguageChips();
}

if (formRegion && settingCountry && settingLanguage) {
  settingCountry.addEventListener('change', () => {
    state.settings.country = settingCountry.value;
    persistState();
    fillRegionForm();
  });

  settingLanguage.addEventListener('change', () => {
    state.settings.language = settingLanguage.value;
    persistState();
    applyLanguage();
  });
}

if (btnAddLanguage && settingLanguageManual) {
  btnAddLanguage.addEventListener('click', () => {
    const name = settingLanguageManual.value.trim();
    if (!name) return;
    const code = name.toLowerCase().slice(0, 5).replace(/\s+/g, '');
    if (!Array.isArray(state.settings.customLanguages)) state.settings.customLanguages = [];
    const exists = state.settings.customLanguages.some((l) => l.code === code || l.name.toLowerCase() === name.toLowerCase());
    if (!exists) {
      state.settings.customLanguages.push({ code, name });
      persistState();
      fillRegionForm();
      settingLanguage.value = code;
      state.settings.language = code;
      persistState();
      applyLanguage();
    }
    settingLanguageManual.value = '';
  });
}

function renderCustomLanguageChips() {
  if (!settingLanguageCustomList) return;
  settingLanguageCustomList.innerHTML = '';
  const custom = Array.isArray(state.settings.customLanguages) ? state.settings.customLanguages : [];
  custom.forEach((l) => {
    const li = document.createElement('li');
    li.className = 'chip-pill';
    li.innerHTML = `<span>${l.name}</span><button class="chip-remove" data-lang-code="${l.code}">✕</button>`;
    settingLanguageCustomList.appendChild(li);
  });
}

if (settingLanguageCustomList) {
  settingLanguageCustomList.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-remove');
    if (!btn) return;
    const code = btn.getAttribute('data-lang-code');
    if (!Array.isArray(state.settings.customLanguages)) return;
    state.settings.customLanguages = state.settings.customLanguages.filter((l) => l.code !== code);
    if (state.settings.language === code) {
      state.settings.language = 'en';
      if (settingLanguage) settingLanguage.value = 'en';
      applyLanguage();
    }
    persistState();
    fillRegionForm();
  });
}

formProfile.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!state.user) state.user = {};
  state.user.name = profileName.value.trim() || state.user.username;
  state.user.phone = profilePhone.value.trim();
  state.user.email = profileEmail.value.trim();
  persistState();
  topUsername.textContent = state.user.name ? `Hi, ${state.user.name}` : '';
  alert('Profile saved');
});

formAddIncomeCat.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = inputIncomeCat.value.trim();
  if (!val) return;
  if (!state.settings.incomeCategories.includes(val)) {
    state.settings.incomeCategories.push(val);
    persistState();
    renderCategoryChips();
    renderCategoryDropdowns();
  }
  inputIncomeCat.value = '';
});

formAddExpenseCat.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = inputExpenseCat.value.trim();
  if (!val) return;
  if (!state.settings.expenseCategories.includes(val)) {
    state.settings.expenseCategories.push(val);
    persistState();
    renderCategoryChips();
    renderCategoryDropdowns();
  }
  inputExpenseCat.value = '';
});

function renderCategoryChips() {
  listIncomeCats.innerHTML = '';
  state.settings.incomeCategories.forEach((c) => {
    const li = document.createElement('li');
    li.className = 'chip-pill';
    li.innerHTML = `<span>${c}</span><button class="chip-remove" data-type="income" data-value="${c}">✕</button>`;
    listIncomeCats.appendChild(li);
  });

  listExpenseCats.innerHTML = '';
  state.settings.expenseCategories.forEach((c) => {
    const li = document.createElement('li');
    li.className = 'chip-pill';
    li.innerHTML = `<span>${c}</span><button class="chip-remove" data-type="expense" data-value="${c}">✕</button>`;
    listExpenseCats.appendChild(li);
  });
}

[listIncomeCats, listExpenseCats].forEach((ul) => {
  ul.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-remove');
    if (!btn) return;
    const type = btn.getAttribute('data-type');
    const value = btn.getAttribute('data-value');
    if (type === 'income') {
      state.settings.incomeCategories = state.settings.incomeCategories.filter((c) => c !== value);
    } else {
      state.settings.expenseCategories = state.settings.expenseCategories.filter((c) => c !== value);
    }
    persistState();
    renderCategoryChips();
    renderCategoryDropdowns();
  });
});

function renderCategoryDropdowns() {
  inwardCategory.innerHTML = '';
  state.settings.incomeCategories.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    inwardCategory.appendChild(opt);
  });

  outwardCategory.innerHTML = '';
  state.settings.expenseCategories.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    outwardCategory.appendChild(opt);
  });

  renderKaipaiCategoryFilter();
}

function renderKaipaiCategoryFilter() {
  if (!kaipaiCategoryFilter) return;
  kaipaiCategoryFilter.innerHTML = '';

  const allOpt = document.createElement('option');
  allOpt.value = '__all_exp';
  allOpt.textContent = 'All Expenses';
  allOpt.selected = true;
  kaipaiCategoryFilter.appendChild(allOpt);

  state.settings.expenseCategories.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    kaipaiCategoryFilter.appendChild(opt);
  });
}

// ---------- TRANSACTIONS ----------

function addTransaction(kind, amount, date, category, note) {
  const tx = {
    id: Date.now().toString() + Math.random().toString(16).slice(2),
    kind, // 'in' | 'out'
    amount: Number(amount),
    date,
    category,
    note,
  };
  state.transactions.unshift(tx);
  persistState();
}

formInward.addEventListener('submit', (e) => {
  e.preventDefault();
  const amount = Number(inwardAmount.value);
  if (!amount || amount <= 0) {
    alert('Enter valid amount');
    return;
  }
  addTransaction('in', amount, inwardDate.value, inwardCategory.value, inwardNote.value.trim());
  inwardAmount.value = '';
  inwardNote.value = '';
  renderTransactions();
  updateKaipai();
});

formOutward.addEventListener('submit', (e) => {
  e.preventDefault();
  const amount = Number(outwardAmount.value);
  if (!amount || amount <= 0) {
    alert('Enter valid amount');
    return;
  }
  addTransaction('out', amount, outwardDate.value, outwardCategory.value, outwardNote.value.trim());
  outwardAmount.value = '';
  outwardNote.value = '';
  renderTransactions();
  updateKaipai();
});

function renderTransactions() {
  listInward.innerHTML = '';
  listOutward.innerHTML = '';
  let totalIn = 0;
  let totalOut = 0;

  state.transactions.forEach((tx) => {
    const li = document.createElement('li');
    li.className = 'tx-item';
    const sign = tx.kind === 'in' ? '+' : '-';
    const amountClass = tx.kind === 'in' ? 'income' : 'expense';
    const dateStr = new Date(tx.date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
    });
    li.innerHTML = `
      <div class="tx-main">
        <div class="tx-note">${tx.note || tx.category}</div>
        <div class="tx-meta">${tx.category} • ${dateStr}</div>
      </div>
      <div style="display:flex;align-items:center;gap:6px;">
        <div class="tx-amount ${amountClass}">${sign}${formatCurrency(tx.amount)}</div>
        <button class="tx-delete" data-id="${tx.id}">✕</button>
      </div>
    `;

    if (tx.kind === 'in') {
      listInward.appendChild(li);
      totalIn += tx.amount;
    } else {
      listOutward.appendChild(li);
      totalOut += tx.amount;
    }
  });

  totalInwardEl.textContent = formatCurrency(totalIn);
  totalOutwardEl.textContent = formatCurrency(totalOut);
}

[listInward, listOutward].forEach((ul) => {
  ul.addEventListener('click', (e) => {
    const btn = e.target.closest('.tx-delete');
    if (!btn) return;
    const id = btn.getAttribute('data-id');
    state.transactions = state.transactions.filter((t) => t.id !== id);
    persistState();
    renderTransactions();
    updateKaipai();
  });
});

// ---------- KAIPAI ANALYTICS ----------

rangeGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('.chip');
  if (!btn) return;
  qsa('.chip', rangeGroup).forEach((c) => c.classList.remove('chip-active'));
  btn.classList.add('chip-active');
  updateKaipai();
});

inputMonth.addEventListener('change', () => {
  updateKaipai();
});

if (kaipaiCategoryFilter) {
  kaipaiCategoryFilter.addEventListener('change', () => {
    renderSelectedKaipaiChips();
    updateKaipai();
  });
}

function getRangeMode() {
  const active = qs('.chip-active[data-range]');
  return active ? active.getAttribute('data-range') : 'month';
}

function getSelectedKaipaiCategories() {
  if (!kaipaiCategoryFilter) return null;
  const selected = Array.from(kaipaiCategoryFilter.selectedOptions || []);
  if (!selected.length) return null;
  if (selected.some((o) => o.value === '__all_exp')) return null;
  const set = new Set(selected.map((o) => o.value));
  return set.size ? set : null;
}

function renderSelectedKaipaiChips() {
  if (!kaipaiSelectedChips || !kaipaiCategoryFilter) return;
  kaipaiSelectedChips.innerHTML = '';

  const selected = Array.from(kaipaiCategoryFilter.selectedOptions || []);
  if (!selected.length || selected.some((o) => o.value === '__all_exp')) {
    const chip = document.createElement('span');
    chip.className = 'chip-pill';
    chip.textContent = 'All Expenses';
    kaipaiSelectedChips.appendChild(chip);
    return;
  }

  selected.forEach((opt) => {
    if (opt.value === '__all_exp') return;
    const span = document.createElement('span');
    span.className = 'chip-pill';
    span.innerHTML = `<span>${opt.value}</span><button class="chip-remove" data-kaipai-chip="${opt.value}">✕</button>`;
    kaipaiSelectedChips.appendChild(span);
  });
}

if (kaipaiSelectedChips) {
  kaipaiSelectedChips.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-remove');
    if (!btn || !kaipaiCategoryFilter) return;
    const val = btn.getAttribute('data-kaipai-chip');
    Array.from(kaipaiCategoryFilter.options).forEach((opt) => {
      if (opt.value === val) opt.selected = false;
    });
    if (!Array.from(kaipaiCategoryFilter.selectedOptions).length) {
      const allOpt = Array.from(kaipaiCategoryFilter.options).find((o) => o.value === '__all_exp');
      if (allOpt) allOpt.selected = true;
    }
    renderSelectedKaipaiChips();
    updateKaipai();
  });
}

function filterForKaipai() {
  const range = getRangeMode();
  const monthVal = inputMonth.value || thisMonthInput();
  const yearStr = monthVal.slice(0, 4);

  return state.transactions.filter((t) => {
    const inRange = range === 'month' ? byMonthYear(t.date, monthVal) : byYear(t.date, yearStr);
    return inRange;
  });
}

function updateKaipai() {
  if (!inputMonth.value) inputMonth.value = thisMonthInput();
  const filtered = filterForKaipai();
  const categorySet = getSelectedKaipaiCategories();
  let sumIn = 0;
  let sumOut = 0;

  const catIn = {};
  const catOut = {};

  filtered.forEach((t) => {
    if (t.kind === 'in') {
      sumIn += t.amount;
      catIn[t.category] = (catIn[t.category] || 0) + t.amount;
    } else {
      if (!categorySet || categorySet.has(t.category)) {
        sumOut += t.amount;
        catOut[t.category] = (catOut[t.category] || 0) + t.amount;
      }
    }
  });

  kpiInward.textContent = formatCurrency(sumIn);
  kpiOutward.textContent = formatCurrency(sumOut);
  kpiNet.textContent = formatCurrency(sumIn - sumOut);

  renderCharts(sumIn, sumOut, catIn, catOut);
}

// ---------- LANGUAGE APPLY ----------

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
  ta: {
    inwardTab: 'உள்வரவு',
    outwardTab: 'செலவு',
    kaipaiTab: 'கைப்பை நிலை',
    incomeVsExpenses: 'வரவு / செலவு',
    appTitle: 'கைப்பை செலவுக் கண்காணிப்பு',
    navInward: 'உள்வரவு',
    navOutward: 'செலவு',
    navKaipai: 'கைப்பை',
    labelAmount: 'தொகை',
    labelDate: 'தேதி',
    labelIncomeCategory: 'வரவு வகை',
    labelExpenseCategory: 'செலவு வகை',
    labelNote: 'குறிப்பு (விருப்பம்)',
    btnAddInward: 'வரவு சேர்க்க',
    btnAddOutward: 'செலவு சேர்க்க',
    totalInward: 'மொத்த வரவு',
    totalOutward: 'மொத்த செலவு',
    netKaipai: 'நிகர கைப்பை',
  },
  hi: {
    inwardTab: 'आय (इनवर्ड)',
    outwardTab: 'खर्च (आउटवर्ड)',
    kaipaiTab: 'कैपाई अवलोकन',
    incomeVsExpenses: 'आय बनाम खर्च',
    appTitle: 'कैल्पाई खर्च ट्रैकर',
    navInward: 'आय',
    navOutward: 'खर्च',
    navKaipai: 'कैल्पाई',
    labelAmount: 'राशि',
    labelDate: 'तारीख',
    labelIncomeCategory: 'आय श्रेणी',
    labelExpenseCategory: 'खर्च श्रेणी',
    labelNote: 'नोट (वैकल्पिक)',
    btnAddInward: 'आय जोड़ें',
    btnAddOutward: 'खर्च जोड़ें',
    totalInward: 'कुल आय',
    totalOutward: 'कुल खर्च',
    netKaipai: 'शुद्ध कैल्पाई',
  },
  es: {
    inwardTab: 'Ingresos',
    outwardTab: 'Gastos',
    kaipaiTab: 'Resumen Kaipai',
    incomeVsExpenses: 'Ingresos vs Gastos',
    appTitle: 'Kaipai Control de Gastos',
    navInward: 'Ingresos',
    navOutward: 'Gastos',
    navKaipai: 'Kaipai',
    labelAmount: 'Importe',
    labelDate: 'Fecha',
    labelIncomeCategory: 'Categoría de ingreso',
    labelExpenseCategory: 'Categoría de gasto',
    labelNote: 'Nota (opcional)',
    btnAddInward: 'Añadir ingreso',
    btnAddOutward: 'Añadir gasto',
    totalInward: 'Ingresos totales',
    totalOutward: 'Gastos totales',
    netKaipai: 'Kaipai neto',
  },
  ml: {
    inwardTab: 'വരുമാനം',
    outwardTab: 'ചിലവ്',
    kaipaiTab: 'കൈപ്പൈ അവലോകനം',
    incomeVsExpenses: 'വരുമാനം / ചിലവ്',
    appTitle: 'കൈപ്പൈ ചെലവ് ട്രാക്കർ',
    navInward: 'വരുമാനം',
    navOutward: 'ചിലവ്',
    navKaipai: 'കൈപ്പൈ',
    labelAmount: 'തുക',
    labelDate: 'തീയതി',
    labelIncomeCategory: 'വരുമാന വിഭാഗം',
    labelExpenseCategory: 'ചിലവ് വിഭാഗം',
    labelNote: 'കുറിപ്പ് (ഓപ്ഷണൽ)',
    btnAddInward: 'വരുമാനം ചേർക്കുക',
    btnAddOutward: 'ചിലവ് ചേർക്കുക',
    totalInward: 'ആകെ വരുമാനം',
    totalOutward: 'ആകെ ചിലവ്',
    netKaipai: 'ശേഷിക്കുന്ന കൈപ്പൈ',
  },
  ar: {
    inwardTab: 'الدخل',
    outwardTab: 'المصروفات',
    kaipaiTab: 'نظرة كايباي',
    incomeVsExpenses: 'الدخل مقابل المصروفات',
    appTitle: 'متابع مصروفات كايباي',
    navInward: 'الدخل',
    navOutward: 'المصروف',
    navKaipai: 'كايباي',
    labelAmount: 'المبلغ',
    labelDate: 'التاريخ',
    labelIncomeCategory: 'نوع الدخل',
    labelExpenseCategory: 'نوع المصروف',
    labelNote: 'ملاحظة (اختياري)',
    btnAddInward: 'إضافة دخل',
    btnAddOutward: 'إضافة مصروف',
    totalInward: 'إجمالي الدخل',
    totalOutward: 'إجمالي المصروف',
    netKaipai: 'صافي كايباي',
  },
};

function applyLanguage() {
  const lang = (state.settings && state.settings.language) || 'en';
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;

  const inwardTitle = qs('#tab-inward .tab-title');
  const outwardTitle = qs('#tab-outward .tab-title');
  const kaipaiTitle = qs('#tab-kaipai .tab-title');
  const incomeVsTitle = qs('#tab-kaipai .card:nth-of-type(2) .card-title');

  const appTitleEl = qs('.app-title');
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

  const totalInLabel = qs('#tab-inward .summary-card .label');
  const totalOutLabel = qs('#tab-outward .summary-card .label');
  const netLabel = qs('#tab-kaipai .summary-card.blue .label');

  if (inwardTitle) inwardTitle.textContent = t.inwardTab;
  if (outwardTitle) outwardTitle.textContent = t.outwardTab;
  if (kaipaiTitle) kaipaiTitle.textContent = t.kaipaiTab;
  if (incomeVsTitle) incomeVsTitle.textContent = t.incomeVsExpenses;
  if (appTitleEl && t.appTitle) appTitleEl.textContent = t.appTitle;
  if (navInBtn && t.navInward) navInBtn.textContent = t.navInward;
  if (navOutBtn && t.navOutward) navOutBtn.textContent = t.navOutward;
  if (navKaiBtn && t.navKaipai) navKaiBtn.textContent = t.navKaipai;

  if (inAmountLabel && t.labelAmount) inAmountLabel.textContent = t.labelAmount;
  if (inDateLabel && t.labelDate) inDateLabel.textContent = t.labelDate;
  if (inCatLabel && t.labelIncomeCategory) inCatLabel.textContent = t.labelIncomeCategory;
  if (inNoteLabel && t.labelNote) inNoteLabel.textContent = t.labelNote;
  if (inBtn && t.btnAddInward) inBtn.textContent = t.btnAddInward;

  if (outAmountLabel && t.labelAmount) outAmountLabel.textContent = t.labelAmount;
  if (outDateLabel && t.labelDate) outDateLabel.textContent = t.labelDate;
  if (outCatLabel && t.labelExpenseCategory) outCatLabel.textContent = t.labelExpenseCategory;
  if (outNoteLabel && t.labelNote) outNoteLabel.textContent = t.labelNote;
  if (outBtn && t.btnAddOutward) outBtn.textContent = t.btnAddOutward;

  if (totalInLabel && t.totalInward) totalInLabel.textContent = t.totalInward;
  if (totalOutLabel && t.totalOutward) totalOutLabel.textContent = t.totalOutward;
  if (netLabel && t.netKaipai) netLabel.textContent = t.netKaipai;
}

function renderCharts(sumIn, sumOut, catIn, catOut) {
  const catOutLabels = Object.keys(catOut);
  const catOutData = Object.values(catOut);

  const barLabels = [...catOutLabels, 'Income'];
  const barData = [...catOutData, sumIn];

   const incomeValue = sumIn;
   const colors = catOutData.map((v) => {
     if (incomeValue && v > incomeValue) {
       return '#b91c1c'; // strong red when expense > income
     }
     return '#ef4444'; // normal expense red
   });
   colors.push('#22c55e'); // Income bar always green

  if (state.charts.bar) state.charts.bar.destroy();
  state.charts.bar = new Chart(barCanvas, {
    type: 'bar',
    data: {
      labels: barLabels,
      datasets: [
        {
          label: 'Amount',
          data: barData,
          backgroundColor: colors,
          borderRadius: 8,
        },
      ],
    },
    options: {
      plugins: {
        legend: { display: false },
      },
      scales: {
        x: {
          grid: { display: false },
        },
        y: {
          ticks: { display: false },
          grid: { color: 'rgba(55,65,81,0.5)' },
        },
      },
    },
  });

  const catInLabels = Object.keys(catIn);
  const catInData = Object.values(catIn);

  if (pieInCanvas) {
    if (state.charts.pieIn) state.charts.pieIn.destroy();
    state.charts.pieIn = new Chart(pieInCanvas, {
      type: 'doughnut',
      data: {
        labels: catInLabels,
        datasets: [
          {
            data: catInData,
            backgroundColor: ['#4ade80', '#22c55e', '#a3e635', '#bef264', '#34d399', '#22c55e'],
          },
        ],
      },
      options: {
        plugins: {
          legend: { display: false },
        },
        cutout: '60%',
      },
    });
  }

  if (pieOutCanvas) {
    if (state.charts.pieOut) state.charts.pieOut.destroy();
    state.charts.pieOut = new Chart(pieOutCanvas, {
      type: 'doughnut',
      data: {
        labels: catOutLabels,
        datasets: [
          {
            data: catOutData,
            backgroundColor: ['#f97373', '#fb923c', '#facc15', '#f97316', '#fca5a5', '#fed7aa'],
          },
        ],
      },
      options: {
        plugins: {
          legend: { display: false },
        },
        cutout: '60%',
      },
    });
  }

  if (ringCanvas) {
    const total = sumIn + sumOut;
    const pIn = total ? ((sumIn / total) * 100).toFixed(1) : 0;
    const pOut = total ? ((sumOut / total) * 100).toFixed(1) : 0;
    if (ringInPercentEl) ringInPercentEl.textContent = `${pIn}%`;
    if (ringOutPercentEl) ringOutPercentEl.textContent = `${pOut}%`;

    if (state.charts.ring) state.charts.ring.destroy();
    state.charts.ring = new Chart(ringCanvas, {
      type: 'doughnut',
      data: {
        labels: ['Inward', 'Outward'],
        datasets: [
          {
            data: [sumIn],
            backgroundColor: ['#22c55e'],
            radius: '55%',
            cutout: '35%',
          },
          {
            data: [sumOut],
            backgroundColor: ['#ef4444'],
            radius: '85%',
            cutout: '60%',
          },
        ],
      },
      options: {
        plugins: {
          legend: { display: false },
        },
      },
    });
  }
}

// ---------- EXPORT ----------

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

if (btnExportEmail) {
  btnExportEmail.addEventListener('click', () => {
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
    const csvLines = [header, ...rows]
      .map((r) => r.join('\t'))
      .join('\n');

    const subject = encodeURIComponent('Kaipai Expense Entries');
    const body = encodeURIComponent(csvLines);
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  });
}

btnExportPdf.addEventListener('click', async () => {
  if (!state.transactions.length) {
    alert('No data to export');
    return;
  }
  const { jsPDF } = window.jspdf;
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

// ---------- INIT ----------

function init() {
  loadState();

  inwardDate.value = todayDateInput();
  outwardDate.value = todayDateInput();
  inputMonth.value = thisMonthInput();

  renderCategoryDropdowns();

  // apply saved theme
  const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || 'dark';
  if (savedTheme === 'light') {
    document.body.classList.add('light-theme');
  } else {
    document.body.classList.remove('light-theme');
  }

  if (state.user) {
    enterApp();
  } else {
    screenLogin.classList.add('active');
  }

  applyLanguage();
}

// Theme toggle
const themeToggleBtn = qs('#btn-theme-toggle');
if (themeToggleBtn) {
  themeToggleBtn.addEventListener('click', () => {
    const isLight = document.body.classList.toggle('light-theme');
    localStorage.setItem(STORAGE_KEYS.THEME, isLight ? 'light' : 'dark');
  });
}

window.addEventListener('DOMContentLoaded', init);
