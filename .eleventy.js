const CATEGORIEEN = {
  film:            { emoji: "🎬", label: "Film" },
  voorstelling:    { emoji: "🎭", label: "Voorstelling" },
  infosessie:      { emoji: "🩺", label: "Infosessie" },
  uitstap:         { emoji: "🚴", label: "Uitstap" },
  buurtactiviteit: { emoji: "🥞", label: "Buurtactiviteit" },
  buurtactie:      { emoji: "🌿", label: "Buurtactie" },
  buurtfeest:      { emoji: "🪑", label: "Buurtfeest" },
  tentoonstelling: { emoji: "💃", label: "Tentoonstelling" },
  "brugse-buurten": { emoji: "🏘️", label: "Aanbod Brugse Buurten" }
};

const WEEKDAGEN = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
const MAANDEN = ["januari", "februari", "maart", "april", "mei", "juni",
  "juli", "augustus", "september", "oktober", "november", "december"];
const MAANDEN_KORT = ["jan", "feb", "mrt", "apr", "mei", "jun",
  "jul", "aug", "sep", "okt", "nov", "dec"];

// YAML-datums worden als UTC-middernacht geparsed; lees in UTC om dag-verschuiving te vermijden.
function d(date) { return new Date(date); }

function hoofdletter(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function einde(ev) {
  return ev.data.einddatum ? new Date(ev.data.einddatum) : new Date(ev.data.datum);
}

// Kalenderdag in België (YYYY-MM-DD), zodat de tegel op de startdag zelf omschakelt.
function vandaagIso() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Brussels",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function isoDag(date) {
  if (date === undefined || date === null || date === "") return "";
  const x = d(date);
  if (Number.isNaN(x.getTime())) return "";
  return x.toISOString().slice(0, 10);
}

const fs = require("fs");
const path = require("path");
const { EleventyHtmlBasePlugin } = require("@11ty/eleventy");

// ── Sfeerbeelden: albums = submappen van images/sfeer/, foto's = bestanden erin.
// Nieuwe foto's uploaden = gewoon in de juiste (of een nieuwe) map droppen, geen
// CMS-invoer per foto nodig. sfeerbeelden-albums.json bevat titel, creatiedatum
// en bijschriften, beheerd via het CMS.
const SFEER_MAP = path.join(__dirname, "images", "sfeer");
const AFBEELDING_EXTENSIES = [".jpg", ".jpeg", ".png", ".webp"];

function sfeerbeeldenData() {
  let metaData = {};
  try {
    delete require.cache[require.resolve("./src/_data/sfeerbeelden-albums.json")];
    metaData = require("./src/_data/sfeerbeelden-albums.json");
  } catch (e) { /* nog geen metadata-bestand */ }

  const metaPerMap = {};
  (metaData.albums || []).forEach((a) => { metaPerMap[a.map] = a; });

  let mappen = [];
  try {
    mappen = fs.readdirSync(SFEER_MAP, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
  } catch (e) { /* images/sfeer bestaat nog niet */ }

  const albums = mappen.map((mapnaam) => {
    const meta = metaPerMap[mapnaam] || {};
    const bijschriftPerBestand = {};
    (meta.foto_bijschriften || []).forEach((f) => { bijschriftPerBestand[f.bestandsnaam] = f.bijschrift; });

    const bestanden = fs.readdirSync(path.join(SFEER_MAP, mapnaam))
      .filter((f) => AFBEELDING_EXTENSIES.includes(path.extname(f).toLowerCase()))
      .sort();

    const ruweDatum = String(meta.datum || "").trim();
    const datum = /^\d{4}-\d{2}-\d{2}/.test(ruweDatum) ? ruweDatum.slice(0, 10) : "";
    return {
      map: mapnaam,
      datum,
      titel: meta.titel || hoofdletter(mapnaam.replace(/-/g, " ")),
      fotos: bestanden.map((bestand) => ({
        foto: `/images/sfeer/${mapnaam}/${bestand}`,
        bijschrift: bijschriftPerBestand[bestand] || meta.bijschrift || ""
      }))
    };
  });

  // Nieuwste creatiedatum bovenaan. Zelfde dag: mapnaam. Zonder datum onderaan.
  albums.sort((a, b) => {
    if (a.datum && b.datum && a.datum !== b.datum) return a.datum < b.datum ? 1 : -1;
    if (a.datum && !b.datum) return -1;
    if (!a.datum && b.datum) return 1;
    if (a.map < b.map) return -1;
    if (a.map > b.map) return 1;
    return 0;
  });

  return { albums };
}

module.exports = function (eleventyConfig) {
  // Herschrijft absolute links (/css, /images, /over ...) met het pathPrefix,
  // zodat ze kloppen wanneer de site op een subpad draait (GitHub Pages).
  eleventyConfig.addPlugin(EleventyHtmlBasePlugin);

  eleventyConfig.addPassthroughCopy("images");
  eleventyConfig.addPassthroughCopy({ "src/css": "css" });
  // Beheer (hub / Decap / fotogalerijen) via Cloudflare Worker Basic Auth:
  // https://tpleintje-beheer.tpleintje.workers.dev — niet meer via GitHub Pages.

  eleventyConfig.addGlobalData("categorieen", CATEGORIEEN);
  // Huidig jaar bij elke build (voor de footer-copyright).
  eleventyConfig.addGlobalData("huidigJaar", () => new Date().getFullYear());
  // Huidige Belgische kalenderdag bij elke build (kalendertegel voor meerdaagse events).
  eleventyConfig.addGlobalData("vandaagIso", vandaagIso);
  eleventyConfig.addGlobalData("sfeerbeelden", sfeerbeeldenData);
  eleventyConfig.addWatchTarget("images/sfeer");

  // ── Datum-filters (Nederlands) ──
  eleventyConfig.addFilter("weekdag", (date) => WEEKDAGEN[d(date).getUTCDay()]);
  eleventyConfig.addFilter("dag", (date) => d(date).getUTCDate());
  eleventyConfig.addFilter("maandKort", (date) => MAANDEN_KORT[d(date).getUTCMonth()]);
  eleventyConfig.addFilter("isoDag", isoDag);
  eleventyConfig.addFilter("datumLang", (date) => {
    const x = d(date);
    return `${x.getUTCDate()} ${MAANDEN[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
  });

  // Volledige weergave incl. weekdag, met bereik-ondersteuning (bv. "6 & 7 juni")
  eleventyConfig.addFilter("datumGroot", (datum, einddatum) => {
    const a = d(datum);
    if (einddatum) {
      const b = d(einddatum);
      if (a.getUTCMonth() === b.getUTCMonth()) {
        return `${hoofdletter(WEEKDAGEN[a.getUTCDay()])} ${a.getUTCDate()} & ${WEEKDAGEN[b.getUTCDay()]} ${b.getUTCDate()} ${MAANDEN[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
      }
      return `${hoofdletter(WEEKDAGEN[a.getUTCDay()])} ${a.getUTCDate()} ${MAANDEN[a.getUTCMonth()]} – ${WEEKDAGEN[b.getUTCDay()]} ${b.getUTCDate()} ${MAANDEN[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
    }
    return `${hoofdletter(WEEKDAGEN[a.getUTCDay()])} ${a.getUTCDate()} ${MAANDEN[a.getUTCMonth()]} ${a.getUTCFullYear()}`;
  });

  // Dagweergave op de kalender-tegel: "17" of "6–7"
  eleventyConfig.addFilter("dagTegel", (datum, einddatum) => {
    const a = d(datum);
    if (einddatum) {
      const b = d(einddatum);
      if (a.getUTCMonth() === b.getUTCMonth()) return `${a.getUTCDate()}–${b.getUTCDate()}`;
    }
    return `${a.getUTCDate()}`;
  });

  // ── Collecties ──
  // Eén dag speling zodat een event op de dag zelf nog "komend" is.
  const vandaag = () => { const t = new Date(); t.setUTCHours(0, 0, 0, 0); return t; };

  eleventyConfig.addCollection("komende", (api) =>
    api.getFilteredByTag("event")
      .filter((ev) => einde(ev) >= vandaag())
      .sort((a, b) => new Date(a.data.datum) - new Date(b.data.datum))
  );

  eleventyConfig.addCollection("voorbije", (api) =>
    api.getFilteredByTag("event")
      .filter((ev) => einde(ev) < vandaag())
      .sort((a, b) => new Date(a.data.datum) - new Date(b.data.datum))
  );

  // Activiteit die met een foto bovenaan de startpagina uitgelicht wordt (CMS-vinkje).
  eleventyConfig.addCollection("uitgelicht", (api) =>
    api.getFilteredByTag("event")
      .filter((ev) => ev.data.uitgelicht && einde(ev) >= vandaag())
      .sort((a, b) => new Date(a.data.datum) - new Date(b.data.datum))
  );

  return {
    // Netlify serveert vanaf de wortel; GitHub Pages vanaf /tpleintje/.
    // Netlify zet altijd NETLIFY=true in de build-omgeving.
    pathPrefix: process.env.NETLIFY ? "/" : "/tpleintje/",
    dir: { input: "src", output: "_site", includes: "_includes", data: "_data" },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk"
  };
};
