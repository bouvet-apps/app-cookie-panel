const libs = {
  common: require("/lib/xp/common"),
  content: require('/lib/xp/content')
};

const forceArray = (data) => {
  // eslint-disable-next-line no-restricted-globals
  if (data === undefined || data === null || (typeof data === "number" && isNaN(data))) return [];
  return Array.isArray(data) ? data : [data];
};
exports.forceArray = forceArray;

const controlCookieName = `${app.name}-cookie-control`;
exports.controlCookieName = controlCookieName;

const getCategoryId = category => `cookie-panel-${libs.common.sanitize(category.title)}`;
exports.getCategoryId = getCategoryId;

const normalizeSameSite = (value) => {
  const samesite = (value || "lax").toLowerCase();
  return ["unset", "none", "lax", "strict"].indexOf(samesite) !== -1 ? samesite : "lax";
};
exports.normalizeSameSite = normalizeSameSite;

const normalizeCookieAttributes = (cookie) => {
  const normalized = { ...cookie };
  
  // Normalize secure attribute to boolean
  normalized["cookie-secure"] = cookie["cookie-secure"] === true || cookie["cookie-secure"] === "true";
  
  // Normalize samesite to one of: unset, lax, strict, none
  normalized["cookie-samesite"] = normalizeSameSite(cookie["cookie-samesite"]);
  
  // SameSite=None requires Secure per browser spec
  if (normalized["cookie-samesite"] === "none") {
    normalized["cookie-secure"] = true;
  }
  
  return normalized;
};

const getCookieCategories = siteConfig => [{
  title: siteConfig["cookie-panel-required-title"],
  description: siteConfig["cookie-panel-required-description"],
  cookies: [],
  default: true
},
...forceArray(siteConfig["cookie-panel-categories"])
].map((category) => {
  const c = category;
  c.id = getCategoryId(c);
  // Normalize cookie attributes for each cookie in the category
  c.cookies = forceArray(c.cookies).map(cookie => normalizeCookieAttributes(cookie));
  return c;
});
exports.getCookieCategories = getCookieCategories;

const toBoolean = value => value === true || value === "true";
exports.toBoolean = toBoolean;

/**
 * Returns this app's config stored on the given site, or null if the app is not added to the site.
 */
const getAppConfigFromSite = (site) => {
  const entry = forceArray(site && site.data && site.data.siteConfig)
    .filter(siteConfig => siteConfig && siteConfig.applicationKey === app.name)[0];
  return entry ? entry.config || {} : null;
};
exports.getAppConfigFromSite = getAppConfigFromSite;

const getRootSiteConfig = () => {
  const rootSite = libs.content.query({
    count: 1,
    contentTypes: ["portal:site"],
    query: "_parentPath = \"/content\""
  }).hits[0];

  return rootSite ? getAppConfigFromSite(rootSite) : null;
};

/**
 * Resolves the effective config, following "Inherit config from main site" when it is checked.
 * Returns null if the config to inherit from cannot be found.
 */
exports.resolveSiteConfig = (appConfig) => {
  if (!appConfig) return null;
  return appConfig.inheritConfig ? getRootSiteConfig() : appConfig;
};
