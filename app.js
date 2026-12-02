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
    if (state.type === "rain") return place.indoor && place.category !== "stay";
    return true;
  });
}

function pinIcon(place, on, order) {
  const kind = place.category === "food" ? "food" : place.category === "stay" ? "stay" : "spot";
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
    const kind = place.category === "food" ? "美食" : place.category === "stay" ? "住宿" : "景點";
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

function dayIdForDate(date) {
  if (date.getMonth() !== 0) return null;
  return { 20: "d20", 21: "d21", 22: "d22", 23: "d23", 24: "d24" }[date.getDate()] || null;
}

function fillPlans() {
  const body = document.getElementById("plan-body");
  body.replaceChildren();
  const install = document.createElement("div");
  install.className = "install";
  const installButton = document.createElement("button");
  installButton.type = "button";
  installButton.id = "install-app";
  installButton.textContent = "加到主畫面";
  const installNote = document.createElement("p");
  installNote.id = "install-note";
  installNote.className = "fine";
  installNote.hidden = true;
  install.append(installButton, installNote);
  body.append(install);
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
    const weather = document.createElement("div");
    weather.className = "day-weather";
    weather.dataset.day = day.id;
    fillWeatherNode(weather, day.id);
    card.append(weather);
    const flight = document.createElement("div");
    flight.className = "day-flight";
    fillFlightNode(flight, day.id);
    if (!flight.hidden) card.append(flight);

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
      if (stop.from) {
        const hop = document.createElement("p");
        hop.className = "hop";
        hop.textContent = stop.from;
        card.append(hop);
      }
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
  fine.textContent = "這是 1/20 到 1/24、兩大人和一歲半的調整版。住宿標的是博多弗爾劄筑紫口 I。天氣先用 2026 年同日期的福岡實際天氣來看版面，行程當年的預報還沒出來。門票和營業時間出門前再看官網。";
  body.append(fine);
}

const WEATHER_DAYS = [
  ["d20", "2026-01-20"],
  ["d21", "2026-01-21"],
  ["d22", "2026-01-22"],
  ["d23", "2026-01-23"],
  ["d24", "2026-01-24"],
];
let weatherHours = null;
let weatherFailed = false;

function wetKind(hours) {
  const wet = hours.filter((item) => item.code >= 51 && item.rain > 0);
  if (!wet.length) return "";
  const snow = wet.some((item) => (item.code >= 71 && item.code <= 77) || item.code === 85 || item.code === 86);
  const word = snow ? "雪" : "雨";
  return wet.every((item) => item.rain < 1) ? `小${word}` : word;
}

function weatherText(dayId) {
  if (weatherFailed) return "天氣暫時沒載入。";
  if (!weatherHours) return "天氣載入中";
  const hours = weatherHours[dayId] || [];
  const between = (from, to) => hours.filter((item) => item.hour >= from && item.hour < to);
  if (dayId === "d20") {
    const kind = wetKind(between(12, 19));
    return kind ? `下午有${kind}，運河城在室內。` : "下午沒雨，照行程走。";
  }
  if (dayId === "d21") {
    const early = wetKind(between(5, 9));
    const day = wetKind(between(9, 17));
    if (early && !day) return "清晨有雨，白天在室內。";
    if (day) return "白天有雨，行程在室內。";
    return "這天沒雨，行程在室內。";
  }
  if (dayId === "d22") {
    const kind = wetKind(between(8, 18));
    return kind ? `外出有${kind}。海洋世界在室內，可提早回。` : "這天沒雨，海洋世界在室內。";
  }
  if (dayId === "d23") {
    const morning = wetKind(between(8, 12));
    const afternoon = wetKind(between(12, 17));
    const evening = wetKind(between(17, 22));
    if (morning) return "上午有雨，太宰府改走備案。";
    if (afternoon) return `下午有${afternoon}，太宰府改走備案。`;
    if (evening) return `白天可照行程。傍晚轉${evening}。`;
    return "這天沒雨，照行程走。";
  }
  if (dayId === "d24") {
    const going = wetKind(between(8, 12));
    const early = wetKind(between(0, 8));
    if (going) return `去機場這段有${going}。`;
    if (early) return `清晨有${early}，去機場時已停。`;
    return "去機場這段沒雨。";
  }
  return "";
}

function weatherSvg(body) {
  return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">${body}</svg>`;
}

function weatherIcon(code) {
  const sun = '<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.8 4.8l1.8 1.8M17.4 17.4l1.8 1.8M19.2 4.8l-1.8 1.8M6.6 17.4l-1.8 1.8" stroke="currentColor" stroke-width="2" fill="none"/>';
  const cloud = '<path d="M7 18h10a4 4 0 0 0 .3-8 5.5 5.5 0 0 0-10.6-1.2A3.5 3.5 0 0 0 7 18z" fill="none" stroke="currentColor" stroke-width="2"/>';
  if (code == null) return "";
  if (code <= 1) return weatherSvg(sun);
  if (code === 2) return weatherSvg(`${sun}${cloud}`);
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return weatherSvg(`${cloud}<path d="M8 20h.1M12 20h.1M16 20h.1" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`);
  }
  if (code >= 51) {
    return weatherSvg(`${cloud}<path d="M8 20l-1 2M12 20l-1 2M16 20l-1 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`);
  }
  return weatherSvg(cloud);
}

function dominantCode(hours) {
  const rank = (code) => {
    if (code >= 95) return 6;
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 5;
    if (code >= 61) return 4;
    if (code >= 51) return 3;
    if (code === 45 || code === 48) return 2;
    if (code >= 2) return 1;
    return 0;
  };
  return hours.reduce((best, item) => (rank(item.code) > rank(best) ? item.code : best), hours[0].code);
}

function tempText(hours) {
  const temps = hours.map((item) => item.temp).filter((item) => Number.isFinite(item));
  if (!temps.length) return "";
  const low = Math.round(Math.min(...temps));
  const high = Math.round(Math.max(...temps));
  return low === high ? `${low}°` : `${low}–${high}°`;
}

function segmentTemp(hours) {
  const temps = hours.map((item) => item.temp).filter((item) => Number.isFinite(item));
  if (!temps.length) return "";
  return `${Math.round(temps.reduce((sum, item) => sum + item, 0) / temps.length)}°`;
}

function segmentWord(hours) {
  const wet = wetKind(hours);
  if (wet) return wet;
  if (!hours.length) return "";
  const code = dominantCode(hours);
  if (code <= 1) return "晴";
  if (code === 2) return "多雲";
  if (code === 45 || code === 48) return "霧";
  return "陰";
}

function fillWeatherNode(node, dayId) {
  node.replaceChildren();
  if (weatherFailed) {
    node.textContent = "天氣暫時沒載入。";
    return;
  }
  if (!weatherHours) {
    node.textContent = "天氣載入中";
    return;
  }
  const hours = weatherHours[dayId] || [];
  const summary = document.createElement("div");
  summary.className = "weather-now";
  const icon = document.createElement("span");
  icon.className = "weather-icon";
  icon.innerHTML = weatherIcon(hours.length ? dominantCode(hours) : null);
  const temp = document.createElement("strong");
  temp.textContent = tempText(hours);
  const note = document.createElement("span");
  note.textContent = weatherText(dayId);
  summary.append(icon, temp, note);

  const shifts = document.createElement("div");
  shifts.className = "weather-shifts";
  [["清晨", 5, 9], ["上午", 9, 12], ["下午", 12, 17], ["傍晚", 17, 21]].forEach(([label, from, to], index) => {
    if (index > 0) {
      const arrow = document.createElement("span");
      arrow.className = "weather-next";
      arrow.textContent = "→";
      shifts.append(arrow);
    }
    const slice = hours.filter((item) => item.hour >= from && item.hour < to);
    const item = document.createElement("span");
    item.className = "weather-shift";
    const mark = document.createElement("span");
    mark.className = "weather-icon";
    mark.innerHTML = weatherIcon(slice.length ? dominantCode(slice) : null);
    const words = document.createElement("span");
    words.textContent = `${label} ${segmentTemp(slice)} ${segmentWord(slice)}`.replace(/\s+/g, " ").trim();
    item.append(mark, words);
    shifts.append(item);
  });
  node.append(summary, shifts);
}

function paintWeather() {
  document.querySelectorAll(".day-weather[data-day]").forEach((node) => fillWeatherNode(node, node.dataset.day));
  const current = document.getElementById("day-weather");
  if (current && activeDay()) fillWeatherNode(current, activeDay().id);
  syncTop();
}

function loadWeather() {
  const url = "https://archive-api.open-meteo.com/v1/archive?latitude=33.5909&longitude=130.4223&start_date=2026-01-20&end_date=2026-01-24&hourly=weather_code,precipitation,temperature_2m&timezone=Asia%2FTokyo";
  fetch(url)
    .then((response) => response.json())
    .then((data) => {
      const grouped = {};
      WEATHER_DAYS.forEach(([id]) => { grouped[id] = []; });
      data.hourly.time.forEach((time, index) => {
        const date = time.slice(0, 10);
        const day = WEATHER_DAYS.find((item) => item[1] === date);
        if (!day) return;
        grouped[day[0]].push({
          hour: Number(time.slice(11, 13)),
          code: data.hourly.weather_code[index],
          rain: data.hourly.precipitation[index],
          temp: data.hourly.temperature_2m[index],
        });
      });
      weatherHours = grouped;
      weatherFailed = false;
      paintWeather();
    })
    .catch(() => {
      weatherFailed = true;
      paintWeather();
    });
}

const FLIGHTS = {
  d20: { code: "BR106", route: "桃園 08:00 → 福岡 11:15" },
  d24: { code: "BR105", route: "福岡 12:15 → 桃園 13:50" },
};

function fillFlightNode(node, dayId) {
  const flight = FLIGHTS[dayId];
  node.replaceChildren();
  if (!flight) {
    node.hidden = true;
    return;
  }
  node.hidden = false;
  const main = document.createElement("p");
  main.className = "flight-main";
  const code = document.createElement("b");
  code.textContent = flight.code;
  main.append(code, document.createTextNode(` ${flight.route}`));
  const live = document.createElement("p");
  live.className = "flight-live";
  live.append(document.createTextNode("尚未有即時狀態 · "));
  const link = document.createElement("a");
  link.href = "https://www.fukuoka-airport.jp/tw/flight/";
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = "福岡機場看板";
  live.append(link);
  node.append(main, live);
}

function updateDayBanner() {
  const banner = document.getElementById("day-banner");
  const links = document.getElementById("day-links");
  const day = activeDay();
  banner.hidden = !day;
  links.replaceChildren();
  if (!day) {
    document.getElementById("day-flight").hidden = true;
    return;
  }
  document.getElementById("day-banner-text").textContent = `${day.label} ${day.title}`;
  fillWeatherNode(document.getElementById("day-weather"), day.id);
  fillFlightNode(document.getElementById("day-flight"), day.id);
  day.stops.forEach((stop, index) => {
    const place = PLACES.find((item) => item.id === stop.placeId);
    if (!place) return;
    if (index > 0) {
      const arrow = document.createElement("span");
      arrow.className = "day-arrow";
      arrow.textContent = stop.from || "→";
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
  title.append(document.createTextNode(place.name));
  const showButton = document.createElement("button");
  showButton.type = "button";
  showButton.className = "show-to";
  showButton.setAttribute("aria-label", "給對方看");
  showButton.textContent = "あ";
  showButton.addEventListener("click", () => openShow(place));
  title.append(showButton);
  const ja = document.createElement("p");
  ja.className = "ja";
  ja.textContent = place.nameJa;

  const meta = document.createElement("ul");
  meta.className = "meta";
  const kind = place.category === "food" ? "美食" : place.category === "stay" ? "住宿" : "景點";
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

function addressForShow(address) {
  return address.replaceAll("區", "区").replaceAll("縣", "県").replaceAll("站", "駅");
}

function openShow(place) {
  document.getElementById("show-name").textContent = place.nameJa;
  document.getElementById("show-address").textContent = addressForShow(place.address);
  document.getElementById("copy-note").hidden = true;
  document.getElementById("show-panel").hidden = false;
}

function closeShow() {
  document.getElementById("show-panel").hidden = true;
}

function closeSheet() {
  closeShow();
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

let installPrompt = null;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
});

function bindInstall() {
  const button = document.getElementById("install-app");
  const note = document.getElementById("install-note");
  if (!button) return;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
  if (standalone) {
    button.hidden = true;
    return;
  }
  button.addEventListener("click", async () => {
    if (installPrompt) {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      installPrompt = null;
      if (choice.outcome === "accepted") button.hidden = true;
      return;
    }
    note.hidden = false;
    note.textContent = "iPhone 請用 Safari 下方的分享，選「加入主畫面」。Android 請用 Chrome 選單裡的「加到主畫面」或「安裝應用程式」。";
  });
}

function registerShell() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("sw.js").catch(() => {});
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
  document.getElementById("close-show").addEventListener("click", closeShow);
  document.getElementById("copy-ja").addEventListener("click", async () => {
    const text = `${document.getElementById("show-name").textContent}\n${document.getElementById("show-address").textContent}`;
    try {
      await navigator.clipboard.writeText(text);
      document.getElementById("copy-note").textContent = "已複製";
      document.getElementById("copy-note").hidden = false;
    } catch {
      document.getElementById("copy-note").hidden = false;
      document.getElementById("copy-note").textContent = "請手動選取文字";
    }
  });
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
    if (!document.getElementById("show-panel").hidden) {
      closeShow();
      return;
    }
    closePanel("list");
    closePanel("plans");
    if (!document.getElementById("sheet").hidden) closeSheet();
  });

  fillPlans();
  bindInstall();
  const today = dayIdForDate(new Date());
  if (today) state.day = today;
  syncTop();
  map.invalidateSize();
  render({ fit: true });
  window.addEventListener("resize", () => {
    syncTop();
    map.invalidateSize();
  });
  registerShell();
  loadWeather();
}

if (typeof L === "undefined") {
  document.getElementById("count").textContent = "地圖元件沒載入，請連上網路後重新整理。";
} else {
  init();
}
