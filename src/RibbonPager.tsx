import { useEffect, useState, type RefObject } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

function scrollEdges(bar: HTMLDivElement) {
  return { left: bar.scrollLeft > 1, right: bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 1 };
}

export function RibbonPager({ ribbon }: { ribbon: RefObject<HTMLDivElement | null> }) {
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const bar = ribbon.current!;
    const update = () => {
      const { left, right } = scrollEdges(bar);
      setEdges(old => old.left === left && old.right === right ? old : { left, right });
    };
    bar.scrollLeft = 0;
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    for (const group of bar.children) observer.observe(group);
    bar.addEventListener("scroll", update);
    update();
    return () => { observer.disconnect(); bar.removeEventListener("scroll", update); };
  }, [ribbon]);

  function advance(forward: boolean) {
    const bar = ribbon.current!;
    const rect = bar.getBoundingClientRect();
    const start = rect.left + parseFloat(getComputedStyle(bar).paddingLeft);
    const end = rect.right - parseFloat(getComputedStyle(bar).paddingRight);
    const width = end - start;
    const groups = Array.from(bar.children, group => group.getBoundingClientRect());
    const target = forward ? groups.find(g => g.right > end + 1) : groups.reverse().find(g => g.left < start - 1);
    let distance = forward ? width : -width;
    if (target) {
      const near = forward ? target.left - start : target.right - end;
      const far = forward ? target.right - end : target.left - start;
      distance = (forward ? near > 1 : near < -1) ? near : far;
    }
    const next = bar.scrollLeft + Math.max(-width, Math.min(distance, width));
    bar.scrollLeft = next;
    setEdges(scrollEdges(bar));
  }

  if (!edges.left && !edges.right) return null;
  return <div className="android-group-pager" onMouseDown={event => event.preventDefault()}>
    <button aria-label="이전 도구 그룹" disabled={!edges.left} onClick={() => advance(false)}><ChevronLeft size={18}/></button>
    <button aria-label="다음 도구 그룹" disabled={!edges.right} onClick={() => advance(true)}><ChevronRight size={18}/></button>
  </div>;
}
