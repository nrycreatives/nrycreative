import {
  auth,
  hasAdminAccess,
  loadAdminNotifications,
  loadPortfolioContent,
  onAuthStateChanged,
  savePortfolioContent,
  signOut
} from "./firebase-client.js";

onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.replace("admin-login.html");
    return;
  }
  initializeAdmin(user);
});

async function initializeAdmin(user) {
const panelContent = document.querySelector("#panel-content");
const panelTitle = document.querySelector("#panel-title");
const panelEyebrow = document.querySelector("#panel-eyebrow");
const globalStatus = document.querySelector("#global-status");
const navItems = document.querySelectorAll(".nav-item");
const panelNames = {
  projects: ["YOUR WORK", "Projects"],
  notifications: ["RECENT ACTIVITY", "Notifications"],
  profile: ["YOUR BRAND", "Branding & profile"],
  about: ["YOUR STORY", "About"],
  services: ["WHAT YOU OFFER", "Services"],
  approach: ["HOW YOU WORK", "Process"],
  contact: ["SAY HELLO", "Contact & footer"],
  backup: ["KEEP A COPY", "Backup & reset"]
};

let data;
let portfolioLoadError = null;
let activePanel = "projects";
const pendingProjectImages = new WeakMap();
const pendingProfileImages = new WeakMap();
const pendingProfileLogoImages = new WeakMap();
const maxImageBytes = 5 * 1024 * 1024;
const targetImageBytes = 4.5 * 1024 * 1024;

try {
  if (!(await hasAdminAccess(user))) {
    await signOut(auth);
    window.location.replace("admin-login.html?error=not-admin");
    return;
  }
} catch (error) {
  portfolioLoadError = error;
  setStatus(`Administrator access could not be verified: ${error.message}. Editing is disabled until authorization can be confirmed.`, true);
}

if (!portfolioLoadError) {
  try {
    data = await loadPortfolioContent();
  } catch (error) {
    portfolioLoadError = error;
    setStatus(`Neon project content could not be loaded: ${error.message}. Editing is disabled to protect saved projects.`, true);
  }
}

function setStatus(message, isError) {
  globalStatus.textContent = message;
  globalStatus.classList.toggle("status-error", Boolean(isError));
}

function cloneData(value) {
  return JSON.parse(JSON.stringify(value));
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the selected image."));
    reader.readAsDataURL(file);
  });
}

async function compressImageForUpload(file) {
  if (file.size <= maxImageBytes) return file;
  if (file.type === "image/gif") {
    throw new Error("GIFs larger than 5 MB can't be compressed without losing animation. Resize the GIF or choose a smaller file.");
  }
  if (typeof createImageBitmap !== "function") {
    throw new Error("This browser can't automatically compress this image. Choose a smaller image up to 5 MB.");
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch (error) {
    throw new Error(`This image couldn't be decoded for compression: ${error.message}`);
  }

  try {
    const largestSide = Math.max(bitmap.width, bitmap.height);
    if (!largestSide) throw new Error("This image has invalid dimensions.");

    let scale = Math.min(1, 2560 / largestSide);
    let quality = 0.88;
    let compressedBlob;
    const canvas = document.createElement("canvas");

    for (let attempt = 0; attempt < 14; attempt += 1) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser couldn't prepare the image for compression.");
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      compressedBlob = await new Promise((resolve) => {
        canvas.toBlob(resolve, "image/webp", quality);
      });
      if (!compressedBlob) throw new Error("This browser couldn't compress the selected image.");
      if (compressedBlob.type !== "image/webp") {
        throw new Error("This browser can't create optimized WEBP images. Choose a smaller image up to 5 MB.");
      }
      if (compressedBlob.size <= targetImageBytes) return compressedBlob;

      if (quality > 0.62) quality = Math.max(0.62, quality - 0.08);
      else {
        scale *= 0.82;
        quality = 0.82;
      }
    }

    if (compressedBlob.size <= maxImageBytes) return compressedBlob;
    throw new Error("This image couldn't be compressed below the 5 MB upload limit. Choose a smaller image.");
  } finally {
    bitmap.close();
  }
}

function formatImageSize(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function setPath(target, path, value) {
  const keys = path.split(".");
  const lastKey = keys.pop();
  const parent = keys.reduce((node, key) => node[key], target);
  parent[lastKey] = value;
}

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createField(spec, value, extraClass) {
  const wrapper = make("div", `field${spec.full ? " field-full" : ""}${extraClass ? ` ${extraClass}` : ""}`);
  const id = `field-${spec.path.replace(/[^a-z0-9]+/gi, "-")}`;
  const label = make("label", "", spec.label);
  label.htmlFor = id;
  wrapper.append(label);

  let control;
  if (spec.type === "textarea") {
    control = document.createElement("textarea");
    control.rows = spec.rows || 3;
  } else if (spec.type === "select") {
    control = document.createElement("select");
    spec.options.forEach((option) => {
      const optionElement = make("option", "", option.label);
      optionElement.value = option.value;
      control.append(optionElement);
    });
  } else {
    control = document.createElement("input");
    control.type = spec.type || "text";
    if (spec.type === "url") control.placeholder = "https://";
  }
  control.id = id;
  control.name = spec.path;
  control.dataset.path = spec.path;
  control.value = value || "";
  if (spec.placeholder) control.placeholder = spec.placeholder;
  wrapper.append(control);
  if (spec.help) wrapper.append(make("small", "", spec.help));
  return wrapper;
}

function makeSettingsForm(fields, intro, options) {
  const form = make("form", "settings-form");
  form.dataset.settings = options && options.section;
  form.dataset.profileEditor = options && options.profileImage ? "true" : "false";
  if (options && options.heading) form.append(make("h3", "settings-subheading", options.heading));
  if (intro) form.append(make("p", "section-intro", intro));

  const grid = make("div", "field-grid");
  if (options && options.headerLogo) {
    form.dataset.profileLogo = data.profile.logo || "";
    grid.append(profileImageField(form.dataset.profileLogo, "logo"));
  }
  if (options && options.profileImage) {
    form.dataset.profilePhoto = data.profile.photo || "";
    grid.append(profileImageField(form.dataset.profilePhoto, "photo"));
  }
  fields.forEach((field) => {
    const [section, key] = field.path.split(".");
    grid.append(createField(field, data[section][key]));
  });
  form.append(grid);

  if (options && options.repeater) appendRepeater(form, options.repeater);
  const actions = make("div", "form-actions");
  const saveButton = make("button", "button", "Save changes");
  saveButton.type = "submit";
  const status = make("span", "inline-status");
  status.setAttribute("role", "status");
  actions.append(saveButton, status);
  form.append(actions);
  return form;
}

function appendRepeater(form, config) {
  const wrapper = make("section", "repeater");
  const heading = make("div", "repeater-heading");
  heading.append(make("h3", "", config.title));
  const addButton = make("button", "button button-secondary", `+ Add ${config.singular}`);
  addButton.type = "button";
  addButton.dataset.addArray = config.path;
  heading.append(addButton);
  wrapper.append(heading);

  const list = make("div", "repeater-list");
  data[config.section][config.key].forEach((item, index) => {
    const row = make("div", "repeater-item");
    row.append(make("span", "repeater-index", String(index + 1).padStart(2, "0")));
    const fields = make("div", "repeater-fields");
    config.fields.forEach((field) => {
      const spec = { ...field, path: `${config.path}.${index}.${field.key}` };
      fields.append(createField(spec, item[field.key]));
    });
    row.append(fields);
    const removeButton = make("button", "button button-danger", "Remove");
    removeButton.type = "button";
    removeButton.dataset.removeArray = config.path;
    removeButton.dataset.index = String(index);
    row.append(removeButton);
    list.append(row);
  });
  wrapper.append(list);
  form.append(wrapper);
}

const profileFields = [
  { path: "profile.name", label: "Your display name" },
  { path: "profile.email", label: "Contact email", type: "email" },
  { path: "profile.description", label: "Search and share description", type: "textarea", full: true, rows: 2 },
  { path: "profile.availability", label: "Availability note" },
  { path: "profile.heroFirst", label: "Hero headline — first line" },
  { path: "profile.heroSecond", label: "Hero headline — second line" },
  { path: "profile.heroHighlight", label: "Hero highlighted word" },
  { path: "profile.heroLast", label: "Hero headline — last line" },
  { path: "profile.heroIntro", label: "Short bio shown beside your photo", type: "textarea", full: true, rows: 3 }
];

const interfaceFields = [
  { path: "profile.navWork", label: "Navigation — Work" },
  { path: "profile.navAbout", label: "Navigation — About" },
  { path: "profile.navServices", label: "Navigation — Services" },
  { path: "profile.navContact", label: "Navigation — Contact" },
  { path: "profile.navCta", label: "Navigation call to action" },
  { path: "profile.scrollPrompt", label: "Scroll prompt" },
  { path: "profile.exploreWorkLabel", label: "Work link accessibility label", full: true },
  { path: "profile.formNameLabel", label: "Contact form — name label" },
  { path: "profile.formNamePlaceholder", label: "Contact form — name placeholder" },
  { path: "profile.formEmailLabel", label: "Contact form — email label" },
  { path: "profile.formEmailPlaceholder", label: "Contact form — email placeholder" },
  { path: "profile.formMessageLabel", label: "Contact form — message label" },
  { path: "profile.formMessagePlaceholder", label: "Contact form — message placeholder" },
  { path: "profile.formSubmitLabel", label: "Contact form — button" },
  { path: "profile.formHint", label: "Contact form — helper note", full: true },
  { path: "profile.emailLinkLabel", label: "Email link label" },
  { path: "profile.instagramLabel", label: "Instagram link label" },
  { path: "profile.linkedinLabel", label: "LinkedIn link label" },
  { path: "profile.backToTopLabel", label: "Back to top link" },
  { path: "profile.footerCredit", label: "Footer credit" }
];

const workFields = [
  { path: "work.eyebrow", label: "Section label" },
  { path: "work.title", label: "Section title" },
  { path: "work.note", label: "Section introduction", type: "textarea", full: true },
  { path: "work.allLabel", label: "All-projects filter label" },
  { path: "work.emptyLabel", label: "Empty filter message", full: true }
];

const aboutFields = [
  { path: "about.eyebrow", label: "Section label" },
  { path: "about.titleFirst", label: "Heading — first line" },
  { path: "about.titleSecond", label: "Heading — second line" },
  { path: "about.paragraphOne", label: "First paragraph", type: "textarea", full: true },
  { path: "about.paragraphTwo", label: "Second paragraph", type: "textarea", full: true },
  { path: "about.linkText", label: "Link label", full: true }
];

const serviceFields = [
  { path: "services.eyebrow", label: "Section label" },
  { path: "services.titleFirst", label: "Heading — first line" },
  { path: "services.titleSecond", label: "Heading — second line" },
  { path: "services.note", label: "Section introduction", type: "textarea", full: true }
];

const approachFields = [
  { path: "approach.eyebrow", label: "Section label" },
  { path: "approach.titleFirst", label: "Heading — first line" },
  { path: "approach.titleSecond", label: "Heading — second line" },
  { path: "approach.intro", label: "Section introduction", type: "textarea", full: true }
];

const contactFields = [
  { path: "contact.eyebrow", label: "Contact prompt" },
  { path: "contact.titleFirst", label: "Heading — first line" },
  { path: "contact.highlight", label: "Highlighted heading" },
  { path: "contact.description", label: "Contact introduction", type: "textarea", full: true },
  { path: "profile.location", label: "Contact location", help: "Shown in the website's Contact section." },
  { path: "profile.phone", label: "Telephone number", type: "tel", placeholder: "+1 (555) 123-4567", help: "Optional. Shown as a tap-to-call link." },
  { path: "profile.footerLineOne", label: "Footer bio — first line" },
  { path: "profile.footerLineTwo", label: "Footer bio — second line" },
  { path: "contact.footerNote", label: "Footer closing note", full: true },
  { path: "profile.instagram", label: "Instagram URL", type: "url" },
  { path: "profile.linkedin", label: "LinkedIn URL", type: "url" }
];

function renderSettings(panel) {
  const config = {
    profile: {
      fields: profileFields,
      intro: "Upload a logo for the site header and your profile photo, then edit the page title, short bio, and availability shown on your portfolio.",
      extraFields: interfaceFields,
      extraHeading: "Navigation, contact form & small print"
    },
    about: {
      fields: aboutFields,
      intro: "Update the story and supporting text in your about section."
    },
    services: {
      fields: serviceFields,
      intro: "Edit the section heading and manage the services displayed on your portfolio.",
      repeater: {
        section: "services", key: "items", path: "services.items", title: "Services", singular: "service",
        fields: [
          { key: "title", label: "Service name" },
          { key: "description", label: "Description", type: "textarea" },
          { key: "icon", label: "Small icon / symbol" }
        ]
      }
    },
    approach: {
      fields: approachFields,
      intro: "Describe how you work and edit, add, or remove the steps in your process.",
      repeater: {
        section: "approach", key: "steps", path: "approach.steps", title: "Process steps", singular: "step",
        fields: [
          { key: "title", label: "Step title" },
          { key: "description", label: "Description", type: "textarea" }
        ]
      }
    },
    contact: {
      fields: contactFields,
      intro: "Update the email, telephone number, and location shown in this contact section, along with your footer links. The contact email is also used by the portfolio contact form."
    }
  }[panel];
  const forms = [makeSettingsForm(config.fields, config.intro, {
    section: panel,
    repeater: config.repeater,
    heading: config.heading,
    profileImage: panel === "profile",
    headerLogo: panel === "profile"
  })];
  if (config.extraFields) {
    forms.push(makeSettingsForm(config.extraFields, null, { section: panel, heading: config.extraHeading }));
  }
  panelContent.replaceChildren(...forms);
}

function projectField(labelText, key, value, type, full, help) {
  const wrapper = make("div", `project-field${full ? " full" : ""}`);
  const id = `project-${key}-${Math.random().toString(36).slice(2, 8)}`;
  const label = make("label", "", labelText);
  label.htmlFor = id;
  wrapper.append(label);

  let control;
  if (type === "textarea") {
    control = document.createElement("textarea");
    control.rows = key === "headline" ? 2 : 3;
  } else if (type === "select") {
    control = document.createElement("select");
    [
      ["orbit", "Orbit / green"],
      ["sage", "Sage / orange"],
      ["cobalt", "Cobalt / cream"],
      ["coral", "Coral / sun"]
    ].forEach(([optionValue, labelText]) => {
      const option = make("option", "", labelText);
      option.value = optionValue;
      control.append(option);
    });
  } else {
    control = document.createElement("input");
    control.type = type || "text";
    if (type === "url") control.placeholder = "https://";
  }
  control.id = id;
  control.name = key;
  control.value = value || "";
  wrapper.append(control);
  if (help) wrapper.append(make("small", "", help));
  return wrapper;
}

function projectCategoryOptions() {
  const categories = new Map();
  data.work.projects.forEach((project) => {
    String(project.categories || "").split(",").forEach((value) => {
      const category = value.trim();
      if (category && !categories.has(category.toLowerCase())) categories.set(category.toLowerCase(), category);
    });
  });
  return [...categories.values()].sort((a, b) => a.localeCompare(b));
}

function projectCategoriesField(value, availableCategories) {
  const wrapper = make("div", "project-field full project-category-field");
  const label = make("label", "", "Categories");
  label.id = `project-categories-label-${Math.random().toString(36).slice(2, 8)}`;
  const selectedCategories = String(value || "").split(",").map((category) => category.trim()).filter(Boolean);
  const selectedValues = new Set(selectedCategories.map((category) => category.toLowerCase()));
  const dropdown = make("details", "project-category-dropdown");
  dropdown.setAttribute("aria-labelledby", label.id);
  const summary = make("summary", "", selectedCategories.join(", ") || "Choose categories");
  const menu = make("div", "project-category-menu");
  const optionList = make("div", "project-category-options");
  menu.setAttribute("role", "group");
  menu.setAttribute("aria-label", "Available project categories");
  const hiddenInput = document.createElement("input");
  hiddenInput.type = "hidden";
  hiddenInput.name = "categories";
  hiddenInput.value = selectedCategories.join(", ");

  const updateSelection = () => {
    const categories = [...optionList.querySelectorAll(".project-category-option input:checked")].map((checkbox) => checkbox.value);
    hiddenInput.value = categories.join(", ");
    summary.textContent = categories.join(", ") || "Choose categories";
  };

  const appendCategory = (category) => {
    const option = make("label", "project-category-option");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = category;
    checkbox.checked = selectedValues.has(category.toLowerCase());
    checkbox.addEventListener("change", updateSelection);
    option.append(checkbox, document.createTextNode(category));
    optionList.append(option);
    return checkbox;
  };

  const categories = new Map();
  [...availableCategories, ...selectedCategories].forEach((category) => {
    const trimmed = category.trim();
    if (trimmed && !categories.has(trimmed.toLowerCase())) categories.set(trimmed.toLowerCase(), trimmed);
  });
  [...categories.values()].sort((a, b) => a.localeCompare(b)).forEach(appendCategory);

  const addRow = make("div", "project-category-add");
  const newCategoryInput = document.createElement("input");
  newCategoryInput.type = "text";
  newCategoryInput.placeholder = "Add a new category";
  newCategoryInput.setAttribute("aria-label", "Add a new category");
  const addButton = make("button", "button button-secondary", "Add");
  addButton.type = "button";
  const addCategory = () => {
    const category = newCategoryInput.value.trim();
    if (!category) return;
    if (category.includes(",")) {
      newCategoryInput.setCustomValidity("Enter one category at a time; commas separate categories.");
      newCategoryInput.reportValidity();
      return;
    }
    const existing = [...optionList.querySelectorAll(".project-category-option input")].find(
      (checkbox) => checkbox.value.toLowerCase() === category.toLowerCase()
    );
    if (existing) {
      existing.checked = true;
    } else {
      appendCategory(category).checked = true;
    }
    newCategoryInput.value = "";
    updateSelection();
  };
  addButton.addEventListener("click", addCategory);
  newCategoryInput.addEventListener("input", () => newCategoryInput.setCustomValidity(""));
  newCategoryInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addCategory();
    }
  });
  addRow.append(newCategoryInput, addButton);
  menu.append(optionList, addRow);
  dropdown.append(summary, menu);
  wrapper.append(label, dropdown, hiddenInput, make("small", "", "Select one or more categories, or add a new one."));
  return wrapper;
}

function projectImageField(image) {
  const wrapper = make("div", "project-field full project-image-field");
  const id = `project-image-${Math.random().toString(36).slice(2, 8)}`;
  const label = make("label", "", "Project image (optional)");
  label.htmlFor = id;

  const dropzone = make("div", "project-image-dropzone");
  dropzone.dataset.imageDropzone = "true";
  const preview = document.createElement("img");
  preview.className = "project-image-preview";
  preview.alt = "";
  preview.hidden = true;
  const prompt = make("span", "project-image-prompt", "Drop an image here or click to choose from your computer or a synced drive.");
  const input = document.createElement("input");
  input.type = "file";
  input.id = id;
  input.accept = "image/jpeg,image/png,image/webp,image/gif,image/avif";
  input.setAttribute("aria-label", "Choose a project image");
  input.dataset.projectImageFile = "true";
  dropzone.append(preview, prompt, input);

  const note = make("small", "", "JPEG, PNG, WEBP, GIF, or AVIF · 5 MB max. Oversized still images are optimized to WEBP; GIFs over 5 MB must be resized separately.");
  const clearButton = make("button", "button button-secondary project-image-clear", "Remove image");
  clearButton.type = "button";
  clearButton.dataset.clearProjectImage = "true";
  clearButton.hidden = !image;
  const status = make("small", "project-image-status");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const safeImage = getProjectImageUrl(image);
  if (safeImage) {
    preview.src = safeImage;
    preview.hidden = false;
  }

  wrapper.append(label, dropzone, note, clearButton, status);
  return wrapper;
}

function profileImageField(image, slot) {
  const isLogo = slot === "logo";
  const wrapper = make("div", `field field-full profile-image-field${isLogo ? " profile-logo-field" : ""}`);
  const id = `profile-${slot}-file`;
  const labelText = isLogo ? "Header logo" : "Profile photo";
  const label = make("label", "", labelText);
  label.htmlFor = id;

  const dropzone = make("div", "profile-image-dropzone");
  dropzone.dataset.imageDropzone = "profile";
  dropzone.dataset.imageSlot = slot;
  const preview = document.createElement("img");
  preview.className = `profile-image-preview${isLogo ? " profile-logo-preview" : ""}`;
  preview.dataset.imageSlot = slot;
  preview.alt = "";
  preview.hidden = true;
  const prompt = make("span", "profile-image-prompt", `Drop a ${isLogo ? "logo" : "photo"} here or click to choose one.`);
  const input = document.createElement("input");
  input.type = "file";
  input.id = id;
  input.accept = "image/jpeg,image/png,image/webp,image/gif,image/avif";
  input.setAttribute("aria-label", `Choose your ${isLogo ? "header logo" : "profile photo"}`);
  input.dataset.profileImageFile = "true";
  input.dataset.imageSlot = slot;
  dropzone.append(preview, prompt, input);

  const note = make("small", "", "JPEG, PNG, WEBP, GIF, or AVIF · 5 MB max. Oversized still images are optimized to WEBP; GIFs over 5 MB must be resized separately.");
  const clearButton = make("button", "button button-secondary profile-image-clear", `Remove ${isLogo ? "logo" : "photo"}`);
  clearButton.type = "button";
  clearButton.dataset.clearProfileImage = "true";
  clearButton.dataset.imageSlot = slot;
  clearButton.hidden = !image;
  const status = make("small", "profile-image-status");
  status.dataset.imageSlot = slot;
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const safeImage = getProjectImageUrl(image);
  if (safeImage) {
    preview.src = safeImage;
    preview.hidden = false;
  }

  wrapper.append(label, dropzone, note, clearButton, status);
  return wrapper;
}

function getProjectImageUrl(value) {
  if (/^data:image\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value || "")) return value;
  try {
    const url = new URL(value, window.location.href);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

async function selectImageForUpload(file, form, options) {
  const { status, input, preview, clearButton, pendingImages, uploadLabel } = options;
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

  if (!allowedTypes.includes(file.type)) {
    status.textContent = "Choose a JPEG, PNG, WEBP, GIF, or AVIF image.";
    setStatus(status.textContent, true);
    input.value = "";
    return;
  }

  input.disabled = true;
  try {
    if (file.size > maxImageBytes) status.textContent = "Optimizing image to fit the 5 MB upload limit…";
    const uploadImage = await compressImageForUpload(file);
    if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
    const objectUrl = URL.createObjectURL(uploadImage);
    pendingImages.set(form, uploadImage);
    preview.dataset.objectUrl = objectUrl;
    preview.src = objectUrl;
    preview.hidden = false;
    clearButton.hidden = false;

    if (uploadImage !== file) {
      status.textContent = `${file.name} optimized from ${formatImageSize(file.size)} to ${formatImageSize(uploadImage.size)} WEBP. Save to upload.`;
      setStatus(`Image optimized to ${formatImageSize(uploadImage.size)}. Save to upload it.`, false);
    } else {
      status.textContent = `${file.name} selected. Save to upload it.`;
      setStatus(`${uploadLabel} selected. Save to upload it.`, false);
    }
  } catch (error) {
    status.textContent = error.message;
    setStatus(error.message, true);
  } finally {
    input.disabled = false;
    input.value = "";
  }
}

function readProjectImage(file, form) {
  return selectImageForUpload(file, form, {
    status: form.querySelector(".project-image-status"),
    input: form.querySelector("[data-project-image-file]"),
    preview: form.querySelector(".project-image-preview"),
    clearButton: form.querySelector("[data-clear-project-image]"),
    pendingImages: pendingProjectImages,
    uploadLabel: "Image"
  });
}

function readProfileImage(file, form, slot = "photo") {
  const pendingImages = slot === "logo" ? pendingProfileLogoImages : pendingProfileImages;
  return selectImageForUpload(file, form, {
    status: form.querySelector(`.profile-image-status[data-image-slot="${slot}"]`),
    input: form.querySelector(`[data-profile-image-file][data-image-slot="${slot}"]`),
    preview: form.querySelector(`.profile-image-preview[data-image-slot="${slot}"]`),
    clearButton: form.querySelector(`[data-clear-profile-image][data-image-slot="${slot}"]`),
    pendingImages,
    uploadLabel: slot === "logo" ? "Logo" : "Photo"
  });
}

function renderProjects() {
  const toolbar = make("div", "project-toolbar");
  const count = make("span", "project-count", `${data.work.projects.length} PROJECT${data.work.projects.length === 1 ? "" : "S"}`);
  const addButton = make("button", "button", "+ Add project");
  addButton.type = "button";
  addButton.dataset.addProject = "true";
  toolbar.append(count, addButton);

  const list = make("div", "project-list");
  if (!data.work.projects.length) list.append(make("div", "empty-state", "No projects yet. Add your first project above."));
  const availableCategories = projectCategoryOptions();
  data.work.projects.forEach((project, index) => {
    const details = make("details", "project-editor");
    if (index === 0) details.open = true;
    const summary = document.createElement("summary");
    const summaryCopy = make("span", "project-summary-copy");
    summaryCopy.append(make("strong", "", project.title || "Untitled project"));
    summaryCopy.append(make("small", "", `${project.year || "No year"} · ${project.categories || "No categories"}`));
    summary.append(summaryCopy);
    details.append(summary);

    const form = make("form", "project-edit-form");
    form.dataset.projectIndex = String(index);
    form.dataset.projectImage = project.image || "";
    const grid = make("div", "project-field-grid");
    grid.append(
      projectField("Project title", "title", project.title),
      projectField("Year", "year", project.year),
      projectCategoriesField(project.categories, availableCategories),
      projectField("Short description", "summary", project.summary, "text", true),
      projectImageField(project.image)
    );

    const advancedFields = make("details", "project-advanced-settings");
    advancedFields.append(make("summary", "", "Optional display details"));
    const advancedGrid = make("div", "project-field-grid");
    advancedGrid.append(
      projectField("Artwork style", "visual", project.visual, "select"),
      projectField("Artwork headline", "headline", project.headline, "textarea", true),
      projectField("Artwork caption", "badge", project.badge),
      projectField("Artwork tagline", "tagline", project.tagline),
      projectField("Project link (optional)", "link", project.link, "url", true, "Leave blank to link this project to your contact section.")
    );
    advancedFields.append(advancedGrid);
    form.append(grid, advancedFields);

    const actions = make("div", "project-actions");
    const saveButton = make("button", "button", "Save project");
    saveButton.type = "submit";
    actions.append(saveButton);
    if (index > 0) {
      const upButton = make("button", "button button-secondary", "Move up");
      upButton.type = "button";
      upButton.dataset.moveProject = "up";
      actions.append(upButton);
    }
    if (index < data.work.projects.length - 1) {
      const downButton = make("button", "button button-secondary", "Move down");
      downButton.type = "button";
      downButton.dataset.moveProject = "down";
      actions.append(downButton);
    }
    const deleteButton = make("button", "button button-danger", "Delete");
    deleteButton.type = "button";
    deleteButton.dataset.deleteProject = "true";
    actions.append(deleteButton);
    const status = make("span", "inline-status");
    status.setAttribute("role", "status");
    actions.append(status);
    form.append(actions);
    details.append(form);
    list.append(details);
  });
  panelContent.replaceChildren(
    make("p", "section-intro", "Add the title, year, categories, description, and image first. Open Optional display details only when you want to customize the artwork or add a project link."),
    makeSettingsForm(workFields, "Edit the work section heading, introduction, and empty-filter message.", { section: "work", heading: "Work section copy" }),
    toolbar,
    list
  );
}

function renderBackup() {
  const section = make("div", "backup-section");
  section.append(make("p", "section-intro", "Your portfolio content and project images are shared through Neon. Firebase is used only for administrator sign-in. Export a JSON file regularly to keep a portable backup."));

  const grid = make("div", "backup-grid");
  const exportCard = make("article", "backup-card");
  exportCard.append(make("h3", "", "Export a backup"), make("p", "", "Download all current project and site content as a JSON file."));
  const exportButton = make("button", "button", "Download JSON backup");
  exportButton.type = "button";
  exportButton.dataset.export = "true";
  exportCard.append(exportButton);

  const importCard = make("article", "backup-card");
  importCard.append(make("h3", "", "Import a backup"), make("p", "", "Load a portfolio JSON backup. This replaces the content currently stored in this browser."));
  const fileLabel = make("label", "sr-only", "Choose portfolio backup JSON file");
  fileLabel.htmlFor = "backup-file";
  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.id = "backup-file";
  fileInput.accept = ".json,application/json";
  fileInput.dataset.import = "true";
  importCard.append(fileLabel, fileInput);
  grid.append(exportCard, importCard);

  const resetCard = make("article", "backup-card reset-card");
  resetCard.append(make("h3", "", "Restore sample content"), make("p", "", "Replace all edits with the original sample portfolio content. This cannot be undone unless you exported a backup."));
  const resetButton = make("button", "button button-danger", "Restore original content");
  resetButton.type = "button";
  resetButton.dataset.reset = "true";
  resetCard.append(resetButton);
  section.append(grid, resetCard);
  panelContent.replaceChildren(section);
}

function renderNotifications() {
  const section = make("section", "activity-panel");
  section.append(make("p", "section-intro", "See recent project likes, visitor comments and shares, plus newly added projects and services."));
  const toolbar = make("div", "activity-toolbar");
  const status = make("span", "inline-status");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const refreshButton = make("button", "button button-secondary", "Refresh activity");
  refreshButton.type = "button";
  const list = make("div", "notification-list");
  toolbar.append(status, refreshButton);
  section.append(toolbar, list);
  panelContent.replaceChildren(section);

  async function refresh() {
    refreshButton.disabled = true;
    status.textContent = "Loading recent activity…";
    try {
      const result = await loadAdminNotifications();
      if (!panelContent.contains(list)) return;
      list.replaceChildren();
      if (!result.notifications.length) {
        list.append(make("div", "empty-state", "No likes, comments, shares, or new projects and services yet."));
        status.textContent = "You're up to date.";
        return;
      }

      result.notifications.forEach((item) => {
        const card = make("article", `notification-card notification-${item.type}`);
        const header = make("div", "notification-header");
        const labels = {
          like: "LIKE",
          comment: "COMMENT",
          share: "SHARE",
          project: "NEW PROJECT",
          service: "NEW SERVICE"
        };
        const date = new Date(item.createdAt);
        header.append(make("span", "notification-kind", labels[item.type] || "ACTIVITY"));
        const time = make("time", "", Number.isNaN(date.getTime()) ? "" : date.toLocaleString());
        if (!Number.isNaN(date.getTime())) time.dateTime = date.toISOString();
        header.append(time);

        const title = item.projectTitle || item.serviceTitle || "Untitled item";
        let summary;
        if (item.type === "like") summary = `A visitor liked “${title}”.`;
        else if (item.type === "share") summary = `A visitor shared “${title}”.`;
        else if (item.type === "project") summary = `New project added: “${title}”.`;
        else if (item.type === "service") summary = `New service added: “${title}”.`;
        else summary = `${item.displayName || "A visitor"} commented on “${title}”.`;
        card.append(header, make("p", "notification-summary", summary));
        if (item.type === "comment" && item.message) card.append(make("p", "notification-message", item.message));
        list.append(card);
      });
      status.textContent = `${result.notifications.length} recent update${result.notifications.length === 1 ? "" : "s"}.`;
    } catch (error) {
      if (!panelContent.contains(list)) return;
      list.replaceChildren(make("div", "empty-state", `Could not load notifications: ${error.message}`));
      status.textContent = "Activity could not be loaded.";
    } finally {
      refreshButton.disabled = false;
    }
  }

  refreshButton.addEventListener("click", refresh);
  refresh();
}

function renderPanel(panel) {
  activePanel = panel;
  const names = panelNames[panel];
  panelEyebrow.textContent = names[0];
  panelTitle.textContent = names[1];
  navItems.forEach((item) => item.classList.toggle("is-active", item.dataset.panel === panel));
  if (!data) {
    const errorPanel = make("div", "empty-state");
    errorPanel.append(
      make("strong", "", portfolioLoadError && portfolioLoadError.code === "ADMIN_ACCESS_CHECK_FAILED"
        ? "Administrator access could not be verified."
        : "Saved portfolio content is unavailable."),
      make("p", "", `${portfolioLoadError ? portfolioLoadError.message : "The content could not be loaded from Neon."} Editing is disabled so sample or stale content cannot overwrite your projects.`)
    );
    const retryButton = make("button", "button button-secondary",
      portfolioLoadError && portfolioLoadError.code === "PORTFOLIO_NOT_FOUND"
        ? "Initialize from this device"
        : portfolioLoadError && portfolioLoadError.code === "ADMIN_ACCESS_CHECK_FAILED"
          ? "Retry administrator check"
          : "Retry loading saved content");
    retryButton.type = "button";
    retryButton.addEventListener("click", async () => {
      retryButton.disabled = true;
      try {
        if (portfolioLoadError && portfolioLoadError.code === "PORTFOLIO_NOT_FOUND") {
          const cachedContent = window.PortfolioContent.load();
          const projectCount = cachedContent.work.projects.length;
          if (!window.confirm(`Neon has no saved portfolio record. Initialize it with the ${projectCount} project${projectCount === 1 ? "" : "s"} cached on this device? Only do this for a new setup; cached content may be out of date.`)) {
            retryButton.disabled = false;
            return;
          }
          data = await savePortfolioContent(cachedContent);
        } else {
          if (!(await hasAdminAccess(user))) {
            await signOut(auth);
            window.location.replace("admin-login.html?error=not-admin");
            return;
          }
          data = await loadPortfolioContent();
        }
        portfolioLoadError = null;
        setStatus("Portfolio content loaded from Neon.", false);
        renderPanel(activePanel);
      } catch (error) {
        portfolioLoadError = error;
        const status = error.code === "ADMIN_ACCESS_CHECK_FAILED"
          ? "Could not verify administrator access"
          : "Could not load portfolio content from Neon";
        setStatus(`${status}: ${error.message}.`, true);
        renderPanel(activePanel);
      }
    });
    errorPanel.append(retryButton);
    panelContent.replaceChildren(errorPanel);
    return;
  }
  if (panel === "projects") renderProjects();
  else if (panel === "notifications") renderNotifications();
  else if (panel === "backup") renderBackup();
  else renderSettings(panel);
}

async function persist(nextData, statusMessage) {
  if (!data) {
    setStatus("Saving is disabled until the saved portfolio content is loaded from Neon.", true);
    return false;
  }
  try {
    data = await savePortfolioContent(nextData);
    setStatus(statusMessage, false);
    return true;
  } catch (error) {
    setStatus(`Could not save: ${error.message}`, true);
    return false;
  }
}

function collectForm(form, baseData) {
  const nextData = cloneData(baseData);
  form.querySelectorAll("[data-path]").forEach((control) => {
    setPath(nextData, control.dataset.path, control.value.trim());
  });
  return nextData;
}

async function addProject() {
  const nextData = cloneData(data);
  nextData.work.projects.push({
    id: `project-${Date.now()}`,
    title: "New project",
    year: String(new Date().getFullYear()),
    createdAt: new Date().toISOString(),
    categories: "Identity",
    summary: "Project type · Discipline",
    visual: "orbit",
    headline: "YOUR\nPROJECT",
    tagline: "A short project tagline",
    badge: "PROJECT",
    link: "",
    image: ""
  });
  if (await persist(nextData, "Project added. Add its details and save.")) renderProjects();
}

panelContent.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();

  if (form.matches(".settings-form")) {
    const nextData = collectForm(form, data);
    const saveButton = form.querySelector('button[type="submit"]');
    const isProfileForm = form.dataset.profileEditor === "true";
    saveButton.disabled = true;
    try {
      if (isProfileForm) {
        const selectedPhoto = pendingProfileImages.get(form);
        const selectedLogo = pendingProfileLogoImages.get(form);
        nextData.profile.photo = selectedPhoto
          ? await fileToDataUrl(selectedPhoto)
          : form.dataset.profilePhoto || "";
        nextData.profile.logo = selectedLogo
          ? await fileToDataUrl(selectedLogo)
          : form.dataset.profileLogo || "";
      }
      const saved = await persist(nextData, "Changes saved to Neon.");
      if (saved) {
        const status = form.querySelector(".inline-status");
        if (status) status.textContent = "Saved.";
        if (isProfileForm) {
          pendingProfileImages.delete(form);
          pendingProfileLogoImages.delete(form);
          [
            { slot: "photo", field: "photo", label: "Photo", pending: pendingProfileImages },
            { slot: "logo", field: "logo", label: "Logo", pending: pendingProfileLogoImages }
          ].forEach(({ slot, field, label, pending }) => {
            const preview = form.querySelector(`.profile-image-preview[data-image-slot="${slot}"]`);
            if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
            delete preview.dataset.objectUrl;
            const imageUrl = getProjectImageUrl(data.profile[field]);
            preview.hidden = !imageUrl;
            if (imageUrl) preview.src = imageUrl;
            else preview.removeAttribute("src");
            form.dataset[slot === "logo" ? "profileLogo" : "profilePhoto"] = data.profile[field] || "";
            form.querySelector(`[data-clear-profile-image][data-image-slot="${slot}"]`).hidden = !imageUrl;
            form.querySelector(`.profile-image-status[data-image-slot="${slot}"]`).textContent =
              imageUrl ? `${label} saved to Neon.` : `No ${label.toLowerCase()} selected.`;
            pending.delete(form);
          });
        }
      }
    } catch (error) {
      setStatus(`Could not save profile images: ${error.message}`, true);
    } finally {
      saveButton.disabled = false;
    }
    return;
  }

  if (form.matches(".project-edit-form")) {
    const index = Number(form.dataset.projectIndex);
    if (!Number.isInteger(index) || !data.work.projects[index]) return;
    const saveButton = form.querySelector('button[type="submit"]');
    const imageStatus = form.querySelector(".project-image-status");
    saveButton.disabled = true;
    const nextData = cloneData(data);
    const project = nextData.work.projects[index];
    new FormData(form).forEach((value, key) => {
      project[key] = String(value).trim();
    });
    if (!project.id) project.id = `project-${Date.now()}`;
    try {
      const selectedImage = pendingProjectImages.get(form);
      if (selectedImage) {
        imageStatus.textContent = "Preparing image for Neon Object Storage…";
        project.image = await fileToDataUrl(selectedImage);
      } else {
        project.image = form.dataset.projectImage || "";
      }
      const saved = await persist(nextData, "Project saved to Neon.");
      if (saved) {
        pendingProjectImages.delete(form);
        const preview = form.querySelector(".project-image-preview");
        if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
        renderProjects();
        const savedDetails = panelContent.querySelectorAll(".project-editor")[index];
        if (savedDetails) {
          savedDetails.open = true;
          const status = savedDetails.querySelector(".inline-status");
          if (status) status.textContent = "Saved.";
        }
      }
    } catch (error) {
      setStatus(`Could not upload project image: ${error.message}`, true);
      imageStatus.textContent = error.message;
    } finally {
      saveButton.disabled = false;
    }
  }
});

panelContent.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  if (button.dataset.clearProjectImage) {
    const form = button.closest(".project-edit-form");
    form.dataset.projectImage = "";
    pendingProjectImages.delete(form);
    const preview = form.querySelector(".project-image-preview");
    if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
    delete preview.dataset.objectUrl;
    preview.removeAttribute("src");
    preview.hidden = true;
    button.hidden = true;
    form.querySelector(".project-image-status").textContent = "Image removed. Save the project to keep this change.";
    setStatus("Image removed. Save the project to keep this change.", false);
    return;
  }

  if (button.dataset.clearProfileImage) {
    const form = button.closest(".settings-form");
    const slot = button.dataset.imageSlot || "photo";
    const isLogo = slot === "logo";
    form.dataset[isLogo ? "profileLogo" : "profilePhoto"] = "";
    const pendingImages = isLogo ? pendingProfileLogoImages : pendingProfileImages;
    pendingImages.delete(form);
    const preview = form.querySelector(`.profile-image-preview[data-image-slot="${slot}"]`);
    if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
    delete preview.dataset.objectUrl;
    preview.removeAttribute("src");
    preview.hidden = true;
    button.hidden = true;
    const status = form.querySelector(`.profile-image-status[data-image-slot="${slot}"]`);
    status.textContent = `${isLogo ? "Logo" : "Photo"} removed. Save changes to keep this change.`;
    setStatus(status.textContent, false);
    return;
  }

  if (button.dataset.addProject) {
    await addProject();
    return;
  }

  if (button.dataset.deleteProject) {
    const form = button.closest(".project-edit-form");
    const index = Number(form.dataset.projectIndex);
    const title = data.work.projects[index] && data.work.projects[index].title;
    if (!window.confirm(`Delete "${title || "this project"}"? This cannot be undone.`)) return;
    const nextData = cloneData(data);
    nextData.work.projects.splice(index, 1);
    if (await persist(nextData, "Project deleted.")) renderProjects();
    return;
  }

  if (button.dataset.moveProject) {
    const form = button.closest(".project-edit-form");
    const index = Number(form.dataset.projectIndex);
    const nextData = collectForm(form, data);
    const targetIndex = button.dataset.moveProject === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= nextData.work.projects.length) return;
    [nextData.work.projects[index], nextData.work.projects[targetIndex]] =
      [nextData.work.projects[targetIndex], nextData.work.projects[index]];
    if (await persist(nextData, "Project order updated.")) renderProjects();
    return;
  }

  if (button.dataset.addArray) {
    const form = button.closest(".settings-form");
    const nextData = collectForm(form, data);
    const [section, key] = button.dataset.addArray.split(".");
    const isService = section === "services";
    nextData[section][key].push(isService
      ? {
          id: `service-${Date.now()}`,
          createdAt: new Date().toISOString(),
          title: "New service",
          description: "Describe this service.",
          icon: "✳"
        }
      : { title: "New step", description: "Describe this step." });
    if (await persist(nextData, "Item added. Edit the new entry and save.")) renderSettings(activePanel);
    return;
  }

  if (button.dataset.removeArray) {
    const form = button.closest(".settings-form");
    const nextData = collectForm(form, data);
    const [section, key] = button.dataset.removeArray.split(".");
    const index = Number(button.dataset.index);
    if (!window.confirm("Remove this item?")) return;
    nextData[section][key].splice(index, 1);
    if (await persist(nextData, "Item removed.")) renderSettings(activePanel);
    return;
  }

  if (button.dataset.export) {
    try {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `portfolio-content-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setStatus("Backup downloaded.", false);
    } catch (error) {
      setStatus(`Could not export backup: ${error.message}`, true);
    }
    return;
  }

  if (button.dataset.reset) {
    if (!window.confirm("Restore all sample content? Export a backup first if you may want your edits later.")) return;
    const defaults = cloneData(window.PortfolioContent.defaults);
    if (await persist(defaults, "Original sample content restored.")) renderPanel("projects");
  }
});

panelContent.addEventListener("change", async (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  if (input.matches("[data-profile-image-file]")) {
    const file = input.files && input.files[0];
    if (file) await readProfileImage(file, input.closest(".settings-form"), input.dataset.imageSlot || "photo");
    return;
  }
  if (input.matches("[data-project-image-file]")) {
    const file = input.files && input.files[0];
    if (file) await readProjectImage(file, input.closest(".project-edit-form"));
    return;
  }
  if (!input.matches("[data-import]")) return;
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    window.PortfolioContent.validate(parsed);
    if (!window.confirm("Import this backup and replace the content currently stored in this browser?")) {
      input.value = "";
      return;
    }
    if (await persist(parsed, "Backup imported to Neon.")) renderPanel(activePanel === "backup" ? "projects" : activePanel);
  } catch (error) {
    setStatus(`Could not import backup: ${error.message}`, true);
  }
  input.value = "";
});

panelContent.addEventListener("dragover", (event) => {
  const dropzone = event.target.closest("[data-image-dropzone]");
  if (!dropzone) return;
  event.preventDefault();
  dropzone.classList.add("is-dragging");
});

panelContent.addEventListener("dragleave", (event) => {
  const dropzone = event.target.closest("[data-image-dropzone]");
  if (dropzone && !dropzone.contains(event.relatedTarget)) dropzone.classList.remove("is-dragging");
});

panelContent.addEventListener("drop", async (event) => {
  const dropzone = event.target.closest("[data-image-dropzone]");
  if (!dropzone) return;
  event.preventDefault();
  dropzone.classList.remove("is-dragging");
  const file = event.dataTransfer.files && event.dataTransfer.files[0];
  if (file) {
    if (dropzone.dataset.imageDropzone === "profile") {
      await readProfileImage(file, dropzone.closest(".settings-form"), dropzone.dataset.imageSlot || "photo");
    } else {
      await readProjectImage(file, dropzone.closest(".project-edit-form"));
    }
  }
});

navItems.forEach((item) => {
  item.addEventListener("click", () => renderPanel(item.dataset.panel));
});

document.querySelector("[data-open-profile]").addEventListener("click", () => renderPanel("profile"));

window.addEventListener("storage", (event) => {
  if (event.key !== "henry-portfolio-content-v1") return;
  if (!data) return;
  try {
    data = window.PortfolioContent.load();
    setStatus("Updated from another tab.", false);
    renderPanel(activePanel);
  } catch (error) {
    setStatus(`Could not reload content: ${error.message}`, true);
  }
});

renderPanel("projects");

document.querySelector("#logout-button").addEventListener("click", async () => {
  try {
    await signOut(auth);
    window.location.replace("admin-login.html");
  } catch (error) {
    setStatus(`Could not sign out: ${error.message}`, true);
  }
});
}
