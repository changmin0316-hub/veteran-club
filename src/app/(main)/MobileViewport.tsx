"use client";

import { useEffect } from "react";

export default function MobileViewport() {
  useEffect(() => {
    const view = window.visualViewport;
    const root = document.documentElement;
    let frame = 0;
    const update = () => {
      const height = view?.height ?? innerHeight;
      const top = view?.offsetTop ?? 0;
      root.style.setProperty("--vc-visible", height + "px");
      root.style.setProperty("--vc-offset", top + "px");
      const field = document.activeElement;
      if (!(field instanceof HTMLElement) || !field.matches(".vc-main input:not([type=checkbox],[type=radio],[type=file]), .vc-main textarea")) return;
      if (!matchMedia("(max-width: 1440px), (pointer: coarse), (max-height: 500px)").matches || (view && view.scale > 1.05)) return;
      const box = field.getBoundingClientRect();
      const body = field.closest(".vc-modal-body")?.getBoundingClientRect();
      const low = body ? body.top : Math.max(top, document.querySelector(".vc-mtop")?.getBoundingClientRect().bottom ?? 0);
      const high = body ? body.bottom : top + height;
      if (box.top < low + 12 || box.bottom > high - 12)
        field.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    document.addEventListener("focusin", schedule);
    window.addEventListener("resize", schedule);
    view?.addEventListener("resize", schedule);
    view?.addEventListener("scroll", schedule);
    update();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", schedule);
      window.removeEventListener("resize", schedule);
      view?.removeEventListener("resize", schedule);
      view?.removeEventListener("scroll", schedule);
      root.style.removeProperty("--vc-visible");
      root.style.removeProperty("--vc-offset");
    };
  }, []);
  return null;
}
