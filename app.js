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

const state = { type: "all", area: "all", day: null, activeId: null };
const markers = new Map();
let map;
let cluster;
let routeLine = null;

function visiblePlaces() {
  const day = activeDay();
  if (day) {
    return dayPlaceIds(day).map((id) => PLACES.find((place) => place.id === id)).filter(Boolean);
  }
  return PLACES.filter((place) => {
    if (state.area !== "all" && place.area !== state.area) return false;
    if (state.type === "attraction") return place.category === "attraction";
    if (state.type === "food") return place.category === "food";
    if (state.type === "rain") return place.indoor;
    return true;
  });
}

function pinIcon(place, on, order) {
  const kind = place.category === "food" ? "food" : "spot";
  const mark = order ? `<b>${order}</b>` : "";
  return L.divIcon({
    className: "pin-wrap",
    html: `<span class="pin ${kind}${on ? " on" : ""}">${mark}</span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function activeDay() {
  return DAYS.find((day) => day.id === state.day) || null;
}

function dayPlaceIds(day) {
  const ids = [];
  day.stops.forEach((stop) => {
    if (stop.placeId && !ids.includes(stop.placeId)) ids.push(stop.placeId);
  });
  return ids;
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

  TYPES.forEach((item) => typeHost.append(chip(item.label, !state.day && item.id === state.type, () => {
    state.day = null;
    state.type = item.id;
    state.activeId = null;
    closeSheet();
    render({ fit: true });
  })));

  areaHost.append(chip("全市", !state.day && state.area === "all", () => {
    state.day = null;
    state.area = "all";
    state.activeId = null;
    closeSheet();
    render({ fit: true });
  }));
  Object.entries(AREAS).forEach(([id, label]) => {
    areaHost.append(chip(label, !state.day && state.area === id, () => {
      state.day = null;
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

  markers.forEach((marker) => {
    if (map.hasLayer(marker)) map.removeLayer(marker);
  });
  cluster.clearLayers();
  markers.clear();
  const dayMode = Boolean(activeDay());
  places.forEach((place) => {
    const order = dayMode ? dayPlaceIds(activeDay()).indexOf(place.id) + 1 : null;
    const marker = L.marker([place.lat, place.lng], {
      icon: pinIcon(place, place.id === state.activeId, order),
      title: place.name,
      keyboard: true,
      zIndexOffset: order ? 400 - order : 0,
    });
    marker.on("click", () => openPlace(place.id));
    markers.set(place.id, marker);
    if (dayMode) marker.addTo(map);
    else cluster.addLayer(marker);
  });

  drawRoute(dayMode ? places : []);
  updateDayBanner();
  syncTop();
  if (fit) fitPlaces(places);
  fillList(places);
}

function drawRoute(places) {
  if (routeLine) {
    map.removeLayer(routeLine);
    routeLine = null;
  }
  if (places.length < 2) return;
  const latlngs = places.map((place) => [place.lat, place.lng]);
  routeLine = L.layerGroup([
    L.polyline(latlngs, { color: "#fffdf8", weight: 8, opacity: 0.95, lineCap: "round", lineJoin: "round", interactive: false }),
    L.polyline(latlngs, { color: "#1f4e5f", weight: 4, opacity: 0.95, lineCap: "round", lineJoin: "round", interactive: false }),
  ]).addTo(map);
}

function markSelected(id) {
  markers.forEach((marker, markerId) => {
    const place = PLACES.find((item) => item.id === markerId);
    const order = activeDay() ? dayPlaceIds(activeDay()).indexOf(markerId) + 1 : null;
    if (place) marker.setIcon(pinIcon(place, markerId === id, order || null));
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

function selectDay(dayId) {
  state.day = dayId;
  state.type = "all";
  state.area = "all";
  state.activeId = null;
  closeSheet();
  closePanel("plans");
  render({ fit: true });
}

function fillPlans() {
  const body = document.getElementById("plan-body");
  body.replaceChildren();
  DAYS.forEach((day) => {
    const card = document.createElement("article");
    card.className = "plan";
    const head = document.createElement("button");
    head.type = "button";
    head.className = "day-head";
    const title = document.createElement("strong");
    title.textContent = `${day.label} ${day.title}`;
    const text = document.createElement("span");
    text.textContent = day.summary;
    head.append(title, text);
    head.addEventListener("click", () => selectDay(day.id));
    card.append(head);

    day.stops.forEach((stop, index) => {
      const place = PLACES.find((item) => item.id === stop.placeId);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "row";
      const name = document.createElement("strong");
      name.textContent = `${index + 1}. ${stop.when} ${place ? place.name : stop.text}`;
      const detail = document.createElement("span");
      detail.textContent = [stop.text, stop.next].filter(Boolean).join(" ");
      button.append(name, detail);
      button.addEventListener("click", () => {
        selectDay(day.id);
        if (place) openPlace(place.id);
      });
      card.append(button);
    });

    const backup = document.createElement("p");
    backup.className = "fine";
    backup.textContent = `如果累了或下雨：${day.backup}`;
    card.append(backup);
    (day.backupPlaces || []).forEach((placeId) => {
      const place = PLACES.find((item) => item.id === placeId);
      if (!place) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "row";
      const name = document.createElement("strong");
      name.textContent = `備案 ${place.name}`;
      const detail = document.createElement("span");
      detail.textContent = place.summary;
      button.append(name, detail);
      button.addEventListener("click", () => {
        selectDay(day.id);
        openPlace(place.id);
      });
      card.append(button);
    });
    body.append(card);
  });
  const fine = document.createElement("p");
  fine.className = "fine";
  fine.textContent = "這是 1/20 到 1/24、兩大人和一歲半的調整版。飯店還沒指定，所以沒有標飯店。門票和營業時間出門前再看官網。";
  body.append(fine);
}

function updateDayBanner() {
  const banner = document.getElementById("day-banner");
  const links = document.getElementById("day-links");
  const day = activeDay();
  banner.hidden = !day;
  links.replaceChildren();
  if (!day) return;
  document.getElementById("day-banner-text").textContent = `${day.label} ${day.title}`;
  day.stops.forEach((stop, index) => {
    const place = PLACES.find((item) => item.id === stop.placeId);
    if (!place) return;
    if (index > 0) {
      const arrow = document.createElement("span");
      arrow.className = "day-arrow";
      arrow.textContent = "→";
      links.append(arrow);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "day-link";
    button.textContent = `${index + 1} ${place.name}`;
    button.addEventListener("click", () => openPlace(place.id));
    links.append(button);
  });
}

function openPlace(id) {
  const place = PLACES.find((item) => item.id === id);
  if (!place) return;
  state.activeId = id;
  markSelected(id);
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
  revealPlace(place);
}

function revealPlace(place) {
  const top = document.querySelector(".top").getBoundingClientRect().height + 12;
  const card = document.querySelector("#sheet .sheet-card");
  const bottom = card ? Math.min(card.getBoundingClientRect().height, window.innerHeight * 0.46) + 12 : 24;
  if (state.day) {
    map.panInside([place.lat, place.lng], {
      animate: false,
      paddingTopLeft: [20, top],
      paddingBottomRight: [20, bottom],
    });
    return;
  }
  map.setView([place.lat, place.lng], Math.max(map.getZoom(), 16), { animate: false });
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
    animate: false,
    animateAddingMarkers: false,
  });
  map.addLayer(cluster);
  map.on("click", () => {
    if (!document.getElementById("sheet").hidden) closeSheet();
  });

  document.getElementById("close-sheet").addEventListener("click", closeSheet);
  document.getElementById("open-list").addEventListener("click", () => openPanel("list"));
  document.getElementById("open-plans").addEventListener("click", () => openPanel("plans"));
  document.getElementById("clear-day").addEventListener("click", () => {
    state.day = null;
    state.activeId = null;
    closeSheet();
    render({ fit: true });
  });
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
