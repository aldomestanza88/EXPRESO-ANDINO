/**
 * EXPRESO ANDINO - FRONTEND CONECTADO A SQLITE (Express API)
 */

let clientTrips = [];
let purchasedTickets = [];
let corporateRequests = [];
let registeredUsers = [];

let currentDisplayedTrips = [];
let selectedTrip = null;
let currentFloor = 1;
let selectedSeats = [];

let bookingMode = 'ow';
let returnDateValue = '';
let currentCurrency = 'PEN';
let currentLang = 'es';
const USD_RATE = 3.80;
let currentPaymentMethod = 'card';
let checkoutTimerInterval = null;

// Sesión actual (persistida en sessionStorage)
let currentUser = null;
let activeView = 'client'; // 'client' | 'admin'
let reschedulingTicketCode = null;
let selectedReschedTripId = null;

const translations = {
  es: {
    subtitle: "Portal Oficial de Pasajes", corp: "Corporativo", trips: "Mis Viajes",
    tabSearch: "Búsqueda Regular", tabOffers: "Ofertas Flash (-30%)",
    oneway: "Solo Ida", roundtrip: "Ida y Vuelta", origin: "Origen", dest: "Destino",
    date: "Fecha Ida", retdate: "Fecha Retorno", searchBtn: "Buscar",
    offerTitle: "SUPER OFERTAS DE TEMPORADA", offerDesc: "Aprovecha hasta 30% de descuento en rutas seleccionadas.",
    resTitle: "Catálogo de Viajes", modSeats: "Selección de Asientos", confSeat: "Continuar",
    modCheckout: "Checkout Seguro", chkSeat: "Pasaje(s):", chkTotal: "Total a Cobrar:",
    payBtn: "Pagar y Emitir Boleto"
  },
  en: {
    subtitle: "Official Ticket Portal", corp: "Corporate", trips: "My Trips",
    tabSearch: "Regular Search", tabOffers: "Flash Deals (-30%)",
    oneway: "One Way", roundtrip: "Round Trip", origin: "Origin", dest: "Destination",
    date: "Departure Date", retdate: "Return Date", searchBtn: "Search",
    offerTitle: "SEASONAL SUPER DEALS", offerDesc: "Enjoy up to 30% off on selected routes.",
    resTitle: "Trip Catalog", modSeats: "Seat Selection", confSeat: "Continue",
    modCheckout: "Secure Checkout", chkSeat: "Ticket(s):", chkTotal: "Total Amount:",
    payBtn: "Pay & Issue Ticket"
  }
};

// =========================================================
// API FETCH HELPER & TOASTS
// =========================================================
async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Error en el servidor');
  return data;
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const colors = {
    success: 'bg-emerald-600 text-white border-emerald-500',
    error: 'bg-rose-600 text-white border-rose-500',
    warning: 'bg-amber-500 text-slate-950 border-amber-400',
    info: 'bg-slate-900 text-white border-slate-700'
  };
  const icons = {
    success: 'fa-circle-check',
    error: 'fa-circle-exclamation',
    warning: 'fa-triangle-exclamation',
    info: 'fa-circle-info'
  };
  const el = document.createElement('div');
  el.className = `toast-enter pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl border shadow-xl text-xs font-semibold ${colors[type] || colors.info}`;
  el.innerHTML = `<i class="fa-solid ${icons[type] || icons.info} mt-0.5 text-sm"></i><span class="flex-1">${message}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 250);
  }, 3800);
}

function openConfirmModal({ title, htmlBody, okText = 'Confirmar', okClass = 'bg-rose-600 hover:bg-rose-700', onConfirm }) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-body').innerHTML = htmlBody;
  const btn = document.getElementById('confirm-ok-btn');
  btn.textContent = okText;
  btn.className = `px-4 py-2 ${okClass} text-white font-bold rounded-lg text-xs`;
  btn.onclick = () => {
    closeModal('confirm-modal');
    onConfirm();
  };
  document.getElementById('confirm-modal').classList.remove('hidden');
}

// =========================================================
// INICIALIZACIÓN
// =========================================================
document.addEventListener('DOMContentLoaded', async () => {
  const dateInput = document.getElementById('search-date');
  const returnInput = document.getElementById('search-return-date');
  const hoy = new Date();
  const strHoy = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  const manana = new Date(hoy); manana.setDate(manana.getDate() + 1);
  const strManana = `${manana.getFullYear()}-${String(manana.getMonth() + 1).padStart(2, '0')}-${String(manana.getDate()).padStart(2, '0')}`;

  if (dateInput) {
    dateInput.min = strHoy;
    dateInput.value = strManana;
    if (returnInput) {
      const tresDias = new Date(hoy); tresDias.setDate(tresDias.getDate() + 3);
      returnInput.min = strHoy;
      returnInput.value = `${tresDias.getFullYear()}-${String(tresDias.getMonth() + 1).padStart(2, '0')}-${String(tresDias.getDate()).padStart(2, '0')}`;
    }
  }

  const admDep = document.getElementById('adm-dep');
  const admArr = document.getElementById('adm-arr');
  if (admDep && admArr) {
    admDep.value = `${strManana}T21:00`;
    const pasado = new Date(hoy); pasado.setDate(pasado.getDate() + 2);
    const strPasado = `${pasado.getFullYear()}-${String(pasado.getMonth() + 1).padStart(2, '0')}-${String(pasado.getDate()).padStart(2, '0')}`;
    admArr.value = `${strPasado}T07:00`;
  }

  // Restaurar sesión si existe
  try {
    const saved = sessionStorage.getItem('ea_user_session');
    if (saved) currentUser = JSON.parse(saved);
  } catch (e) {}

  await refreshAllData();
  updateSessionUI();
});

async function refreshAllData() {
  try {
    clientTrips = await apiFetch('/api/trips');
    currentDisplayedTrips = [...clientTrips];
    applyFiltersAndSort();
  } catch (err) {
    showToast('No se pudieron cargar los viajes desde la base de datos.', 'error');
  }
}

async function refreshAdminData() {
  try {
    const [trips, tickets, users, corp] = await Promise.all([
      apiFetch('/api/trips'),
      apiFetch('/api/tickets'),
      apiFetch('/api/users'),
      apiFetch('/api/corporate')
    ]);
    clientTrips = trips;
    purchasedTickets = tickets;
    registeredUsers = users;
    corporateRequests = corp;
    renderAdminDashboard();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// =========================================================
// AUTENTICACIÓN Y VISTAS DE SESIÓN (CLIENTE / ADMIN)
// =========================================================
function openAuthModal(tab = 'login') {
  switchAuthTab(tab);
  document.getElementById('auth-modal').classList.remove('hidden');
}

function switchAuthTab(tab) {
  const tLogin = document.getElementById('auth-tab-login');
  const tReg = document.getElementById('auth-tab-register');
  const fLogin = document.getElementById('auth-form-login');
  const fReg = document.getElementById('auth-form-register');
  if (tab === 'login') {
    tLogin.className = 'flex-1 py-3 border-b-2 border-indigo-600 text-indigo-700 bg-white';
    tReg.className = 'flex-1 py-3 text-slate-500 hover:text-slate-800';
    fLogin.classList.remove('hidden');
    fReg.classList.add('hidden');
  } else {
    tReg.className = 'flex-1 py-3 border-b-2 border-emerald-600 text-emerald-700 bg-white';
    tLogin.className = 'flex-1 py-3 text-slate-500 hover:text-slate-800';
    fReg.classList.remove('hidden');
    fLogin.classList.add('hidden');
  }
}

async function handleAuthLogin(e) {
  e.preventDefault();
  const identifier = document.getElementById('login-identifier').value.trim();
  const password = document.getElementById('login-password').value.trim();
  try {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password })
    });
    currentUser = data.user;
    sessionStorage.setItem('ea_user_session', JSON.stringify(currentUser));
    closeModal('auth-modal');
    updateSessionUI();
    showToast(`Bienvenido, ${currentUser.fullName}`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleAuthRegister(e) {
  e.preventDefault();
  const dni = document.getElementById('reg-dni').value.trim();
  const phone = document.getElementById('reg-phone').value.trim();
  const fullName = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value.trim();
  try {
    const data = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ dni, phone, fullName, email, password })
    });
    currentUser = data.user;
    sessionStorage.setItem('ea_user_session', JSON.stringify(currentUser));
    e.target.reset();
    closeModal('auth-modal');
    updateSessionUI();
    showToast(`Cuenta creada y guardada en SQLite. ¡Hola ${currentUser.fullName}!`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function logoutUser() {
  currentUser = null;
  sessionStorage.removeItem('ea_user_session');
  activeView = 'client';
  updateSessionUI();
  showToast('Sesión cerrada.', 'info');
}

function updateSessionUI() {
  const btnLogin = document.getElementById('btn-open-login');
  const clientBar = document.getElementById('client-session-bar');
  const adminBar = document.getElementById('admin-session-bar');
  const badge = document.getElementById('client-user-badge');

  btnLogin.classList.add('hidden');
  clientBar.classList.add('hidden');
  adminBar.classList.add('hidden');

  if (!currentUser) {
    btnLogin.classList.remove('hidden');
    switchToView('client');
  } else if (currentUser.role === 'admin') {
    adminBar.classList.remove('hidden');
    switchToView('admin');
  } else {
    clientBar.classList.remove('hidden');
    badge.innerHTML = `<i class="fa-solid fa-user-check mr-1"></i> ${currentUser.fullName.split(' ')[0]} (${currentUser.identifier})`;
    switchToView('client');
  }
}

function toggleSessionView() {
  switchToView(activeView === 'admin' ? 'client' : 'admin');
}

function switchToView(view) {
  activeView = view;
  const clientWrap = document.getElementById('client-view-wrapper');
  const adminWrap = document.getElementById('admin-view-wrapper');
  const toggleLbl = document.getElementById('lbl-toggle-view');

  if (view === 'admin' && currentUser?.role === 'admin') {
    clientWrap.classList.add('hidden');
    adminWrap.classList.remove('hidden');
    toggleLbl.textContent = 'Ver Portal Cliente';
    refreshAdminData();
  } else {
    adminWrap.classList.add('hidden');
    clientWrap.classList.remove('hidden');
    if (toggleLbl) toggleLbl.textContent = 'Ir a Panel Admin';
    refreshAllData();
  }
}

function handleLogoClick() {
  if (activeView === 'admin') toggleSessionView();
  else resetSearch();
}

// =========================================================
// FORMATO, MONEDA E IDIOMA
// =========================================================
function formatPrice(amountInSoles) {
  if (currentCurrency === 'USD') return `$ ${(amountInSoles / USD_RATE).toFixed(2)} USD`;
  return `S/ ${Number(amountInSoles).toFixed(2)}`;
}

function changeCurrency() {
  currentCurrency = document.getElementById('currency-selector').value;
  applyFiltersAndSort();
  if (activeView === 'admin') renderAdminDashboard();
}

function changeLanguage() {
  currentLang = document.getElementById('lang-selector').value;
  const t = translations[currentLang];
  document.getElementById('i-subtitle').textContent = t.subtitle;
  document.getElementById('i-btn-corp').textContent = t.corp;
  document.getElementById('i-btn-trips').textContent = t.trips;
  document.getElementById('i-tab-search').textContent = t.tabSearch;
  document.getElementById('i-tab-offers').textContent = t.tabOffers;
  document.getElementById('i-lbl-oneway').textContent = t.oneway;
  document.getElementById('i-lbl-roundtrip').textContent = t.roundtrip;
  document.getElementById('i-lbl-origin').textContent = t.origin;
  document.getElementById('i-lbl-dest').textContent = t.dest;
  document.getElementById('i-lbl-date').textContent = t.date;
  document.getElementById('i-lbl-retdate').textContent = t.retdate;
  document.getElementById('i-btn-search').textContent = t.searchBtn;
  document.getElementById('i-offer-title').textContent = t.offerTitle;
  document.getElementById('i-offer-desc').textContent = t.offerDesc;
  document.getElementById('i-res-title').innerHTML = `<i class="fa-solid fa-list-check text-blue-600"></i> ${t.resTitle}`;
  document.getElementById('i-mod-seats').textContent = t.modSeats;
  document.getElementById('i-btn-confseat').textContent = t.confSeat;
  document.getElementById('i-mod-checkout').textContent = t.modCheckout;
  document.getElementById('i-chk-seat').textContent = t.chkSeat;
  document.getElementById('i-chk-total').textContent = t.chkTotal;
  document.getElementById('i-btn-pay').textContent = t.payBtn;
}

// =========================================================
// PORTAL CLIENTE: BÚSQUEDA, FILTROS Y ASIENTOS
// =========================================================
function switchTab(tab) {
  const btnSearch = document.getElementById('tab-search');
  const btnOffers = document.getElementById('tab-offers');
  const secSearch = document.getElementById('section-search');
  const secOffers = document.getElementById('section-offers');

  if (tab === 'search') {
    btnSearch.className = "text-sm font-bold pb-1 text-blue-400 border-b-2 border-blue-500 transition-all flex items-center gap-2";
    btnOffers.className = "text-sm font-bold pb-1 text-slate-400 hover:text-white transition-all flex items-center gap-2";
    secSearch.classList.remove('hidden');
    secOffers.classList.add('hidden');
    currentDisplayedTrips = [...clientTrips];
  } else {
    btnOffers.className = "text-sm font-bold pb-1 text-amber-400 border-b-2 border-amber-500 transition-all flex items-center gap-2";
    btnSearch.className = "text-sm font-bold pb-1 text-slate-400 hover:text-white transition-all flex items-center gap-2";
    secOffers.classList.remove('hidden');
    secSearch.classList.add('hidden');
    currentDisplayedTrips = clientTrips.filter(t => t.isOffer);
  }
  applyFiltersAndSort();
}

function quickSelectDestination(orig, dest) {
  document.getElementById('search-origin').value = orig;
  document.getElementById('search-destination').value = dest;
  currentDisplayedTrips = clientTrips.filter(t => t.origin === orig && t.destination === dest);
  applyFiltersAndSort();
}

function applyFiltersAndSort() {
  const serviceFilter = document.getElementById('filter-service').value;
  const timeFilter = document.getElementById('filter-time').value;
  const sortType = document.getElementById('sort-trips').value;

  let list = [...currentDisplayedTrips];

  if (serviceFilter !== 'all') {
    list = list.filter(t => t.bus.serviceType === serviceFilter);
  }

  if (timeFilter !== 'all') {
    list = list.filter(t => {
      const hour = parseInt(t.departureTime.split('T')[1].split(':')[0], 10);
      if (timeFilter === 'morning') return hour >= 6 && hour < 12;
      if (timeFilter === 'afternoon') return hour >= 12 && hour < 18;
      if (timeFilter === 'night') return hour >= 18 || hour < 6;
      return true;
    });
  }

  const getMinPrice = (t) => {
    const base = t.bus.floors === 2 ? t.bus.floor2Price : t.bus.floor1Price;
    return t.isOffer ? base * 0.70 : base;
  };

  if (sortType === 'price-asc') list.sort((a, b) => getMinPrice(a) - getMinPrice(b));
  else if (sortType === 'price-desc') list.sort((a, b) => getMinPrice(b) - getMinPrice(a));
  else if (sortType === 'time-asc') list.sort((a, b) => a.departureTime.localeCompare(b.departureTime));

  renderClientTrips(list);
}

function toggleReturnDate() {
  const typeInput = document.querySelector('input[name="trip_type"]:checked');
  if (!typeInput) return;
  bookingMode = typeInput.value;
  const returnWrapper = document.getElementById('return-date-wrapper');
  if (bookingMode === 'rt') {
    returnWrapper.classList.remove('hidden');
    setTimeout(() => returnWrapper.classList.remove('opacity-0'), 10);
  } else {
    returnWrapper.classList.add('opacity-0');
    setTimeout(() => returnWrapper.classList.add('hidden'), 300);
  }
}

function renderClientTrips(tripsList) {
  const container = document.getElementById('trips-container');
  if (!container) return;

  const badge = document.getElementById('trips-count-badge');
  if (badge) badge.textContent = `${tripsList.length} Salidas`;

  if (tripsList.length === 0) {
    container.innerHTML = `<div class="bg-white p-12 text-center rounded-2xl border"><h4 class="font-bold text-slate-700 text-base">No hay salidas disponibles con estos filtros.</h4><button onclick="resetSearch()" class="mt-3 text-xs font-bold text-blue-600 hover:underline">Ver todas las salidas</button></div>`;
    return;
  }

  container.innerHTML = tripsList.map(t => {
    const bus = t.bus;
    const freeFloor1 = bus.floor1Capacity - t.soldSeatsFloor1.length;
    const freeFloor2 = bus.floors === 2 ? (bus.floor2Capacity - t.soldSeatsFloor2.length) : 0;
    const totalFree = freeFloor1 + freeFloor2;

    const dateObj = new Date(t.departureTime);
    const formattedDate = dateObj.toLocaleDateString('es-PE', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
    const depTime = t.departureTime.split('T')[1];
    const arrTime = t.arrivalTime.split('T')[1];

    let basePrice = bus.floors === 2 ? bus.floor2Price : bus.floor1Price;
    let finalSeatPrice = t.isOffer ? basePrice * 0.70 : basePrice;
    let priceHtml = t.isOffer
      ? `<span class="text-xs line-through text-slate-400 mr-1">${formatPrice(basePrice)}</span> ${formatPrice(finalSeatPrice)}`
      : formatPrice(basePrice);
    let offerBadge = t.isOffer
      ? `<span class="bg-amber-500 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded ml-1"><i class="fa-solid fa-bolt"></i> -30% OFF</span>`
      : '';

    return `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 hover:shadow-md transition-shadow duration-200">
        <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div class="space-y-2 flex-1">
            <div class="flex flex-wrap items-center gap-2 mb-2">
              <span class="text-xs font-bold uppercase bg-slate-800 text-white px-2.5 py-1 rounded-lg">${formattedDate}</span>
              <span class="text-xs font-bold uppercase bg-blue-50 text-blue-700 px-2.5 py-1 rounded-lg border border-blue-200">${t.origin} ➔ ${t.destination}</span>
              <span class="text-xs font-semibold text-slate-500">${t.durationText}</span>
              ${offerBadge}
            </div>
            <div class="flex items-center gap-4 mt-2">
              <div>
                <span class="text-xl font-black text-slate-900">${depTime}</span>
                <p class="text-[11px] text-slate-500 max-w-[160px] leading-tight">${t.terminalOrigin}</p>
              </div>
              <div class="flex-1 flex flex-col items-center max-w-[120px]">
                <span class="text-[10px] text-slate-400 font-bold">DIRECTO</span>
                <div class="w-full h-0.5 bg-slate-300 relative"></div>
              </div>
              <div>
                <span class="text-xl font-black text-slate-900">${arrTime}</span>
                <p class="text-[11px] text-slate-500 max-w-[160px] leading-tight">${t.terminalDest}</p>
              </div>
            </div>
            <div class="flex items-center gap-2 pt-3 mt-2 border-t border-slate-100 text-slate-400 text-xs flex-wrap">
              <span class="text-[11px] font-bold text-slate-500">Servicios:</span>
              <span class="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-600"><i class="fa-solid fa-wifi"></i> WiFi</span>
              <span class="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-600"><i class="fa-solid fa-plug"></i> USB</span>
              <span class="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-600"><i class="fa-solid fa-snowflake"></i> A/C</span>
              <span class="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-600"><i class="fa-solid fa-restroom"></i> SS.HH</span>
            </div>
          </div>

          <div class="border-l-0 md:border-l md:pl-6 border-slate-200 space-y-2 flex-1">
            <div class="flex items-center gap-2">
              <span class="font-bold text-sm text-slate-800">${bus.model}</span>
              <span class="text-[11px] bg-slate-100 text-slate-700 font-mono px-2 py-0.5 rounded font-semibold border">${bus.plate}</span>
            </div>
            <p class="text-xs text-blue-700 font-semibold">${bus.serviceType} - <b>${bus.floors === 2 ? 'Bus de 2 Pisos' : 'Bus de 1 Piso'}</b></p>
            <div class="bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-xs space-y-1">
              <div class="flex justify-between"><span class="text-slate-600">1er Piso:</span><b class="text-emerald-700">${freeFloor1} libres (de ${bus.floor1Capacity})</b></div>
              ${bus.floors === 2 ? `<div class="flex justify-between"><span class="text-slate-600">2do Piso:</span><b class="text-emerald-700">${freeFloor2} libres (de ${bus.floor2Capacity})</b></div>` : ''}
            </div>
          </div>

          <div class="w-full md:w-48 text-right flex flex-col justify-between items-end shrink-0">
            <div>
              <span class="text-xs text-slate-400">Tarifa Desde</span>
              <div class="text-lg font-black text-slate-900">${priceHtml}</div>
              <span class="text-[11px] text-slate-500">${totalFree} asientos libres</span>
            </div>
            <div class="mt-4 w-full">
              <button onclick="startSeatSelection('${t.id}')" ${totalFree === 0 ? 'disabled' : ''} class="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold rounded-xl text-xs shadow-md transition-colors flex items-center justify-center gap-1.5">
                <i class="fa-solid fa-chair"></i> ${totalFree === 0 ? 'Agotado' : 'Elegir Asientos'}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function resetSearch() {
  document.getElementById('filter-service').value = 'all';
  document.getElementById('filter-time').value = 'all';
  document.getElementById('sort-trips').value = 'default';
  switchTab('search');
}

function handleSearch(e) {
  e.preventDefault();
  const orig = document.getElementById('search-origin').value;
  const dest = document.getElementById('search-destination').value;
  const searchDate = document.getElementById('search-date').value;
  if (bookingMode === 'rt') returnDateValue = document.getElementById('search-return-date').value;

  currentDisplayedTrips = clientTrips.filter(t => t.origin === orig && t.destination === dest && t.departureTime.split('T')[0] === searchDate);
  applyFiltersAndSort();
}

function startSeatSelection(tripId) {
  selectedTrip = clientTrips.find(t => t.id === tripId);
  if (!selectedTrip) return;

  currentFloor = 1;
  selectedSeats = [];
  document.getElementById('modal-trip-summary').textContent = `${selectedTrip.origin} ➔ ${selectedTrip.destination} | ${selectedTrip.bus.model}`;
  updateSeatSummaryUI();

  const tabFloor2 = document.getElementById('tab-floor-2');
  if (selectedTrip.bus.floors === 1) tabFloor2.classList.add('hidden'); else tabFloor2.classList.remove('hidden');

  switchFloor(1);
  document.getElementById('seat-modal').classList.remove('hidden');
}

function switchFloor(floorNum) {
  currentFloor = floorNum;
  const tab1 = document.getElementById('tab-floor-1');
  const tab2 = document.getElementById('tab-floor-2');
  if (floorNum === 1) {
    tab1.className = "px-4 py-1.5 rounded-full text-xs font-bold bg-slate-900 text-white transition-all";
    tab2.className = "px-4 py-1.5 rounded-full text-xs font-bold text-slate-500 hover:text-slate-800 transition-all";
  } else {
    tab2.className = "px-4 py-1.5 rounded-full text-xs font-bold bg-slate-900 text-white transition-all";
    tab1.className = "px-4 py-1.5 rounded-full text-xs font-bold text-slate-500 hover:text-slate-800 transition-all";
  }
  renderSeatsForFloor(floorNum);
}

function renderSeatsForFloor(floorNum) {
  const grid = document.getElementById('seat-layout-grid');
  grid.innerHTML = '';
  const bus = selectedTrip.bus;

  const is2Plus1 = (floorNum === 1 && bus.floors === 2);
  grid.className = is2Plus1 ? 'bus-horizontal-2-1' : 'bus-horizontal-2-2';

  const capacity = floorNum === 1 ? bus.floor1Capacity : bus.floor2Capacity;
  const soldList = floorNum === 1 ? selectedTrip.soldSeatsFloor1 : selectedTrip.soldSeatsFloor2;
  const baseFloorPrice = floorNum === 1 ? bus.floor1Price : bus.floor2Price;
  const finalBasePrice = selectedTrip.isOffer ? baseFloorPrice * 0.70 : baseFloorPrice;

  document.getElementById('leg-reg1').textContent = formatPrice(bus.floor2Price || bus.floor1Price);
  document.getElementById('leg-reg2').textContent = formatPrice((bus.floor2Price || bus.floor1Price) + 10);
  document.getElementById('leg-vip1').textContent = formatPrice(bus.floor1Price);

  const startNum = (floorNum === 2) ? bus.floor1Capacity + 1 : 1;
  const endNum = startNum + capacity - 1;

  for (let i = startNum; i <= endNum; i++) {
    const indexInFloor = i - startNum;
    const isSold = soldList.includes(i);
    const isSelected = selectedSeats.some(s => s.number === i && s.floor === floorNum);

    let seatClass = 'seat-cds-regular';
    let locationType = 'Salón Regular 140°';
    let seatPrice = finalBasePrice;

    if (floorNum === 1) {
      seatClass = 'seat-cds-vip';
      locationType = 'Salón VIP 160°';
    } else if (indexInFloor < 4) {
      seatClass = 'seat-cds-panoramic';
      locationType = 'Panorámico Delantero 140°';
      seatPrice = finalBasePrice + 10.00;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rounded-xl text-xs font-bold flex items-center justify-center transition-all ';

    if (isSold) {
      btn.className += 'seat-cds-sold';
      btn.disabled = true;
      btn.innerHTML = `<i class="fa-solid fa-user text-[11px]"></i>`;
    } else if (isSelected) {
      btn.className += 'seat-cds-selected';
      btn.textContent = String(i).padStart(2, '0');
      btn.onclick = () => toggleSeat(i, floorNum, seatPrice, locationType);
    } else {
      btn.className += seatClass;
      btn.textContent = String(i).padStart(2, '0');
      btn.onclick = () => toggleSeat(i, floorNum, seatPrice, locationType);
    }

    grid.appendChild(btn);

    if (is2Plus1) {
      if (indexInFloor % 3 === 1) grid.appendChild(document.createElement('div'));
    } else {
      if (indexInFloor % 4 === 1) grid.appendChild(document.createElement('div'));
    }
  }
}

function toggleSeat(seatNum, floorNum, price, locationType) {
  const existingIdx = selectedSeats.findIndex(s => s.number === seatNum && s.floor === floorNum);
  if (existingIdx !== -1) {
    selectedSeats.splice(existingIdx, 1);
  } else {
    if (selectedSeats.length >= 4) {
      showToast('Puedes seleccionar un máximo de 4 asientos por compra.', 'warning');
      return;
    }
    selectedSeats.push({ number: seatNum, floor: floorNum, price, location: locationType });
  }
  updateSeatSummaryUI();
  renderSeatsForFloor(floorNum);
}

function updateSeatSummaryUI() {
  const listEl = document.getElementById('seat-summary-list');
  const countPill = document.getElementById('seat-count-pill');
  const priceEl = document.getElementById('selected-seat-price');
  const btnProceed = document.getElementById('btn-proceed-passenger');

  countPill.textContent = `${selectedSeats.length} / 4`;

  if (selectedSeats.length === 0) {
    listEl.innerHTML = `<p class="text-slate-400 text-center py-6 font-semibold">Elige al menos 1 asiento</p>`;
    priceEl.textContent = formatPrice(0);
    btnProceed.disabled = true;
    return;
  }

  let total = 0;
  listEl.innerHTML = selectedSeats.map(s => {
    total += s.price;
    return `
      <div class="flex justify-between items-center bg-slate-50 p-2 rounded-lg border border-slate-200">
        <div>
          <b class="text-slate-800">Asiento ${String(s.number).padStart(2, '0')}</b>
          <span class="text-[10px] text-slate-500 block">Piso ${s.floor} · ${s.location}</span>
        </div>
        <b class="text-blue-700">${formatPrice(s.price)}</b>
      </div>
    `;
  }).join('');

  priceEl.textContent = formatPrice(total);
  btnProceed.disabled = false;
}

function handleSeatConfirmation() {
  closeModal('seat-modal');
  let totalPrice = selectedSeats.reduce((sum, s) => sum + s.price, 0);
  const seatsStr = selectedSeats.map(s => `${s.number} (P${s.floor})`).join(', ');

  const fechaIda = new Date(selectedTrip.departureTime).toLocaleDateString('es-PE', { day: '2-digit', month: 'short' });
  document.getElementById('checkout-ida-summary').textContent = `Ida (${fechaIda}) · Asiento(s): ${seatsStr}`;
  document.getElementById('checkout-fee').textContent = 'Exonerado (S/ 0.00)';

  const vueltaContainer = document.getElementById('checkout-vuelta-container');
  if (bookingMode === 'rt' && returnDateValue) {
    vueltaContainer.classList.remove('hidden');
    const fechaRetorno = new Date(returnDateValue).toLocaleDateString('es-PE', { day: '2-digit', month: 'short' });
    document.getElementById('checkout-vuelta-summary').textContent = `Retorno (${fechaRetorno}) · ${selectedSeats.length} asiento(s)`;
    totalPrice *= 2;
  } else {
    vueltaContainer.classList.add('hidden');
  }

  document.getElementById('checkout-total-final').textContent = formatPrice(totalPrice);
  document.getElementById('checkout-total-final').dataset.rawPen = String(totalPrice);

  const pContainer = document.getElementById('passengers-forms-container');
  pContainer.innerHTML = selectedSeats.map((s, idx) => {
    const preDni = (idx === 0 && currentUser?.role === 'client') ? currentUser.identifier : '';
    const preName = (idx === 0 && currentUser?.role === 'client') ? currentUser.fullName : '';
    return `
      <div class="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
        <div class="text-[11px] font-bold text-blue-700 uppercase">Pasajero ${idx + 1} · Asiento ${String(s.number).padStart(2, '0')} (Piso ${s.floor})</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input type="text" id="p-dni-${idx}" value="${preDni}" maxlength="8" pattern="\\d{8}" required placeholder="DNI (8 dígitos)" class="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white outline-none focus:ring-2 focus:ring-blue-600">
          <input type="text" id="p-name-${idx}" value="${preName}" required placeholder="Nombres y Apellidos" class="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white outline-none focus:ring-2 focus:ring-blue-600">
        </div>
      </div>
    `;
  }).join('');

  startCheckoutTimer();
  document.getElementById('checkout-modal').classList.remove('hidden');
}

function startCheckoutTimer() {
  clearInterval(checkoutTimerInterval);
  let timeLeft = 600;
  const timerEl = document.getElementById('checkout-timer');
  const updateDisplay = () => {
    const m = String(Math.floor(timeLeft / 60)).padStart(2, '0');
    const s = String(timeLeft % 60).padStart(2, '0');
    timerEl.innerHTML = `<i class="fa-regular fa-clock"></i> ${m}:${s}`;
  };
  updateDisplay();
  checkoutTimerInterval = setInterval(() => {
    timeLeft--;
    updateDisplay();
    if (timeLeft <= 0) {
      clearInterval(checkoutTimerInterval);
      closeModal('checkout-modal');
      showToast('El tiempo de reserva expiró. Vuelve a seleccionar tus asientos.', 'warning');
    }
  }, 1000);
}

function closeCheckoutModal() {
  clearInterval(checkoutTimerInterval);
  closeModal('checkout-modal');
}

function toggleInvoiceFields() {
  const docType = document.querySelector('input[name="doc_type"]:checked').value;
  const invFields = document.getElementById('invoice-fields');
  const ruc = document.getElementById('inv-ruc');
  const razon = document.getElementById('inv-razon');
  if (docType === 'factura') {
    invFields.classList.remove('hidden');
    ruc.required = true;
    razon.required = true;
  } else {
    invFields.classList.add('hidden');
    ruc.required = false;
    razon.required = false;
  }
}

function selectPaymentMethod(method) {
  currentPaymentMethod = method;
  ['card', 'yape', 'cip'].forEach(m => {
    const tab = document.getElementById(`pay-tab-${m}`);
    const panel = document.getElementById(`pay-panel-${m}`);
    if (m === method) {
      tab.className = "py-2 px-3 rounded-xl border-2 border-blue-600 bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center gap-1.5";
      panel.classList.remove('hidden');
    } else {
      tab.className = "py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50";
      panel.classList.add('hidden');
    }
  });
}

function formatCardNumber(input) {
  let v = input.value.replace(/\D/g, '').substring(0, 16);
  input.value = v.replace(/(.{4})/g, '$1 ').trim();
}

async function processFinalPayment(e) {
  e.preventDefault();

  const docType = document.querySelector('input[name="doc_type"]:checked').value;
  let docLabel = 'Boleta Electrónica';
  if (docType === 'factura') {
    const ruc = document.getElementById('inv-ruc').value.trim();
    const razon = document.getElementById('inv-razon').value.trim();
    if (!/^\d{11}$/.test(ruc)) {
      showToast('El RUC debe tener exactamente 11 dígitos.', 'error');
      return;
    }
    docLabel = `Factura (${ruc} - ${razon})`;
  }

  if (currentPaymentMethod === 'card') {
    const cardNum = document.getElementById('card-number').value.trim();
    const cardCvv = document.getElementById('card-cvv').value.trim();
    if (cardNum.length < 19 || cardCvv.length < 3) {
      showToast('Ingresa un número de tarjeta válido (16 dígitos) y CVV.', 'error');
      return;
    }
  } else if (currentPaymentMethod === 'yape') {
    const yapeCode = document.getElementById('yape-code').value.trim();
    if (!/^\d{6}$/.test(yapeCode)) {
      showToast('Ingresa el código de aprobación Yape/Plin de 6 dígitos.', 'error');
      return;
    }
  }

  const passengers = selectedSeats.map((s, idx) => ({
    dni: document.getElementById(`p-dni-${idx}`).value.trim(),
    name: document.getElementById(`p-name-${idx}`).value.trim(),
    seat: s.number,
    floor: s.floor
  }));

  const totalEl = document.getElementById('checkout-total-final');
  const totalText = totalEl.textContent;
  const totalPen = parseFloat(totalEl.dataset.rawPen || '0');
  let descViaje = `${selectedTrip.origin} ➔ ${selectedTrip.destination}`;
  if (bookingMode === 'rt') descViaje += ` (Ida y Vuelta)`;

  const methodText = currentPaymentMethod === 'card' ? 'Tarjeta' : currentPaymentMethod === 'yape' ? 'Yape / Plin' : 'PagoEfectivo';

  try {
    const newTicket = await apiFetch('/api/tickets', {
      method: 'POST',
      body: JSON.stringify({
        tripId: selectedTrip.id,
        userId: currentUser?.id || null,
        passengers,
        route: descViaje,
        docLabel,
        methodText,
        totalText,
        totalPen
      })
    });

    closeCheckoutModal();
    await refreshAllData();
    showTicketModal(newTicket);
    showToast(`Boleto ${newTicket.code} guardado en SQLite.`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function showTicketModal(ticket) {
  document.getElementById('tkt-code').textContent = ticket.code;
  document.getElementById('tkt-passengers-list').innerHTML = ticket.passengers.map(p => `
    <div class="flex justify-between items-center">
      <div><b class="text-slate-900">${p.name}</b> <span class="text-slate-400">(DNI: ${p.dni})</span></div>
      <span class="bg-blue-50 text-blue-700 font-bold px-2 py-0.5 rounded">Asiento ${String(p.seat).padStart(2, '0')} (P${p.floor})</span>
    </div>
  `).join('');
  document.getElementById('tkt-route').textContent = ticket.route;
  document.getElementById('tkt-doc').textContent = ticket.docLabel;
  document.getElementById('tkt-method').textContent = ticket.methodText;
  document.getElementById('tkt-total').textContent = ticket.totalText;
  document.getElementById('tkt-qr').src = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${ticket.code}-${ticket.passengers[0].dni}`;
  document.getElementById('ticket-modal').classList.remove('hidden');
}

// =========================================================
// CORPORATIVO, MIS VIAJES, REPROGRAMAR Y ANULAR
// =========================================================
function openCorporateModal() { document.getElementById('corporate-modal').classList.remove('hidden'); }
async function handleCorporateSubmit(e) {
  e.preventDefault();
  try {
    await apiFetch('/api/corporate', {
      method: 'POST',
      body: JSON.stringify({
        ruc: document.getElementById('corp-ruc').value.trim(),
        company: document.getElementById('corp-company').value.trim(),
        contact: document.getElementById('corp-contact').value.trim(),
        email: document.getElementById('corp-email').value.trim(),
        details: document.getElementById('corp-details').value.trim()
      })
    });
    e.target.reset();
    closeModal('corporate-modal');
    showToast('Solicitud corporativa guardada en SQLite.', 'success');
    if (activeView === 'admin') refreshAdminData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openMyTripsModal() {
  const input = document.getElementById('search-dni');
  const container = document.getElementById('found-tickets-container');
  container.classList.add('hidden');
  if (currentUser?.role === 'client') {
    input.value = currentUser.identifier;
    document.getElementById('mytrips-modal').classList.remove('hidden');
    findMyTickets();
  } else {
    input.value = '';
    document.getElementById('mytrips-modal').classList.remove('hidden');
  }
}

function openTermsModal() { document.getElementById('terms-modal').classList.remove('hidden'); }
function openHelpModal() { document.getElementById('help-modal').classList.remove('hidden'); }

async function findMyTickets() {
  const dni = document.getElementById('search-dni').value.trim();
  const container = document.getElementById('found-tickets-container');
  try {
    const results = await apiFetch(`/api/tickets?dni=${encodeURIComponent(dni)}`);
    purchasedTickets = await apiFetch('/api/tickets');

    if (results.length === 0) {
      container.innerHTML = `<p class="text-rose-600 text-xs font-bold text-center py-4">No se encontraron boletos para el DNI ${dni || '--'}.</p>`;
    } else {
      container.innerHTML = results.map(t => {
        const isCancelled = t.status === 'Anulado';
        const isResched = t.status === 'Reprogramado';
        const fechaStr = new Date(t.fechaIda).toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
        const statusTag = isCancelled
          ? `<span class="font-bold text-rose-600">ANULADO (Reembolsado)</span>`
          : isResched
            ? `<span class="font-bold text-amber-600">REPROGRAMADO · ${t.totalText}</span>`
            : `<span class="font-bold text-emerald-700">${t.totalText}</span>`;

        return `
          <div class="bg-slate-50 p-3.5 rounded-xl border ${isCancelled ? 'border-rose-200 opacity-75' : 'border-slate-200'} space-y-2 text-xs">
            <div class="flex justify-between items-center">
              <b class="${isCancelled ? 'text-rose-600 line-through' : 'text-blue-700'} font-mono">${t.code}</b>
              ${statusTag}
            </div>
            <p class="font-bold text-slate-800">${t.route}</p>
            <p class="text-[11px] text-slate-500">Salida: ${fechaStr} · Asientos: ${t.passengers.map(p => `${p.seat}(P${p.floor})`).join(', ')}</p>
            ${isCancelled ? '' : `
              <div class="flex gap-2 pt-1">
                <button onclick="openTicketByCode('${t.code}')" class="flex-1 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors">
                  Ver Boleto
                </button>
                <button onclick="openRescheduleModal('${t.code}')" class="flex-1 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg transition-colors">
                  Reprogramar
                </button>
                <button onclick="requestRefund('${t.code}')" class="flex-1 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold rounded-lg transition-colors">
                  Anular
                </button>
              </div>
            `}
          </div>
        `;
      }).join('');
    }
    container.classList.remove('hidden');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openTicketByCode(code) {
  const t = purchasedTickets.find(tk => tk.code === code);
  if (!t) return;
  closeModal('mytrips-modal');
  showTicketModal(t);
}

function openRescheduleModal(ticketCode) {
  const ticket = purchasedTickets.find(t => t.code === ticketCode);
  if (!ticket || ticket.status === 'Anulado') return;

  const hoursLeft = (new Date(ticket.fechaIda) - new Date()) / (1000 * 60 * 60);
  if (hoursLeft < 4) {
    showToast('Solo puedes reprogramar hasta 4 horas antes de la salida.', 'error');
    return;
  }

  reschedulingTicketCode = ticketCode;
  selectedReschedTripId = null;
  document.getElementById('btn-confirm-resched').disabled = true;

  const fechaActual = new Date(ticket.fechaIda).toLocaleString('es-PE', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  document.getElementById('resched-current-info').innerHTML = `
    <div class="flex justify-between"><span class="text-slate-500">Boleto:</span><b class="font-mono text-blue-700">${ticket.code}</b></div>
    <div class="flex justify-between"><span class="text-slate-500">Ruta actual:</span><b>${ticket.route}</b></div>
    <div class="flex justify-between"><span class="text-slate-500">Salida actual:</span><b>${fechaActual}</b></div>
    <div class="flex justify-between"><span class="text-slate-500">Pasajeros:</span><b>${ticket.passengers.length}</b></div>
  `;

  const neededSeats = ticket.passengers.length;
  const availableTrips = clientTrips.filter(tr => {
    if (tr.id === ticket.tripId) return false;
    const totalCap = tr.bus.floor1Capacity + (tr.bus.floors === 2 ? tr.bus.floor2Capacity : 0);
    const totalSold = tr.soldSeatsFloor1.length + tr.soldSeatsFloor2.length;
    return (totalCap - totalSold) >= neededSeats;
  });

  const listEl = document.getElementById('resched-options-list');
  if (availableTrips.length === 0) {
    listEl.innerHTML = `<p class="text-slate-500 text-center py-4 bg-slate-50 rounded-xl border">No hay otras salidas disponibles con ${neededSeats} asiento(s) libres.</p>`;
  } else {
    listEl.innerHTML = availableTrips.map(tr => {
      const dt = new Date(tr.departureTime).toLocaleString('es-PE', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
      const free = (tr.bus.floor1Capacity + (tr.bus.floors === 2 ? tr.bus.floor2Capacity : 0)) - (tr.soldSeatsFloor1.length + tr.soldSeatsFloor2.length);
      return `
        <label class="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-blue-500 cursor-pointer bg-white transition-all">
          <div class="flex items-center gap-3">
            <input type="radio" name="resched_trip" value="${tr.id}" onchange="selectReschedTrip('${tr.id}')" class="w-4 h-4 text-blue-600">
            <div>
              <b class="text-slate-800 block">${tr.origin} ➔ ${tr.destination}</b>
              <span class="text-[11px] text-slate-500">${dt} · ${tr.bus.serviceType} (${tr.bus.plate})</span>
            </div>
          </div>
          <span class="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">${free} libres</span>
        </label>
      `;
    }).join('');
  }

  document.getElementById('reschedule-modal').classList.remove('hidden');
}

function selectReschedTrip(tripId) {
  selectedReschedTripId = tripId;
  document.getElementById('btn-confirm-resched').disabled = false;
}

async function confirmReschedule() {
  try {
    await apiFetch(`/api/tickets/${encodeURIComponent(reschedulingTicketCode)}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({ newTripId: selectedReschedTripId })
    });
    closeModal('reschedule-modal');
    await refreshAllData();
    await findMyTickets();
    if (activeView === 'admin') await refreshAdminData();
    showToast(`Boleto ${reschedulingTicketCode} reprogramado en SQLite.`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function requestRefund(ticketCode) {
  const ticket = purchasedTickets.find(t => t.code === ticketCode);
  if (!ticket || ticket.status === 'Anulado') return;

  const hoursLeft = (new Date(ticket.fechaIda) - new Date()) / (1000 * 60 * 60);
  if (hoursLeft < 4) {
    showToast('Las anulaciones solo están permitidas hasta 4 horas antes de la salida.', 'error');
    return;
  }

  openConfirmModal({
    title: `Anular Boleto ${ticket.code}`,
    htmlBody: `
      <p>¿Confirmas anular el boleto <b>${ticket.code}</b> (${ticket.route})?</p>
      <ul class="list-disc pl-4 space-y-1 text-slate-500">
        <li>Se liberarán los ${ticket.passengers.length} asiento(s) reservados.</li>
        <li>El reembolso de <b>${ticket.totalText}</b> se procesará vía <b>${ticket.methodText}</b> en 3 a 5 días hábiles.</li>
      </ul>
    `,
    okText: 'Sí, Anular Boleto',
    okClass: 'bg-rose-600 hover:bg-rose-700',
    onConfirm: async () => {
      try {
        await apiFetch(`/api/tickets/${encodeURIComponent(ticket.code)}/cancel`, { method: 'PATCH' });
        await refreshAllData();
        if (!document.getElementById('mytrips-modal').classList.contains('hidden')) {
          await findMyTickets();
        }
        if (activeView === 'admin') await refreshAdminData();
        showToast(`Boleto ${ticket.code} anulado. Asientos liberados.`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });
}

// =========================================================
// RASTREO GPS
// =========================================================
function openTrackingModal() {
  document.getElementById('tracking-query').value = '';
  document.getElementById('tracking-result').classList.add('hidden');
  document.getElementById('tracking-modal').classList.remove('hidden');
}

async function trackBusStatus() {
  const query = document.getElementById('tracking-query').value.trim().toUpperCase();
  const resultEl = document.getElementById('tracking-result');
  if (!query) return;

  try {
    purchasedTickets = await apiFetch('/api/tickets');
  } catch (e) {}

  let trip = null;
  const ticket = purchasedTickets.find(t => t.code.toUpperCase() === query && t.status !== 'Anulado');
  if (ticket) {
    trip = clientTrips.find(tr => tr.id === ticket.tripId) || clientTrips.find(tr => tr.departureTime === ticket.fechaIda);
  } else {
    trip = clientTrips.find(tr => tr.bus.plate.toUpperCase() === query);
  }

  if (!trip) {
    resultEl.innerHTML = `<p class="text-rose-600 text-xs font-bold text-center py-4 bg-rose-50 rounded-xl border border-rose-200">No se encontró un bus activo con el código o placa "${query}".</p>`;
    resultEl.classList.remove('hidden');
    return;
  }

  const now = new Date();
  const dep = new Date(trip.departureTime);
  const arr = new Date(trip.arrivalTime);

  let statusText = 'En Terminal (Programado)';
  let statusBadge = 'bg-blue-100 text-blue-700';
  let progressPct = 15;
  let locationNote = `Estacionado en ${trip.terminalOrigin}`;

  if (now >= dep && now < arr) {
    const totalMs = arr - dep;
    const elapsedMs = now - dep;
    progressPct = Math.min(92, Math.max(25, Math.round((elapsedMs / totalMs) * 100)));
    statusText = progressPct > 80 ? 'Próximo a llegar' : 'En Ruta (GPS Activo)';
    statusBadge = 'bg-emerald-100 text-emerald-700';
    locationNote = `Carretera Central / Panamericana · Velocidad crucero 85 km/h`;
  } else if (now >= arr) {
    progressPct = 100;
    statusText = 'Llegó a Destino';
    statusBadge = 'bg-slate-200 text-slate-700';
    locationNote = `Arribo completado en ${trip.terminalDest}`;
  }

  const depTime = trip.departureTime.split('T')[1];
  const arrTime = trip.arrivalTime.split('T')[1];

  resultEl.innerHTML = `
    <div class="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-4 text-xs">
      <div class="flex justify-between items-center">
        <div>
          <span class="text-[10px] font-bold text-slate-400 uppercase block">Unidad / Placa</span>
          <b class="text-sm text-slate-900">${trip.bus.model} (${trip.bus.plate})</b>
        </div>
        <span class="px-2.5 py-1 rounded-full font-bold text-[11px] ${statusBadge}">${statusText}</span>
      </div>

      <div class="space-y-1.5">
        <div class="flex justify-between font-bold text-slate-700">
          <span>${trip.origin} (${depTime})</span>
          <span>${trip.destination} (${arrTime})</span>
        </div>
        <div class="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
          <div class="bg-blue-600 h-full rounded-full transition-all duration-500" style="width: ${progressPct}%"></div>
        </div>
        <div class="flex justify-between text-[10px] text-slate-400 font-semibold">
          <span>En Terminal</span>
          <span>En Ruta</span>
          <span>Destino</span>
        </div>
      </div>

      <div class="bg-white p-3 rounded-xl border border-slate-200 flex items-start gap-2.5">
        <i class="fa-solid fa-route text-blue-600 mt-0.5"></i>
        <div>
          <span class="font-bold text-slate-700 block">Último reporte GPS:</span>
          <span class="text-slate-500">${locationNote}</span>
        </div>
      </div>
    </div>
  `;
  resultEl.classList.remove('hidden');
}

// =========================================================
// PANEL DE ADMINISTRACIÓN
// =========================================================
function switchAdminTab(tab) {
  ['trips', 'tickets', 'users', 'corp'].forEach(t => {
    const btn = document.getElementById(`adm-tab-${t}`);
    const panel = document.getElementById(`admin-panel-${t}`);
    if (t === tab) {
      btn.className = "px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white shadow-sm transition-all flex items-center gap-2";
      panel.classList.remove('hidden');
    } else {
      btn.className = "px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 text-slate-300 hover:bg-slate-700 transition-all flex items-center gap-2";
      panel.classList.add('hidden');
    }
  });
  renderAdminDashboard();
}

function toggleAdminFloor2Fields() {
  const floors = parseInt(document.getElementById('adm-floors').value, 10);
  const wrap = document.getElementById('adm-floor2-fields');
  if (floors === 1) wrap.classList.add('hidden');
  else wrap.classList.remove('hidden');
}

async function handleAdminCreateTrip(e) {
  e.preventDefault();
  const origin = document.getElementById('adm-origin').value;
  const dest = document.getElementById('adm-dest').value;
  if (origin === dest) {
    showToast('El origen y destino no pueden ser iguales.', 'error');
    return;
  }

  const dep = document.getElementById('adm-dep').value;
  const arr = document.getElementById('adm-arr').value;
  if (new Date(arr) <= new Date(dep)) {
    showToast('La fecha/hora de llegada debe ser posterior a la salida.', 'error');
    return;
  }

  const diffHrs = Math.max(1, Math.round((new Date(arr) - new Date(dep)) / (1000 * 60 * 60)));
  const floors = parseInt(document.getElementById('adm-floors').value, 10);

  const payload = {
    origin,
    destination: dest,
    terminalOrigin: document.getElementById('adm-term-orig').value.trim(),
    terminalDest: document.getElementById('adm-term-dest').value.trim(),
    departureTime: dep,
    arrivalTime: arr,
    durationText: `${diffHrs} hrs de viaje`,
    bus: {
      plate: document.getElementById('adm-plate').value.trim().toUpperCase(),
      model: document.getElementById('adm-model').value.trim(),
      serviceType: document.getElementById('adm-service').value,
      floors,
      floor1Capacity: parseInt(document.getElementById('adm-cap1').value, 10),
      floor2Capacity: floors === 2 ? parseInt(document.getElementById('adm-cap2').value || '36', 10) : 0,
      floor1Price: parseFloat(document.getElementById('adm-price1').value),
      floor2Price: floors === 2 ? parseFloat(document.getElementById('adm-price2').value || '60') : 0
    },
    isOffer: document.getElementById('adm-offer').checked
  };

  try {
    await apiFetch('/api/trips', { method: 'POST', body: JSON.stringify(payload) });
    await refreshAdminData();
    showToast(`Viaje ${origin} ➔ ${dest} guardado en SQLite.`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function toggleTripOffer(tripId) {
  try {
    const res = await apiFetch(`/api/trips/${encodeURIComponent(tripId)}/offer`, { method: 'PATCH' });
    await refreshAdminData();
    showToast(`Oferta Flash ${res.isOffer ? 'activada' : 'desactivada'}.`, 'info');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function deleteAdminTrip(tripId) {
  const trip = clientTrips.find(t => t.id === tripId);
  if (!trip) return;
  openConfirmModal({
    title: 'Eliminar Salida Programada',
    htmlBody: `<p>¿Seguro que deseas eliminar el viaje <b>${trip.origin} ➔ ${trip.destination}</b> (${trip.bus.plate}) de la base de datos?</p>`,
    okText: 'Eliminar Viaje',
    okClass: 'bg-rose-600 hover:bg-rose-700',
    onConfirm: async () => {
      try {
        await apiFetch(`/api/trips/${encodeURIComponent(tripId)}`, { method: 'DELETE' });
        await refreshAdminData();
        showToast('Viaje eliminado de SQLite.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });
}

function renderAdminDashboard() {
  const totalTrips = clientTrips.length;
  const activeTickets = purchasedTickets.filter(t => t.status !== 'Anulado');
  const totalRevenuePen = activeTickets.reduce((acc, t) => acc + (t.totalPen || 0), 0);

  let totalCap = 0;
  let totalSold = 0;
  clientTrips.forEach(tr => {
    totalCap += tr.bus.floor1Capacity + (tr.bus.floors === 2 ? tr.bus.floor2Capacity : 0);
    totalSold += tr.soldSeatsFloor1.length + tr.soldSeatsFloor2.length;
  });
  const occPct = totalCap > 0 ? Math.round((totalSold / totalCap) * 100) : 0;

  document.getElementById('admin-kpis').innerHTML = `
    <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
      <div><span class="text-xs font-bold text-slate-400 uppercase">Viajes Activos</span><div class="text-2xl font-black text-slate-900 mt-1">${totalTrips}</div></div>
      <div class="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-lg"><i class="fa-solid fa-bus"></i></div>
    </div>
    <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
      <div><span class="text-xs font-bold text-slate-400 uppercase">Boletos Activos</span><div class="text-2xl font-black text-slate-900 mt-1">${activeTickets.length}</div></div>
      <div class="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-lg"><i class="fa-solid fa-ticket"></i></div>
    </div>
    <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
      <div><span class="text-xs font-bold text-slate-400 uppercase">Ingresos Netos</span><div class="text-2xl font-black text-emerald-700 mt-1">${formatPrice(totalRevenuePen)}</div></div>
      <div class="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-lg"><i class="fa-solid fa-coins"></i></div>
    </div>
    <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
      <div><span class="text-xs font-bold text-slate-400 uppercase">Ocupación Flota</span><div class="text-2xl font-black text-amber-600 mt-1">${occPct}%</div></div>
      <div class="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center text-lg"><i class="fa-solid fa-chart-pie"></i></div>
    </div>
  `;

  document.getElementById('adm-trips-total-badge').textContent = `${totalTrips} viajes`;
  document.getElementById('admin-trips-tbody').innerHTML = clientTrips.map(tr => {
    const cap = tr.bus.floor1Capacity + (tr.bus.floors === 2 ? tr.bus.floor2Capacity : 0);
    const sold = tr.soldSeatsFloor1.length + tr.soldSeatsFloor2.length;
    const pct = Math.round((sold / cap) * 100);
    const dt = new Date(tr.departureTime).toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    const minPrice = tr.bus.floors === 2 ? tr.bus.floor2Price : tr.bus.floor1Price;

    return `
      <tr class="hover:bg-slate-50">
        <td class="px-4 py-3">
          <b class="text-slate-900 block">${tr.origin} ➔ ${tr.destination}</b>
          <span class="text-[11px] text-slate-500">${dt}</span>
        </td>
        <td class="px-4 py-3">
          <span class="font-mono font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">${tr.bus.plate}</span>
          <span class="block text-[11px] text-slate-500 mt-0.5">${tr.bus.serviceType}</span>
        </td>
        <td class="px-4 py-3">
          <div class="font-bold text-slate-700">${sold} / ${cap} (${pct}%)</div>
          <div class="w-24 bg-slate-200 h-1.5 rounded-full mt-1 overflow-hidden">
            <div class="bg-indigo-600 h-full" style="width:${pct}%"></div>
          </div>
        </td>
        <td class="px-4 py-3 font-bold text-slate-900">
          ${formatPrice(tr.isOffer ? minPrice * 0.7 : minPrice)}
          ${tr.isOffer ? '<span class="ml-1 text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">-30%</span>' : ''}
        </td>
        <td class="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
          <button onclick="toggleTripOffer('${tr.id}')" title="Activar/Desactivar Oferta -30%" class="px-2.5 py-1 rounded-lg font-bold ${tr.isOffer ? 'bg-amber-500 text-slate-950' : 'bg-slate-200 text-slate-700 hover:bg-amber-100'}">
            <i class="fa-solid fa-bolt"></i>
          </button>
          <button onclick="deleteAdminTrip('${tr.id}')" title="Eliminar Viaje" class="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold">
            <i class="fa-solid fa-trash"></i>
          </button>
        </td>
      </tr>
    `;
  }).join('');

  renderAdminTicketsTable();
  renderAdminUsersTable();
  renderAdminCorpList();
}

function renderAdminTicketsTable() {
  const q = (document.getElementById('adm-ticket-filter')?.value || '').trim().toLowerCase();
  const filtered = purchasedTickets.filter(t => {
    if (!q) return true;
    return t.code.toLowerCase().includes(q) || t.passengers.some(p => p.dni.includes(q) || p.name.toLowerCase().includes(q));
  });

  const tbody = document.getElementById('admin-tickets-tbody');
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center py-8 text-slate-400 font-semibold">No hay boletos registrados aún.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(t => {
    const isCancelled = t.status === 'Anulado';
    const statusColor = isCancelled ? 'bg-rose-100 text-rose-700' : t.status === 'Reprogramado' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700';
    const dt = new Date(t.fechaIda).toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

    return `
      <tr class="hover:bg-slate-50">
        <td class="px-4 py-3 font-mono font-bold text-blue-700">${t.code}</td>
        <td class="px-4 py-3">${t.passengers.map(p => `<div><b>${p.name}</b> <span class="text-slate-400">(${p.dni} · A${p.seat})</span></div>`).join('')}</td>
        <td class="px-4 py-3"><b>${t.route}</b><span class="block text-[11px] text-slate-500">${dt}</span></td>
        <td class="px-4 py-3"><b>${t.totalText}</b><span class="block text-[11px] text-slate-500">${t.methodText}</span></td>
        <td class="px-4 py-3"><span class="px-2 py-0.5 rounded-full font-bold text-[10px] ${statusColor}">${t.status}</span></td>
        <td class="px-4 py-3 text-right space-x-1 whitespace-nowrap">
          <button onclick="openTicketByCode('${t.code}')" class="px-2.5 py-1 bg-blue-100 hover:bg-blue-200 text-blue-700 font-bold rounded-lg">Ver</button>
          ${isCancelled ? '' : `<button onclick="requestRefund('${t.code}')" class="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold rounded-lg">Anular</button>`}
        </td>
      </tr>
    `;
  }).join('');
}

function renderAdminUsersTable() {
  document.getElementById('adm-users-badge').textContent = `${registeredUsers.length} usuarios`;
  const tbody = document.getElementById('admin-users-tbody');
  tbody.innerHTML = registeredUsers.map(u => `
    <tr class="hover:bg-slate-50">
      <td class="px-4 py-3 font-mono text-slate-400">#${u.id}</td>
      <td class="px-4 py-3 font-mono font-bold text-slate-800">${u.identifier}</td>
      <td class="px-4 py-3 font-bold text-slate-900">${u.fullName}</td>
      <td class="px-4 py-3 text-slate-600">${u.email || '--'} <span class="block text-[11px] text-slate-400">${u.phone || ''}</span></td>
      <td class="px-4 py-3">
        <span class="px-2 py-0.5 rounded-full font-bold text-[10px] uppercase ${u.role === 'admin' ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'}">
          ${u.role === 'admin' ? 'Administrador' : 'Cliente'}
        </span>
      </td>
    </tr>
  `).join('');
}

function renderAdminCorpList() {
  const container = document.getElementById('admin-corp-list');
  if (corporateRequests.length === 0) {
    container.innerHTML = `<p class="text-center py-8 text-slate-400 text-xs font-semibold">No hay solicitudes corporativas registradas aún.</p>`;
    return;
  }
  container.innerHTML = corporateRequests.map(r => `
    <div class="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
      <div class="space-y-1">
        <div class="flex items-center gap-2">
          <span class="font-mono font-bold text-indigo-700">${r.id}</span>
          <b class="text-slate-900">${r.company}</b>
          <span class="text-slate-400">(RUC: ${r.ruc})</span>
        </div>
        <p class="text-slate-600">${r.details}</p>
        <p class="text-[11px] text-slate-500">Contacto: ${r.contact} (${r.email}) · ${r.date}</p>
      </div>
      <button onclick="toggleCorpStatus('${r.id}')" class="px-3 py-1.5 rounded-lg font-bold shrink-0 ${r.status === 'Atendida' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-500 text-slate-950'}">
        ${r.status}
      </button>
    </div>
  `).join('');
}

async function toggleCorpStatus(id) {
  try {
    await apiFetch(`/api/corporate/${encodeURIComponent(id)}`, { method: 'PATCH' });
    await refreshAdminData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function closeModal(id) { document.getElementById(id).classList.add('hidden'); }
