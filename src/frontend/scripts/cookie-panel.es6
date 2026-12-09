(() => {
  let config;
  let bannerContainer;
  let settingsContainer;

  const forceArray = (data) => {
    // eslint-disable-next-line no-restricted-globals
    if (data === undefined || data === null || (typeof data === "number" && isNaN(data))) return [];
    return Array.isArray(data) ? data : [data];
  };

  const removeParameter = (url, parameter) => {
    const urlparts = url.split("?");
    if (urlparts.length >= 2) {
      const prefix = `${encodeURIComponent(parameter)}=`;
      const parts = urlparts[1].split(/[&;]/g);

      for (let i = parts.length; i-- > 0;) {
        if (parts[i].lastIndexOf(prefix, 0) !== -1) {
          parts.splice(i, 1);
        }
      }
      return urlparts[0] + (parts.length > 0 ? `?${parts.join("&")}` : "");
    }
    return url;
  };

  const getCookieValue = (cookieName) => {
    const b = document.cookie.match(`(^|;)\\s*${cookieName}\\s*=\\s*([^;]+)`);
    return b ? b.pop() : "";
  };

  const setCookie = (name, value, options = {}) => {
    const date = new Date();
    const days = config.expireControlCookieAfterDays || 365;
    date.setTime(date.getTime() + (days * 24 * 60 * 60 * 1000));

    let cookieString = `${name}=${value || ""}; Expires=${date.toUTCString()}; Max-Age=${days * 24 * 60 * 60}; Path=/`;

    // Add Secure attribute if specified
    if (options.secure === true) {
      cookieString += "; Secure";
    }

    // Add SameSite attribute if specified
    if (options.sameSite && options.sameSite !== "unset") {
      // SameSite=None requires Secure — enforce silently as safety net
      if (options.sameSite.toLowerCase() === "none" && !options.secure) {
        cookieString += "; Secure";
      }
      cookieString += `; SameSite=${options.sameSite.charAt(0).toUpperCase()}${options.sameSite.slice(1).toLowerCase()}`;
    }

    document.cookie = cookieString;
  };

  const getTopLevelDomain = () => {
    const parts = location.hostname.split('.');
    if (parts.length > 2) {
      return `.${parts.slice(-2).join('.')}`;
    }
    return location.hostname;
  };

  const deleteCookie = (cookieName, path = "/") => {
    const topLevelDomain = getTopLevelDomain();
    const hostname = location.hostname;

    // Try deleting cookie on different domains
    document.cookie = `${cookieName}=; Max-Age=0; path=${path}; domain=${topLevelDomain}`;
    document.cookie = `${cookieName}=; Max-Age=0; path=${path}; domain=${hostname}`;
    document.cookie = `${cookieName}=; Max-Age=0; path=${path}`;
  };

  const deleteOptionalCookies = () => {
    if (!config.enableDeletion) return;

    const requiredCookies = forceArray(config.categories)
      .flatMap(category => forceArray(category.requiredCookies));

    const controlCookies = forceArray(config.categories)
      .flatMap(category => forceArray(category.cookies)
        .map(cookie => cookie["cookie-name"]));

    document.cookie.split('; ').forEach(cookie => {
      const cookieName = cookie.split('=')[0];

      const isRequired = requiredCookies.includes(cookieName);
      const isControl = controlCookies.includes(cookieName);
      const isConfigControl = cookieName === config.controlCookie;

      if (!isRequired && !isControl && !isConfigControl) {
        deleteCookie(cookieName);
      }
    });
  };

  const reloadOnSave = (forceReload) => {
    if (config.page.reloadOnSave || forceReload) {
      if (/[?&]cookie_settings=/.test(document.location.search)) {
        document.location.href = removeParameter(document.location.href, "cookie_settings");
      } else {
        document.location.reload();
      }
    }
  };

  const consentCallbacks = window.__RUN_ON_COOKIE_CONSENT__;

  const runOnCookieConsent = (cookieName) => {
    if (consentCallbacks && consentCallbacks[cookieName] && typeof consentCallbacks[cookieName] === "function") {
      consentCallbacks[cookieName]();
    }
  };

  const handleConsentedCookies = () => {
    forceArray(config.categories).forEach((category) => {
      forceArray(category.cookies).forEach((cookie) => {
        if (getCookieValue(cookie["cookie-name"]) === cookie["cookie-value-accepted"]) {
          runOnCookieConsent(cookie["cookie-name"]);
        }
      });
    });
  };

  const getCookieOptions = (cookie) => ({
    secure: cookie["cookie-secure"],
    sameSite: cookie["cookie-samesite"]
  });

  const getControlCookieOptions = () => ({
    secure: config.controlCookieSecure,
    sameSite: config.controlCookieSameSite
  });

  const saveCookieSettings = () => {
    let didDisable = false;
    forceArray(config.categories).forEach((category) => {
      const enabled = document.getElementById(category.id).checked;
      forceArray(category.cookies).forEach((cookie) => {
        const value = enabled ? cookie["cookie-value-accepted"] : cookie["cookie-value-rejected"];
        const previousValue = getCookieValue(cookie["cookie-name"]);
        if (!enabled && previousValue && previousValue !== value) {
          didDisable = true;
        }
        // Apply per-cookie secure and samesite attributes
        const cookieOptions = getCookieOptions(cookie);
        setCookie(cookie["cookie-name"], value, cookieOptions);
      });
    });
    // Set control cookie with configured attributes
    const controlCookieOptions = getControlCookieOptions();
    setCookie(config.controlCookie, "true", controlCookieOptions);

    // Only run consent callbacks if page will NOT reload, to avoid double execution
    if (!(config.page.reloadOnSave || didDisable)) {
      handleConsentedCookies();
    }

    // if (config.page.reloadOnSave) document.location.href = removeParameter(document.location.href, "cookie_settings");
    if (didDisable) deleteOptionalCookies();
    reloadOnSave(didDisable);
  };

  const acceptAllCookies = () => {
    forceArray(config.categories).forEach((category) => {
      forceArray(category.cookies).forEach((cookie) => {
        // Apply per-cookie secure and samesite attributes
        const cookieOptions = getCookieOptions(cookie);
        setCookie(cookie["cookie-name"], cookie["cookie-value-accepted"], cookieOptions);
      });
    });
    // Set control cookie with configured attributes
    const controlCookieOptions = getControlCookieOptions();
    setCookie(config.controlCookie, "true", controlCookieOptions);

    // Only run consent callbacks if page will NOT reload, to avoid double execution
    if (!config.page.reloadOnSave) {
      handleConsentedCookies();
    }

    reloadOnSave();
  };

  const rejectAllCookies = () => {
    forceArray(config.categories).forEach((category) => {
      forceArray(category.cookies).forEach((cookie) => {
        // Apply per-cookie secure and samesite attributes
        const cookieOptions = getCookieOptions(cookie);
        setCookie(cookie["cookie-name"], cookie["cookie-value-rejected"], cookieOptions);
      });
    });
    // Set control cookie with configured attributes
    const controlCookieOptions = getControlCookieOptions();
    setCookie(config.controlCookie, "true", controlCookieOptions);

    deleteOptionalCookies();
    reloadOnSave();
  };

  const renderCategory = (category) => `
      <div class="cookie-panel-settings__categories__category">
        <div class="cookie-panel-settings__categories__category-header">
          <label class="cookie-panel-switch">
            <input ${(category.default ? "checked disabled" : "")} type="checkbox" id="${category.id}" aria-labelledby="${category.id}-title">
            <span class="cookie-panel-switch__toggle"></span>
          </label>
          <h2 id="${category.id}-title">${category.title || ""}</h2>
        </div>
        <p>${category.description || ""}</p>
        <hr/>
      </div>`;

  const renderCategories = (categories) => {
    let html = "";

    categories.forEach((category) => {
      html += renderCategory(category);
    });

    return html;
  };

  const renderSettingsPanel = () => {
    const html = `
      <div role="dialog" class="cookie-panel-settings ${config.theme}" id="cookie-panel-settings" aria-labelledby="cookie-panel-settings-title">
        <div class="cookie-panel-settings__inner">
          <h1 id="cookie-panel-settings-title">${config.title}</h1>
          <div class="cookie-panel-settings__categories">${renderCategories(config.categories)}</div>
          <div class="cookie-panel-settings__buttons">
          ${config.buttonOrder === "accept-left"
        ? `<button id="cookie-panel-settings-save-button">${config.saveLabel}</button><a href="${config.readMoreLink}">${config.readMoreLabel}</a>`
        : `<a href="${config.readMoreLink}">${config.readMoreLabel}</a><button id="cookie-panel-settings-save-button">${config.saveLabel}</button>`}
          </div>
        </div>
      </div>`;

    const settingsPanel = document.createElement("div");
    settingsPanel.innerHTML = html;
    if (bannerContainer) {
      const banner = document.getElementById("cookie-panel-banner__wrapper");
      banner.insertAdjacentElement("afterend", settingsPanel);
    } else {
      document.body.prepend(settingsPanel);
    }

    // Loop through category cookies and sync switches
    forceArray(config.categories).forEach((category) => {
      forceArray(category.cookies).forEach((cookie) => {
        const value = getCookieValue(cookie["cookie-name"]);
        if (value === cookie["cookie-value-accepted"]) {
          document.getElementById(category.id).checked = true;
        }
      });
    });

    document.getElementById("cookie-panel-settings-save-button").addEventListener("click", () => {
      settingsPanel.style.display = "none";
      saveCookieSettings();
    });

    return settingsPanel;
  };

  const showCookiePanelSettings = () => {
    if (!settingsContainer) {
      settingsContainer = renderSettingsPanel();
    }
    if (bannerContainer) bannerContainer.style.display = "none";
    settingsContainer.style.display = "block";

    // TODO Focus
  };
  window.showCookiePanelSettings = showCookiePanelSettings;

  // ---
  const renderBanner = () => {
    // Only show the reject all button if the label has been set
    const rejectLabelHtml = config.rejectLabel ? `<button id="cookie-panel-banner-reject-button">${config.rejectLabel}</button>` : "";

    const html = `<div class="cookie-panel-banner ${config.theme}" id="cookie-panel-banner">
    <div class="cookie-panel-banner__inner">
      ${config.title ? `<h1 class="cookie-panel-banner__title">${config.title}</h1>` : ""}
      ${config.description ? `<p class="cookie-panel-banner__description">${config.description}</p>` : ""}
      <div class="cookie-panel-banner__buttons">
        ${config.buttonOrder === "accept-left"
        ? `<button id="cookie-panel-banner-accept-button">${config.acceptLabel}</button>
          ${rejectLabelHtml}
          <button id="cookie-panel-banner-settings-button">${config.settingsLabel}</button>`
        : `<button id="cookie-panel-banner-settings-button">${config.settingsLabel}</button>
          <button id="cookie-panel-banner-accept-button">${config.acceptLabel}</button>
          ${rejectLabelHtml}`}
      </div>
    </div>
    </div>`;
    const banner = document.createElement("div");
    banner.setAttribute("id", "cookie-panel-banner__wrapper");
    banner.setAttribute("data-nosnippet", "");

    banner.innerHTML = html;

    document.body.insertAdjacentElement("afterbegin", banner);

    document.getElementById("cookie-panel-banner-accept-button").addEventListener("click", () => {
      document.getElementById("cookie-panel-banner").style.display = "none";
      acceptAllCookies();
    });

    document.getElementById("cookie-panel-banner-settings-button").addEventListener("click", () => {
      showCookiePanelSettings();
    });

    if (config.rejectLabel) {
      document.getElementById("cookie-panel-banner-reject-button").addEventListener("click", () => {
        document.getElementById("cookie-panel-banner").style.display = "none";
        rejectAllCookies();
      });
    }

    return banner;
  };

  const getData = (selector) => {
    let data = {};
    try {
      const json = document.querySelector(
        `script[type="application/json"][data-cookie-panel-selector="${selector}"]`
      );
      data = JSON.parse(json.textContent);
    } catch (err) {
      // Ignore errors here
    }
    return data;
  };

  const runSetup = () => {
    config = getData("config");
    config.page = getData("page-config");

    if (config.controlCookieInvalidateNumber !== undefined
      && config.controlCookieInvalidateNumber !== 0) {
      config.controlCookie = `${config.controlCookie}${config.controlCookieInvalidateNumber}`;
    }

    if (getCookieValue(config.controlCookie) !== "true") {
      bannerContainer = renderBanner();
    }

    // Add event listeners to all elements with data-cookie-panel-selector="open-settings"
    Array.prototype.slice.call(document.querySelectorAll("[data-cookie-panel-selector=\"open-settings\"]")).forEach((element) => {
      element.addEventListener("click", showCookiePanelSettings);
    });

    if (config.showSettings) showCookiePanelSettings();

    handleConsentedCookies();
  };

  if (document.readyState !== "loading") {
    runSetup();
  } else {
    document.addEventListener("DOMContentLoaded", runSetup);
  }
})();
