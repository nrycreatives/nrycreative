import { loadPortfolioContent } from "./firebase-client.js";

document.documentElement.classList.add("js");

const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");
const projectGrid = document.querySelector(".project-grid");
const filterContainer = document.querySelector(".work-filters");
const emptyMessage = document.querySelector(".filter-empty");
const projectSearch = document.querySelector("#project-search");
const projectSearchResults = document.querySelector("#project-search-results");
const projectSort = document.querySelector("#project-sort");
const filterToggle = document.querySelector("#project-filter-toggle");
const projectPage = document.querySelector("#project-page");
const neonProjectsUrl = "https://br-snowy-thunder-blz204d0-projects.compute.c-17.us-east-1.aws.neon.tech";
const interactionVisitorKey = "henry-project-visitor-id";
const visitorNotificationsSeenKey = "henry-portfolio-notifications-seen-v1";
const visitorNotifications = document.querySelector("#visitor-notifications");
const visitorNotificationToggle = document.querySelector("#visitor-notification-toggle");
const visitorNotificationPanel = document.querySelector("#visitor-notification-panel");
const visitorNotificationCount = document.querySelector("#visitor-notification-count");
const visitorNotificationList = document.querySelector("#visitor-notification-list");
let revealObserver = null;
let portfolioData = window.PortfolioContent.load();
let interactionVisitorId;
let projectInteractionsRequest;
let activeProjectFilter = "all";
let visitorUpdates = [];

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

function closeVisitorNotifications() {
  if (!visitorNotificationToggle || !visitorNotificationPanel) return;
  visitorNotificationToggle.setAttribute("aria-expanded", "false");
  visitorNotificationPanel.hidden = true;
}

if (visitorNotifications && visitorNotificationToggle && visitorNotificationPanel && visitorNotificationList) {
  visitorNotificationToggle.addEventListener("click", () => {
    const opening = visitorNotificationPanel.hidden;
    visitorNotificationPanel.hidden = !opening;
    visitorNotificationToggle.setAttribute("aria-expanded", String(opening));
    if (opening) markVisitorUpdatesSeen();
  });
  visitorNotificationList.addEventListener("click", (event) => {
    if (event.target.closest("a")) closeVisitorNotifications();
  });
  document.addEventListener("click", (event) => {
    if (!visitorNotifications.contains(event.target)) closeVisitorNotifications();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeVisitorNotifications();
  });
}

function getPath(source, path) {
  return path.split(".").reduce((value, key) => value[key], source);
}

function getVisitorUpdates(data) {
  const updates = [];
  const addUpdate = (type, item) => {
    const createdAt = new Date(item.createdAt || "");
    if (!item.id || !Number.isFinite(createdAt.getTime())) return;
    updates.push({
      key: `${type}:${item.id}:${createdAt.toISOString()}`,
      type,
      title: item.title || (type === "project" ? "New project" : "New service"),
      href: type === "project" ? `#project/${encodeURIComponent(item.id)}` : "#services",
      createdAt
    });
  };
  data.work.projects.forEach((project) => addUpdate("project", project));
  data.services.items.forEach((service) => addUpdate("service", service));
  return updates.sort((a, b) => b.createdAt - a.createdAt).slice(0, 20);
}

function getSeenVisitorUpdateKeys() {
  try {
    const stored = window.localStorage.getItem(visitorNotificationsSeenKey);
    const parsed = stored ? JSON.parse(stored) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((key) => typeof key === "string") : []);
  } catch (error) {
    console.warn("Could not read which portfolio updates were seen.", error);
    return new Set();
  }
}

function markVisitorUpdatesSeen() {
  const seen = getSeenVisitorUpdateKeys();
  visitorUpdates.forEach((update) => seen.add(update.key));
  try {
    window.localStorage.setItem(visitorNotificationsSeenKey, JSON.stringify(Array.from(seen).slice(-100)));
  } catch (error) {
    console.warn("Could not save seen portfolio updates.", error);
  }
  renderVisitorNotifications(portfolioData);
}

function renderVisitorNotifications(data) {
  if (!visitorNotificationToggle || !visitorNotificationPanel || !visitorNotificationCount || !visitorNotificationList) return;
  visitorUpdates = getVisitorUpdates(data);
  const seen = getSeenVisitorUpdateKeys();
  const unreadCount = visitorUpdates.filter((update) => !seen.has(update.key)).length;
  visitorNotificationCount.textContent = unreadCount > 9 ? "9+" : String(unreadCount);
  visitorNotificationCount.hidden = unreadCount === 0;
  visitorNotificationToggle.setAttribute("aria-label", unreadCount
    ? `Portfolio updates, ${unreadCount} new`
    : "Portfolio updates");
  visitorNotificationList.replaceChildren();

  if (!visitorUpdates.length) {
    visitorNotificationList.append(makeElement("p", "visitor-notification-empty", "No new project or service updates yet."));
    return;
  }

  visitorUpdates.forEach((update) => {
    const link = makeElement("a", `visitor-notification-item${seen.has(update.key) ? "" : " is-unread"}`);
    link.href = update.href;
    const heading = makeElement("span", "visitor-notification-title", update.title);
    const kind = makeElement("span", "visitor-notification-kind", update.type === "project" ? "NEW PROJECT" : "NEW SERVICE");
    const date = makeElement("time", "visitor-notification-date", update.createdAt.toLocaleDateString());
    date.dateTime = update.createdAt.toISOString();
    link.append(kind, heading, date);
    visitorNotificationList.append(link);
  });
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

  const profilePhoto = document.querySelector("#profile-photo");
  const profilePhotoPlaceholder = document.querySelector("#profile-photo-placeholder");
  const profilePhotoUrl = safeImageUrl(data.profile.photo);
  profilePhoto.alt = `Portrait of ${data.profile.name}`;
  profilePhoto.hidden = !profilePhotoUrl;
  profilePhotoPlaceholder.hidden = Boolean(profilePhotoUrl);
  profilePhotoPlaceholder.textContent = data.profile.name.trim().charAt(0).toUpperCase() || "H";
  if (profilePhotoUrl) profilePhoto.src = profilePhotoUrl;
  else profilePhoto.removeAttribute("src");

  const siteLogo = document.querySelector("#site-logo");
  const siteLogoUrl = safeImageUrl(data.profile.logo);
  siteLogo.hidden = !siteLogoUrl;
  if (siteLogoUrl) siteLogo.src = siteLogoUrl;
  else siteLogo.removeAttribute("src");

  document.title = `${data.profile.name} — Designer & Digital Creative`;
  document.querySelector('meta[name="description"]').content = data.profile.description;
  document.querySelector(".contact-email").href = `mailto:${data.profile.email}`;
  document.querySelector(".contact-form").dataset.recipient = data.profile.email;
  const phone = data.profile.phone.trim();
  const phoneLink = document.querySelector("#contact-phone");
  const phoneHref = /^\+?[\d\s().-]+$/.test(phone) && /\d/.test(phone)
    ? `tel:${phone.replace(/[^\d+]/g, "")}`
    : "";
  phoneLink.hidden = !phoneHref;
  if (phoneHref) phoneLink.href = phoneHref;
  else phoneLink.removeAttribute("href");
  document.querySelector("#contact-location").hidden = !data.profile.location.trim();
  renderVisitorNotifications(data);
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

function getInteractionVisitorId() {
  if (interactionVisitorId) return interactionVisitorId;
  try {
    interactionVisitorId = window.localStorage.getItem(interactionVisitorKey);
    if (!interactionVisitorId) {
      interactionVisitorId = window.crypto.randomUUID();
      window.localStorage.setItem(interactionVisitorKey, interactionVisitorId);
    }
    return interactionVisitorId;
  } catch {
    throw new Error("Browser storage is required for likes and comments.");
  }
}

async function requestProjectInteraction(path, options) {
  const response = await fetch(`${neonProjectsUrl}${path}`, options);
  if (!response.ok) {
    let message = `Project interactions returned HTTP ${response.status}.`;
    try {
      const body = await response.json();
      if (body.error) message = body.error;
    } catch {}
    throw new Error(message);
  }
  return response.json();
}

function renderProjectComments(container, comments) {
  container.replaceChildren();
  if (!comments.length) {
    container.append(makeElement("p", "project-comments-empty", "Be the first to comment."));
    return;
  }
  comments.forEach((comment) => {
    const article = makeElement("article", "project-comment");
    const header = makeElement("div", "project-comment-header");
    header.append(makeElement("strong", "", comment.displayName));
    const date = new Date(comment.createdAt);
    if (Number.isFinite(date.getTime())) {
      const time = makeElement("time", "", date.toLocaleDateString());
      time.dateTime = date.toISOString();
      header.append(time);
    }
    article.append(header, makeElement("p", "", comment.message));
    container.append(article);
  });
}

function makeProjectActionIcon(type) {
  const namespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(namespace, "svg");
  icon.setAttribute("class", `project-action-icon project-action-icon-${type}`);
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");

  if (type === "share") {
    const connections = document.createElementNS(namespace, "path");
    connections.setAttribute("d", "M6 12 18 5M6 12l12 7");
    icon.append(connections);
    [[6, 12], [18, 5], [18, 19]].forEach(([cx, cy]) => {
      const point = document.createElementNS(namespace, "circle");
      point.setAttribute("cx", String(cx));
      point.setAttribute("cy", String(cy));
      point.setAttribute("r", "3");
      icon.append(point);
    });
  } else {
    const shape = document.createElementNS(namespace, "path");
    const path = type === "like"
      ? "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"
      : "M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6a7.5 7.5 0 1 1 17-3.5Z";
    shape.setAttribute("d", path);
    icon.append(shape);
  }

  return icon;
}

function createProjectInteractions(project, interactionsRequest, visitorId) {
  const section = makeElement("section", "project-community");
  section.setAttribute("aria-label", `${project.title} likes and comments`);
  const actions = makeElement("div", "project-community-actions");
  const likeButton = makeElement("button", "project-like-button");
  likeButton.type = "button";
  likeButton.disabled = true;
  likeButton.setAttribute("aria-pressed", "false");
  const heart = makeProjectActionIcon("like");
  const likeText = makeElement("span", "visually-hidden", "Like");
  const likeCount = makeElement("span", "project-like-count", "—");
  likeButton.append(heart, likeText, likeCount);

  const shareButton = makeElement("button", "project-share-button");
  shareButton.type = "button";
  shareButton.append(makeProjectActionIcon("share"), makeElement("span", "visually-hidden", "Share project"));

  const status = makeElement("p", "project-community-status");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const commentsDetails = document.createElement("details");
  commentsDetails.className = "project-comments-details";
  const commentsSummary = document.createElement("summary");
  const commentsIcon = makeProjectActionIcon("comment");
  const commentsText = makeElement("span", "visually-hidden", "Show comments");
  const commentCount = makeElement("span", "project-comments-count", "0");
  commentsSummary.append(commentsIcon, commentsText, commentCount);
  commentsDetails.append(commentsSummary);
  commentsDetails.addEventListener("toggle", () => {
    commentsText.textContent = commentsDetails.open ? "Hide comments" : "Show comments";
  });
  const commentsList = makeElement("div", "project-comments-list");
  const form = makeElement("form", "project-comment-form");
  const nameLabel = makeElement("label", "", "Your name");
  const nameInput = makeElement("input", "project-comment-name");
  nameInput.type = "text";
  nameInput.name = "displayName";
  nameInput.placeholder = "Name";
  nameInput.autocomplete = "nickname";
  nameInput.required = true;
  nameInput.maxLength = 40;
  const commentLabel = makeElement("label", "", "Your comment");
  const commentInput = makeElement("textarea", "project-comment-message");
  commentInput.name = "message";
  commentInput.placeholder = "Add a comment…";
  commentInput.required = true;
  commentInput.maxLength = 500;
  commentInput.rows = 3;
  const submitButton = makeElement("button", "project-comment-submit", "Post comment");
  submitButton.type = "submit";
  nameLabel.append(nameInput);
  commentLabel.append(commentInput);
  form.append(nameLabel, commentLabel, submitButton);
  commentsDetails.append(commentsList, form);
  actions.append(likeButton, commentsDetails, shareButton);
  section.append(actions, status);

  let liked = false;
  let comments = [];
  if (interactionsRequest) {
    interactionsRequest.then((result) => {
      const projectStats = result[project.id];
      if (!projectStats) throw new Error("No interaction data was returned for this project.");
      liked = projectStats.liked;
      likeButton.setAttribute("aria-pressed", String(liked));
      likeButton.classList.toggle("is-liked", liked);
      likeText.textContent = liked ? "Liked" : "Like";
      likeCount.textContent = String(projectStats.likeCount);
      likeButton.disabled = false;
      comments = projectStats.comments;
      commentCount.textContent = String(comments.length);
      renderProjectComments(commentsList, comments);
    }).catch((error) => {
      console.error(`Could not load interactions for ${project.title}.`, error);
      likeCount.textContent = "!";
      status.textContent = "Could not load likes and comments. Please try again later.";
    });
  }

  likeButton.addEventListener("click", async () => {
    likeButton.disabled = true;
    status.textContent = "";
    try {
      const result = await requestProjectInteraction(`/projects/${encodeURIComponent(project.id)}/like`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId, liked: !liked })
      });
      liked = result.liked;
      likeButton.setAttribute("aria-pressed", String(liked));
      likeButton.classList.toggle("is-liked", liked);
      likeText.textContent = liked ? "Liked" : "Like";
      likeCount.textContent = String(result.likeCount);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      likeButton.disabled = false;
    }
  });

  shareButton.addEventListener("click", async () => {
    const shareUrl = new URL(window.location.href);
    shareUrl.hash = projectHash(project);
    const shareData = { title: project.title, text: `Check out ${project.title}`, url: shareUrl.href };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        status.textContent = "Project shared.";
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl.href);
        status.textContent = "Project link copied.";
      } else {
        throw new Error("Sharing is not available in this browser.");
      }
    } catch (error) {
      if (error.name !== "AbortError") status.textContent = error.message || "Could not share this project.";
      return;
    }

    try {
      await requestProjectInteraction(`/projects/${encodeURIComponent(project.id)}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId })
      });
    } catch (error) {
      console.error(`Could not record sharing for ${project.title}.`, error);
      status.textContent = "Shared, but the activity could not be recorded.";
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    submitButton.disabled = true;
    status.textContent = "";
    const formData = new FormData(form);
    try {
      const comment = await requestProjectInteraction(`/projects/${encodeURIComponent(project.id)}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitorId,
          displayName: String(formData.get("displayName")).trim(),
          message: String(formData.get("message")).trim()
        })
      });
      comments = [comment, ...comments].slice(0, 20);
      commentCount.textContent = String(comments.length);
      commentsDetails.open = true;
      renderProjectComments(commentsList, comments);
      commentInput.value = "";
      status.textContent = "Your comment has been posted.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      submitButton.disabled = false;
    }
  });

  return section;
}

function categoriesFor(project) {
  return project.categories.split(",").map((category) => category.trim()).filter(Boolean);
}

function projectHash(project) {
  return `#project/${encodeURIComponent(project.id)}`;
}

function makeProjectVisual(project) {
  const visual = makeElement("a", `project-visual visual-${project.visual}`);
  visual.href = projectHash(project);
  visual.setAttribute("aria-label", project.title ? `View ${project.title} project details` : "View project details");
  addProjectArtworkContent(visual, project, false);
  return visual;
}

function makeProjectDetailArtwork(project) {
  const artwork = makeElement("div", `project-detail-artwork visual-${project.visual}`);
  addProjectArtworkContent(artwork, project, true);
  return artwork;
}

function addProjectArtworkContent(visual, project, detail) {
  const image = safeImageUrl(project.image);
  if (image) {
    visual.classList.add("visual-image");
    if (detail) {
      const photo = makeElement("img", "project-detail-photo");
      photo.src = image;
      photo.alt = `${project.title} project artwork`;
      visual.append(photo);
    } else {
      visual.style.backgroundImage = `url("${image}")`;
      visual.style.backgroundPosition = "center";
      visual.style.backgroundSize = "cover";
    }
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

  if (!detail || !image) {
    visual.append(makeElement("span", "visual-caption", `${project.badge || project.title} / ${project.year}`));
    visual.append(makeElement("span", "visual-bottom", project.tagline));
  }
}

function safeImageUrl(value) {
  if (/^data:image\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value || "")) return value;
  return safeUrl(value);
}

function renderFilters(projects) {
  if (!filterContainer) return;
  activeProjectFilter = "all";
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
      activeProjectFilter = button.dataset.filter;
      updateProjectResults();
    });
  });
}

function renderProjectSearchResults(searchTerms, matchingCards) {
  if (!projectSearchResults) return;
  projectSearchResults.replaceChildren();
  projectSearchResults.hidden = searchTerms.length === 0;
  if (projectSearchResults.hidden) return;

  if (!matchingCards.length) {
    projectSearchResults.append(makeElement("li", "project-search-empty", "No projects match those keywords."));
    return;
  }

  matchingCards.forEach((card) => {
    const projectTitle = card.querySelector(".project-title-link");
    const projectSummary = card.querySelector(".project-info p");
    const result = makeElement("li");
    const link = makeElement("a", "project-search-result");
    link.href = projectTitle.href;
    link.append(makeElement("span", "project-search-result-title", projectTitle.textContent));

    const metadata = [card.dataset.year, projectSummary.textContent].filter(Boolean).join(" · ");
    if (metadata) link.append(makeElement("span", "project-search-result-meta", metadata));
    link.addEventListener("click", () => {
      projectSearch.value = "";
      updateProjectResults();
    });

    result.append(link);
    projectSearchResults.append(result);
  });
}

function updateProjectResults() {
  if (!projectGrid) return;
  const cards = [...projectGrid.querySelectorAll(".project-card")];
  const sortMode = projectSort ? projectSort.value : "newest";
  cards.sort((a, b) => {
    if (sortMode === "title") {
      return a.dataset.title.localeCompare(b.dataset.title) ||
        Number(a.dataset.originalIndex) - Number(b.dataset.originalIndex);
    }

    const yearA = Number.parseInt(a.dataset.year, 10) || 0;
    const yearB = Number.parseInt(b.dataset.year, 10) || 0;
    const yearDelta = sortMode === "oldest" ? yearA - yearB : yearB - yearA;
    if (yearDelta) return yearDelta;

    const createdA = Date.parse(a.dataset.createdAt || "") || 0;
    const createdB = Date.parse(b.dataset.createdAt || "") || 0;
    const createdDelta = sortMode === "oldest" ? createdA - createdB : createdB - createdA;
    return createdDelta || Number(a.dataset.originalIndex) - Number(b.dataset.originalIndex);
  });

  const searchTerms = projectSearch
    ? projectSearch.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
    : [];
  const matchingCards = [];
  let visibleCount = 0;
  cards.forEach((card) => {
    projectGrid.append(card);
    const matchesCategory = activeProjectFilter === "all" ||
      card.dataset.categories.split("|").includes(activeProjectFilter);
    const matchesSearch = searchTerms.every((term) => card.dataset.search.includes(term));
    card.hidden = !matchesCategory || !matchesSearch;
    if (!card.hidden) {
      visibleCount += 1;
      matchingCards.push(card);
    }
  });
  renderProjectSearchResults(searchTerms, matchingCards);
  if (emptyMessage) emptyMessage.hidden = visibleCount > 0;
}

if (projectSearch) projectSearch.addEventListener("input", updateProjectResults);
if (projectSort) projectSort.addEventListener("change", updateProjectResults);
if (filterToggle && filterContainer) {
  filterToggle.addEventListener("click", () => {
    const expanded = filterToggle.getAttribute("aria-expanded") === "true";
    filterToggle.setAttribute("aria-expanded", String(!expanded));
    filterContainer.hidden = expanded;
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

  let visitorId;
  projectInteractionsRequest = undefined;
  if (projects.length) {
    try {
      visitorId = getInteractionVisitorId();
      const query = new URLSearchParams({
        projectIds: projects.map((project) => project.id).join(","),
        visitorId
      });
      projectInteractionsRequest = requestProjectInteraction(`/interactions?${query}`, {
        headers: { Accept: "application/json" }
      });
    } catch (error) {
      projectInteractionsRequest = Promise.reject(error);
    }
  }

  projects.forEach((project, index) => {
    const card = makeElement("article", "project-card");
    card.id = `project-${project.id}`;
    card.dataset.categories = categoriesFor(project).map((category) => category.toLowerCase()).join("|");
    card.dataset.year = project.year;
    card.dataset.createdAt = project.createdAt || "";
    card.dataset.title = project.title.toLocaleLowerCase();
    card.dataset.search = [
      project.title,
      project.year,
      project.summary,
      project.categories,
      project.headline,
      project.badge,
      project.tagline
    ].filter((value) => value != null).join(" ").toLocaleLowerCase();
    card.dataset.originalIndex = String(index);
    card.append(makeProjectVisual(project));
    const info = makeElement("div", "project-info");
    const details = makeElement("div");
    const title = makeElement("h3");
    const titleLink = makeElement("a", "project-title-link", project.title);
    titleLink.href = projectHash(project);
    title.append(titleLink);
    details.append(title, makeElement("p", "", project.summary));
    info.append(details, makeElement("span", "project-arrow", "↗"));
    card.append(info);
    card.append(createProjectInteractions(project, projectInteractionsRequest, visitorId));
    projectGrid.append(card);
  });
  renderFilters(projects);
  updateProjectResults();
  if (filterToggle && filterContainer) {
    filterContainer.hidden = false;
    filterToggle.setAttribute("aria-expanded", "true");
  }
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

function addProjectProperty(list, label, value, link) {
  if (value === undefined || value === null || String(value).trim() === "") return;
  const row = makeElement("div", "project-property");
  row.append(makeElement("dt", "", label));
  const description = makeElement("dd");
  if (link) {
    const anchor = makeElement("a", "", value);
    anchor.href = link;
    anchor.target = "_blank";
    anchor.rel = "noreferrer";
    description.append(anchor);
  } else {
    description.textContent = value;
  }
  row.append(description);
  list.append(row);
}

function renderProjectPage(project) {
  projectPage.replaceChildren();
  const backLink = makeElement("a", "project-page-back", "← Back to selected work");
  backLink.href = "#work";
  projectPage.append(backLink);

  if (!project) {
    const notFound = makeElement("h1", "project-page-title", "Project not found");
    notFound.id = "project-page-title";
    notFound.tabIndex = -1;
    projectPage.append(notFound);
    projectPage.append(makeElement("p", "project-page-summary", "This project may have been removed from the portfolio."));
    return;
  }

  projectPage.append(
    makeElement("p", "project-page-eyebrow", `${project.year} · ${project.categories}`),
    makeProjectDetailArtwork(project)
  );
  const heading = makeElement("header", "project-page-heading");
  const title = makeElement("h1", "project-page-title", project.title);
  title.id = "project-page-title";
  title.tabIndex = -1;
  const summary = makeElement("p", "project-page-summary", project.summary);
  heading.append(title, summary);

  const properties = makeElement("dl", "project-properties");
  const visualLabels = {
    orbit: "Orbit / green",
    sage: "Sage / orange",
    cobalt: "Cobalt / cream",
    coral: "Coral / sun"
  };
  addProjectProperty(properties, "Year", project.year);
  addProjectProperty(properties, "Categories", project.categories);
  addProjectProperty(properties, "Artwork style", visualLabels[project.visual] || project.visual);
  addProjectProperty(properties, "Artwork headline", project.headline);
  addProjectProperty(properties, "Tagline", project.tagline);
  addProjectProperty(properties, "Badge", project.badge);
  if (project.createdAt) {
    const createdAt = new Date(project.createdAt);
    if (Number.isFinite(createdAt.getTime())) {
      addProjectProperty(properties, "Added", createdAt.toLocaleDateString());
    }
  }
  const externalUrl = safeUrl(project.link);
  addProjectProperty(properties, "Project link", project.link, externalUrl);

  const details = makeElement("section", "project-page-details");
  details.append(heading, properties);
  if (externalUrl) {
    const visitLink = makeElement("a", "project-visit-link", "Visit project");
    visitLink.href = externalUrl;
    visitLink.target = "_blank";
    visitLink.rel = "noreferrer";
    visitLink.append(makeElement("span", "", "↗"));
    details.append(visitLink);
  }
  projectPage.append(details);
  projectPage.append(createProjectInteractions(project, projectInteractionsRequest, interactionVisitorId));
}

function renderProjectRoute() {
  const routeMatch = window.location.hash.match(/^#project\/(.+)$/);
  const isProjectRoute = Boolean(routeMatch);
  const wasProjectRoute = !projectPage.hidden;
  document.querySelectorAll("#main > section:not(#project-page)").forEach((section) => {
    section.hidden = isProjectRoute;
  });
  projectPage.hidden = !isProjectRoute;

  if (!isProjectRoute) {
    document.title = `${portfolioData.profile.name} — Designer & Digital Creative`;
    if (wasProjectRoute && window.location.hash) {
      const targetId = window.location.hash.slice(1);
      const target = document.getElementById(targetId);
      if (target) window.requestAnimationFrame(() => target.scrollIntoView());
    }
    return;
  }

  let projectId;
  try {
    projectId = decodeURIComponent(routeMatch[1]);
  } catch {
    projectId = "";
  }
  const project = portfolioData.work.projects.find((item) => item.id === projectId);
  renderProjectPage(project);
  const pageTitle = projectPage.querySelector("#project-page-title");
  if (pageTitle) pageTitle.focus({ preventScroll: true });
  document.title = project
    ? `${project.title} — ${portfolioData.profile.name}`
    : `Project not found — ${portfolioData.profile.name}`;
  window.scrollTo(0, 0);
}

function render(data) {
  portfolioData = data;
  setContent(data);
  renderProjects(data);
  renderServices(data);
  renderApproach(data);
  renderProjectRoute();
}

render(portfolioData);
window.addEventListener("hashchange", renderProjectRoute);

window.addEventListener("portfolio-content-updated", (event) => render(event.detail));
window.addEventListener("storage", (event) => {
  if (event.key !== "henry-portfolio-content-v1") return;
  render(window.PortfolioContent.load());
});
loadPortfolioContent().catch((error) => {
  console.error("Could not load portfolio content from Neon.", error);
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
