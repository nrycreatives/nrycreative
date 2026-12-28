import {
  auth,
  onAuthStateChanged,
  signInWithEmailAndPassword
} from "./firebase-client.js";

const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector("#login-error");
const submitButton = loginForm.querySelector('button[type="submit"]');

document.querySelector("#current-year").textContent = String(new Date().getFullYear());

const query = new URLSearchParams(window.location.search);
if (query.get("error") === "not-admin") {
  loginError.textContent = "This account does not have admin access. Contact the Firebase project owner.";
  loginError.hidden = false;
}

onAuthStateChanged(auth, (user) => {
  if (user) window.location.replace("admin.html");
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.hidden = true;
  submitButton.disabled = true;

  const formData = new FormData(loginForm);
  const email = String(formData.get("email")).trim();
  const password = String(formData.get("password"));

  try {
    await signInWithEmailAndPassword(auth, email, password);
    window.location.assign("admin.html");
  } catch (error) {
    if (error.code === "auth/invalid-credential" || error.code === "auth/wrong-password" || error.code === "auth/user-not-found") {
      loginError.textContent = "That email or password doesn’t match. Please try again.";
    } else if (error.code === "auth/too-many-requests") {
      loginError.textContent = "Sign-in is temporarily disabled. Try again later.";
    } else {
      loginError.textContent = `Could not sign in: ${error.message}`;
    }
    loginError.hidden = false;
    document.querySelector("#password").focus();
  } finally {
    submitButton.disabled = false;
  }
});
