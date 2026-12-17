const STORAGE_KEY = "acies-julelotteri-medarbejdere";
const WINS_STORAGE_KEY = "acies-julelotteri-vinderantal";
const SIDE_WINS_STORAGE_KEY = "acies-julelotteri-sidepraemier-vinderantal";
const GIFTS_STORAGE_KEY = "acies-julelotteri-gavegivere";
const ADMIN_STORAGE_KEY = "acies-julelotteri-redigeringsnoegle";
const OLD_ADMIN_STORAGE_KEY = "acies-julelotteri-redigering";
const BACKUP_STORAGE_KEY = "acies-julelotteri-foer-indlaesning";
const ADMIN_SALT = "fec5651843a4134a14b2b68b105a9540";
const ADMIN_ITERATIONS = 300000;
const ADMIN_KEY_CHECK = "1e2b0c37ff05ed5f8b9e39dd8b408612aedb27e1446493d2f65353f30479aab9";
const DEFAULT_OPTIONS = [
  "Alex", "Christoffer", "Anders", "Bjarne", "Carsten", "Flemse", "HC", "Jacob", "Jens", "Jesper L",
  "Jesper W", "Jonas", "Jonathan", "Jørgen Bo", "Kent", "Lars M", "Lars N", "Lene", "Louise", "Marc",
  "Martin", "Michael", "Peter", "Simon", "Steffen", "Strange", "Vincent", "Karin",
];
const COLORS = [
  { fill: "#121d50", text: "#ffffff" },
  { fill: "#0e33cb", text: "#ffffff" },
  { fill: "#2d9ee0", text: "#121d50" },
  { fill: "#e9e5e4", text: "#121d50" },
];
const FONT_FAMILY = "Montserrat, 'Helvetica Neue', Arial, sans-serif";

const MODES = {
  lottery: {
    title: "Julelotteri",
    intro: "Kun medarbejdere, der har afleveret en gave, er med i julelotteriet. Sæt flueben ved dem, der har afleveret en gave.",
    resultLabel: "Vinder af gaven",
    tooFew: "Sæt flueben ved mindst to gavegivere.",
    resetConfirm: "Vil du nulstille alle vindertællere for julelotteriet? Det kan ikke fortrydes.",
  },
  side: {
    title: "Sidepræmier",
    intro: "Alle medarbejdere er med i trækningen om sidepræmierne – også dem, der ikke har afleveret en gave.",
    resultLabel: "Vinder af sidepræmie",
    tooFew: "Der skal være mindst to medarbejdere på hjulet.",
    resetConfirm: "Vil du nulstille alle vindertællere for sidepræmierne? Det kan ikke fortrydes.",
  },
};

const canvas = document.querySelector("#wheel");
const context = canvas.getContext("2d");
const optionForm = document.querySelector("#option-form");
const optionInput = document.querySelector("#option-input");
const optionList = document.querySelector("#option-list");
const formMessage = document.querySelector("#form-message");
const spinButton = document.querySelector("#spin-button");
const clearButton = document.querySelector("#clear-button");
const restoreButton = document.querySelector("#restore-button");
const resetWinsButton = document.querySelector("#reset-wins-button");
const wheelHint = document.querySelector("#wheel-hint");
const result = document.querySelector("#result");
const pageTitle = document.querySelector("#page-title");
const introText = document.querySelector("#intro-text");
const tabs = [...document.querySelectorAll(".tab")];
const giftSummary = document.querySelector("#gift-summary");
const giftCount = document.querySelector("#gift-count");
const giftAllButton = document.querySelector("#gift-all-button");
const giftNoneButton = document.querySelector("#gift-none-button");
const adminToggle = document.querySelector("#admin-toggle");
const adminForm = document.querySelector("#admin-form");
const adminCode = document.querySelector("#admin-code");
const adminMessage = document.querySelector("#admin-message");
const shareButton = document.querySelector("#share-button");
const undoImportButton = document.querySelector("#undo-import-button");
const shareMessage = document.querySelector("#share-message");
const shareLink = document.querySelector("#share-link");
const importBanner = document.querySelector("#import-banner");
const importText = document.querySelector("#import-text");
const importAccept = document.querySelector("#import-accept");
const importCancel = document.querySelector("#import-cancel");

let mode = "lottery";
let options = loadOptions();
let gifts = new Set(loadList(GIFTS_STORAGE_KEY));
let winsByMode = { lottery: loadWins(WINS_STORAGE_KEY), side: loadWins(SIDE_WINS_STORAGE_KEY) };
let currentRotation = 0;
let isSpinning = false;
let isAdmin = false;
let pendingImport = null;

function loadOptions() {
  const saved = loadList(STORAGE_KEY, null);
  return saved ?? [...DEFAULT_OPTIONS];
}

function loadList(key, fallback = []) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return Array.isArray(saved) && saved.every((item) => typeof item === "string") ? saved : fallback;
  } catch {
    return fallback;
  }
}

function loadWins(key) {
  try {
    const savedWins = JSON.parse(localStorage.getItem(key));
    if (!savedWins || typeof savedWins !== "object" || Array.isArray(savedWins)) return {};
    return Object.fromEntries(Object.entries(savedWins).filter(([, count]) => Number.isInteger(count) && count >= 0));
  } catch {
    return {};
  }
}

function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex) {
  return new Uint8Array(hex.match(/../g).map((pair) => parseInt(pair, 16)));
}

async function sha256Hex(text) {
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

async function deriveKey(code) {
  const normalized = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(normalized), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: fromHex(ADMIN_SALT), iterations: ADMIN_ITERATIONS },
    material,
    256,
  );
  return toHex(bits);
}

async function isValidKey(key) {
  return typeof key === "string" && /^[0-9a-f]{64}$/.test(key) && (await sha256Hex(key)) === ADMIN_KEY_CHECK;
}

async function loadAdmin() {
  try {
    localStorage.removeItem(OLD_ADMIN_STORAGE_KEY);
    const key = localStorage.getItem(ADMIN_STORAGE_KEY);
    if (await isValidKey(key)) {
      isAdmin = true;
      render();
    } else if (key) {
      localStorage.removeItem(ADMIN_STORAGE_KEY);
    }
  } catch {}
}

function setAdmin(value, key) {
  isAdmin = value;
  try {
    if (value && key) localStorage.setItem(ADMIN_STORAGE_KEY, key);
    else localStorage.removeItem(ADMIN_STORAGE_KEY);
  } catch {}
  render();
}

function toggleAdmin() {
  if (isAdmin) {
    setAdmin(false);
    return;
  }
  adminForm.hidden = !adminForm.hidden;
  adminMessage.textContent = "";
  if (!adminForm.hidden) adminCode.focus();
}

async function unlockAdmin(event) {
  event.preventDefault();
  const code = adminCode.value.trim();
  if (!code) {
    adminMessage.textContent = "Skriv koden først.";
    return;
  }
  adminMessage.textContent = "Tjekker…";
  const key = await deriveKey(code);
  if (!(await isValidKey(key))) {
    adminMessage.textContent = "Forkert kode.";
    adminCode.select();
    return;
  }
  adminCode.value = "";
  adminMessage.textContent = "";
  adminForm.hidden = true;
  setAdmin(true, key);
}

function saveOptions() {
  store(STORAGE_KEY, options);
}

function saveGifts() {
  store(GIFTS_STORAGE_KEY, [...gifts]);
}

function saveWins() {
  store(WINS_STORAGE_KEY, winsByMode.lottery);
  store(SIDE_WINS_STORAGE_KEY, winsByMode.side);
}

function nameKey(name) {
  return name.trim().toLocaleLowerCase("da");
}

function hasGift(name) {
  return gifts.has(nameKey(name));
}

function getWins(name, forMode = mode) {
  const wins = winsByMode[forMode];
  return Object.hasOwn(wins, nameKey(name)) ? wins[nameKey(name)] : 0;
}

function hasAnyWins() {
  return Object.values(winsByMode[mode]).some((count) => count > 0);
}

function getWheelOptions() {
  return mode === "lottery" ? options.filter(hasGift) : [...options];
}

function getColor(index, count) {
  const isLastMatchingFirst = count > 1 && index === count - 1 && index % COLORS.length === 0;
  return COLORS[isLastMatchingFirst ? 2 : index % COLORS.length];
}

function render() {
  const wheelOptions = getWheelOptions();
  const config = MODES[mode];

  document.body.classList.toggle("is-locked", !isAdmin);
  adminToggle.textContent = isAdmin ? "🔓 Lås redigering" : "🔒 Rediger navne";
  if (isAdmin) adminForm.hidden = true;

  tabs.forEach((tab) => {
    tab.setAttribute("aria-selected", String(tab.dataset.mode === mode));
    tab.disabled = isSpinning;
  });
  pageTitle.textContent = config.title;
  introText.textContent = config.intro;
  document.title = `Acies ${config.title}`;

  const giftTotal = options.filter(hasGift).length;
  giftCount.textContent = mode === "lottery"
    ? `${giftTotal} af ${options.length} har afleveret en gave`
    : `Alle ${options.length} medarbejdere er med`;
  giftAllButton.classList.toggle("is-invisible", mode !== "lottery");
  giftNoneButton.classList.toggle("is-invisible", mode !== "lottery");
  giftAllButton.disabled = isSpinning || options.length === 0 || giftTotal === options.length;
  giftNoneButton.disabled = isSpinning || giftTotal === 0;

  renderOptionList(wheelOptions);
  drawWheel(wheelOptions);
  spinButton.disabled = wheelOptions.length < 2 || isSpinning;
  clearButton.disabled = options.length === 0 || isSpinning;
  restoreButton.disabled = isSpinning;
  shareButton.disabled = isSpinning;
  undoImportButton.hidden = !loadBackup();
  undoImportButton.disabled = isSpinning;
  resetWinsButton.disabled = isSpinning || !hasAnyWins();
  wheelHint.textContent = wheelOptions.length < 2 ? config.tooFew : `${wheelOptions.length} medarbejdere på hjulet`;
}

function renderOptionList(wheelOptions) {
  optionList.replaceChildren();

  if (options.length === 0) {
    const emptyState = document.createElement("li");
    emptyState.className = "empty-state";
    emptyState.textContent = "Ingen navne. Tilføj en medarbejder eller gendan listen.";
    optionList.append(emptyState);
    return;
  }

  const wheelIndex = new Map(wheelOptions.map((option, index) => [option, index]));
  const sortedOptions = options
    .map((option, index) => ({ option, index }))
    .sort((first, second) => getWins(second.option) - getWins(first.option));

  sortedOptions.forEach(({ option, index }) => {
    const isOnWheel = wheelIndex.has(option);
    const item = document.createElement("li");
    item.className = isOnWheel ? "option-item" : "option-item is-off";

    if (mode === "lottery" && isAdmin) {
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "gift-checkbox";
      checkbox.checked = hasGift(option);
      checkbox.disabled = isSpinning;
      checkbox.dataset.giftIndex = index;
      checkbox.title = "Har afleveret en gave";
      checkbox.setAttribute("aria-label", `${option} har afleveret en gave`);
      item.append(checkbox);
    }

    const color = document.createElement("span");
    color.className = isOnWheel ? "option-color" : "option-color is-off";
    if (isOnWheel) color.style.backgroundColor = getColor(wheelIndex.get(option), wheelOptions.length).fill;

    const name = document.createElement("span");
    name.className = "option-name";
    name.textContent = option;

    const winCount = getWins(option);
    const winsBadge = document.createElement("span");
    winsBadge.className = winCount === 0 ? "option-wins option-wins-zero" : "option-wins";
    winsBadge.textContent = winCount;
    const prizeWord = mode === "lottery" ? "gaven" : "en sidepræmie";
    const winsLabel = `Vundet ${prizeWord} ${winCount} ${winCount === 1 ? "gang" : "gange"}`;
    winsBadge.title = winsLabel;
    winsBadge.setAttribute("aria-label", winsLabel);

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "remove-button";
    removeButton.dataset.index = index;
    removeButton.setAttribute("aria-label", `Fjern ${option}`);
    removeButton.textContent = "×";

    if (isAdmin) {
      const minusButton = document.createElement("button");
      minusButton.type = "button";
      minusButton.className = "adjust-button";
      minusButton.dataset.adjustIndex = index;
      minusButton.dataset.adjust = "-1";
      minusButton.disabled = winCount === 0;
      minusButton.setAttribute("aria-label", `Træk én fra ${option}s tæller`);
      minusButton.textContent = "−";

      const plusButton = document.createElement("button");
      plusButton.type = "button";
      plusButton.className = "adjust-button";
      plusButton.dataset.adjustIndex = index;
      plusButton.dataset.adjust = "1";
      plusButton.setAttribute("aria-label", `Læg én til ${option}s tæller`);
      plusButton.textContent = "+";

      item.append(color, name, minusButton, winsBadge, plusButton, removeButton);
    } else {
      item.append(color, name, winsBadge);
    }
    optionList.append(item);
  });
}

function drawWheel(wheelOptions = getWheelOptions(), rotation = currentRotation) {
  const size = canvas.width;
  const scale = size / 700;
  const center = size / 2;
  const radius = center - 12 * scale;

  context.clearRect(0, 0, size, size);
  context.save();
  context.translate(center, center);
  context.rotate(rotation);

  if (wheelOptions.length === 0) {
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fillStyle = "#e9e5e4";
    context.fill();
    context.fillStyle = "#121d50";
    context.font = `700 ${28 * scale}px ${FONT_FAMILY}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("Ingen navne", 0, 0);
    context.restore();
    return;
  }

  const segmentAngle = (Math.PI * 2) / wheelOptions.length;
  const isRadialText = wheelOptions.length > 8;
  const fontSize = getFontSize(wheelOptions.length, radius, segmentAngle) * (isRadialText ? 1 : scale);

  wheelOptions.forEach((option, index) => {
    const startAngle = -Math.PI / 2 + index * segmentAngle;
    const endAngle = startAngle + segmentAngle;
    const middleAngle = startAngle + segmentAngle / 2;
    const color = getColor(index, wheelOptions.length);

    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, radius, startAngle, endAngle);
    context.closePath();
    context.fillStyle = color.fill;
    context.fill();
    context.strokeStyle = "rgba(255, 255, 255, 0.55)";
    context.lineWidth = 1.5 * scale;
    context.stroke();

    context.save();
    context.rotate(middleAngle);
    if (isRadialText) {
      context.translate(radius * 0.6, 0);
    } else {
      context.translate(radius * 0.62, 0);
      context.rotate(Math.PI / 2);
    }
    context.fillStyle = color.text;
    context.font = `700 ${fontSize}px ${FONT_FAMILY}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(truncate(option, isRadialText ? 18 : 16), 0, 0);
    context.restore();
  });

  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.strokeStyle = "#121d50";
  context.lineWidth = 5 * scale;
  context.stroke();

  context.beginPath();
  context.arc(0, 0, radius * 0.1, 0, Math.PI * 2);
  context.fillStyle = "#ffffff";
  context.fill();
  context.strokeStyle = "#121d50";
  context.lineWidth = 6 * scale;
  context.stroke();
  context.restore();
}

function getFontSize(optionCount, radius, segmentAngle) {
  if (optionCount > 8) return Math.min(radius * 0.07, radius * 0.6 * segmentAngle * 0.62);
  if (optionCount > 5) return 24;
  return 29;
}

function truncate(value, maximumLength) {
  return value.length > maximumLength ? `${value.slice(0, maximumLength - 1)}…` : value;
}

function setMode(newMode) {
  if (isSpinning || newMode === mode || !MODES[newMode]) return;
  mode = newMode;
  formMessage.textContent = "";
  result.replaceChildren();
  render();
}

function addOption(event) {
  event.preventDefault();
  if (!isAdmin) return;
  const newOption = optionInput.value.trim();
  const alreadyExists = options.some((option) => option.localeCompare(newOption, "da", { sensitivity: "base" }) === 0);

  if (!newOption) {
    formMessage.textContent = "Skriv et navn først.";
    optionInput.focus();
    return;
  }

  if (alreadyExists) {
    formMessage.textContent = "Det navn står allerede på listen.";
    optionInput.select();
    return;
  }

  options.push(newOption);
  if (mode === "lottery") {
    gifts.add(nameKey(newOption));
    saveGifts();
  }
  optionInput.value = "";
  formMessage.textContent = "";
  result.replaceChildren();
  saveOptions();
  render();
  optionInput.focus();
}

function handleListClick(event) {
  if (isSpinning || !isAdmin) return;
  const adjustButton = event.target.closest("button[data-adjust-index]");
  if (adjustButton) {
    const key = nameKey(options[Number(adjustButton.dataset.adjustIndex)]);
    const next = Math.max(0, getWins(options[Number(adjustButton.dataset.adjustIndex)]) + Number(adjustButton.dataset.adjust));
    if (next === 0) delete winsByMode[mode][key];
    else winsByMode[mode][key] = next;
    saveWins();
    render();
    return;
  }
  const removeButton = event.target.closest("button[data-index]");
  if (!removeButton) return;

  options.splice(Number(removeButton.dataset.index), 1);
  result.replaceChildren();
  saveOptions();
  render();
}

function handleListChange(event) {
  const checkbox = event.target.closest("input[data-gift-index]");
  if (!checkbox || isSpinning || !isAdmin) return;

  const key = nameKey(options[Number(checkbox.dataset.giftIndex)]);
  if (checkbox.checked) gifts.add(key);
  else gifts.delete(key);
  saveGifts();
  result.replaceChildren();
  render();
}

function setAllGifts(given) {
  if (isSpinning || !isAdmin) return;
  gifts = given ? new Set(options.map(nameKey)) : new Set();
  saveGifts();
  result.replaceChildren();
  render();
}

function clearOptions() {
  if (isSpinning || !isAdmin || options.length === 0) return;
  options = [];
  result.replaceChildren();
  saveOptions();
  render();
  optionInput.focus();
}

function restoreOptions() {
  if (isSpinning || !isAdmin) return;
  options = [...DEFAULT_OPTIONS];
  formMessage.textContent = "";
  result.replaceChildren();
  saveOptions();
  render();
}

function resetWins() {
  if (isSpinning || !isAdmin || !hasAnyWins()) return;
  if (!window.confirm(MODES[mode].resetConfirm)) return;
  winsByMode[mode] = {};
  saveWins();
  render();
}

function spinWheel() {
  const wheelOptions = getWheelOptions();
  if (isSpinning || wheelOptions.length < 2) return;

  const spinMode = mode;
  isSpinning = true;
  result.replaceChildren();
  render();

  const duration = 3000 + Math.random() * 2000;
  const segmentAngle = (Math.PI * 2) / wheelOptions.length;
  const selectedIndex = Math.floor(Math.random() * wheelOptions.length);
  const selectedLandingAngle = -Math.PI / 2 + selectedIndex * segmentAngle + Math.random() * segmentAngle;
  const targetModulo = normalizeAngle(-Math.PI / 2 - selectedLandingAngle);
  const startModulo = normalizeAngle(currentRotation);
  const forwardDelta = normalizeAngle(targetModulo - startModulo);
  const extraTurns = 15 + Math.floor(Math.random() * 6);
  const targetRotation = currentRotation + extraTurns * Math.PI * 2 + forwardDelta;
  const startRotation = currentRotation;
  const startTime = performance.now();

  function animate(timestamp) {
    const progress = Math.min((timestamp - startTime) / duration, 1);
    const easedProgress = 1 - Math.pow(1 - progress, 4);
    drawWheel(wheelOptions, startRotation + (targetRotation - startRotation) * easedProgress);

    if (progress < 1) {
      requestAnimationFrame(animate);
      return;
    }

    currentRotation = normalizeAngle(targetRotation);
    isSpinning = false;
    const winner = wheelOptions[selectedIndex];
    winsByMode[spinMode][nameKey(winner)] = getWins(winner, spinMode) + 1;
    saveWins();
    showResult(winner, spinMode);
    render();
  }

  requestAnimationFrame(animate);
}

function normalizeAngle(angle) {
  const fullRotation = Math.PI * 2;
  return ((angle % fullRotation) + fullRotation) % fullRotation;
}

function showResult(winner, forMode) {
  const label = document.createElement("span");
  label.className = "result-label";
  label.textContent = MODES[forMode].resultLabel;

  const name = document.createElement("strong");
  name.className = "result-name";
  name.textContent = winner;

  result.append(label, name);
}

tabs.forEach((tab) => tab.addEventListener("click", () => setMode(tab.dataset.mode)));
shareButton.addEventListener("click", shareStatus);
undoImportButton.addEventListener("click", undoImport);
importAccept.addEventListener("click", acceptImport);
importCancel.addEventListener("click", cancelImport);
adminToggle.addEventListener("click", toggleAdmin);
adminForm.addEventListener("submit", unlockAdmin);
optionForm.addEventListener("submit", addOption);
optionList.addEventListener("click", handleListClick);
optionList.addEventListener("change", handleListChange);
giftAllButton.addEventListener("click", () => setAllGifts(true));
giftNoneButton.addEventListener("click", () => setAllGifts(false));
clearButton.addEventListener("click", clearOptions);
restoreButton.addEventListener("click", restoreOptions);
resetWinsButton.addEventListener("click", resetWins);
spinButton.addEventListener("click", spinWheel);

render();
loadAdmin();
checkForSharedStatus();
window.addEventListener("hashchange", checkForSharedStatus);
document.fonts?.ready.then(() => drawWheel());

function letItSnow() {
  const snow = document.querySelector("#snow");
  if (!snow || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const flakes = ["❄", "❅", "❆", "•"];
  const count = Math.round(Math.min(60, Math.max(25, window.innerWidth / 30)));
  for (let index = 0; index < count; index += 1) {
    const flake = document.createElement("span");
    flake.className = "snowflake";
    flake.textContent = flakes[index % flakes.length];
    flake.style.left = `${Math.random() * 100}vw`;
    flake.style.fontSize = `${0.5 + Math.random() * 1.1}rem`;
    flake.style.opacity = `${0.45 + Math.random() * 0.5}`;
    flake.style.setProperty("--drift", `${(Math.random() - 0.5) * 8}rem`);
    flake.style.animationDuration = `${9 + Math.random() * 12}s`;
    flake.style.animationDelay = `${-Math.random() * 20}s`;
    snow.append(flake);
  }
}

letItSnow();

/* Del status som link */
function toBase64Url(buffer) {
  let binary = "";
  new Uint8Array(buffer).forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text) {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "===".slice((base64.length + 3) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function packStatus(status) {
  const stream = new Blob([JSON.stringify(status)]).stream().pipeThrough(new CompressionStream("gzip"));
  return toBase64Url(await new Response(stream).arrayBuffer());
}

async function unpackStatus(text) {
  const stream = new Blob([fromBase64Url(text)]).stream().pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(await new Response(stream).text());
}

function cleanWins(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(([key, count]) => typeof key === "string" && key.length <= 40 && Number.isInteger(count) && count >= 0),
  );
}

function validateStatus(status) {
  if (!status || status.v !== 1) return null;
  const isNameList = (list) => Array.isArray(list) && list.length <= 300 && list.every((item) => typeof item === "string" && item.length <= 40);
  if (!isNameList(status.options) || !isNameList(status.gifts)) return null;
  return {
    options: status.options,
    gifts: status.gifts,
    wins: { lottery: cleanWins(status.wins?.lottery), side: cleanWins(status.wins?.side) },
    savedAt: typeof status.t === "number" ? status.t : null,
  };
}

function countWins(wins) {
  return Object.values(wins).reduce((sum, count) => sum + count, 0);
}

async function shareStatus() {
  if (isSpinning) return;
  const status = { v: 1, t: Date.now(), options, gifts: [...gifts], wins: winsByMode };
  const url = `${location.origin}${location.pathname}#s=${await packStatus(status)}`;
  shareLink.value = url;
  shareLink.hidden = false;
  try {
    await navigator.clipboard.writeText(url);
    shareMessage.textContent = "Linket er kopieret. Send det til den, der skal trække lod.";
  } catch {
    shareMessage.textContent = "Kopiér linket herunder og send det til den, der skal trække lod.";
  }
  shareLink.select();
}

async function checkForSharedStatus() {
  const match = location.hash.match(/^#s=([A-Za-z0-9_-]+)$/);
  if (!match) return;
  history.replaceState(null, "", location.pathname + location.search);
  try {
    pendingImport = validateStatus(await unpackStatus(match[1]));
  } catch {
    pendingImport = null;
  }
  if (!pendingImport) {
    importText.textContent = "Linket kunne ikke læses. Bed om et nyt link.";
    importAccept.hidden = true;
    importCancel.textContent = "Luk";
    importBanner.hidden = false;
    return;
  }

  const when = pendingImport.savedAt
    ? new Date(pendingImport.savedAt).toLocaleString("da-DK", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })
    : "ukendt tidspunkt";
  const giftCountShared = pendingImport.options.filter((name) => pendingImport.gifts.includes(nameKey(name))).length;
  const lotteryDraws = countWins(pendingImport.wins.lottery);
  const sideDraws = countWins(pendingImport.wins.side);
  let text = `Delt status fra ${when}: ${pendingImport.options.length} medarbejdere, ${giftCountShared} gavegivere, `
    + `${lotteryDraws} ${lotteryDraws === 1 ? "gavetrækning" : "gavetrækninger"} og ${sideDraws} ${sideDraws === 1 ? "sidepræmie" : "sidepræmier"}. `
    + "Indlæs den for at fortsætte derfra. Det erstatter listen, fluebenene og tællerne i denne browser.";
  const sameNames = pendingImport.options.length === options.length
    && pendingImport.options.every((name) => options.some((own) => nameKey(own) === nameKey(name)));
  if (isAdmin && !sameNames) text += " Bemærk: navnelisten i linket er ikke den samme som din.";
  importText.textContent = text;
  importAccept.hidden = false;
  importCancel.textContent = "Annuller";
  importBanner.hidden = false;
}

function acceptImport() {
  if (!pendingImport || isSpinning) return;
  store(BACKUP_STORAGE_KEY, { t: Date.now(), options, gifts: [...gifts], wins: winsByMode });
  options = [...pendingImport.options];
  gifts = new Set(pendingImport.gifts);
  winsByMode = { lottery: { ...pendingImport.wins.lottery }, side: { ...pendingImport.wins.side } };
  saveOptions();
  saveGifts();
  saveWins();
  pendingImport = null;
  importBanner.hidden = true;
  result.replaceChildren();
  render();
}

function cancelImport() {
  pendingImport = null;
  importBanner.hidden = true;
}

function loadBackup() {
  try {
    const backup = JSON.parse(localStorage.getItem(BACKUP_STORAGE_KEY));
    return backup && Array.isArray(backup.options) && Array.isArray(backup.gifts) && backup.wins ? backup : null;
  } catch {
    return null;
  }
}

function undoImport() {
  const backup = loadBackup();
  if (!backup || isSpinning || !isAdmin) return;
  const when = new Date(backup.t).toLocaleString("da-DK", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  if (!window.confirm(`Gå tilbage til listen og tællerne fra lige før indlæsningen (${when})?`)) return;
  options = backup.options.filter((item) => typeof item === "string");
  gifts = new Set(backup.gifts.filter((item) => typeof item === "string"));
  winsByMode = { lottery: cleanWins(backup.wins.lottery), side: cleanWins(backup.wins.side) };
  saveOptions();
  saveGifts();
  saveWins();
  try {
    localStorage.removeItem(BACKUP_STORAGE_KEY);
  } catch {}
  result.replaceChildren();
  render();
}
