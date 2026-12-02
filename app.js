const STROLLER = {
  good: "推車友善",
  partial: "推車大致可以",
  hard: "推車不好走",
};

const TYPES = [
  { id: "all", label: "全部" },
  { id: "attraction", label: "景點" },
  { id: "food", label: "美食" },
  { id: "rain", label: "下雨備案" },
];

const state = { type: "all", area: "all", activeId: null };
const markers = new Map();
let map;
let cluster;

function visiblePlaces() {
  return PLACES.filter((place) => {
    if (state.area !== "all" && place.area !== state.area) return false;
    if (state.type === "attraction") return place.category === "attraction";
    if (state.type === "food") return place.category === "food";
    if (state.type === "rain") return place.indoor;
    return true;
  });
}

function pinIcon(place, on) {
  const kind = place.category === "food" ? "food" : "spot";
  return L.divIcon({
    className: "pin-wrap",
    html: `<span class="pin ${kind}${on ? " on" : ""}"></span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function syncTop() {
  const height = document.querySelector(".top").getBoundingClientRect().height;
  document.documentElement.style.setProperty("--top-h", `${Math.ceil(height) + 8}px`);
}

function renderChips() {
  const typeHost = document.getElementById("type-chips");
  const areaHost = document.getElementById("area-chips");
  typeHost.replaceChildren();
  areaHost.replaceChildren();

  TYPES.forEach((item) => typeHost.append(chip(item.label, item.id === state.type, () => {
    state.type = item.id;
    state.activeId = null;
    closeSheet();
    render({ fit: true });
  })));

  areaHost.append(chip("全市", state.area === "all", () => {
    state.area = "all";
    state.activeId = null;
    closeSheet();
    render({ fit: true });
  }));
  Object.entries(AREAS).forEach(([id, label]) => {
    areaHost.append(chip(label, state.area === id, () => {
      state.area = id;
      state.activeId = null;
      closeSheet();
      render({ fit: true });
    }));
  });
}

function chip(label, pressed, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "chip";
  button.textContent = label;
  button.setAttribute("aria-pressed", pressed ? "true" : "false");
  button.addEventListener("click", onClick);
  return button;
}

function fitPlaces(places) {
  if (!places.length) return;
  const bounds = L.latLngBounds(places.map((place) => [place.lat, place.lng]));
  const top = document.querySelector(".top").getBoundingClientRect().height;
  map.fitBounds(bounds.pad(0.2), {
    animate: false,
    maxZoom: 14,
    paddingTopLeft: [20, top + 16],
    paddingBottomRight: [20, 28],
  });
}

function render({ fit = false } = {}) {
  renderChips();
  const places = visiblePlaces();
  const count = document.getElementById("count");
  count.textContent = places.length
    ? `顯示 ${places.length} 個 · 藍點景點、紅點美食`
    : "這個篩選沒有地點";

  cluster.clearLayers();
  markers.clear();
  places.forEach((place) => {
    const marker = L.marker([place.lat, place.lng], {
      icon: pinIcon(place, place.id === state.activeId),
      title: place.name,
      keyboard: true,
    });
    marker.on("click", () => openPlace(place.id));
    markers.set(place.id, marker);
    cluster.addLayer(marker);
  });

  if (fit) fitPlaces(places);
  fillList(places);
  syncTop();
}

function markSelected(id) {
  markers.forEach((marker, markerId) => {
    const place = PLACES.find((item) => item.id === markerId);
    if (place) marker.setIcon(pinIcon(place, markerId === id));
  });
}

function fillList(places) {
  const body = document.getElementById("list-body");
  body.replaceChildren();
  if (!places.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "這個篩選沒有地點。換一個類型或區域看看。";
    body.append(empty);
    return;
  }
  places.forEach((place) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "row";
    const title = document.createElement("strong");
    title.textContent = place.name;
    const meta = document.createElement("span");
    const kind = place.category === "food" ? "美食" : "景點";
    meta.textContent = `${AREAS[place.area]} · ${kind} · ${place.summary}`;
    button.append(title, meta);
    button.addEventListener("click", () => {
      closePanel("list");
      openPlace(place.id);
    });
    body.append(button);
  });
}

function fillPlans() {
  const body = document.getElementById("plan-body");
  body.replaceChildren();
  PLANS.forEach((plan) => {
    const card = document.createElement("article");
    card.className = "plan";
    const title = document.createElement("strong");
    title.textContent = plan.title;
    const text = document.createElement("span");
    text.textContent = plan.body;
    card.append(title, text);
    body.append(card);
  });
  const fine = document.createElement("p");
  fine.className = "fine";
  fine.textContent = "座標來自開放街圖與公開資料。有沒有營業、要不要預約，出發當天再確認。營業時間沒有寫死，避免人到現場發現是過期的。";
  body.append(fine);
}

function openPlace(id) {
  const place = PLACES.find((item) => item.id === id);
  if (!place) return;
  state.activeId = id;
  markSelected(id);
  map.setView([place.lat, place.lng], Math.max(map.getZoom(), 16), { animate: false });
  const body = document.getElementById("sheet-body");
  body.replaceChildren();

  const title = document.createElement("h2");
  title.textContent = place.name;
  const ja = document.createElement("p");
  ja.className = "ja";
  ja.textContent = place.nameJa;

  const meta = document.createElement("ul");
  meta.className = "meta";
  const kind = place.category === "food" ? "美食" : "景點";
  [kind, AREAS[place.area], STROLLER[place.stroller], place.indoor ? "可躲雨" : "以戶外為主", place.duration]
    .forEach((text, index) => {
      const li = document.createElement("li");
      li.textContent = text;
      if (place.stroller === "hard" && index === 2) li.className = "warn";
      meta.append(li);
    });

  body.append(title, ja, meta, paragraph("summary", place.summary));
  body.append(labeled("給家長", place.parent, "note"));
  body.append(labeled("怎麼去", place.access, "access"));
  body.append(labeled("地址", place.address, "address"));

  const link = document.createElement("a");
  link.className = "nav-btn";
  link.href = `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`;
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = "用 Google 地圖導航";
  body.append(link);

  document.getElementById("sheet").hidden = false;
}

function paragraph(className, text) {
  const node = document.createElement("p");
  node.className = className;
  node.textContent = text;
  return node;
}

function labeled(label, text, className) {
  const node = document.createElement("p");
  node.className = className;
  const strong = document.createElement("strong");
  strong.textContent = label;
  node.append(strong, document.createTextNode(text));
  return node;
}

function closeSheet() {
  state.activeId = null;
  markSelected(null);
  document.getElementById("sheet").hidden = true;
}

function openPanel(name) {
  closePanel(name === "list" ? "plans" : "list");
  document.getElementById(name === "list" ? "list-panel" : "plan-panel").hidden = false;
}

function closePanel(name) {
  document.getElementById(name === "list" ? "list-panel" : "plan-panel").hidden = true;
}

function init() {
  map = L.map("map", {
    zoomControl: false,
    fadeAnimation: false,
    zoomAnimation: false,
    markerZoomAnimation: false,
  }).setView([33.59, 130.4], 11);
  L.control.zoom({ position: "topright" }).addTo(map);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    updateWhenZooming: false,
    updateWhenIdle: true,
    keepBuffer: 4,
    attribution: "&copy; OpenStreetMap",
  }).addTo(map);
  cluster = L.markerClusterGroup({
    showCoverageOnHover: false,
    maxClusterRadius: 46,
    spiderfyOnMaxZoom: true,
  });
  map.addLayer(cluster);
  map.on("click", () => {
    if (!document.getElementById("sheet").hidden) closeSheet();
  });

  document.getElementById("close-sheet").addEventListener("click", closeSheet);
  document.getElementById("open-list").addEventListener("click", () => openPanel("list"));
  document.getElementById("open-plans").addEventListener("click", () => openPanel("plans"));
  document.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => closePanel(button.dataset.close));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    closePanel("list");
    closePanel("plans");
    if (!document.getElementById("sheet").hidden) closeSheet();
  });

  fillPlans();
  syncTop();
  map.invalidateSize();
  render({ fit: true });
  window.addEventListener("resize", () => {
    syncTop();
    map.invalidateSize();
  });
}

if (typeof L === "undefined") {
  document.getElementById("count").textContent = "地圖元件沒載入，請連上網路後重新整理。";
} else {
  init();
}
