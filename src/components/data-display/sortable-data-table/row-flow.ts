import { useLayoutEffect, useRef, type RefObject } from 'react'
import { motionTokensV2 as motionTokens } from '../../../design-system/motion/motion-tokens'
import { opacity as opacityToken } from '../../../design-system/tokens/tokens'

type Placement = { keys: string[]; page: number; order: string; loading: boolean; tops: Map<string, number>; height: number };

/**
 * Moves the body rows after their order, page or data changed. Rows never cross each other:
 * a re-sort lets every row rise a short way into its new slot, while rows that only
 * close or open a gap slide the whole way, because their order among themselves is unchanged.
 */
export function useRowFlow(table: RefObject<HTMLTableElement | null>, scroller: RefObject<HTMLDivElement | null>, keys: string[], page: number, order: string, loading: boolean, reduced: boolean) {
  const seen = useRef<Placement | null>(null);
  const signature = keys.join("\u0000");
  useLayoutEffect(() => {
    const node = table.current;
    const body = node?.tBodies[0];
    if (!node || !body) return;
    const read = () => ({ tops: new Map([...body.querySelectorAll<HTMLTableRowElement>("tr[data-key]")].map(row => [row.dataset.key!, row.offsetTop])), height: node.offsetHeight });
    const before = seen.current;
    const now = read();
    seen.current = { keys, page, order, loading, ...now };
    const changed = before && (before.order !== order || before.page !== page || before.loading !== loading || before.keys.join("\u0000") !== signature);
    if (before && changed && !loading && "animate" in body) {
      const easing = `cubic-bezier(${motionTokens.ease.enter.join(",")})`;
      const was = new Map(before.keys.map((key, index) => [key, index]));
      const stays = new Set(keys);
      const reordered = before.order !== order || before.keys.filter(key => stays.has(key)).join("\u0000") !== keys.filter(key => was.has(key)).join("\u0000");
      const turned = before.page !== page && before.order === order;
      const rows = [...body.querySelectorAll<HTMLTableRowElement>("tr[data-row]")];
      // Only the first screenful moves; a long list changes at once below it.
      // An arriving row waits only when a row already there has to slide out of its way.
      const slides = keys.some(key => was.has(key) && (before.tops.get(key) ?? 0) !== (now.tops.get(key) ?? 0))
      keys.slice(0, 40).forEach((key, index) => {
        const from = was.get(key);
        const stagger = Math.min(index, 6) * motionTokens.stagger.char;
        let start: Keyframe | null = null;
        let delay = 0;
        let duration: number = motionTokens.duration.standard;
        if (turned) { start = { opacity: Number(opacityToken.soft), transform: `translateX(${motionTokens.distance.lg * Math.sign(page - before.page)}px)` }; delay = stagger; }
        else if (before.loading) { start = { opacity: 0 }; delay = stagger; }
        else if (reordered) {
          // Every row rises from just below its slot. One shared direction means no two rows can overlap.
          start = { opacity: Number(opacityToken.muted), transform: `translateY(${motionTokens.distance.md}px)` };
          delay = stagger;
        } else if (from === undefined) { start = { opacity: slides ? 0 : Number(opacityToken.soft) }; delay = slides ? motionTokens.duration.fast : 0; }
        else {
          const delta = (before.tops.get(key) ?? 0) - (now.tops.get(key) ?? 0);
          if (!delta) return;
          start = { transform: `translateY(${delta}px)` };
          duration = motionTokens.duration.considered;
        }
        if (reduced) { if (!("opacity" in start)) return; start = { opacity: Number(opacityToken.soft) }; delay = 0; duration = motionTokens.duration.fast; }
        rows.filter(row => row.dataset.row === key).forEach(row => {
          row.getAnimations().forEach(animation => { if (animation.id === "row-flow") animation.cancel(); });
          row.animate([start!, { opacity: 1, transform: "translate(0)" }], { duration: duration * 1000, delay: delay * 1000, easing, fill: "backwards" }).id = "row-flow";
        });
      });
      if (!reduced && before.height !== now.height) scroller.current?.animate([{ height: `${before.height}px`, overflowY: "hidden" }, { height: `${now.height}px`, overflowY: "hidden" }], { duration: motionTokens.duration.standard * 1000, easing });
    }
    if (typeof ResizeObserver === "undefined") return;
    // Opening a detail row moves the ones below it without a render, so keep the positions current.
    const observer = new ResizeObserver(() => { if (seen.current) Object.assign(seen.current, read()); });
    observer.observe(body);
    return () => observer.disconnect();
  }, [signature, page, order, loading, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
}
