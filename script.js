import { loadPortfolioContent } from "./firebase-client.js";

document.documentElement.classList.add("js");

const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");
const projectGrid = document.querySelector(".project-grid");
const filterContainer = document.querySelector(".work-filters");
const emptyMessage = document.querySelector(".filter-empty");
let revealObserver = null;
let portfolioData = window.PortfolioContent.load();

function closeMenu() {
  if (!menuToggle || !navLinks) return;
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Open menu");
  navLinks.classList.remove("is-open");
}

if (menuToggle && navLinks) {
  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "Open menu" : "Close menu");
    navLinks.classList.toggle("is-open", !isOpen);
  });
  navLinks.querySelectorAll("a").forEach((link) => link.addEventListener("click", closeMenu));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });
}

function getPath(source, path) {
  return path.split(".").reduce((value, key) => value[key], source);
}

function setContent(data) {
  document.querySelectorAll("[data-content]").forEach((element) => {
    element.textContent = getPath(data, element.dataset.content);
  });
  document.querySelectorAll("[data-link]").forEach((element) => {
    const value = getPath(data, element.dataset.link);
    element.href = element.dataset.link === "profile.email" ? `mailto:${value}` : safeUrl(value) || "#";
  });
  document.querySelectorAll("[data-placeholder]").forEach((element) => {
    element.placeholder = getPath(data, element.dataset.placeholder);
  });
  document.querySelectorAll("[data-aria-label]").forEach((element) => {
    element.setAttribute("aria-label", getPath(data, element.dataset.ariaLabel));
  });

  document.title = `${data.profile.name} — Designer & Digital Creative`;
  document.querySelector('meta[name="description"]').content = data.profile.description;
  document.querySelector(".contact-email").href = `mailto:${data.profile.email}`;
  document.querySelector(".contact-form").dataset.recipient = data.profile.email;
}

function safeUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value, window.location.href);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function categoriesFor(project) {
  return project.categories.split(",").map((category) => category.trim()).filter(Boolean);
}

function makeProjectVisual(project) {
  const visual = makeElement("a", `project-visual visual-${project.visual}`);
  const link = safeUrl(project.link);
  visual.href = link || "#contact";
  visual.setAttribute("aria-label", project.title ? `View ${project.title} project` : "View project");
  if (link) {
    visual.target = "_blank";
    visual.rel = "noreferrer";
  }

  const image = safeProjectImage(project.image);
  if (image) {
    visual.style.backgroundImage = `url("${image}")`;
    visual.style.backgroundPosition = "center";
    visual.style.backgroundSize = "cover";
    visual.classList.add("visual-image");
  } else {
    if (project.visual === "orbit") {
      visual.append(makeElement("span", "form-mark", project.headline));
      visual.append(makeElement("span", "form-oval"), makeElement("span", "form-oval form-oval-two"));
    } else if (project.visual === "sage") {
      visual.append(makeElement("span", "sora-sun"), makeElement("span", "sora-word", project.headline));
      const card = makeElement("span", "sora-card");
      card.append(makeElement("span", "", project.badge), makeElement("span", "sora-card-icon", "↗"));
      visual.append(card);
    } else if (project.visual === "cobalt") {
      visual.append(makeElement("span", "sunday-type", project.headline));
      visual.append(makeElement("span", "sunday-stamp", project.badge));
      visual.append(makeElement("span", "sunday-strip", `${project.title}   ${project.title}   ${project.title}`));
    } else if (project.visual === "coral") {
      visual.append(makeElement("span", "ground-sun"), makeElement("span", "ground-type", project.headline));
      visual.append(makeElement("span", "ground-line"), makeElement("span", "ground-label", project.badge));
    }
  }

  visual.append(makeElement("span", "visual-caption", `${project.badge || project.title} / ${project.year}`));
  visual.append(makeElement("span", "visual-bottom", project.tagline));
  return visual;
}

function safeProjectImage(value) {
  if (/^data:image\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value || "")) return value;
  return safeUrl(value);
}

function renderFilters(projects) {
  if (!filterContainer) return;
  const categories = [...new Set(projects.flatMap(categoriesFor))];
  filterContainer.replaceChildren();

  const allButton = makeElement("button", "filter-button is-active", portfolioData.work.allLabel);
  allButton.type = "button";
  allButton.dataset.filter = "all";
  allButton.setAttribute("aria-pressed", "true");
  allButton.append(makeElement("span", "", String(projects.length).padStart(2, "0")));
  filterContainer.append(allButton);

  categories.forEach((category) => {
    const button = makeElement("button", "filter-button", category);
    button.type = "button";
    button.dataset.filter = category.toLowerCase();
    button.setAttribute("aria-pressed", "false");
    filterContainer.append(button);
  });

  filterContainer.querySelectorAll(".filter-button").forEach((button) => {
    button.addEventListener("click", () => {
      filterContainer.querySelectorAll(".filter-button").forEach((filterButton) => {
        const active = filterButton === button;
        filterButton.classList.toggle("is-active", active);
        filterButton.setAttribute("aria-pressed", String(active));
      });

      let visibleCount = 0;
      projectGrid.querySelectorAll(".project-card").forEach((card) => {
        const matches = button.dataset.filter === "all" ||
          card.dataset.categories.split("|").includes(button.dataset.filter);
        card.hidden = !matches;
        if (matches) visibleCount += 1;
      });
      if (emptyMessage) emptyMessage.hidden = visibleCount > 0;
    });
  });
}

function observeReveals() {
  const targets = document.querySelectorAll(
    ".section-heading, .project-card, .about-copy, .service-row, .approach-steps article, .contact-form"
  );
  targets.forEach((target) => target.classList.add("reveal"));
  if (!("IntersectionObserver" in window)) {
    targets.forEach((target) => target.classList.add("is-visible"));
    return;
  }
  if (!revealObserver) {
    revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12 });
  }
  targets.forEach((target) => {
    if (!target.classList.contains("is-visible")) revealObserver.observe(target);
  });
}

function renderProjects(data) {
  if (!projectGrid) return;
  projectGrid.replaceChildren();
  const projects = data.work.projects
    .map((project, index) => ({ project, index }))
    .sort((a, b) => {
      const yearA = Number.parseInt(a.project.year, 10);
      const yearB = Number.parseInt(b.project.year, 10);
      const yearDelta = (Number.isFinite(yearB) ? yearB : 0) - (Number.isFinite(yearA) ? yearA : 0);
      if (yearDelta) return yearDelta;

      const createdA = Date.parse(a.project.createdAt || "") || 0;
      const createdB = Date.parse(b.project.createdAt || "") || 0;
      return createdB - createdA || a.index - b.index;
    })
    .map(({ project }) => project);

  projects.forEach((project, index) => {
    const card = makeElement("article", `project-card${index % 3 === 0 ? " project-large" : ""}`);
    card.dataset.categories = categoriesFor(project).map((category) => category.toLowerCase()).join("|");
    card.append(makeProjectVisual(project));
    const info = makeElement("div", "project-info");
    const details = makeElement("div");
    details.append(makeElement("h3", "", project.title), makeElement("p", "", project.summary));
    info.append(details, makeElement("span", "project-arrow", "↗"));
    card.append(info);
    projectGrid.append(card);
  });
  renderFilters(projects);
  if (emptyMessage) emptyMessage.hidden = projects.length > 0;
  observeReveals();
}

function renderServices(data) {
  const list = document.querySelector(".service-list");
  if (!list) return;
  list.replaceChildren();
  data.services.items.forEach((service, index) => {
    const row = makeElement("article", "service-row");
    row.append(makeElement("span", "service-number", String(index + 1).padStart(2, "0")));
    row.append(makeElement("h3", "", service.title));
    row.append(makeElement("p", "", service.description));
    const icon = makeElement("span", "service-icon", service.icon);
    icon.setAttribute("aria-hidden", "true");
    row.append(icon);
    list.append(row);
  });
}

function renderApproach(data) {
  const list = document.querySelector(".approach-steps");
  if (!list) return;
  list.replaceChildren();
  data.approach.steps.forEach((step, index) => {
    const article = makeElement("article");
    article.append(makeElement("span", "", String(index + 1).padStart(2, "0")));
    const detail = makeElement("div");
    detail.append(makeElement("h3", "", step.title), makeElement("p", "", step.description));
    article.append(detail);
    list.append(article);
  });
}

function render(data) {
  portfolioData = data;
  setContent(data);
  renderProjects(data);
  renderServices(data);
  renderApproach(data);
}

render(portfolioData);

window.addEventListener("portfolio-content-updated", (event) => render(event.detail));
window.addEventListener("storage", (event) => {
  if (event.key !== "henry-portfolio-content-v1") return;
  render(window.PortfolioContent.load());
});
loadPortfolioContent().catch((error) => {
  console.error("Could not load portfolio content from Firebase.", error);
});

const contactForm = document.querySelector("#contact-form");
const formNote = document.querySelector("#form-note");

if (contactForm) {
  contactForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!contactForm.reportValidity()) return;

    const formData = new FormData(contactForm);
    const name = String(formData.get("name")).trim();
    const email = String(formData.get("email")).trim();
    const message = String(formData.get("message")).trim();
    const subject = encodeURIComponent(`Portfolio enquiry from ${name}`);
    const body = encodeURIComponent(`${message}\n\nFrom: ${name}\nEmail: ${email}`);
    if (formNote) formNote.textContent = "Your email app should open with your message ready to send.";
    window.location.href = `mailto:${portfolioData.profile.email}?subject=${subject}&body=${body}`;
  });
}

const year = document.querySelector("#current-year");
if (year) year.textContent = String(new Date().getFullYear());
