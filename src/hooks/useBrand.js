import { createElement, useEffect, useState } from "react";
import { API_BASE_URL, STATIC_BASE_URL } from "../api/config";
import bundledLogo from "../assets/logo.svg";

// Branding from Site Settings (website name, logo, icon), fetched once and shared.
let cache = null;
let pending = null;
const EMPTY = { name: "", logo: "", icon: "" };
const abs = (u) => (u ? (/^https?:/.test(u) ? u : `${STATIC_BASE_URL}${u}`) : "");
const load = () => {
  pending = pending || fetch(`${API_BASE_URL}/public/settings`)
    .then((r) => r.json())
    .then((d) => {
      const s = d?.settings || {};
      cache = { name: s.websiteName || "", logo: abs(s.logo), icon: abs(s.icon) };
      document.title = cache.name ? `${cache.name} Admin` : "Admin";
      return cache;
    })
    .catch(() => { cache = EMPTY; return cache; });
  return pending;
};

function useBranding() {
  const [b, setB] = useState(cache || EMPTY);
  useEffect(() => {
    if (cache) return undefined;
    let alive = true;
    load().then((v) => alive && setB(v));
    return () => { alive = false; };
  }, []);
  return b;
}

/** Site name from the public settings; also titles the browser tab. */
export default function useBrand() {
  return useBranding().name;
}

/**
 * The logo set in Site Settings, shown on its own (no site name beside it); the bundled mark
 * when none is set. `className` sets the height; an uploaded logo keeps its own width.
 */
export function BrandLogo({ className = "" }) {
  const { logo, name } = useBranding();
  const [broken, setBroken] = useState("");
  if (logo && broken !== logo) {
    return createElement("img", {
      src: logo, alt: name || "", onError: () => setBroken(logo),
      className: `${className.replace(/\bw-\S+/g, "")} w-auto max-w-[180px] object-contain shrink-0`
    });
  }
  return createElement("img", { src: bundledLogo, alt: "", className });
}
