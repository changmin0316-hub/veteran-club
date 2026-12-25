"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";

// Keep the actual scroll element available to the member editor.
const ScrollGrid = forwardRef<HTMLDivElement, { className: string; children: ReactNode }>(
  function ScrollGrid({ className, children }, ref) {
    const grid = useRef<HTMLDivElement>(null);
    useImperativeHandle(ref, () => grid.current!, []);
    const [edges, setEdges] = useState(0);
    useEffect(() => {
      const el = grid.current!;
      const update = () => {
        const remaining = el.scrollWidth - el.clientWidth - el.scrollLeft;
        setEdges((el.scrollLeft > 1 ? 1 : 0) | (remaining > 1 ? 2 : 0));
      };
      const observer = new ResizeObserver(update);
      observer.observe(el);
      if (el.firstElementChild) observer.observe(el.firstElementChild);
      el.addEventListener("scroll", update, { passive: true });
      update();
      return () => {
        observer.disconnect();
        el.removeEventListener("scroll", update);
      };
    }, []);
    function move(direction: number) {
      const el = grid.current!;
      const pinned = Array.from(el.querySelectorAll("thead tr:first-child th"))
        .filter(cell => getComputedStyle(cell).left !== "auto")
        .reduce((width, cell) => width + cell.getBoundingClientRect().width, 0);
      el.scrollBy({ left: direction * Math.max(64, el.clientWidth - pinned - 24),
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
    return <>
      {edges !== 0 && (
        <div className="vc-grid-tools">
          <button type="button" aria-label="표 왼쪽으로 이동" disabled={!(edges & 1)} onClick={() => move(-1)}>←</button>
          <span>좌우로 밀어 보기</span>
          <button type="button" aria-label="표 오른쪽으로 이동" disabled={!(edges & 2)} onClick={() => move(1)}>→</button>
        </div>
      )}
      <div ref={grid} tabIndex={0} className={className}>{children}</div>
    </>;
  }
);

export default ScrollGrid;
