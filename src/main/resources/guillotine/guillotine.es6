/**
 * Guillotine extension, compatible with Guillotine 8 (XP 8.0+) and Guillotine 9 (XP 8.1+).
 * Adds `cookiePanel(key: ID)` to the HeadlessCms type (the `guillotine` field).
 */
const libs = {
  content: require("/lib/xp/content"),
  context: require("/lib/xp/context"),
  util: require("/lib/util")
};

const TYPE = {
  CONFIG: "CookiePanel_Config",
  CONTROL_COOKIE: "CookiePanel_ControlCookie",
  CATEGORY: "CookiePanel_Category",
  COOKIE: "CookiePanel_Cookie"
};

const toInt = (value) => {
  const number = parseInt(value);
  // eslint-disable-next-line no-restricted-globals
  return isNaN(number) ? null : number;
};

const runInRequestedBranch = (localContext, callback) => {
  if (!localContext.project || !localContext.branch) return callback();
  return libs.context.run({
    repository: `com.enonic.cms.${localContext.project}`,
    branch: localContext.branch
  }, callback);
};

const getSite = (key) => {
  try {
    return libs.content.getSite({ key });
  } catch (e) {
    // Malformed keys are treated like unknown keys
    return null;
  }
};

const getContent = (key) => {
  try {
    return libs.content.get({ key });
  } catch (e) {
    return null;
  }
};

const toCookie = cookie => ({
  name: cookie["cookie-name"],
  acceptedValue: cookie["cookie-value-accepted"],
  rejectedValue: cookie["cookie-value-rejected"],
  secure: cookie["cookie-secure"],
  sameSite: cookie["cookie-samesite"]
});

const toCategory = category => ({
  title: category.title,
  description: category.description,
  required: category.default === true,
  cookies: category.cookies.map(toCookie)
});

const toCookiePanelConfig = (siteConfig) => {
  const controlCookieSameSite = libs.util.normalizeSameSite(siteConfig["control-cookie-samesite"]);
  return {
    title: siteConfig["cookie-panel-text-title"],
    description: siteConfig["cookie-panel-text-description"],
    settingsButtonLabel: siteConfig["cookie-panel-settings-button-label"],
    acceptButtonLabel: siteConfig["cookie-panel-accept-button-label"],
    rejectButtonLabel: siteConfig["cookie-panel-reject-button-label"],
    saveButtonLabel: siteConfig["cookie-panel-save-button-label"],
    readMoreLinkLabel: siteConfig["cookie-panel-read-more-link-label"],
    // Resolved lazily by the readMoreLink resolver
    readMoreLinkId: siteConfig["cookie-panel-read-more-link"],
    theme: siteConfig["cookie-panel-theme"],
    buttonOrder: siteConfig["cookie-panel-button-order"],
    reloadOnSave: libs.util.toBoolean(siteConfig["cookie-panel-reload-on-save"]),
    controlCookie: {
      secure: controlCookieSameSite === "none" || libs.util.toBoolean(siteConfig["control-cookie-secure"]),
      sameSite: controlCookieSameSite,
      expireAfterDays: toInt(siteConfig["control-cookie-expire-after-days"]),
      invalidateNumber: toInt(siteConfig["control-cookie-invalidate-number"])
    },
    categories: libs.util.getCookieCategories(siteConfig).map(toCategory)
  };
};

const resolveCookiePanel = (env) => {
  const localContext = env.localContext || {};

  // Mirrors the page processor, which only renders in live mode
  if (localContext.branch !== "master") return null;

  // scopeKey: Guillotine 9, siteKey: Guillotine 8 (defaults to "/")
  const key = env.args.key || localContext.scopeKey || localContext.siteKey;
  if (!key || key === "/") return null;

  return runInRequestedBranch(localContext, () => {
    const site = getSite(key);
    const siteConfig = libs.util.resolveSiteConfig(libs.util.getAppConfigFromSite(site));
    return siteConfig ? toCookiePanelConfig(siteConfig) : null;
  });
};

const resolveReadMoreLink = (env) => {
  const id = env.source.readMoreLinkId;
  if (!id) return null;
  return runInRequestedBranch(env.localContext || {}, () => getContent(id));
};

exports.extensions = graphQL => ({
  types: {
    [TYPE.CONFIG]: {
      description: "Cookie Panel configuration for a site",
      fields: {
        title: { type: graphQL.GraphQLString },
        description: { type: graphQL.GraphQLString },
        settingsButtonLabel: { type: graphQL.GraphQLString },
        acceptButtonLabel: { type: graphQL.GraphQLString },
        rejectButtonLabel: { type: graphQL.GraphQLString },
        saveButtonLabel: { type: graphQL.GraphQLString },
        readMoreLinkLabel: { type: graphQL.GraphQLString },
        readMoreLink: { type: graphQL.reference("Content") },
        theme: { type: graphQL.GraphQLString },
        buttonOrder: { type: graphQL.GraphQLString },
        reloadOnSave: { type: graphQL.nonNull(graphQL.GraphQLBoolean) },
        controlCookie: { type: graphQL.nonNull(graphQL.reference(TYPE.CONTROL_COOKIE)) },
        categories: { type: graphQL.nonNull(graphQL.list(graphQL.nonNull(graphQL.reference(TYPE.CATEGORY)))) }
      }
    },
    [TYPE.CONTROL_COOKIE]: {
      description: "Attributes of the Cookie Panel control cookie",
      fields: {
        secure: { type: graphQL.nonNull(graphQL.GraphQLBoolean) },
        sameSite: { type: graphQL.nonNull(graphQL.GraphQLString) },
        expireAfterDays: { type: graphQL.GraphQLInt },
        invalidateNumber: { type: graphQL.GraphQLInt }
      }
    },
    [TYPE.CATEGORY]: {
      description: "Cookie Panel cookie category. The first category is the required category.",
      fields: {
        title: { type: graphQL.GraphQLString },
        description: { type: graphQL.GraphQLString },
        required: { type: graphQL.nonNull(graphQL.GraphQLBoolean) },
        cookies: { type: graphQL.nonNull(graphQL.list(graphQL.nonNull(graphQL.reference(TYPE.COOKIE)))) }
      }
    },
    [TYPE.COOKIE]: {
      description: "Cookie Panel cookie",
      fields: {
        name: { type: graphQL.GraphQLString },
        acceptedValue: { type: graphQL.GraphQLString },
        rejectedValue: { type: graphQL.GraphQLString },
        secure: { type: graphQL.nonNull(graphQL.GraphQLBoolean) },
        sameSite: { type: graphQL.nonNull(graphQL.GraphQLString) }
      }
    }
  },
  creationCallbacks: {
    HeadlessCms: (params) => {
      params.addFields({
        cookiePanel: {
          type: graphQL.reference(TYPE.CONFIG),
          args: {
            key: graphQL.GraphQLID
          }
        }
      });
    }
  },
  resolvers: {
    HeadlessCms: {
      cookiePanel: resolveCookiePanel
    },
    [TYPE.CONFIG]: {
      readMoreLink: resolveReadMoreLink
    }
  }
});
