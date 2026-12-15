// CONEXIÓN A TU BASE DE DATOS EN TIEMPO REAL (FIREBASE)
const FIREBASE_DB_URL = "https://santa-secreto-165b8-default-rtdb.firebaseio.com";

// CONFIGURACIÓN DE ADMINISTRADOR
const ADMIN_NAME = "Nicolas";
const ADMIN_PASSWORD = "123"; // <-- Cambia aquí la contraseña que quieras usar
const LAST_USER_KEY = "santa_secreto_last_user_v1";

const defaultMembers = [
  "Nicolas",
  "Luisa",
  "Abuelita Maria",
  "Abuelito",
  "Andrés",
  "Ginna",
  "Dora",
  "Samuel",
  "Alba",
  "Elda",
  "Maritza",
  "Willis",
  "Sergio",
  "Karol",
  "Juan Diego",
  "Wilson"
];

// 16 avatares únicos para los 16 integrantes
const availableAvatars = [
  { emoji: "🎅", label: "Santa" },
  { emoji: "🤶", label: "Mamá Noel" },
  { emoji: "🦌", label: "Reno" },
  { emoji: "⛄", label: "Muñeco" },
  { emoji: "🧝", label: "Duende" },
  { emoji: "🍪", label: "Galleta" },
  { emoji: "🐧", label: "Pingüino" },
  { emoji: "🐻‍❄️", label: "Oso Polar" },
  { emoji: "👼", label: "Angelito" },
  { emoji: "🧸", label: "Osito" },
  { emoji: "🦊", label: "Zorrito" },
  { emoji: "🎄", label: "Pino" },
  { emoji: "🎁", label: "Regalo" },
  { emoji: "🔔", label: "Campana" },
  { emoji: "🕯️", label: "Vela" },
  { emoji: "❄️", label: "Copo" }
];

let members = [...defaultMembers];
let gifts = {};
let userAvatars = {};
let currentUser = localStorage.getItem(LAST_USER_KEY) || "";
let isAdminAuthenticated = false;
let selectedModalAvatar = availableAvatars[0].emoji;

// Estado temporal de las 3 imágenes del formulario
let slotImages = { 1: "", 2: "", 3: "" };

// Elementos del modal de bienvenida y admin
const welcomeOverlay = document.getElementById("welcomeOverlay");
const welcomeMemberSelect = document.getElementById("welcomeMemberSelect");
const adminAuthBox = document.getElementById("adminAuthBox");
const adminPasswordInput = document.getElementById("adminPasswordInput");
const adminAuthError = document.getElementById("adminAuthError");
const avatarGrid = document.getElementById("avatarGrid");
const enterAppBtn = document.getElementById("enterAppBtn");

// Barra de perfil y panel admin
const activeUserAvatar = document.getElementById("activeUserAvatar");
const activeUserName = document.getElementById("activeUserName");
const activeUserRole = document.getElementById("activeUserRole");
const changeProfileBtn = document.getElementById("changeProfileBtn");
const adminFamilyConfig = document.getElementById("adminFamilyConfig");

// Elementos principales
const memberSelect = document.getElementById("memberSelect");
const giftForm = document.getElementById("giftForm");
const giftsList = document.getElementById("giftsList");
const doneList = document.getElementById("doneList");
const pendingList = document.getElementById("pendingList");
const doneCount = document.getElementById("doneCount");
const pendingCount = document.getElementById("pendingCount");
const membersInput = document.getElementById("membersInput");
const saveMembersBtn = document.getElementById("saveMembersBtn");
const toast = document.getElementById("toast");

// Elementos del buscador y pestañas móviles
const inspectMemberSelect = document.getElementById("inspectMemberSelect");
const inspectedGiftBox = document.getElementById("inspectedGiftBox");
const inspectSection = document.getElementById("inspectSection");
const formSection = document.getElementById("formSection");
const tabButtons = document.querySelectorAll(".tab-btn");

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2600);
}

/* SINCRONIZACIÓN CON FIREBASE REALTIME DATABASE */
async function loadStateFromCloud(silent = false) {
  try {
    const response = await fetch(`${FIREBASE_DB_URL}/santaData.json`);
    if (!response.ok) throw new Error("Error de conexión con Firebase");

    const data = await response.json();
    if (data) {
      if (Array.isArray(data.members) && data.members.length > 0) {
        members = data.members;
      }
      gifts = data.gifts || {};
      userAvatars = data.userAvatars || {};
    } else {
      await saveStateToCloud(true);
    }

    populateMemberSelect();
    updateActiveUserUI();
    renderStatus();
    renderInspectedMember();
    renderGifts();

    // Si el modal inicial sigue abierto, actualiza nombres y avatares ocupados en tiempo real
    if (!welcomeOverlay.classList.contains("hidden")) {
      const prevWelcome = welcomeMemberSelect.value;
      welcomeMemberSelect.innerHTML = members
        .map((name) => {
          const av = userAvatars[name] ? `${userAvatars[name]} ` : "";
          return `<option value="${escapeHtml(name)}">${av}${escapeHtml(name)}</option>`;
        })
        .join("");

      if (prevWelcome && members.includes(prevWelcome)) {
        welcomeMemberSelect.value = prevWelcome;
      }

      const activeModalPerson = welcomeMemberSelect.value;
      if (userAvatars[activeModalPerson]) {
        selectedModalAvatar = userAvatars[activeModalPerson];
      } else if (getAvatarOwner(selectedModalAvatar, activeModalPerson)) {
        selectedModalAvatar = getFirstFreeAvatar(activeModalPerson);
      }
      renderAvatarChoices();
    }
  } catch (err) {
    if (!silent) {
      showToast("⚠️ No se pudo sincronizar con la nube. Revisa tu internet.");
    }
  }
}

async function saveStateToCloud(silent = false) {
  try {
    const payload = {
      members,
      gifts,
      userAvatars
    };

    const response = await fetch(`${FIREBASE_DB_URL}/santaData.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!response.ok) throw new Error("No se pudo guardar en Firebase");
    return true;
  } catch (err) {
    if (!silent) {
      showToast("⚠️ Error al guardar en la nube. Verifica las reglas de Firebase.");
    }
    return false;
  }
}

function getMemberAvatar(name) {
  return userAvatars[name] || "🎄";
}

// Devuelve el nombre de quien ya escogió ese emoji (ignorando a la persona actual)
function getAvatarOwner(emoji, ignorePerson = "") {
  for (const [person, savedEmoji] of Object.entries(userAvatars)) {
    if (savedEmoji === emoji && person !== ignorePerson && members.includes(person)) {
      return person;
    }
  }
  return null;
}

// Busca el primer avatar disponible que nadie haya tomado todavía
function getFirstFreeAvatar(person = "") {
  const free = availableAvatars.find((av) => !getAvatarOwner(av.emoji, person));
  return free ? free.emoji : availableAvatars[0].emoji;
}

function isAdminUser(name) {
  return name.trim().toLowerCase() === ADMIN_NAME.toLowerCase();
}

function hasValidGifts(person) {
  const entry = gifts[person];
  return (
    entry &&
    Array.isArray(entry.items) &&
    entry.items.some((item) => (item.title && item.title.trim() !== "") || (item.description && item.description.trim() !== ""))
  );
}

/* PESTAÑAS EN MÓVIL */
function switchMobileTab(targetId) {
  tabButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === targetId);
  });
  formSection.classList.toggle("active", targetId === "formSection");
  inspectSection.classList.toggle("active", targetId === "inspectSection");
}

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => switchMobileTab(btn.dataset.tab));
});

/* MODAL INICIAL, AVATARES EXCLUSIVOS Y CONTRASEÑA DE NICOLAS */
function renderAvatarChoices() {
  const activePerson = welcomeMemberSelect.value;

  avatarGrid.innerHTML = availableAvatars
    .map((av) => {
      const owner = getAvatarOwner(av.emoji, activePerson);
      const isTaken = Boolean(owner);
      const isSelected = !isTaken && av.emoji === selectedModalAvatar;

      return `
        <button
          type="button"
          class="avatar-option ${isSelected ? "selected" : ""} ${isTaken ? "taken" : ""}"
          data-emoji="${av.emoji}"
          ${isTaken ? `disabled title="Ya fue elegido por ${escapeAttr(owner)}"` : ""}
        >
          <span class="avatar-emoji">${av.emoji}</span>
          <span class="avatar-label">${isTaken ? `De ${escapeHtml(owner.split(" ")[0])}` : av.label}</span>
        </button>
      `;
    })
    .join("");
}

function toggleAdminPasswordField() {
  const chosenName = welcomeMemberSelect.value;
  adminAuthError.classList.add("hidden");
  adminPasswordInput.value = "";

  if (isAdminUser(chosenName)) {
    adminAuthBox.classList.remove("hidden");
  } else {
    adminAuthBox.classList.add("hidden");
  }
}

avatarGrid.addEventListener("click", (e) => {
  const btn = e.target.closest(".avatar-option");
  if (!btn || btn.disabled) return;
  selectedModalAvatar = btn.dataset.emoji;
  renderAvatarChoices();
});

welcomeMemberSelect.addEventListener("change", () => {
  const chosenName = welcomeMemberSelect.value;
  if (userAvatars[chosenName]) {
    selectedModalAvatar = userAvatars[chosenName];
  } else {
    selectedModalAvatar = getFirstFreeAvatar(chosenName);
  }
  renderAvatarChoices();
  toggleAdminPasswordField();
});

adminPasswordInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    enterAppBtn.click();
  }
});

function openWelcomeModal() {
  welcomeMemberSelect.innerHTML = members
    .map((name) => {
      const av = userAvatars[name] ? `${userAvatars[name]} ` : "";
      return `<option value="${escapeHtml(name)}">${av}${escapeHtml(name)}</option>`;
    })
    .join("");

  if (currentUser && members.includes(currentUser)) {
    welcomeMemberSelect.value = currentUser;
  }

  const initialName = welcomeMemberSelect.value;
  selectedModalAvatar = userAvatars[initialName] || getFirstFreeAvatar(initialName);
  renderAvatarChoices();
  toggleAdminPasswordField();
  welcomeOverlay.classList.remove("hidden");
}

function updateActiveUserUI() {
  if (currentUser && members.includes(currentUser)) {
    activeUserName.textContent = currentUser;
    activeUserAvatar.textContent = getMemberAvatar(currentUser);
  }

  if (isAdminAuthenticated) {
    activeUserRole.textContent = "👑 Administrador:";
    adminFamilyConfig.classList.remove("hidden");
  } else {
    activeUserRole.textContent = "Participando como:";
    adminFamilyConfig.classList.add("hidden");
    adminFamilyConfig.open = false;
  }
}

enterAppBtn.addEventListener("click", async () => {
  const chosenName = welcomeMemberSelect.value;
  if (!chosenName) return;

  if (isAdminUser(chosenName)) {
    const typedPass = adminPasswordInput.value.trim();
    if (typedPass !== ADMIN_PASSWORD) {
      adminAuthError.classList.remove("hidden");
      adminPasswordInput.focus();
      return;
    }
    isAdminAuthenticated = true;
  } else {
    isAdminAuthenticated = false;
  }

  enterAppBtn.disabled = true;
  enterAppBtn.textContent = "Conectando... 🎄";

  // Trae los últimos datos antes de guardar para evitar que dos personas elijan el mismo muñeco a la vez
  await loadStateFromCloud(true);

  const conflictOwner = getAvatarOwner(selectedModalAvatar, chosenName);
  if (conflictOwner) {
    enterAppBtn.disabled = false;
    enterAppBtn.textContent = "Entrar con mi avatar 🎄";
    renderAvatarChoices();
    showToast(`¡Ups! ${conflictOwner} acaba de elegir ese muñeco. Escoge otro 🎄`);
    return;
  }

  currentUser = chosenName;
  localStorage.setItem(LAST_USER_KEY, chosenName);
  userAvatars[chosenName] = selectedModalAvatar;
  await saveStateToCloud(true);

  populateMemberSelect();
  memberSelect.value = chosenName;
  inspectMemberSelect.value = chosenName;
  loadSelectedMemberForm();
  updateActiveUserUI();
  renderStatus();
  renderInspectedMember();
  renderGifts();

  enterAppBtn.disabled = false;
  enterAppBtn.textContent = "Entrar con mi avatar 🎄";
  welcomeOverlay.classList.add("hidden");

  showToast(
    isAdminAuthenticated
      ? `¡Bienvenido Admin ${chosenName} ${selectedModalAvatar}! 👑`
      : `¡Hola ${chosenName} ${selectedModalAvatar}!`
  );
});

changeProfileBtn.addEventListener("click", openWelcomeModal);

/* CONTADOR HASTA EL 23 DE DICIEMBRE */
function getNextDec23() {
  const now = new Date();
  let year = now.getFullYear();
  let target = new Date(year, 11, 23, 23, 59, 59);
  if (now > target) {
    target = new Date(year + 1, 11, 23, 23, 59, 59);
  }
  return target;
}

const targetDate = getNextDec23();

function updateCountdown() {
  const now = new Date();
  const diff = targetDate - now;

  if (diff <= 0) {
    document.getElementById("days").textContent = "00";
    document.getElementById("hours").textContent = "00";
    document.getElementById("minutes").textContent = "00";
    document.getElementById("seconds").textContent = "00";
    return;
  }

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);

  document.getElementById("days").textContent = String(days).padStart(2, "0");
  document.getElementById("hours").textContent = String(hours).padStart(2, "0");
  document.getElementById("minutes").textContent = String(minutes).padStart(2, "0");
  document.getElementById("seconds").textContent = String(seconds).padStart(2, "0");
}

/* COMPRESIÓN DE IMAGEN PARA FOTOS DE CELULAR */
function compressImageFile(file, maxWidth = 600, quality = 0.68) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => resolve(event.target.result);
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/* MANEJO DE LOS 3 SLOTS DE REGALO E IMÁGENES */
function renderSlotPreview(slotIndex, src) {
  const box = document.getElementById(`previewBox${slotIndex}`);
  if (src) {
    box.innerHTML = `
      <img src="${escapeAttr(src)}" alt="Vista previa opción ${slotIndex}" />
      <button type="button" class="remove-img-btn" data-clear-slot="${slotIndex}">✕ Quitar</button>
    `;
  } else {
    box.innerHTML = `<span class="preview-placeholder">🎄 Vista previa foto ${slotIndex}</span>`;
  }
}

[1, 2, 3].forEach((slot) => {
  const fileInput = document.getElementById(`imageFile${slot}`);
  const urlInput = document.getElementById(`imageUrl${slot}`);
  const previewBox = document.getElementById(`previewBox${slot}`);

  fileInput.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    showToast(`Optimizando foto ${slot}... 📷`);
    slotImages[slot] = await compressImageFile(file);
    urlInput.value = "";
    renderSlotPreview(slot, slotImages[slot]);
  });

  urlInput.addEventListener("input", () => {
    const url = urlInput.value.trim();
    slotImages[slot] = url;
    renderSlotPreview(slot, url);
  });

  previewBox.addEventListener("click", (e) => {
    const clearBtn = e.target.closest("button[data-clear-slot]");
    if (!clearBtn) return;
    slotImages[slot] = "";
    fileInput.value = "";
    urlInput.value = "";
    renderSlotPreview(slot, "");
  });
});

function populateMemberSelect() {
  const previousFormSelection = memberSelect.value || currentUser;
  const previousInspectSelection = inspectMemberSelect.value || currentUser;

  const optionsHtml = members
    .map((name) => `<option value="${escapeHtml(name)}">${getMemberAvatar(name)} ${escapeHtml(name)}</option>`)
    .join("");

  memberSelect.innerHTML = optionsHtml;
  inspectMemberSelect.innerHTML = optionsHtml;

  if (previousFormSelection && members.includes(previousFormSelection)) {
    memberSelect.value = previousFormSelection;
  }

  if (previousInspectSelection && members.includes(previousInspectSelection)) {
    inspectMemberSelect.value = previousInspectSelection;
  }

  membersInput.value = members.join(", ");
}

function loadSelectedMemberForm() {
  const selected = memberSelect.value;
  const existing = gifts[selected];

  [1, 2, 3].forEach((slot) => {
    const titleInput = document.getElementById(`giftTitle${slot}`);
    const descInput = document.getElementById(`giftDesc${slot}`);
    const urlInput = document.getElementById(`imageUrl${slot}`);
    const fileInput = document.getElementById(`imageFile${slot}`);
    const item = existing && existing.items ? existing.items[slot - 1] : null;

    fileInput.value = "";
    if (item) {
      titleInput.value = item.title || "";
      descInput.value = item.description || "";
      slotImages[slot] = item.image || "";
      urlInput.value = item.image && item.image.startsWith("http") ? item.image : "";
      renderSlotPreview(slot, slotImages[slot]);
    } else {
      titleInput.value = "";
      descInput.value = "";
      slotImages[slot] = "";
      urlInput.value = "";
      renderSlotPreview(slot, "");
    }
  });
}

memberSelect.addEventListener("change", loadSelectedMemberForm);

/* RENDERIZADO DE LAS 3 OPCIONES PUBLICADAS (TÍTULO + DESCRIPCIÓN + FOTO) */
function buildPublishedOptionsHtml(person, items) {
  const validItems = items.filter(
    (it) => (it.title && it.title.trim() !== "") || (it.description && it.description.trim() !== "")
  );

  return `
    <div class="published-options-list">
      ${validItems
        .map(
          (item, idx) => `
          <div class="published-option-item">
            <div class="option-item-title">
              <span class="option-number">#${idx + 1}</span>
              <span>${escapeHtml(item.title || "Idea de regalo")}</span>
            </div>
            ${
              item.description && item.description.trim() !== ""
                ? `<p class="option-item-desc">${escapeHtml(item.description)}</p>`
                : ""
            }
            ${
              item.image
                ? `<img src="${escapeAttr(item.image)}" alt="Opción ${idx + 1} de ${escapeAttr(person)}" class="gift-image" onerror="this.style.display='none'" />`
                : ""
            }
          </div>
        `
        )
        .join("")}
    </div>
  `;
}

/* CONSULTA INDIVIDUAL POR PERSONA */
function renderInspectedMember() {
  const person = inspectMemberSelect.value;
  if (!person) return;

  const avatar = getMemberAvatar(person);
  const avatarNote = userAvatars[person]
    ? `Muñeco elegido: <strong>${userAvatars[person]}</strong>`
    : "Aún sin muñeco elegido";

  if (hasValidGifts(person)) {
    inspectedGiftBox.innerHTML = `
      <div class="inspect-card">
        <div class="inspect-header">
          <div class="gift-person"><span>${avatar}</span> ${escapeHtml(person)}</div>
          <span class="status-pill ready">✅ Ya puso regalo</span>
        </div>
        <p class="helper-text" style="margin-bottom: 10px;">${avatarNote}</p>
        ${buildPublishedOptionsHtml(person, gifts[person].items)}
      </div>
    `;
  } else {
    inspectedGiftBox.innerHTML = `
      <div class="inspect-card pending-state">
        <div class="inspect-header">
          <div class="gift-person"><span>${avatar}</span> ${escapeHtml(person)}</div>
          <span class="status-pill waiting">⏳ Todavía falta</span>
        </div>
        <p class="helper-text" style="margin-bottom: 8px;">${avatarNote}</p>
        <p class="pending-message">
          <strong>${escapeHtml(person)}</strong> aún no ha subido sus ideas de regalo. ¡Recuérdale en el grupo! 🎄
        </p>
      </div>
    `;
  }
}

inspectMemberSelect.addEventListener("change", renderInspectedMember);

function inspectPersonFromChip(person) {
  if (!members.includes(person)) return;
  inspectMemberSelect.value = person;
  renderInspectedMember();
  switchMobileTab("inspectSection");
  inspectSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

doneList.addEventListener("click", (e) => {
  const chip = e.target.closest("button[data-person]");
  if (chip) inspectPersonFromChip(chip.dataset.person);
});

pendingList.addEventListener("click", (e) => {
  const chip = e.target.closest("button[data-person]");
  if (chip) inspectPersonFromChip(chip.dataset.person);
});

/* ESTADO GENERAL Y LISTA DE REGALOS */
function renderStatus() {
  const doneMembers = members.filter((m) => hasValidGifts(m));
  const pendingMembers = members.filter((m) => !hasValidGifts(m));

  doneCount.textContent = doneMembers.length;
  pendingCount.textContent = pendingMembers.length;

  doneList.innerHTML = doneMembers.length
    ? doneMembers
        .map(
          (m) =>
            `<button type="button" class="chip done" data-person="${escapeAttr(m)}">${getMemberAvatar(m)} ${escapeHtml(m)}</button>`
        )
        .join("")
    : `<span class="helper-text">Aún nadie ha registrado opciones.</span>`;

  pendingList.innerHTML = pendingMembers.length
    ? pendingMembers
        .map(
          (m) =>
            `<button type="button" class="chip pending" data-person="${escapeAttr(m)}">${getMemberAvatar(m)} ${escapeHtml(m)}</button>`
        )
        .join("")
    : `<span class="chip done">🎉 ¡Todos ya pusieron sus opciones!</span>`;
}

function renderGifts() {
  const entries = members.filter((m) => hasValidGifts(m));

  if (!entries.length) {
    giftsList.innerHTML = `
      <div class="empty-state">
        🎄 Todavía no hay regalos publicados. ¡Sé el primero en agregar tus ideas!
      </div>
    `;
    return;
  }

  giftsList.innerHTML = entries
    .map((person) => {
      const avatar = getMemberAvatar(person);
      const canManage = isAdminAuthenticated || person === currentUser;
      const actionsHtml = canManage
        ? `
          <div class="gift-actions">
            <button type="button" class="btn-ghost" data-action="edit" data-person="${escapeAttr(person)}">Editar</button>
            <button type="button" class="btn-danger" data-action="delete" data-person="${escapeAttr(person)}">Borrar</button>
          </div>
        `
        : "";

      return `
        <article class="gift-card">
          <div class="gift-header">
            <div class="gift-person"><span>${avatar}</span> ${escapeHtml(person)}</div>
          </div>
          ${buildPublishedOptionsHtml(person, gifts[person].items)}
          ${actionsHtml}
        </article>
      `;
    })
    .join("");
}

giftsList.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const person = btn.dataset.person;
  const action = btn.dataset.action;

  if (!isAdminAuthenticated && person !== currentUser) {
    showToast("Solo puedes modificar tus propias opciones");
    return;
  }

  if (action === "edit") {
    memberSelect.value = person;
    loadSelectedMemberForm();
    switchMobileTab("formSection");
    document.getElementById("giftTitle1").focus();
    formSection.scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (action === "delete") {
    await loadStateFromCloud(true);
    delete gifts[person];
    const ok = await saveStateToCloud();
    if (ok) {
      renderStatus();
      renderInspectedMember();
      renderGifts();
      if (memberSelect.value === person) {
        loadSelectedMemberForm();
      }
      showToast(`Opciones de ${person} eliminadas ☁️`);
    }
  }
});

giftForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const person = memberSelect.value;

  const title1 = document.getElementById("giftTitle1").value.trim();
  const desc1 = document.getElementById("giftDesc1").value.trim();

  const title2 = document.getElementById("giftTitle2").value.trim();
  const desc2 = document.getElementById("giftDesc2").value.trim();

  const title3 = document.getElementById("giftTitle3").value.trim();
  const desc3 = document.getElementById("giftDesc3").value.trim();

  if (!person || !title1) {
    showToast("Escribe al menos el título de la Opción 1");
    return;
  }

  const submitBtn = giftForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  submitBtn.textContent = "Guardando en la nube... ☁️";

  await loadStateFromCloud(true);

  gifts[person] = {
    items: [
      { title: title1, description: desc1, image: slotImages[1].trim() },
      { title: title2, description: desc2, image: slotImages[2].trim() },
      { title: title3, description: desc3, image: slotImages[3].trim() }
    ]
  };

  const saved = await saveStateToCloud();

  submitBtn.disabled = false;
  submitBtn.textContent = "Guardar mis opciones 🎁";

  if (saved) {
    populateMemberSelect();
    inspectMemberSelect.value = person;
    renderStatus();
    renderInspectedMember();
    renderGifts();
    switchMobileTab("inspectSection");
    showToast(`¡Opciones de ${person} guardadas para todos! 🎁`);
  }
});

saveMembersBtn.addEventListener("click", async () => {
  if (!isAdminAuthenticated) {
    showToast("Acceso restringido al administrador");
    return;
  }

  const parsed = membersInput.value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!parsed.length) {
    showToast("Escribe al menos un nombre");
    return;
  }

  await loadStateFromCloud(true);
  members = [...new Set(parsed)];
  const saved = await saveStateToCloud();

  if (saved) {
    populateMemberSelect();
    updateActiveUserUI();
    renderStatus();
    renderInspectedMember();
    renderGifts();
    showToast("Lista familiar actualizada en la nube ✨");
  }
});

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
  return String(str).replace(/"/g, "&quot;");
}

// INICIALIZACIÓN: CARGA DATOS DE LA NUBE PRIMERO PARA SABER QUÉ MUÑECOS YA ESTÁN OCUPADOS
async function initApp() {
  populateMemberSelect();
  updateCountdown();
  setInterval(updateCountdown, 1000);

  await loadStateFromCloud(true);

  // Si ya había entrado antes desde este celular (y no es Admin), entra directo con su nombre y muñeco
  if (currentUser && members.includes(currentUser) && !isAdminUser(currentUser)) {
    memberSelect.value = currentUser;
    inspectMemberSelect.value = currentUser;
    loadSelectedMemberForm();
    updateActiveUserUI();
    renderStatus();
    renderInspectedMember();
    renderGifts();
  } else {
    openWelcomeModal();
  }

  setInterval(() => loadStateFromCloud(true), 20000);
}

initApp();
