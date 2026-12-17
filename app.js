const STORAGE_KEY = "workshop-wheel-options";
const DEFAULT_OPTIONS = ["Kaffe", "Gåtur", "Quiz", "Frokost"];
const COLORS = ["#655bd8", "#f06f5f", "#36a894", "#f2b84b", "#3887d6", "#d966a5", "#7cac4d", "#eb8750"];

const canvas = document.querySelector("#wheel");
const context = canvas.getContext("2d");
const optionForm = document.querySelector("#option-form");
const optionInput = document.querySelector("#option-input");
const optionList = document.querySelector("#option-list");
const formMessage = document.querySelector("#form-message");
const spinButton = document.querySelector("#spin-button");
const clearButton = document.querySelector("#clear-button");
const wheelHint = document.querySelector("#wheel-hint");
const result = document.querySelector("#result");
const giftLink = document.querySelector("#gift-link");

let options = loadOptions();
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
  localStorage.setItem(STORAGE_KEY, JSON.stringify(options));
}

function render() {
  renderOptionList();
  drawWheel();
  spinButton.disabled = options.length < 2 || isSpinning;
  clearButton.disabled = options.length === 0 || isSpinning;
  wheelHint.textContent = options.length < 2 ? "Der skal være mindst to muligheder." : `${options.length} muligheder på hjulet`;
}

function renderOptionList() {
  optionList.replaceChildren();

  if (options.length === 0) {
    const emptyState = document.createElement("li");
    emptyState.className = "empty-state";
    emptyState.textContent = "Tilføj din første mulighed ovenfor.";
    optionList.append(emptyState);
    return;
  }

  options.forEach((option, index) => {
    const item = document.createElement("li");
    item.className = "option-item";

    const color = document.createElement("span");
    color.className = "option-color";
    color.style.backgroundColor = COLORS[index % COLORS.length];

    const name = document.createElement("span");
    name.className = "option-name";
    name.textContent = option;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "remove-button";
    removeButton.dataset.index = index;
    removeButton.setAttribute("aria-label", `Fjern ${option}`);
    removeButton.textContent = "Fjern";

    item.append(color, name, removeButton);
    optionList.append(item);
  });
}

function drawWheel(rotation = currentRotation) {
  const size = canvas.width;
  const center = size / 2;
  const radius = center - 12;

  context.clearRect(0, 0, size, size);
  context.save();
  context.translate(center, center);
  context.rotate(rotation);

  if (options.length === 0) {
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fillStyle = "#dfe5ee";
    context.fill();
    context.fillStyle = "#758196";
    context.font = "700 28px Inter, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("Ingen muligheder", 0, 0);
    context.restore();
    return;
  }

  const segmentAngle = (Math.PI * 2) / options.length;

  options.forEach((option, index) => {
    const startAngle = -Math.PI / 2 + index * segmentAngle;
    const endAngle = startAngle + segmentAngle;
    const middleAngle = startAngle + segmentAngle / 2;

    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, radius, startAngle, endAngle);
    context.closePath();
    context.fillStyle = COLORS[index % COLORS.length];
    context.fill();

    context.save();
    context.rotate(middleAngle);
    context.translate(radius * 0.62, 0);
    context.rotate(Math.PI / 2);
    context.fillStyle = "#ffffff";
    context.font = `800 ${getFontSize(options.length)}px Inter, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.shadowColor = "rgba(0, 0, 0, 0.25)";
    context.shadowBlur = 3;
    context.fillText(truncate(option, options.length > 8 ? 13 : 18), 0, 0);
    context.restore();
  });

  context.beginPath();
  context.arc(0, 0, radius * 0.12, 0, Math.PI * 2);
  context.fillStyle = "#ffffff";
  context.fill();
  context.strokeStyle = "#162033";
  context.lineWidth = 6;
  context.stroke();
  context.restore();
}

function getFontSize(optionCount) {
  if (optionCount > 12) return 17;
  if (optionCount > 8) return 20;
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
    formMessage.textContent = "Skriv en mulighed først.";
    optionInput.focus();
    return;
  }

  if (alreadyExists) {
    formMessage.textContent = "Den mulighed findes allerede.";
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
    const winnerIndex = (selectedIndex + 1) % options.length;
    showResult(options[winnerIndex]);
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
  label.textContent = "Hjulet valgte";

  const name = document.createElement("strong");
  name.className = "result-name";
  name.textContent = winner;

  result.append(label, name);
}

function moveGiftBubble(pointerX, pointerY) {
  const margin = 16;
  const bubbleBounds = giftLink.getBoundingClientRect();
  const maximumLeft = Math.max(margin, window.innerWidth - bubbleBounds.width - margin);
  const maximumTop = Math.max(margin, window.innerHeight - bubbleBounds.height - margin);
  let nextLeft = margin;
  let nextTop = margin;

  for (let attempt = 0; attempt < 12; attempt += 1) {
    nextLeft = margin + Math.random() * (maximumLeft - margin);
    nextTop = margin + Math.random() * (maximumTop - margin);
    const distanceFromPointer = Math.hypot(nextLeft + bubbleBounds.width / 2 - pointerX, nextTop + bubbleBounds.height / 2 - pointerY);
    if (distanceFromPointer > 180) break;
  }

  giftLink.style.right = "auto";
  giftLink.style.left = `${nextLeft}px`;
  giftLink.style.top = `${nextTop}px`;
}

function avoidPointer(event) {
  if (event.pointerType !== "mouse" || Math.random() < 0.15) return;
  moveGiftBubble(event.clientX, event.clientY);
}

optionForm.addEventListener("submit", addOption);
optionList.addEventListener("click", removeOption);
clearButton.addEventListener("click", clearOptions);
spinButton.addEventListener("click", spinWheel);
giftLink.addEventListener("pointerenter", avoidPointer);

render();
