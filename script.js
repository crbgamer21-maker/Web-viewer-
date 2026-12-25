import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyDhs4O7IcXroHS8hOF0tnsY6a_238ZVDJI",
  authDomain: "gfgujb-10a88.firebaseapp.com",
  databaseURL: "https://gfgujb-10a88-default-rtdb.firebaseio.com",
  projectId: "gfgujb-10a88",
  storageBucket: "gfgujb-10a88.firebasestorage.app",
  messagingSenderId: "507846665347",
  appId: "1:507846665347:web:b42b1305c1ab0e4613a7b6"
};

const params = new URLSearchParams(window.location.search);
const isAdminRoute = params.has("admin") || window.location.hash === "#admin";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const publishedRef = doc(db, "website_content", "published");
const draftRef = doc(db, "website_content", "draft");

const isPublishedStatus = (status) =>
  status === true || (typeof status === "string" && status.trim().toLowerCase() === "published");

// =========================================================================
// USER PANEL (Default Blank Screen + Real-Time Iframe Viewer)
// =========================================================================
if (!isAdminRoute) {
  const viewer = document.getElementById("user-viewer");
  let currentVersion = null;
  let currentHtml = null;

  const clearViewer = () => {
    if (currentHtml !== null || currentVersion !== null) {
      viewer.srcdoc = "";
      viewer.classList.remove("active");
      currentVersion = null;
      currentHtml = null;
    }
  };

  const renderHtml = (html, version) => {
    if (version !== null && version === currentVersion && html === currentHtml) return;
    if (html === currentHtml) {
      currentVersion = version;
      return;
    }
    currentVersion = version;
    currentHtml = html;
    viewer.srcdoc = html;
    viewer.classList.add("active");
  };

  onSnapshot(
    publishedRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        clearViewer();
        return;
      }
      const data = snapshot.data() || {};
      const rawHtml =
        typeof data.htmlCode === "string"
          ? data.htmlCode
          : typeof data.html === "string"
            ? data.html
            : "";
      const htmlCode = rawHtml.trim();
      const version = data.version ?? null;

      if (isPublishedStatus(data.status) && htmlCode.length > 0) {
        renderHtml(htmlCode, version);
      } else {
        clearViewer();
      }
    },
    (err) => {
      console.error("Firestore listener error:", err);
    }
  );
}

// =========================================================================
// ADMIN PANEL (?admin or #admin)
// =========================================================================
if (isAdminRoute) {
  document.title = "Live Viewer Admin";
  const adminApp = document.getElementById("admin-app");
  const authScreen = document.getElementById("auth-screen");
  const dashboard = document.getElementById("dashboard");
  const loginForm = document.getElementById("login-form");
  const authMsg = document.getElementById("auth-msg");
  const adminMsg = document.getElementById("admin-msg");
  const liveBadge = document.getElementById("live-badge");
  const versionInfo = document.getElementById("version-info");
  const updatedInfo = document.getElementById("updated-info");
  const editor = document.getElementById("html-editor");
  const preview = document.getElementById("preview-frame");
  const fileUpload = document.getElementById("file-upload");

  adminApp.classList.add("active");

  const auth = getAuth(app);
  let currentVersion = 0;
  let unsubscribePublished = null;

  const setAuthStatus = (text, type = "") => {
    authMsg.textContent = text;
    authMsg.className = "status-msg " + type;
  };

  const setAdminStatus = (text) => {
    adminMsg.textContent = text;
  };

  const updatePreview = () => {
    preview.srcdoc = editor.value || "";
  };

  const startPublishedListener = () => {
    if (unsubscribePublished) return;
    unsubscribePublished = onSnapshot(publishedRef, (snap) => {
      if (!snap.exists()) {
        currentVersion = 0;
        liveBadge.textContent = "Unpublished";
        liveBadge.classList.remove("live");
        versionInfo.textContent = "Version: —";
        updatedInfo.textContent = "Last updated: —";
        return;
      }
      const data = snap.data() || {};
      currentVersion = Number(data.version) || 0;
      const htmlCode = typeof data.htmlCode === "string" ? data.htmlCode : "";
      const isLive = isPublishedStatus(data.status) && Boolean(htmlCode.trim());

      liveBadge.textContent = isLive ? "Live" : "Unpublished";
      liveBadge.classList.toggle("live", isLive);
      versionInfo.textContent = "Version: " + (currentVersion || "—");

      if (data.updatedAt && typeof data.updatedAt.toDate === "function") {
        updatedInfo.textContent = "Last updated: " + data.updatedAt.toDate().toLocaleString();
      }

      if (!editor.value.trim() && htmlCode) {
        editor.value = htmlCode;
        updatePreview();
      }
    });
  };

  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      authScreen.style.display = "block";
      dashboard.classList.remove("active");
      if (unsubscribePublished) {
        unsubscribePublished();
        unsubscribePublished = null;
      }
      return;
    }

    try {
      const token = await user.getIdTokenResult(true);
      if (token.claims.admin !== true) {
        await signOut(auth);
        setAuthStatus("Access denied: admin claim required.", "error");
        return;
      }
      authScreen.style.display = "none";
      dashboard.classList.add("active");
      setAuthStatus("");
      updatePreview();
      startPublishedListener();
    } catch (err) {
      setAuthStatus("Verification failed: " + err.message, "error");
    }
  });

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setAuthStatus("Signing in...");
    const email = document.getElementById("admin-email").value.trim();
    const password = document.getElementById("admin-password").value;
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setAuthStatus(err.message, "error");
    }
  });

  document.getElementById("logout-btn").addEventListener("click", () => signOut(auth));

  document.getElementById("upload-btn").addEventListener("click", () => fileUpload.click());
  fileUpload.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      editor.value = String(reader.result || "");
      updatePreview();
      setAdminStatus("Loaded " + file.name);
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  let previewTimer;
  editor.addEventListener("input", () => {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(updatePreview, 250);
  });

  document.getElementById("refresh-preview-btn").addEventListener("click", updatePreview);

  document.getElementById("save-draft-btn").addEventListener("click", async () => {
    setAdminStatus("Saving draft...");
    try {
      await setDoc(draftRef, {
        htmlCode: editor.value,
        status: "draft",
        updatedAt: serverTimestamp()
      });
      setAdminStatus("Draft saved privately.");
    } catch (err) {
      setAdminStatus("Error: " + err.message);
    }
  });

  document.getElementById("load-draft-btn").addEventListener("click", async () => {
    setAdminStatus("Loading draft...");
    try {
      const snap = await getDoc(draftRef);
      if (!snap.exists()) {
        setAdminStatus("No draft found.");
        return;
      }
      editor.value = snap.data().htmlCode || "";
      updatePreview();
      setAdminStatus("Draft loaded.");
    } catch (err) {
      setAdminStatus("Error: " + err.message);
    }
  });

  document.getElementById("publish-btn").addEventListener("click", async () => {
    const htmlCode = editor.value.trim();
    if (!htmlCode) {
      setAdminStatus("Cannot publish empty HTML.");
      return;
    }
    setAdminStatus("Publishing...");
    try {
      await setDoc(publishedRef, {
        htmlCode,
        version: currentVersion + 1,
        status: "published",
        updatedAt: serverTimestamp()
      });
      setAdminStatus("Published live (v" + (currentVersion + 1) + ").");
    } catch (err) {
      setAdminStatus("Error: " + err.message);
    }
  });

  document.getElementById("remove-btn").addEventListener("click", async () => {
    if (!confirm("Unpublish the live website? All users will see a blank screen.")) return;
    setAdminStatus("Unpublishing...");
    try {
      await deleteDoc(publishedRef);
      setAdminStatus("Unpublished. Users now see a blank screen.");
    } catch (err) {
      setAdminStatus("Error: " + err.message);
    }
  });
}
