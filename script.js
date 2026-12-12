/* Progressive enhancement: local theme, keyboard-accessible product tour,
   and one-time section reveals. No analytics. */
(() => {
  const root = document.documentElement;
  const systemTheme = matchMedia("(prefers-color-scheme: dark)");
  const themeButton = document.querySelector(".theme-toggle");
  let savedTheme;
  try {
    savedTheme = localStorage.getItem("slowly-landing.theme");
  } catch (_) {}
  function applyTheme(theme) {
    root.dataset.theme = theme;
    document.querySelectorAll("[data-screen]").forEach((img) => {
      const base = `assets/screens/${img.dataset.screen}-${theme}`;
      img.src = `${base}.webp`;
      img.srcset = `${base}-520.webp 520w, ${base}.webp 780w`;
      const source = img.parentElement.querySelector("source");
      if (source) {
        source.media = "all";
        source.srcset = img.srcset;
      }
    });
    themeButton.textContent = theme === "dark" ? "Light" : "Dark";
    themeButton.setAttribute(
      "aria-label",
      `Switch to ${theme === "dark" ? "light" : "dark"} theme`
    );
    document.querySelector('meta[name="theme-color"]').content =
      theme === "dark" ? "#0a0b0d" : "#f6f5f2";
  }
  applyTheme(
    savedTheme === "light" || savedTheme === "dark"
      ? savedTheme
      : systemTheme.matches
      ? "dark"
      : "light"
  );
  themeButton.hidden = false;
  themeButton.addEventListener("click", () => {
    savedTheme = root.dataset.theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem("slowly-landing.theme", savedTheme);
    } catch (_) {}
    applyTheme(savedTheme);
  });
  systemTheme.addEventListener("change", (event) => {
    if (savedTheme !== "light" && savedTheme !== "dark")
      applyTheme(event.matches ? "dark" : "light");
  });

  const tabs = [...document.querySelectorAll('[role="tab"]')];
  function selectTab(key, focus = false) {
    tabs.forEach((tab) => {
      const selected = tab.dataset.tab === key;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")).hidden =
        !selected;
      if (selected && focus) tab.focus();
    });
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectTab(tab.dataset.tab));
    tab.addEventListener("keydown", (event) => {
      let next;
      if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
      if (event.key === "ArrowLeft")
        next = (index - 1 + tabs.length) % tabs.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = tabs.length - 1;
      if (next !== undefined) {
        event.preventDefault();
        selectTab(tabs[next].dataset.tab, true);
      }
    });
  });
  document.querySelectorAll("[data-select-tab]").forEach((link) => {
    link.addEventListener("click", () => selectTab(link.dataset.selectTab));
  });
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  if ("IntersectionObserver" in window && !reducedMotion.matches) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.06 }
    );
    document
      .querySelectorAll(
        ".intro, .section-heading, .gentle-copy, .how-heading, .steps, .beta-section"
      )
      .forEach((el) => {
        el.classList.add("reveal-ready");
        observer.observe(el);
      });
    reducedMotion.addEventListener("change", (event) => {
      if (event.matches) {
        observer.disconnect();
        document
          .querySelectorAll(".reveal-ready")
          .forEach((el) => el.classList.add("is-visible"));
      }
    });
  }

  const form = document.getElementById("waitlist-form");
  if (form) {
    const input = form.elements.email;
    const button = form.querySelector('button[type="submit"]');
    const status = document.getElementById("waitlist-status");
    const show = (text, kind) => {
      status.textContent = text;
      status.dataset.kind = kind;
    };
    const showInvalid = () => {
      input.setAttribute("aria-invalid", "true");
      show("Please check your email address. It should look like name@example.com.", "error");
      input.focus();
    };

    input.addEventListener("input", () => {
      input.removeAttribute("aria-invalid");
      show("", "");
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (button.disabled) return;

      const email = input.value.trim();
      if (!input.checkValidity() || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        showInvalid();
        return;
      }
      if (form.elements.website.value) {
        show("You’re on the list. We’ll email you when Slowly Health launches.", "success");
        return;
      }
      if (!navigator.onLine) {
        show("You’re offline. Reconnect and try again.", "error");
        return;
      }

      button.disabled = true;
      button.textContent = "Joining…";
      show("", "");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15_000);
      try {
        const response = await fetch(form.dataset.endpoint, {
          method: "POST",
          body: new URLSearchParams({ email }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Waitlist request failed");
        const result = await response.json();
        if (result.ok === true) {
          form.reset();
          show("You’re on the list. We’ll email you when Slowly Health launches.", "success");
        } else if (result.error === "invalid_email") {
          showInvalid();
        } else {
          throw new Error("Waitlist signup rejected");
        }
      } catch {
        show(
          navigator.onLine
            ? "We couldn’t save your email. Please try again."
            : "You’re offline. Reconnect and try again.",
          "error",
        );
      } finally {
        clearTimeout(timeout);
        button.disabled = false;
        button.textContent = "Join the waitlist";
      }
    });
    form.hidden = false;
    document.getElementById("waitlist-fallback").hidden = true;
  }
})();
