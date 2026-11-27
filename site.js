/* Barrtar shared site behaviour — nav, header, reveal, accordion, tabs */
(() => {
 "use strict";

 const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

 /* Sticky header background on scroll */
 const header = document.querySelector(".site-header");
 if (header) {
  const setScrolled = () => {
   header.classList.toggle("is-scrolled", window.scrollY > 8);
  };
  setScrolled();
  window.addEventListener("scroll", setScrolled, { passive: true });
 }

 /* Mobile nav toggle */
 const navToggle = document.querySelector(".nav-toggle");
 if (navToggle) {
  navToggle.addEventListener("click", () => {
   const open = document.body.classList.toggle("nav-open");
   navToggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
  document.querySelectorAll(".mobile-menu a").forEach((a) => {
   a.addEventListener("click", () => {
    document.body.classList.remove("nav-open");
    navToggle.setAttribute("aria-expanded", "false");
   });
  });
 }

 /* Reveal-on-scroll */
 const revealEls = document.querySelectorAll(".reveal");
 if (revealEls.length) {
  if (reduced || !("IntersectionObserver" in window)) {
   revealEls.forEach((el) => el.classList.add("is-visible"));
  } else {
   const io = new IntersectionObserver(
    (entries) => {
     entries.forEach((entry) => {
      if (entry.isIntersecting) {
       entry.target.classList.add("is-visible");
       io.unobserve(entry.target);
      }
     });
    },
    { threshold: 0.14, rootMargin: "0px 0px -40px 0px" },
   );
   revealEls.forEach((el, i) => {
    el.style.setProperty("--stagger-i", i % 6);
    io.observe(el);
   });
   /* Safety net: guarantee everything is visible even if an observer
     edge case (odd layout, zero-height container, etc.) never fires. */
   window.setTimeout(() => {
    revealEls.forEach((el) => el.classList.add("is-visible"));
   }, 2500);
  }
 }

 /* FAQ accordion */
 document.querySelectorAll(".accordion").forEach((accordion) => {
  accordion.querySelectorAll(".faq-item").forEach((item) => {
   const btn = item.querySelector(".faq-question");
   if (!btn) return;
   btn.addEventListener("click", () => {
    const isOpen = item.classList.contains("is-open");
    accordion.querySelectorAll(".faq-item.is-open").forEach((openItem) => {
     if (openItem !== item && openItem.dataset.exclusive === "true") {
      openItem.classList.remove("is-open");
      openItem.querySelector(".faq-question")?.setAttribute("aria-expanded", "false");
     }
    });
    item.classList.toggle("is-open", !isOpen);
    btn.setAttribute("aria-expanded", (!isOpen).toString());
   });
  });
  accordion.dataset.accordionReady = "";
 });

 /* Tabs (Creator / Doer) */
 document.querySelectorAll(".tabs").forEach((tabGroup) => {
  const list = tabGroup.querySelector(".tab-list");
  const buttons = [...tabGroup.querySelectorAll(".tab-btn")];
  const panels = buttons.map((button) => document.getElementById(button.getAttribute("aria-controls")));
  if (!list || !buttons.length || panels.some((panel) => !panel || !tabGroup.contains(panel))) return;

  const select = (index) => {
   buttons.forEach((button, i) => {
    const selected = i === index;
    button.classList.toggle("is-active", selected);
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    panels[i].hidden = !selected;
   });
  };

  const selectFromHash = () => {
   const index = panels.findIndex((panel) => "#" + panel.id === window.location.hash);
   if (index >= 0) select(index);
  };

  list.setAttribute("role", "tablist");
  buttons.forEach((button, index) => {
   const panel = panels[index];
   button.setAttribute("role", "tab");
   panel.setAttribute("role", "tabpanel");
   panel.setAttribute("aria-labelledby", button.id);
   panel.tabIndex = 0;

   button.addEventListener("click", () => select(index));
   button.addEventListener("keydown", (event) => {
    const destinations = {
     ArrowLeft: (index - 1 + buttons.length) % buttons.length,
     ArrowRight: (index + 1) % buttons.length,
     Home: 0,
     End: buttons.length - 1,
    };
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    const next = destinations[event.key];
    select(next);
    buttons[next].focus();
   });
  });

  select(0);
  selectFromHash();
  window.addEventListener("hashchange", selectFromHash);
  tabGroup.dataset.tabsReady = "";
 });

})();
