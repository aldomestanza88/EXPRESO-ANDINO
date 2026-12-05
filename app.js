/**
 * EXPRESO ANDINO - LÓGICA DE NEGOCIO REAL (V7.2)
 * Selección múltiple (máx 4), filtros, destinos populares, Boleta/Factura, temporizador 10m, Mis Viajes, Devoluciones y Seguimiento GPS.
 */

function generarFechaOffset(diasOffset, horaString) {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + diasOffset);
  const año = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${año}-${mes}-${dia}T${horaString}`;
}

const initialClientTrips = [
  {
    id: 'VIAJE-01', origin: 'Lima', destination: 'Huaraz',
    terminalOrigin: 'Gran Terminal Terrestre Plaza Norte (Independencia)', terminalDest: 'Terminal Central Huaraz (Jr. Simón Bolívar 450)',
    departureTime: generarFechaOffset(1, '08:00'), arrivalTime: generarFechaOffset(1, '16:00'), durationText: '8 hrs de viaje',
    bus: { plate: 'AND-501', model: 'Scania Marcopolo G7', serviceType: 'Crucero VIP', floors: 2, floor1Capacity: 12, floor2Capacity: 36, floor1Price: 75.00, floor2Price: 60.00 },
    soldSeatsFloor1: [1, 2, 5], soldSeatsFloor2: [15, 16, 20, 22], isEnRoute: false, isOffer: false
  },
  {
    id: 'VIAJE-02', origin: 'Lima', destination: 'Huancayo',
    terminalOrigin: 'Gran Terminal Terrestre Plaza Norte (Independencia)', terminalDest: 'Terminal Terrestre Huancayo (El Tambo)',
    departureTime: generarFechaOffset(2, '14:00'), arrivalTime: generarFechaOffset(2, '21:00'), durationText: '7 hrs de viaje',
    bus: { plate: 'AND-702', model: 'Volvo B430R', serviceType: 'Doble Piso Mixto', floors: 2, floor1Capacity: 12, floor2Capacity: 36, floor1Price: 65.00, floor2Price: 50.00 },
    soldSeatsFloor1: [2, 3], soldSeatsFloor2: [14, 18], isEnRoute: false, isOffer: true
  },
  {
    id: 'VIAJE-03', origin: 'Huaraz', destination: 'Lima',
    terminalOrigin: 'Terminal Central Huaraz (Jr. Simón Bolívar 450)', terminalDest: 'Gran Terminal Terrestre Plaza Norte (Independencia)',
    departureTime: generarFechaOffset(3, '09:00'), arrivalTime: generarFechaOffset(3, '17:00'), durationText: '8 hrs de viaje',
    bus: { plate: 'AND-501', model: 'Scania Marcopolo G7', serviceType: 'Crucero VIP', floors: 2, floor1Capacity: 12, floor2Capacity: 36, floor1Price: 75.00, floor2Price: 60.00 },
    soldSeatsFloor1: [], soldSeatsFloor2: [], isEnRoute: false, isOffer: false
  },
  {
    id: 'VIAJE-04', origin: 'Cusco', destination: 'Lima',
    terminalOrigin: 'Terminal Terrestre Cusco (Vía Expresa)', terminalDest: 'Gran Terminal Terrestre Plaza Norte (Independencia)',
    departureTime: generarFechaOffset(4, '18:00'), arrivalTime: generarFechaOffset(5, '14:00'), durationText: '20 hrs de viaje',
    bus: { plate: 'AND-890', model: 'Mercedes-Benz O500', serviceType: 'Crucero Suite', floors: 1, floor1Capacity: 40, floor2Capacity: 0, floor1Price: 120.00, floor2Price: 0 },
    soldSeatsFloor1: [], soldSeatsFloor2: [], isEnRoute: false, isOffer: true
  }
];

let clientTrips = initialClientTrips;
try {
  const stored = localStorage.getItem('ea_client_trips_v14'); 
  if (stored) clientTrips = JSON.parse(stored);
} catch (e) { console.error(e); }

let purchasedTickets = JSON.parse(localStorage.getItem('ea_tickets_v14')) || [];

let currentDisplayedTrips = [...clientTrips];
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

const translations = {
  es: {
    subtitle: "Portal Oficial de Pasajes", corp: "Corporativo", trips: "Mis Viajes",
    tabSearch: "Búsqueda Regular", tabOffers: "Ofertas Flash ⚡ (-30%)",
    oneway: "Solo Ida", roundtrip: "Ida y Vuelta", origin: "Origen", dest: "Destino",
    date: "Fecha Ida", retdate: "Fecha Retorno", searchBtn: "Buscar",
    offerTitle: "SUPER OFERTAS DE TEMPORADA", offerDesc: "Aprovecha hasta 30% de descuento en rutas seleccionadas.",
    resTitle: "Catálogo de Viajes", modSeats: "Selección de Asientos", confSeat: "Continuar",
    modCheckout: "Checkout Seguro", chkSeat: "Pasaje(s):", chkTotal: "Total a Cobrar:",
    payBtn: "Pagar y Emitir Boleto"
  },
  en: {
    subtitle: "Official Ticket Portal", corp: "Corporate", trips: "My Trips",
    tabSearch: "Regular Search", tabOffers: "Flash Deals ⚡ (-30%)",
    oneway: "One Way", roundtrip: "Round Trip", origin: "Origin", dest: "Destination",
    date: "Departure Date", retdate: "Return Date", searchBtn: "Search",
    offerTitle: "SEASONAL SUPER DEALS", offerDesc: "Enjoy up to 30% off on selected routes.",
    resTitle: "Trip Catalog", modSeats: "Seat Selection", confSeat: "Continue",
    modCheckout: "Secure Checkout", chkSeat: "Ticket(s):", chkTotal: "Total Amount:",
    payBtn: "Pay & Issue Ticket"
  }
};

document.addEventListener('DOMContentLoaded', () => {
  const dateInput = document.getElementById('search-date');
  const returnInput = document.getElementById('search-return-date');
  
  if (dateInput) {
    const hoy = new Date();
    const strHoy = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    const mañana = new Date(hoy); mañana.setDate(mañana.getDate() + 1);
    dateInput.min = strHoy; 
    dateInput.value = `${mañana.getFullYear()}-${String(mañana.getMonth() + 1).padStart(2, '0')}-${String(mañana.getDate()).padStart(2, '0')}`;
    if (returnInput) {
      const tresDias = new Date(hoy); tresDias.setDate(tresDias.getDate() + 3);
      returnInput.min = strHoy; 
      returnInput.value = `${tresDias.getFullYear()}-${String(tresDias.getMonth() + 1).padStart(2, '0')}-${String(tresDias.getDate()).padStart(2, '0')}`; 
    }
  }
  applyFiltersAndSort();
});

function saveState() {
  try { localStorage.setItem('ea_client_trips_v14', JSON.stringify(clientTrips)); } catch (e) {}
}

function formatPrice(amountInSoles) {
  if (currentCurrency === 'USD') return `$ ${(amountInSoles / USD_RATE).toFixed(2)} USD`;
  return `S/ ${amountInSoles.toFixed(2)}`;
}

function changeCurrency() {
  currentCurrency = document.getElementById('currency-selector').value;
  applyFiltersAndSort();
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
              <button onclick="startSeatSelection('${t.id}')" class="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-md transition-colors flex items-center justify-center gap-1.5">
                <i class="fa-solid fa-chair"></i> Elegir Asientos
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
      alert('Puedes seleccionar un máximo de 4 asientos por compra.');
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

  const fechaIda = new Date(selectedTrip.departureTime).toLocaleDateString('es-PE', {day:'2-digit', month:'short'});
  document.getElementById('checkout-ida-summary').textContent = `Ida (${fechaIda}) · Asiento(s): ${seatsStr}`;
  document.getElementById('checkout-fee').textContent = 'Exonerado (S/ 0.00)';

  const vueltaContainer = document.getElementById('checkout-vuelta-container');
  if (bookingMode === 'rt' && returnDateValue) {
    vueltaContainer.classList.remove('hidden');
    const fechaRetorno = new Date(returnDateValue).toLocaleDateString('es-PE', {day:'2-digit', month:'short'});
    document.getElementById('checkout-vuelta-summary').textContent = `Retorno (${fechaRetorno}) · ${selectedSeats.length} asiento(s)`;
    totalPrice *= 2;
  } else {
    vueltaContainer.classList.add('hidden');
  }

  document.getElementById('checkout-total-final').textContent = formatPrice(totalPrice);

  const pContainer = document.getElementById('passengers-forms-container');
  pContainer.innerHTML = selectedSeats.map((s, idx) => `
    <div class="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
      <div class="text-[11px] font-bold text-blue-700 uppercase">Pasajero ${idx + 1} · Asiento ${String(s.number).padStart(2, '0')} (Piso ${s.floor})</div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <input type="text" id="p-dni-${idx}" maxlength="8" pattern="\\d{8}" required placeholder="DNI (8 dígitos)" class="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white outline-none focus:ring-2 focus:ring-blue-600">
        <input type="text" id="p-name-${idx}" required placeholder="Nombres y Apellidos" class="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white outline-none focus:ring-2 focus:ring-blue-600">
      </div>
    </div>
  `).join('');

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
      alert('El tiempo de reserva de tus asientos ha expirado. Por favor, vuelve a seleccionarlos.');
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

function processFinalPayment(e) {
  e.preventDefault();

  const docType = document.querySelector('input[name="doc_type"]:checked').value;
  let docLabel = 'Boleta Electrónica';
  if (docType === 'factura') {
    const ruc = document.getElementById('inv-ruc').value.trim();
    const razon = document.getElementById('inv-razon').value.trim();
    if (!/^\d{11}$/.test(ruc)) {
      alert('El RUC debe tener exactamente 11 dígitos.');
      return;
    }
    docLabel = `Factura (${ruc} - ${razon})`;
  }

  if (currentPaymentMethod === 'card') {
    const cardNum = document.getElementById('card-number').value.trim();
    const cardCvv = document.getElementById('card-cvv').value.trim();
    if (cardNum.length < 19 || cardCvv.length < 3) {
      alert('Ingresa un número de tarjeta válido (16 dígitos) y un CVV de 3 o 4 dígitos.');
      return;
    }
  } else if (currentPaymentMethod === 'yape') {
    const yapeCode = document.getElementById('yape-code').value.trim();
    if (!/^\d{6}$/.test(yapeCode)) {
      alert('Ingresa el código de aprobación Yape/Plin de 6 dígitos.');
      return;
    }
  }

  const passengers = selectedSeats.map((s, idx) => ({
    dni: document.getElementById(`p-dni-${idx}`).value.trim(),
    name: document.getElementById(`p-name-${idx}`).value.trim(),
    seat: s.number,
    floor: s.floor
  }));

  const ticketCode = `TKT-${Math.floor(10000 + Math.random() * 90000)}`;
  const totalText = document.getElementById('checkout-total-final').textContent;
  let descViaje = `${selectedTrip.origin} ➔ ${selectedTrip.destination}`;
  if (bookingMode === 'rt') descViaje += ` (Ida y Vuelta)`;

  const methodText = currentPaymentMethod === 'card' ? 'Tarjeta' : currentPaymentMethod === 'yape' ? 'Yape / Plin' : 'PagoEfectivo';

  const newTicket = {
    code: ticketCode,
    tripId: selectedTrip.id,
    passengers,
    route: descViaje,
    docLabel,
    methodText,
    totalText,
    fechaIda: selectedTrip.departureTime,
    status: 'Confirmado'
  };

  purchasedTickets.push(newTicket);
  localStorage.setItem('ea_tickets_v14', JSON.stringify(purchasedTickets));

  selectedSeats.forEach(s => {
    if (s.floor === 1) selectedTrip.soldSeatsFloor1.push(s.number);
    else selectedTrip.soldSeatsFloor2.push(s.number);
  });

  saveState();
  closeCheckoutModal();
  showTicketModal(newTicket);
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

function openCorporateModal() { document.getElementById('corporate-modal').classList.remove('hidden'); }
function handleCorporateSubmit(e) { e.preventDefault(); closeModal('corporate-modal'); alert("¡Solicitud corporativa enviada con éxito!"); }
function openMyTripsModal() { document.getElementById('search-dni').value = ''; document.getElementById('found-tickets-container').classList.add('hidden'); document.getElementById('mytrips-modal').classList.remove('hidden'); }
function openQaModal() { document.getElementById('qa-modal').classList.remove('hidden'); }
function openTermsModal() { document.getElementById('terms-modal').classList.remove('hidden'); }

function findMyTickets() {
  const dni = document.getElementById('search-dni').value.trim();
  const container = document.getElementById('found-tickets-container');
  const results = purchasedTickets.filter(t => t.passengers.some(p => p.dni === dni));

  if (results.length === 0) {
    container.innerHTML = `<p class="text-rose-600 text-xs font-bold text-center py-4">No se encontraron boletos para el DNI ${dni}.</p>`;
  } else {
    container.innerHTML = results.map(t => {
      const isCancelled = t.status === 'Anulado';
      return `
        <div class="bg-slate-50 p-3.5 rounded-xl border ${isCancelled ? 'border-rose-200 opacity-75' : 'border-slate-200'} space-y-2 text-xs">
          <div class="flex justify-between items-center">
            <b class="${isCancelled ? 'text-rose-600 line-through' : 'text-blue-700'} font-mono">${t.code}</b>
            <span class="font-bold ${isCancelled ? 'text-rose-600' : 'text-emerald-700'}">${isCancelled ? 'ANULADO (Reembolsado)' : t.totalText}</span>
          </div>
          <p class="font-bold text-slate-800">${t.route}</p>
          ${isCancelled ? '' : `
            <div class="flex gap-2 pt-1">
              <button onclick='closeModal("mytrips-modal"); showTicketModal(${JSON.stringify(t)})' class="flex-1 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg">
                Ver Boleto
              </button>
              <button onclick="alert('Solicitud de reprogramación enviada para ${t.code}. Te contactaremos pronto.')" class="flex-1 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg">
                Reprogramar
              </button>
              <button onclick="requestRefund('${t.code}')" class="flex-1 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold rounded-lg">
                Anular
              </button>
            </div>
          `}
        </div>
      `;
    }).join('');
  }
  container.classList.remove('hidden');
}

function requestRefund(ticketCode) {
  const ticket = purchasedTickets.find(t => t.code === ticketCode);
  if (!ticket || ticket.status === 'Anulado') return;

  const hoursLeft = (new Date(ticket.fechaIda) - new Date()) / (1000 * 60 * 60);
  if (hoursLeft < 4) {
    alert('Lo sentimos, las anulaciones y devoluciones solo están permitidas hasta 4 horas antes de la salida del bus.');
    return;
  }

  const confirmed = confirm(
    `¿Confirmas anular el boleto ${ticket.code}?\n\n` +
    `• Se liberarán los asientos reservados.\n` +
    `• El reembolso de ${ticket.totalText} se procesará vía ${ticket.methodText} en un plazo de 3 a 5 días hábiles.`
  );
  if (!confirmed) return;

  const trip = clientTrips.find(tr => tr.id === ticket.tripId) || clientTrips.find(tr => tr.departureTime === ticket.fechaIda);
  if (trip) {
    ticket.passengers.forEach(p => {
      if (p.floor === 1) {
        trip.soldSeatsFloor1 = trip.soldSeatsFloor1.filter(s => s !== p.seat);
      } else {
        trip.soldSeatsFloor2 = trip.soldSeatsFloor2.filter(s => s !== p.seat);
      }
    });
    saveState();
  }

  ticket.status = 'Anulado';
  localStorage.setItem('ea_tickets_v14', JSON.stringify(purchasedTickets));

  alert(`Boleto ${ticket.code} anulado con éxito. Los asientos ya están disponibles nuevamente y tu devolución está en proceso.`);
  findMyTickets();
  applyFiltersAndSort();
}

function openTrackingModal() {
  document.getElementById('tracking-query').value = '';
  document.getElementById('tracking-result').classList.add('hidden');
  document.getElementById('tracking-modal').classList.remove('hidden');
}

function trackBusStatus() {
  const query = document.getElementById('tracking-query').value.trim().toUpperCase();
  const resultEl = document.getElementById('tracking-result');

  if (!query) return;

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

function closeModal(id) { document.getElementById(id).classList.add('hidden'); }