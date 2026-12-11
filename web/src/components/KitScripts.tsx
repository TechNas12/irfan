"use client";

import { useEffect } from "react";

/* The design kit's behaviour (public/assets): nav sheet, hover and entrance motion, layout helpers,
   diagram cards, the hero's ground and the dealt moment. Loaded once, after React has hydrated, so the
   kit never edits markup React is still matching. The landing page is always reached by a full load
   (plain <a href="/">), so its entrance, diagram and moment mount there. */
const SCRIPTS = [
  "/assets/system.js",
  "/assets/motion/motion.js",
  "/assets/layout/layout.js",
  "/assets/diagrams/mount.js",
];

export default function KitScripts() {
  useEffect(() => {
    for (const src of SCRIPTS) {
      if (document.querySelector(`script[src="${src}"]`)) continue;
      const s = document.createElement("script");
      s.type = "module";
      s.src = src;
      document.body.appendChild(s);
    }
  }, []);
  return null;
}
