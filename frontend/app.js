/**
 * Student Expense Tracker - Vanilla JavaScript Frontend
 * Handles user interactions, form validation, DOM updates,
 * and asynchronous communication with the Flask REST API.
 */

// Determine API base URL dynamically:
// When served via HTTP/HTTPS (whether deployed on Render or served locally), use relative '/api'
// When opened directly as a local file (file://), fall back to 'http://127.0.0.1:5000/api'
const API_BASE_URL = window.location.protocol.startsWith("http")
  ? "/api"
  : "http://127.0.0.1:5000/api";

// -------------------------------------------------------------
// -------------------------------------------------------------
// Application State & Country/Currency Configurations
// -------------------------------------------------------------
const COUNTRY_CONFIGS = {
  "India": { currency: "INR", symbol: "₹", flag: "🇮🇳", locale: "en-IN" },
  "United States": { currency: "USD", symbol: "$", flag: "🇺🇸", locale: "en-US" },
  "United Kingdom": { currency: "GBP", symbol: "£", flag: "🇬🇧", locale: "en-GB" },
  "European Union": { currency: "EUR", symbol: "€", flag: "🇪🇺", locale: "de-DE" },
  "Japan": { currency: "JPY", symbol: "¥", flag: "🇯🇵", locale: "ja-JP" },
  "Canada": { currency: "CAD", symbol: "C$", flag: "🇨🇦", locale: "en-CA" },
  "Australia": { currency: "AUD", symbol: "A$", flag: "🇦🇺", locale: "en-AU" }
};

let currentSettings = {
  country: "India",
  currency: "INR",
  currency_symbol: "₹",
  monthly_budget: 10000.0
};

let expenses = [];
let editingExpenseId = null;
let expenseToDelete = null;

// -------------------------------------------------------------
// DOM Element Selectors
// -------------------------------------------------------------
const expenseForm = document.getElementById("expense-form");
const expenseIdInput = document.getElementById("expense-id");
const amountInput = document.getElementById("amount");
const categorySelect = document.getElementById("category");
const dateInput = document.getElementById("date");
const descriptionInput = document.getElementById("description");
const submitBtn = document.getElementById("submit-btn");
const btnIcon = document.getElementById("btn-icon");
const btnText = document.getElementById("btn-text");
const cancelBtn = document.getElementById("cancel-btn");
const formHeading = document.getElementById("form-heading");

// Navbar Country/Currency Indicators
const navCountryFlag = document.getElementById("nav-country-flag");
const navCurrencyInfo = document.getElementById("nav-currency-info");
const formCurrencySymbol = document.getElementById("form-currency-symbol");
const inputCurrencySymbol = document.getElementById("input-currency-symbol");

// Dashboard Stat Cards
const statTotal = document.getElementById("stat-total");
const statBudget = document.getElementById("stat-budget");
const statRemaining = document.getElementById("stat-remaining");
const statCardRemaining = document.getElementById("stat-card-remaining");
const remainingIconWrapper = document.getElementById("remaining-icon-wrapper");
const statCount = document.getElementById("stat-count");
const statTopCategory = document.getElementById("stat-top-category");

const categoryFilter = document.getElementById("category-filter");
const expenseTable = document.getElementById("expense-table");
const expenseTbody = document.getElementById("expense-tbody");
const emptyState = document.getElementById("empty-state");
const loadingState = document.getElementById("loading-state");

// Delete Confirmation Modal Selectors
const deleteModal = document.getElementById("delete-modal");
const deleteItemTitle = document.getElementById("delete-item-title");
const confirmDeleteBtn = document.getElementById("confirm-delete-btn");
const cancelDeleteBtn = document.getElementById("cancel-delete-btn");

// Settings Modal Selectors
const settingsModal = document.getElementById("settings-modal");
const openSettingsBtn = document.getElementById("open-settings-btn");
const closeSettingsX = document.getElementById("close-settings-x");
const cancelSettingsBtn = document.getElementById("cancel-settings-btn");
const settingsForm = document.getElementById("settings-form");
const settingsCountry = document.getElementById("settings-country");
const settingsCurrencyPreview = document.getElementById("settings-currency-preview");
const settingsCurrencySymbol = document.getElementById("settings-currency-symbol");
const settingsBudget = document.getElementById("settings-budget");
const settingsBudgetError = document.getElementById("settings-budget-error");

const toastContainer = document.getElementById("toast-container");

// Field error labels
const amountError = document.getElementById("amount-error");
const categoryError = document.getElementById("category-error");
const dateError = document.getElementById("date-error");
const descriptionError = document.getElementById("description-error");

// -------------------------------------------------------------
// Utility Helpers
// -------------------------------------------------------------

/**
 * Formats a monetary number using the active currency symbol and country locale.
 * Examples for India: ₹500.00, ₹1,250.00
 * Negative remaining budget displays like -₹500.00
 */
function formatCurrency(amount) {
  const num = Number(amount) || 0;
  const config = COUNTRY_CONFIGS[currentSettings.country] || COUNTRY_CONFIGS["India"];
  const isNegative = num < 0;
  const absVal = Math.abs(num);

  const formattedNumber = absVal.toLocaleString(config.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return isNegative
    ? `-${config.symbol}${formattedNumber}`
    : `${config.symbol}${formattedNumber}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) to a human-readable date.
 */
function formatDate(dateString) {
  if (!dateString) return "";
  const parts = dateString.split("-");
  if (parts.length === 3) {
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  return dateString;
}

/**
 * Sets the date input field to today's date in YYYY-MM-DD format.
 */
function setTodayDate() {
  const today = new Date().toISOString().split("T")[0];
  dateInput.value = today;
}

/**
 * Displays a non-intrusive floating toast notification to the user.
 * @param {string} message - Text to display
 * @param {'success'|'error'|'info'} type - Type of toast
 */
function showToast(message, type = "info") {
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;

  const iconMap = {
    success: "✅",
    error: "❌",
    info: "ℹ️",
  };

  toast.innerHTML = `
    <span>${iconMap[type] || "ℹ️"}</span>
    <span>${message}</span>
  `;

  toastContainer.appendChild(toast);

  // Auto-remove toast after 3.5 seconds
  setTimeout(() => {
    toast.classList.add("toast-closing");
    toast.addEventListener("animationend", () => {
      toast.remove();
    });
  }, 3500);
}

/**
 * Maps category names to CSS badge classes.
 */
function getCategoryBadgeClass(category) {
  const map = {
    "Food & Dining": "badge-food",
    "Books & Supplies": "badge-books",
    "Rent & Housing": "badge-housing",
    Transportation: "badge-transportation",
    Entertainment: "badge-entertainment",
    "Personal Care": "badge-personal",
    "Tuition & Fees": "badge-tuition",
    Other: "badge-other",
  };
  return map[category] || "badge-other";
}

// -------------------------------------------------------------
// REST API Communication (Fetch API)
// -------------------------------------------------------------

/**
 * Fetch all expenses from the backend, optionally filtered by category.
 */
async function fetchExpenses(category = "All") {
  loadingState.classList.remove("hidden");
  expenseTable.classList.add("hidden");
  emptyState.classList.add("hidden");

  try {
    let url = `${API_BASE_URL}/expenses`;
    if (category && category !== "All") {
      url += `?category=${encodeURIComponent(category)}`;
    }

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Server returned status: ${response.status}`);
    }

    expenses = await response.json();
    renderExpenses(expenses);
    await fetchSummary();
  } catch (error) {
    console.error("Error fetching expenses:", error);
    showToast("Failed to connect to backend server. Make sure Flask is running!", "error");
    loadingState.classList.add("hidden");
  }
}

/**
 * Fetch high-level summary stats from GET /api/summary
 */
async function fetchSummary() {
  try {
    const response = await fetch(`${API_BASE_URL}/summary`);
    if (!response.ok) return;

    const data = await response.json();
    statTotal.textContent = formatCurrency(data.total_amount || 0);
    statCount.textContent = data.total_count || 0;

    const monthlyBudget = Number(data.monthly_budget) || 0;
    const remainingBudget = Number(data.remaining_budget) || 0;

    if (statBudget) statBudget.textContent = formatCurrency(monthlyBudget);
    if (statRemaining) statRemaining.textContent = formatCurrency(remainingBudget);

    // Apply color and icon depending on whether budget is exceeded
    if (statRemaining && statCardRemaining) {
      if (remainingBudget < 0) {
        statRemaining.classList.add("stat-value-negative");
        statRemaining.classList.remove("stat-value-positive");
        statCardRemaining.classList.add("remaining-overbudget");
        if (remainingIconWrapper) remainingIconWrapper.textContent = "⚠️";
      } else {
        statRemaining.classList.add("stat-value-positive");
        statRemaining.classList.remove("stat-value-negative");
        statCardRemaining.classList.remove("remaining-overbudget");
        if (remainingIconWrapper) remainingIconWrapper.textContent = "💰";
      }
    }

    if (data.category_breakdown && data.category_breakdown.length > 0) {
      const top = data.category_breakdown[0];
      statTopCategory.textContent = `${top.category} (${formatCurrency(top.category_total)})`;
    } else {
      statTopCategory.textContent = "None";
    }
  } catch (error) {
    console.error("Error fetching summary:", error);
  }
}

/**
 * Create a new expense via POST /api/expenses
 */
async function createExpense(expenseData) {
  try {
    const response = await fetch(`${API_BASE_URL}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(expenseData),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Failed to add expense");
    }

    showToast("Expense added successfully!", "success");
    resetForm();
    await fetchExpenses(categoryFilter.value);
  } catch (error) {
    console.error("Error creating expense:", error);
    showToast(error.message, "error");
  }
}

/**
 * Update an existing expense via PUT /api/expenses/<id>
 */
async function updateExpense(id, expenseData) {
  try {
    const response = await fetch(`${API_BASE_URL}/expenses/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(expenseData),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Failed to update expense");
    }

    showToast("Expense updated successfully!", "success");
    resetForm();
    await fetchExpenses(categoryFilter.value);
  } catch (error) {
    console.error("Error updating expense:", error);
    showToast(error.message, "error");
  }
}

/**
 * Delete an expense via DELETE /api/expenses/<id>
 */
async function deleteExpense(id) {
  try {
    const response = await fetch(`${API_BASE_URL}/expenses/${id}`, {
      method: "DELETE",
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Failed to delete expense");
    }

    showToast("Expense deleted successfully!", "success");
    closeDeleteModal();

    // If we deleted the item currently being edited, cancel edit mode
    if (editingExpenseId === id) {
      resetForm();
    }

    await fetchExpenses(categoryFilter.value);
  } catch (error) {
    console.error("Error deleting expense:", error);
    showToast(error.message, "error");
  }
}

// -------------------------------------------------------------
// DOM Rendering
// -------------------------------------------------------------

/**
 * Renders the expense list into the HTML table tbody.
 */
function renderExpenses(items) {
  loadingState.classList.add("hidden");
  expenseTbody.innerHTML = "";

  if (items.length === 0) {
    expenseTable.classList.add("hidden");
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");
  expenseTable.classList.remove("hidden");

  items.forEach((item) => {
    const tr = document.createElement("tr");

    const badgeClass = getCategoryBadgeClass(item.category);

    tr.innerHTML = `
      <td class="expense-date">${formatDate(item.date)}</td>
      <td class="expense-desc">${escapeHtml(item.description)}</td>
      <td><span class="badge ${badgeClass}">${escapeHtml(item.category)}</span></td>
      <td class="expense-amount text-right">${formatCurrency(item.amount)}</td>
      <td class="text-center">
        <div class="table-actions">
          <button class="action-btn action-btn-edit" data-id="${item.id}" title="Edit Expense">
            ✏️ Edit
          </button>
          <button class="action-btn action-btn-delete" data-id="${item.id}" title="Delete Expense">
            🗑️ Delete
          </button>
        </div>
      </td>
    `;

    expenseTbody.appendChild(tr);
  });

  // Attach event listeners to newly created action buttons
  document.querySelectorAll(".action-btn-edit").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = parseInt(btn.getAttribute("data-id"));
      const item = expenses.find((exp) => exp.id === id);
      if (item) startEditing(item);
    });
  });

  document.querySelectorAll(".action-btn-delete").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = parseInt(btn.getAttribute("data-id"));
      const item = expenses.find((exp) => exp.id === id);
      if (item) openDeleteModal(item);
    });
  });
}

/**
 * Escapes unsafe characters for safe innerHTML insertion.
 */
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// -------------------------------------------------------------
// Form Handling & Edit Mode
// -------------------------------------------------------------

/**
 * Switches the form into edit mode and pre-fills existing values.
 */
function startEditing(expense) {
  editingExpenseId = expense.id;
  expenseIdInput.value = expense.id;
  amountInput.value = expense.amount;
  categorySelect.value = expense.category;
  dateInput.value = expense.date;
  descriptionInput.value = expense.description;

  formHeading.textContent = "Edit Expense";
  btnIcon.textContent = "💾";
  btnText.textContent = "Save Changes";
  cancelBtn.classList.remove("hidden");

  // Clear previous validation messages
  clearErrors();

  // Scroll to form smoothly on mobile
  expenseForm.scrollIntoView({ behavior: "smooth", block: "start" });
}

/**
 * Resets the form back to Add New Expense mode.
 */
function resetForm() {
  editingExpenseId = null;
  expenseIdInput.value = "";
  expenseForm.reset();
  setTodayDate();

  formHeading.textContent = "Add New Expense";
  btnIcon.textContent = "+";
  btnText.textContent = "Add Expense";
  cancelBtn.classList.add("hidden");

  clearErrors();
}

/**
 * Clears inline field error messages.
 */
function clearErrors() {
  amountError.textContent = "";
  categoryError.textContent = "";
  dateError.textContent = "";
  descriptionError.textContent = "";
}

/**
 * Validates form input fields client-side before sending API request.
 */
function validateForm() {
  clearErrors();
  let isValid = true;

  const amount = parseFloat(amountInput.value);
  if (isNaN(amount) || amount <= 0) {
    amountError.textContent = "Please enter an amount greater than 0.";
    isValid = false;
  }

  if (!categorySelect.value) {
    categoryError.textContent = "Please select a category.";
    isValid = false;
  }

  if (!dateInput.value) {
    dateError.textContent = "Please choose a valid date.";
    isValid = false;
  }

  if (!descriptionInput.value.trim()) {
    descriptionError.textContent = "Please enter a short description.";
    isValid = false;
  }

  return isValid;
}

// -------------------------------------------------------------
// Delete Modal Handling
// -------------------------------------------------------------

function openDeleteModal(expense) {
  expenseToDelete = expense;
  deleteItemTitle.textContent = `"${expense.description}" (${formatCurrency(expense.amount)})`;
  deleteModal.classList.remove("hidden");
}

function closeDeleteModal() {
  expenseToDelete = null;
  deleteModal.classList.add("hidden");
}

// -------------------------------------------------------------
// Settings Management & Modal Controls
// -------------------------------------------------------------

/**
 * Applies current settings (country, currency, budget) to UI elements.
 */
function applySettingsToUI() {
  const config = COUNTRY_CONFIGS[currentSettings.country] || COUNTRY_CONFIGS["India"];

  // Update Navbar indicator
  if (navCountryFlag) navCountryFlag.textContent = config.flag;
  if (navCurrencyInfo) navCurrencyInfo.textContent = `${currentSettings.country} (${config.symbol} ${config.currency})`;

  // Update form currency symbols
  if (formCurrencySymbol) formCurrencySymbol.textContent = config.symbol;
  if (inputCurrencySymbol) inputCurrencySymbol.textContent = config.symbol;
  if (settingsCurrencySymbol) settingsCurrencySymbol.textContent = config.symbol;

  // Update Settings modal controls
  if (settingsCountry) settingsCountry.value = currentSettings.country;
  if (settingsCurrencyPreview) settingsCurrencyPreview.textContent = `${config.currency} (${config.symbol})`;
  if (settingsBudget) settingsBudget.value = currentSettings.monthly_budget;
}

/**
 * Fetches saved settings from the backend SQLite database.
 */
async function fetchSettings() {
  try {
    const response = await fetch(`${API_BASE_URL}/settings`);
    if (response.ok) {
      currentSettings = await response.json();
      applySettingsToUI();
    }
  } catch (error) {
    console.error("Error fetching settings:", error);
  }
}

/**
 * Persists updated settings to the backend via PUT /api/settings.
 */
async function updateSettings(country, monthlyBudget) {
  try {
    const response = await fetch(`${API_BASE_URL}/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        country: country,
        monthly_budget: monthlyBudget,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Failed to save settings");
    }

    currentSettings = result.settings;
    applySettingsToUI();
    closeSettingsModal();
    showToast("Settings saved successfully!", "success");

    // Re-render expenses and stats with the updated currency symbol
    renderExpenses(expenses);
    await fetchSummary();
  } catch (error) {
    console.error("Error saving settings:", error);
    showToast(error.message, "error");
  }
}

function openSettingsModal() {
  applySettingsToUI();
  if (settingsBudgetError) settingsBudgetError.textContent = "";
  settingsModal.classList.remove("hidden");
}

function closeSettingsModal() {
  settingsModal.classList.add("hidden");
  if (settingsBudgetError) settingsBudgetError.textContent = "";
}

// -------------------------------------------------------------
// Event Listeners
// -------------------------------------------------------------

// Form Submission (Handles both Create & Update)
expenseForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  if (!validateForm()) return;

  const payload = {
    amount: parseFloat(amountInput.value),
    category: categorySelect.value,
    date: dateInput.value,
    description: descriptionInput.value.trim(),
  };

  if (editingExpenseId) {
    await updateExpense(editingExpenseId, payload);
  } else {
    await createExpense(payload);
  }
});

// Cancel Edit Button
cancelBtn.addEventListener("click", () => {
  resetForm();
  showToast("Edit cancelled", "info");
});

// Category Filter Dropdown Change
categoryFilter.addEventListener("change", (e) => {
  fetchExpenses(e.target.value);
});

// Delete Confirmation Modal Actions
confirmDeleteBtn.addEventListener("click", () => {
  if (expenseToDelete) {
    deleteExpense(expenseToDelete.id);
  }
});

cancelDeleteBtn.addEventListener("click", closeDeleteModal);

// Close delete modal when clicking outside modal box
deleteModal.addEventListener("click", (e) => {
  if (e.target === deleteModal) {
    closeDeleteModal();
  }
});

// Settings Modal Controls
if (openSettingsBtn) openSettingsBtn.addEventListener("click", openSettingsModal);
if (closeSettingsX) closeSettingsX.addEventListener("click", closeSettingsModal);
if (cancelSettingsBtn) cancelSettingsBtn.addEventListener("click", closeSettingsModal);

// Live preview when user changes country in the settings modal
if (settingsCountry) {
  settingsCountry.addEventListener("change", (e) => {
    const selectedCountry = e.target.value;
    const config = COUNTRY_CONFIGS[selectedCountry] || COUNTRY_CONFIGS["India"];
    if (settingsCurrencyPreview) settingsCurrencyPreview.textContent = `${config.currency} (${config.symbol})`;
    if (settingsCurrencySymbol) settingsCurrencySymbol.textContent = config.symbol;
  });
}

// Settings Form Submission
if (settingsForm) {
  settingsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const country = settingsCountry.value;
    const budgetVal = parseFloat(settingsBudget.value);

    if (isNaN(budgetVal) || budgetVal < 0) {
      if (settingsBudgetError) settingsBudgetError.textContent = "Please enter a valid monthly budget (0 or greater).";
      return;
    }
    if (settingsBudgetError) settingsBudgetError.textContent = "";

    await updateSettings(country, budgetVal);
  });
}

// Close settings modal when clicking outside modal box
if (settingsModal) {
  settingsModal.addEventListener("click", (e) => {
    if (e.target === settingsModal) {
      closeSettingsModal();
    }
  });
}

// -------------------------------------------------------------
// Initialization
// -------------------------------------------------------------
document.addEventListener("DOMContentLoaded", async () => {
  setTodayDate();
  await fetchSettings();
  await fetchExpenses();
});
