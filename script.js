const header = document.getElementById("header");
const topBtn = document.getElementById("topBtn");
const menuBtn = document.getElementById("menuBtn");
const nav = document.getElementById("nav");
const year = document.getElementById("year");
const cursorGlow = document.querySelector(".cursor-glow");

year.textContent = new Date().getFullYear();

function updateScrollUI() {
  const scrolled = window.scrollY > 30;
  header.classList.toggle("scrolled", scrolled);
  topBtn.classList.toggle("show", window.scrollY > 500);
}

window.addEventListener("scroll", updateScrollUI, { passive: true });
updateScrollUI();

topBtn.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

menuBtn.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menuBtn.classList.toggle("open", open);
  document.body.classList.toggle("menu-open", open);
  menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
});

document.querySelectorAll(".nav a").forEach(link => {
  link.addEventListener("click", () => {
    nav.classList.remove("open");
    menuBtn.classList.remove("open");
    document.body.classList.remove("menu-open");
  });
});

const observer = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("visible");
      observer.unobserve(entry.target);
    }
  });
}, {
  threshold: 0.12,
  rootMargin: "0px 0px -40px 0px"
});

document.querySelectorAll(".reveal").forEach((element, index) => {
  element.style.transitionDelay = `${Math.min(index * 45, 250)}ms`;
  observer.observe(element);
});

if (cursorGlow) {
  window.addEventListener("pointermove", (event) => {
    cursorGlow.style.left = `${event.clientX}px`;
    cursorGlow.style.top = `${event.clientY}px`;
  });
}

document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener("click", (event) => {
    const id = anchor.getAttribute("href");
    if (!id || id === "#") return;

    const target = document.querySelector(id);
    if (!target) return;

    event.preventDefault();

    const headerHeight = header.offsetHeight;
    const targetTop = target.getBoundingClientRect().top + window.scrollY - headerHeight - 15;

    window.scrollTo({
      top: targetTop,
      behavior: "smooth"
    });
  });
});

/* ============================================================
   CONTACT FORM → BACKEND API
   ------------------------------------------------------------
   Set API_URL to the deployed backend base URL:

     ""                                    -> not connected yet
     "http://localhost:5000"               -> local testing
     "https://your-backend.up.railway.app" -> production

   While API_URL is empty the form falls back to the visitor's
   mail app, so nothing breaks before the backend is deployed.
   Full setup guide: admin-panel/README.md
============================================================ */
const API_URL = "";

const contactForm = document.querySelector(".contact-form-card form");

if (contactForm) {
  const sendButton = contactForm.querySelector(".send-button");
  const sendLabel = sendButton?.querySelector("span");

  const statusEl = document.createElement("p");
  statusEl.setAttribute("role", "status");
  statusEl.style.cssText = "margin-top:14px;font-size:13px;line-height:1.6;min-height:1em;";
  contactForm.appendChild(statusEl);

  const setStatus = (text, ok) => {
    statusEl.textContent = text;
    statusEl.style.color = ok ? "#16a34a" : "#dc2626";
  };

  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const data = {
      name: contactForm.name.value.trim(),
      email: contactForm.email.value.trim(),
      message: contactForm.message.value.trim(),
    };

    if (!data.name || !data.email || !data.message) {
      setStatus("Please fill in your name, email and message.", false);
      return;
    }

    // Backend not connected yet -> graceful mailto fallback.
    if (!API_URL) {
      setStatus("Opening your mail app…", true);
      window.location.href =
        "mailto:your-email@example.com" +
        `?subject=${encodeURIComponent(`Message from ${data.name}`)}` +
        `&body=${encodeURIComponent(`${data.message}\n\nReply to: ${data.email}`)}`;
      return;
    }

    sendButton?.setAttribute("disabled", "");
    if (sendLabel) sendLabel.textContent = "Sending...";
    setStatus("", true);

    try {
      const res = await fetch(`${API_URL}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(json.error || "Something went wrong. Please try again.");
      }

      setStatus("Thank you! Your message has been sent.", true);
      contactForm.reset();
    } catch (err) {
      setStatus(err.message || "Network error — please try again.", false);
    } finally {
      sendButton?.removeAttribute("disabled");
      if (sendLabel) sendLabel.textContent = "Send Message";
    }
  });
}
