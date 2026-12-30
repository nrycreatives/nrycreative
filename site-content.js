(function () {
  const storageKey = "henry-portfolio-content-v1";

  const defaults = {
    schemaVersion: 1,
    profile: {
      name: "Henry",
      email: "hello@henry.design",
      phone: "",
      description: "Independent designer and digital creative building thoughtful brands and digital experiences.",
      availability: "Available for select projects",
      photo: "",
      logo: "",
      heroIntro: "I’m Henry, an independent designer and digital creative making thoughtful identities and digital experiences for people with ideas worth sharing.",
      heroFirst: "Good design",
      heroSecond: "makes you",
      heroHighlight: "feel",
      heroLast: "something.",
      location: "Based wherever the Wi-Fi is good",
      footerLineOne: "Independent designer. Professional overthinker.",
      footerLineTwo: "Always up for a good cup of tea.",
      navWork: "Work",
      navAbout: "About",
      navServices: "Services",
      navContact: "Contact",
      navCta: "Let’s talk",
      scrollPrompt: "Scroll to explore",
      exploreWorkLabel: "Explore selected work",
      backToTopLabel: "Back to top",
      formNameLabel: "Your name",
      formNamePlaceholder: "How should I call you?",
      formEmailLabel: "Email address",
      formEmailPlaceholder: "you@example.com",
      formMessageLabel: "A little about your project",
      formMessagePlaceholder: "What are you dreaming up?",
      formSubmitLabel: "Start a conversation",
      formHint: "This opens a new email in your mail app.",
      emailLinkLabel: "Email",
      instagramLabel: "Instagram",
      linkedinLabel: "LinkedIn",
      footerCredit: "Made with intention.",
      instagram: "https://www.instagram.com/",
      linkedin: "https://www.linkedin.com/"
    },
    work: {
      eyebrow: "A few things I’ve made",
      title: "Selected work",
      note: "A mix of identity, digital, and the details in between.",
      allLabel: "All work",
      emptyLabel: "No projects in this category just yet. Check back soon.",
      projects: [
        { id: "form-field", title: "Form & Field", year: "2025", categories: "Identity, Art direction", summary: "Brand identity · Art direction", visual: "orbit", headline: "f&f", tagline: "A new kind of everyday", badge: "F&F", link: "", image: "" },
        { id: "sora", title: "Sora", year: "2025", categories: "Digital", summary: "Digital experience · Strategy", visual: "sage", headline: "sora", tagline: "A little more room to breathe", badge: "Take a breath.", link: "", image: "" },
        { id: "sunday-supply", title: "Sunday Supply", year: "2024", categories: "Identity, Packaging", summary: "Brand identity · Packaging", visual: "cobalt", headline: "SUNDAY\nSUPPLY", tagline: "Made for slow mornings", badge: "GOOD THINGS GROW HERE", link: "", image: "" },
        { id: "common-ground", title: "Common Ground", year: "2024", categories: "Digital, Art direction", summary: "Campaign · Digital · Art direction", visual: "coral", headline: "COMMON\nGROUND", tagline: "Growing better, together", badge: "A place for good ideas to grow.", link: "", image: "" }
      ]
    },
    about: {
      eyebrow: "A little about me",
      titleFirst: "Curious by default.",
      titleSecond: "Intentional by design.",
      paragraphOne: "I partner with ambitious people to make brands and digital experiences that feel clear, distinctive, and human. From the first big question to the final tiny detail, I bring curiosity and care to every part of the process.",
      paragraphTwo: "Good work happens when we listen closely, think boldly, and leave room for a little unexpected magic. That’s the energy I bring to every collaboration.",
      linkText: "A bit more about working together"
    },
    services: {
      eyebrow: "What I bring to the table",
      titleFirst: "Good ideas,",
      titleSecond: "made real",
      note: "From the first sketch to the final handoff, I help bring the whole picture into focus.",
      items: [
        { title: "Brand identity", description: "Strategy, visual identity, and guidelines built to help the right people remember you.", icon: "✳" },
        { title: "Digital design", description: "Thoughtful websites and interfaces that make the useful feel effortless.", icon: "↗" },
        { title: "Art direction", description: "A clear creative point of view, from the first moodboard to the final image.", icon: "◉" },
        { title: "Creative partnership", description: "An extra set of thoughtful hands for teams who want to make something matter.", icon: "↔" }
      ]
    },
    approach: {
      eyebrow: "The way I work",
      titleFirst: "Good work",
      titleSecond: "is a team sport.",
      intro: "Small, focused teams make space for better questions, braver ideas, and work that feels like you.",
      steps: [
        { title: "Get curious", description: "We start by listening, asking better questions, and getting to the heart of what matters." },
        { title: "Find the feeling", description: "Then we uncover a clear creative direction that makes the right people lean in." },
        { title: "Make it matter", description: "We build, refine, and launch something considered, useful, and unmistakably yours." }
      ]
    },
    contact: {
      eyebrow: "Have a good one in mind?",
      titleFirst: "Let’s make",
      highlight: "something matter.",
      description: "Have a project, a question, or just want to say hello? My inbox is open.",
      footerNote: "Designed to feel like something."
    }
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function mergeDefaults(value, template) {
    if (Array.isArray(template)) return Array.isArray(value) ? value : clone(template);
    if (!template || typeof template !== "object") return value === undefined ? template : value;
    const result = {};
    Object.keys(template).forEach((key) => {
      result[key] = mergeDefaults(value && value[key], template[key]);
    });
    return result;
  }

  function validate(value) {
    if (!value || typeof value !== "object" || value.schemaVersion !== 1) {
      throw new Error("This content file is not a supported portfolio backup.");
    }

    const sections = ["profile", "work", "about", "services", "approach", "contact"];
    if (sections.some((section) => !value[section] || typeof value[section] !== "object")) {
      throw new Error("The content file is missing one or more required sections.");
    }
    if (typeof value.profile.photo === "undefined") value.profile.photo = "";
    if (typeof value.profile.logo === "undefined") value.profile.logo = "";
    if (typeof value.profile.phone === "undefined") value.profile.phone = "";

    if (!Array.isArray(value.work.projects) || !Array.isArray(value.services.items) || !Array.isArray(value.approach.steps)) {
      throw new Error("Projects, services, and process steps must be lists.");
    }

    const stringFields = {
      profile: ["name", "email", "phone", "description", "availability", "photo", "logo", "heroIntro", "heroFirst", "heroSecond", "heroHighlight", "heroLast", "location", "footerLineOne", "footerLineTwo", "navWork", "navAbout", "navServices", "navContact", "navCta", "scrollPrompt", "exploreWorkLabel", "backToTopLabel", "formNameLabel", "formNamePlaceholder", "formEmailLabel", "formEmailPlaceholder", "formMessageLabel", "formMessagePlaceholder", "formSubmitLabel", "formHint", "emailLinkLabel", "instagramLabel", "linkedinLabel", "footerCredit", "instagram", "linkedin"],
      work: ["eyebrow", "title", "note", "allLabel", "emptyLabel"],
      about: ["eyebrow", "titleFirst", "titleSecond", "paragraphOne", "paragraphTwo", "linkText"],
      services: ["eyebrow", "titleFirst", "titleSecond", "note"],
      approach: ["eyebrow", "titleFirst", "titleSecond", "intro"],
      contact: ["eyebrow", "titleFirst", "highlight", "description", "footerNote"]
    };

    Object.keys(stringFields).forEach((section) => {
      stringFields[section].forEach((field) => {
        if (typeof value[section][field] !== "string") {
          throw new Error(`The ${section} section is missing valid ${field} text.`);
        }
      });
    });

    value.work.projects.forEach((project) => {
      if (!project || ["id", "title", "year", "categories", "summary", "visual", "headline", "tagline", "badge", "link", "image"].some((key) => typeof project[key] !== "string") ||
          !["orbit", "sage", "cobalt", "coral"].includes(project.visual)) {
        throw new Error("A project is missing required text fields.");
      }
    });
    value.services.items.forEach((item) => {
      if (!item || ["title", "description", "icon"].some((key) => typeof item[key] !== "string")) {
        throw new Error("A service is missing required text fields.");
      }
    });
    value.approach.steps.forEach((step) => {
      if (!step || ["title", "description"].some((key) => typeof step[key] !== "string")) {
        throw new Error("A process step is missing required text fields.");
      }
    });

    return value;
  }

  function load() {
    const raw = window.localStorage.getItem(storageKey);
    if (raw === null) return clone(defaults);
    const stored = JSON.parse(raw);
    if (!stored || stored.schemaVersion !== defaults.schemaVersion) {
      throw new Error("Stored portfolio content uses an unsupported version. Import a backup or restore defaults.");
    }
    return validate(mergeDefaults(stored, defaults));
  }

  function save(value) {
    validate(value);
    window.localStorage.setItem(storageKey, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent("portfolio-content-updated", { detail: clone(value) }));
  }

  function reset() {
    window.localStorage.removeItem(storageKey);
    const value = clone(defaults);
    window.dispatchEvent(new CustomEvent("portfolio-content-updated", { detail: clone(value) }));
    return value;
  }

  window.PortfolioContent = { defaults: clone(defaults), load, save, reset, validate };
})();
