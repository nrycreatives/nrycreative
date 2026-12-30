import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-analytics.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBasrtEUGwxpx77cFsYLQMy_tfxMhbtlgg",
  authDomain: "portfolio-4c7f6.firebaseapp.com",
  projectId: "portfolio-4c7f6",
  storageBucket: "portfolio-4c7f6.firebasestorage.app",
  messagingSenderId: "332194575562",
  appId: "1:332194575562:web:27e18b7a27969b2c16f033",
  measurementId: "G-S22MDC9TNQ"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
const neonProjectsUrl = "https://br-snowy-thunder-blz204d0-projects.compute.c-17.us-east-1.aws.neon.tech";

isSupported()
  .then((supported) => {
    if (supported) getAnalytics(app);
  })
  .catch((error) => console.error("Firebase Analytics could not initialize.", error));

export { onAuthStateChanged, signInWithEmailAndPassword, signOut };

function adminAccessError(message) {
  const error = new Error(message);
  error.code = "ADMIN_ACCESS_CHECK_FAILED";
  return error;
}

export async function hasAdminAccess(user) {
  let idToken;
  try {
    idToken = await user.getIdToken();
  } catch (error) {
    throw adminAccessError(`Could not get a Firebase ID token: ${error.message}`);
  }

  let response;
  try {
    response = await fetch(`${neonProjectsUrl}/admin/status`, {
      headers: { Authorization: `Bearer ${idToken}` }
    });
  } catch (error) {
    throw adminAccessError(`Could not reach Neon administrator verification: ${error.message}`);
  }

  if (response.status === 401 || response.status === 403) return false;
  if (!response.ok) {
    throw adminAccessError(`Neon administrator verification returned HTTP ${response.status}.`);
  }
  return true;
}

function cachePortfolioContent(content) {
  try {
    window.PortfolioContent.save(content);
  } catch (error) {
    console.error("Neon content is available, but the browser cache could not be updated.", error);
    window.dispatchEvent(new CustomEvent("portfolio-content-updated", { detail: content }));
  }
}

export async function loadPortfolioContent() {
  const response = await fetch(`${neonProjectsUrl}/portfolio`, { headers: { Accept: "application/json" } });
  if (response.ok) {
    const content = window.PortfolioContent.validate(await response.json());
    cachePortfolioContent(content);
    return content;
  }
  if (response.status !== 404) {
    throw new Error(`Neon project storage returned HTTP ${response.status}.`);
  }

  const error = new Error("No portfolio content record exists in Neon.");
  error.code = "PORTFOLIO_NOT_FOUND";
  throw error;
}

export async function savePortfolioContent(value) {
  const content = JSON.parse(JSON.stringify(value));
  window.PortfolioContent.validate(content);
  if (!auth.currentUser) throw new Error("Sign in before saving project content.");
  const idToken = await auth.currentUser.getIdToken();
  const response = await fetch(`${neonProjectsUrl}/portfolio`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify(content)
  });
  if (!response.ok) {
    let message = `Neon project storage returned HTTP ${response.status}.`;
    try {
      const body = await response.json();
      if (body.error) message = body.error;
    } catch {}
    throw new Error(message);
  }
  const saved = await response.json();
  cachePortfolioContent(saved);
  return saved;
}

export async function loadAdminNotifications() {
  if (!auth.currentUser) throw new Error("Sign in before viewing notifications.");
  const idToken = await auth.currentUser.getIdToken();
  const response = await fetch(`${neonProjectsUrl}/admin/notifications`, {
    headers: { Authorization: `Bearer ${idToken}`, Accept: "application/json" }
  });
  if (!response.ok) {
    let message = `Neon project storage returned HTTP ${response.status}.`;
    try {
      const body = await response.json();
      if (body.error) message = body.error;
    } catch {}
    throw new Error(message);
  }
  return response.json();
}
