import { initializeApp } from "https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";

import { firebaseConfig } from "./firebase.config.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const dressesCollection = collection(db, "vestidos");

const placeholderDress = "https://via.placeholder.com/600x800?text=Vestido";
const placeholderModel = "https://via.placeholder.com/300x300?text=Modelo";

let dresses = [];
let editingDressId = null;

const elements = {
  searchInput: document.getElementById("searchInput"),
  statusFilter: document.getElementById("statusFilter"),
  modelFilter: document.getElementById("modelFilter"),
  sizeFilter: document.getElementById("sizeFilter"),
  dressGrid: document.getElementById("dressGrid"),
  resultsCount: document.getElementById("resultsCount"),

  totalDresses: document.getElementById("totalDresses"),
  totalShot: document.getElementById("totalShot"),
  totalPending: document.getElementById("totalPending"),
  totalNoPhoto: document.getElementById("totalNoPhoto"),

  openFormBtn: document.getElementById("openFormBtn"),
  dressModal: document.getElementById("dressModal"),
  closeModalBtn: document.getElementById("closeModalBtn"),
  closeModalOverlay: document.getElementById("closeModalOverlay"),
  cancelBtn: document.getElementById("cancelBtn"),
  modalTitle: document.getElementById("modalTitle"),

  dressForm: document.getElementById("dressForm"),
  dressId: document.getElementById("dressId"),
  dressName: document.getElementById("dressName"),
  dressSize: document.getElementById("dressSize"),
  dressCondition: document.getElementById("dressCondition"),
  dressStatus: document.getElementById("dressStatus"),
  dressNotes: document.getElementById("dressNotes"),
  photoFront: document.getElementById("photoFront"),
  photoBack: document.getElementById("photoBack"),
  photoDetail: document.getElementById("photoDetail"),

  modelsContainer: document.getElementById("modelsContainer"),
  addModelBtn: document.getElementById("addModelBtn"),

  dressCardTemplate: document.getElementById("dressCardTemplate"),

  imagePreviewModal: document.getElementById("imagePreviewModal"),
  closeImagePreviewOverlay: document.getElementById("closeImagePreviewOverlay"),
  closeImagePreviewBtn: document.getElementById("closeImagePreviewBtn"),
  imagePreviewFull: document.getElementById("imagePreviewFull"),
};

function normalizeText(text) {
  return (text || "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function formatCondition(condition) {
  if (condition === "nuevo") return "Nuevo";
  if (condition === "usado") return "Usado";
  return "Sin definir";
}

function formatStatus(status) {
  if (status === "fotografiado") return "Fotografiado";
  if (status === "no-foto") return "No fotografiado";
  return "Pendiente";
}

function getAllModels() {
  const modelNames = dresses.flatMap((dress) =>
    (dress.models || []).map((model) => model.name).filter(Boolean),
  );

  return [...new Set(modelNames)].sort((a, b) => a.localeCompare(b));
}

function populateModelFilter() {
  const currentValue = elements.modelFilter.value;
  const models = getAllModels();

  elements.modelFilter.innerHTML = `
    <option value="todas">Todas</option>
    ${models.map((model) => `<option value="${model}">${model}</option>`).join("")}
  `;

  const optionExists = [...elements.modelFilter.options].some(
    (option) => option.value === currentValue,
  );

  elements.modelFilter.value = optionExists ? currentValue : "todas";
}

function updateSummary() {
  const total = dresses.length;
  const shot = dresses.filter(
    (dress) => dress.status === "fotografiado",
  ).length;
  const pending = dresses.filter(
    (dress) => dress.status === "pendiente",
  ).length;
  const noPhoto = dresses.filter((dress) => dress.status === "no-foto").length;

  elements.totalDresses.textContent = total;
  elements.totalShot.textContent = shot;
  elements.totalPending.textContent = pending;
  elements.totalNoPhoto.textContent = noPhoto;
}

function getFilteredDresses() {
  const search = normalizeText(elements.searchInput.value);
  const status = elements.statusFilter.value;
  const model = elements.modelFilter.value;
  const size = elements.sizeFilter.value;

  return dresses.filter((dress) => {
    const dressName = normalizeText(dress.name);
    const dressSize = normalizeText(dress.size);
    const dressCondition = normalizeText(dress.condition);
    const dressNotes = normalizeText(dress.notes);

    const modelNames = (dress.models || [])
      .map((m) => normalizeText(m.name))
      .join(" ");

    const matchesSearch =
      !search ||
      dressName.includes(search) ||
      dressSize.includes(search) ||
      dressCondition.includes(search) ||
      dressNotes.includes(search) ||
      modelNames.includes(search);

    const matchesStatus = status === "todos" || dress.status === status;

    const matchesModel =
      model === "todas" || (dress.models || []).some((m) => m.name === model);

    const matchesSize =
      size === "todas" || normalizeText(dress.size) === normalizeText(size);

    return matchesSearch && matchesStatus && matchesModel && matchesSize;
  });
}

function createEmptyState() {
  const empty = document.createElement("div");
  empty.className = "empty-state";
  empty.innerHTML = `
    <h3>No se encontraron vestidos</h3>
    <p>Prueba con otro nombre, talla, modelo o estatus.</p>
  `;
  return empty;
}

function updateModelPreview(model, imageElement, nameElement) {
  if (!model) {
    imageElement.src = placeholderModel;
    nameElement.textContent = "Sin modelo asignada";
    return;
  }

  imageElement.src = model.photo || placeholderModel;
  nameElement.textContent = model.name || "Modelo sin nombre";
}

function openImagePreview(src) {
  if (!src) return;
  elements.imagePreviewFull.src = src;
  elements.imagePreviewModal.classList.remove("hidden");
  document.body.classList.add("preview-open");
}

function closeImagePreview() {
  elements.imagePreviewModal.classList.add("hidden");
  elements.imagePreviewFull.src = "";
  document.body.classList.remove("preview-open");
}

function renderDresses() {
  const filtered = getFilteredDresses();
  elements.dressGrid.innerHTML = "";

  elements.resultsCount.textContent = `Mostrando ${filtered.length} resultado${filtered.length === 1 ? "" : "s"}`;

  if (!filtered.length) {
    elements.dressGrid.appendChild(createEmptyState());
    return;
  }

  filtered.forEach((dress) => {
    const fragment = elements.dressCardTemplate.content.cloneNode(true);

    const mainPhoto = fragment.querySelector(".main-dress-photo");
    const thumbFront = fragment.querySelector(".thumb-front");
    const thumbBack = fragment.querySelector(".thumb-back");
    const thumbDetail = fragment.querySelector(".thumb-detail");
    const title = fragment.querySelector(".dress-title");
    const statusBadge = fragment.querySelector(".dress-status");
    const size = fragment.querySelector(".dress-size");
    const condition = fragment.querySelector(".dress-condition");
    const notes = fragment.querySelector(".dress-notes");
    const modelSelect = fragment.querySelector(".model-select");
    const modelPreviewImg = fragment.querySelector(".model-preview-img");
    const modelPreviewName = fragment.querySelector(".model-preview-name");
    const editBtn = fragment.querySelector(".edit-btn");
    const toggleStatusBtn = fragment.querySelector(".toggle-status-btn");
    const deleteBtn = fragment.querySelector(".delete-btn");

    const frontSrc = dress.photos?.front || placeholderDress;
    const backSrc = dress.photos?.back || placeholderDress;
    const detailSrc = dress.photos?.detail || placeholderDress;

    mainPhoto.src = frontSrc;
    thumbFront.src = frontSrc;
    thumbBack.src = backSrc;
    thumbDetail.src = detailSrc;

    const thumbs = [thumbFront, thumbBack, thumbDetail];

    function setActiveThumb(activeThumb, newSrc) {
      mainPhoto.src = newSrc;
      thumbs.forEach((thumb) => thumb.classList.remove("active-thumb"));
      activeThumb.classList.add("active-thumb");
    }

    setActiveThumb(thumbFront, frontSrc);

    thumbFront.addEventListener("click", () => {
      setActiveThumb(thumbFront, frontSrc);
    });

    thumbBack.addEventListener("click", () => {
      setActiveThumb(thumbBack, backSrc);
    });

    thumbDetail.addEventListener("click", () => {
      setActiveThumb(thumbDetail, detailSrc);
    });

    mainPhoto.addEventListener("click", () => {
      openImagePreview(mainPhoto.src);
    });

    title.textContent = dress.name || "Sin nombre";
    size.textContent = dress.size || "Sin talla";
    condition.textContent = formatCondition(dress.condition);
    notes.textContent = dress.notes || "Sin notas";

    statusBadge.textContent = formatStatus(dress.status);
    statusBadge.className = `dress-status badge ${dress.status || "pendiente"}`;

    const models = dress.models || [];

    if (models.length) {
      modelSelect.innerHTML = models
        .map(
          (modelItem, index) =>
            `<option value="${index}">${modelItem.name || "Modelo sin nombre"}</option>`,
        )
        .join("");

      updateModelPreview(models[0], modelPreviewImg, modelPreviewName);

      modelSelect.addEventListener("change", (event) => {
        const selectedModel = models[Number(event.target.value)];
        updateModelPreview(selectedModel, modelPreviewImg, modelPreviewName);
      });
    } else {
      modelSelect.innerHTML = `<option value="">Sin modelo</option>`;
      modelSelect.disabled = true;
      updateModelPreview(null, modelPreviewImg, modelPreviewName);
    }

    editBtn.addEventListener("click", () => openEditModal(dress.id));
    toggleStatusBtn.addEventListener("click", () =>
      toggleDressStatus(dress.id),
    );
    deleteBtn.addEventListener("click", () => deleteDress(dress.id));

    elements.dressGrid.appendChild(fragment);
  });
}

function openModal() {
  elements.dressModal.classList.remove("hidden");
}

function closeModal() {
  elements.dressModal.classList.add("hidden");
  elements.dressForm.reset();
  elements.modelsContainer.innerHTML = "";
  addModelField();
  editingDressId = null;
  elements.dressId.value = "";
  elements.modalTitle.textContent = "Agregar vestido";
}

function addModelField(model = { name: "", photo: "" }) {
  const wrapper = document.createElement("div");
  wrapper.className = "model-item";

  wrapper.innerHTML = `
    <div class="form-row">
      <div class="form-group">
        <label>Nombre de la modelo</label>
        <input type="text" class="model-name" placeholder="Ej. Heidy" value="${model.name || ""}" />
      </div>

      <div class="form-group">
        <label>Foto de la modelo (URL)</label>
        <input type="text" class="model-photo" placeholder="https://..." value="${model.photo || ""}" />
      </div>
    </div>

    <div style="margin-top: 12px;">
      <button type="button" class="btn ghost remove-model-btn">Eliminar modelo</button>
    </div>
  `;

  const removeBtn = wrapper.querySelector(".remove-model-btn");
  removeBtn.addEventListener("click", () => {
    const totalItems =
      elements.modelsContainer.querySelectorAll(".model-item").length;

    if (totalItems > 1) {
      wrapper.remove();
    } else {
      wrapper.querySelector(".model-name").value = "";
      wrapper.querySelector(".model-photo").value = "";
    }
  });

  elements.modelsContainer.appendChild(wrapper);
}

function collectModelsFromForm() {
  const items = [...elements.modelsContainer.querySelectorAll(".model-item")];

  return items
    .map((item) => {
      const name = item.querySelector(".model-name").value.trim();
      const photo = item.querySelector(".model-photo").value.trim();

      return { name, photo };
    })
    .filter((model) => model.name || model.photo);
}

function getFormData() {
  return {
    name: elements.dressName.value.trim(),
    size: elements.dressSize.value.trim(),
    condition: elements.dressCondition.value,
    status: elements.dressStatus.value,
    notes: elements.dressNotes.value.trim(),
    photos: {
      front: elements.photoFront.value.trim() || placeholderDress,
      back: elements.photoBack.value.trim() || placeholderDress,
      detail: elements.photoDetail.value.trim() || placeholderDress,
    },
    models: collectModelsFromForm(),
    updatedAt: serverTimestamp(),
  };
}

function populateForm(dress) {
  elements.dressId.value = dress.id;
  elements.dressName.value = dress.name || "";
  elements.dressSize.value = dress.size || "";
  elements.dressCondition.value = dress.condition || "usado";
  elements.dressStatus.value = dress.status || "pendiente";
  elements.dressNotes.value = dress.notes || "";
  elements.photoFront.value = dress.photos?.front || "";
  elements.photoBack.value = dress.photos?.back || "";
  elements.photoDetail.value = dress.photos?.detail || "";

  elements.modelsContainer.innerHTML = "";

  if (dress.models?.length) {
    dress.models.forEach((model) => addModelField(model));
  } else {
    addModelField();
  }
}

function openEditModal(dressId) {
  const dress = dresses.find((item) => item.id === dressId);
  if (!dress) return;

  editingDressId = dressId;
  elements.modalTitle.textContent = "Editar vestido";
  populateForm(dress);
  openModal();
}

async function toggleDressStatus(dressId) {
  const dress = dresses.find((item) => item.id === dressId);
  if (!dress) return;

  let nextStatus = "pendiente";

  if (dress.status === "pendiente") nextStatus = "fotografiado";
  else if (dress.status === "fotografiado") nextStatus = "no-foto";
  else if (dress.status === "no-foto") nextStatus = "pendiente";

  await updateDoc(doc(db, "vestidos", dressId), {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });
}

async function deleteDress(dressId) {
  const confirmed = confirm("¿Seguro que quieres eliminar este vestido?");
  if (!confirmed) return;

  await deleteDoc(doc(db, "vestidos", dressId));
}

async function handleFormSubmit(event) {
  event.preventDefault();

  const formData = getFormData();

  if (!formData.name) {
    alert("Por favor, agrega el nombre del vestido.");
    return;
  }

  if (editingDressId) {
    await updateDoc(doc(db, "vestidos", editingDressId), formData);
  } else {
    formData.createdAt = serverTimestamp();
    await addDoc(dressesCollection, formData);
  }

  closeModal();
}

function handleFilters() {
  renderDresses();
}

function initializeEvents() {
  elements.openFormBtn.addEventListener("click", () => {
    elements.modalTitle.textContent = "Agregar vestido";
    elements.dressForm.reset();
    elements.modelsContainer.innerHTML = "";
    addModelField();
    editingDressId = null;
    openModal();
  });

  elements.closeModalBtn.addEventListener("click", closeModal);
  elements.closeModalOverlay.addEventListener("click", closeModal);
  elements.cancelBtn.addEventListener("click", closeModal);

  elements.addModelBtn.addEventListener("click", () => addModelField());

  elements.dressForm.addEventListener("submit", handleFormSubmit);

  elements.searchInput.addEventListener("input", handleFilters);
  elements.statusFilter.addEventListener("change", handleFilters);
  elements.modelFilter.addEventListener("change", handleFilters);
  elements.sizeFilter.addEventListener("change", handleFilters);

  elements.closeImagePreviewBtn.addEventListener("click", closeImagePreview);
  elements.closeImagePreviewOverlay.addEventListener(
    "click",
    closeImagePreview,
  );

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeImagePreview();
    }
  });
}

function subscribeToDresses() {
  const dressesQuery = query(dressesCollection, orderBy("name"));

  onSnapshot(
    dressesQuery,
    (snapshot) => {
      dresses = snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data(),
      }));

      populateModelFilter();
      updateSummary();
      renderDresses();
    },
    (error) => {
      console.error("Error leyendo Firestore:", error);
      alert(
        "No se pudo conectar con Firestore. Revisa tu configuración y reglas.",
      );
    },
  );
}

function init() {
  initializeEvents();
  addModelField();
  subscribeToDresses();
}

init();
