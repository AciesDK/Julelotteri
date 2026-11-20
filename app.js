const STORAGE_KEY = "acies-julelotteri-medarbejdere";
const WINS_STORAGE_KEY = "acies-julelotteri-vinderantal";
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

let options = loadOptions();
let wins = loadWins();
let currentRotation = 0;
let isSpinning = false;

function loadOptions() {
  try {
    const savedOptions = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(savedOptions) && savedOptions.every((option) => typeof option === "string") ? savedOptions : [...DEFAULT_OPTIONS];
  } catch {
    return [...DEFAULT_OPTIONS];
  }
}

function saveOptions() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(options));
  } catch {}
}

function loadWins() {
  try {
    const savedWins = JSON.parse(localStorage.getItem(WINS_STORAGE_KEY));
    if (!savedWins || typeof savedWins !== "object" || Array.isArray(savedWins)) return {};
    return Object.fromEntries(Object.entries(savedWins).filter(([, count]) => Number.isInteger(count) && count >= 0));
  } catch {
    return {};
  }
}

function saveWins() {
  try {
    localStorage.setItem(WINS_STORAGE_KEY, JSON.stringify(wins));
  } catch {}
}

function winKey(name) {
  return name.trim().toLocaleLowerCase("da");
}

function getWins(name) {
  return Object.hasOwn(wins, winKey(name)) ? wins[winKey(name)] : 0;
}

function hasAnyWins() {
  return Object.values(wins).some((count) => count > 0);
}

function getColor(index, count) {
  const isLastMatchingFirst = count > 1 && index === count - 1 && index % COLORS.length === 0;
  return COLORS[isLastMatchingFirst ? 2 : index % COLORS.length];
}

function render() {
  renderOptionList();
  drawWheel();
  spinButton.disabled = options.length < 2 || isSpinning;
  clearButton.disabled = options.length === 0 || isSpinning;
  restoreButton.disabled = isSpinning;
  resetWinsButton.disabled = isSpinning || !hasAnyWins();
  wheelHint.textContent = options.length < 2 ? "Der skal være mindst to navne på hjulet." : `${options.length} medarbejdere på hjulet`;
}

function renderOptionList() {
  optionList.replaceChildren();

  if (options.length === 0) {
    const emptyState = document.createElement("li");
    emptyState.className = "empty-state";
    emptyState.textContent = "Ingen navne. Tilføj en medarbejder eller gendan listen.";
    optionList.append(emptyState);
    return;
  }

  const sortedOptions = options
    .map((option, index) => ({ option, index }))
    .sort((first, second) => getWins(second.option) - getWins(first.option));

  sortedOptions.forEach(({ option, index }) => {
    const item = document.createElement("li");
    item.className = "option-item";

    const color = document.createElement("span");
    color.className = "option-color";
    color.style.backgroundColor = getColor(index, options.length).fill;

    const name = document.createElement("span");
    name.className = "option-name";
    name.textContent = option;

    const winCount = getWins(option);
    const winsBadge = document.createElement("span");
    winsBadge.className = winCount === 0 ? "option-wins option-wins-zero" : "option-wins";
    winsBadge.textContent = winCount;
    const winsLabel = `Vundet ${winCount} ${winCount === 1 ? "gang" : "gange"}`;
    winsBadge.title = winsLabel;
    winsBadge.setAttribute("aria-label", winsLabel);

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "remove-button";
    removeButton.dataset.index = index;
    removeButton.setAttribute("aria-label", `Fjern ${option}`);
    removeButton.textContent = "×";

    item.append(color, name, winsBadge, removeButton);
    optionList.append(item);
  });
}

function drawWheel(rotation = currentRotation) {
  const size = canvas.width;
  const scale = size / 700;
  const center = size / 2;
  const radius = center - 12 * scale;

  context.clearRect(0, 0, size, size);
  context.save();
  context.translate(center, center);
  context.rotate(rotation);

  if (options.length === 0) {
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

  const segmentAngle = (Math.PI * 2) / options.length;
  const isRadialText = options.length > 8;
  const fontSize = getFontSize(options.length, radius, segmentAngle) * (isRadialText ? 1 : scale);

  options.forEach((option, index) => {
    const startAngle = -Math.PI / 2 + index * segmentAngle;
    const endAngle = startAngle + segmentAngle;
    const middleAngle = startAngle + segmentAngle / 2;
    const color = getColor(index, options.length);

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

function addOption(event) {
  event.preventDefault();
  const newOption = optionInput.value.trim();
  const alreadyExists = options.some((option) => option.localeCompare(newOption, "da", { sensitivity: "base" }) === 0);

  if (!newOption) {
    formMessage.textContent = "Skriv et navn først.";
    optionInput.focus();
    return;
  }

  if (alreadyExists) {
    formMessage.textContent = "Det navn står allerede på hjulet.";
    optionInput.select();
    return;
  }

  options.push(newOption);
  optionInput.value = "";
  formMessage.textContent = "";
  result.replaceChildren();
  saveOptions();
  render();
  optionInput.focus();
}

function removeOption(event) {
  const removeButton = event.target.closest("button[data-index]");
  if (!removeButton || isSpinning) return;

  options.splice(Number(removeButton.dataset.index), 1);
  result.replaceChildren();
  saveOptions();
  render();
}

function clearOptions() {
  if (isSpinning || options.length === 0) return;
  options = [];
  result.replaceChildren();
  saveOptions();
  render();
  optionInput.focus();
}

function restoreOptions() {
  if (isSpinning) return;
  options = [...DEFAULT_OPTIONS];
  formMessage.textContent = "";
  result.replaceChildren();
  saveOptions();
  render();
}

function resetWins() {
  if (isSpinning || !hasAnyWins()) return;
  if (!window.confirm("Vil du nulstille alle vindertællere? Det kan ikke fortrydes.")) return;
  wins = {};
  saveWins();
  render();
}

function spinWheel() {
  if (isSpinning || options.length < 2) return;

  isSpinning = true;
  result.replaceChildren();
  render();

  const duration = 3000 + Math.random() * 2000;
  const segmentAngle = (Math.PI * 2) / options.length;
  const selectedIndex = Math.floor(Math.random() * options.length);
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
    drawWheel(startRotation + (targetRotation - startRotation) * easedProgress);

    if (progress < 1) {
      requestAnimationFrame(animate);
      return;
    }

    currentRotation = normalizeAngle(targetRotation);
    isSpinning = false;
    const winner = options[selectedIndex];
    wins[winKey(winner)] = getWins(winner) + 1;
    saveWins();
    showResult(winner);
    render();
  }

  requestAnimationFrame(animate);
}

function normalizeAngle(angle) {
  const fullRotation = Math.PI * 2;
  return ((angle % fullRotation) + fullRotation) % fullRotation;
}

function showResult(winner) {
  const label = document.createElement("span");
  label.className = "result-label";
  label.textContent = "Dagens vinder";

  const name = document.createElement("strong");
  name.className = "result-name";
  name.textContent = winner;

  result.append(label, name);
}

optionForm.addEventListener("submit", addOption);
optionList.addEventListener("click", removeOption);
clearButton.addEventListener("click", clearOptions);
restoreButton.addEventListener("click", restoreOptions);
resetWinsButton.addEventListener("click", resetWins);
spinButton.addEventListener("click", spinWheel);

render();
document.fonts?.ready.then(() => drawWheel());
