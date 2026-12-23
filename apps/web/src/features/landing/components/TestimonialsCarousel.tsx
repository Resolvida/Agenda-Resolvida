import { useRef, useState, useEffect, useCallback } from "react";
import { ChevronLeft, ChevronRight, Quote, Star } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { cn } from "@/shared/lib/utils";

export type Testimonial = {
  name: string;
  role: string;
  quote: string;
  rating: number;
};

type TestimonialsCarouselProps = {
  items: readonly Testimonial[];
};

export const TestimonialsCarousel = ({ items }: TestimonialsCarouselProps) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const reduceMotion = useReducedMotion();
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);

  const update = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanPrev(el.scrollLeft > 8);
    setCanNext(el.scrollLeft < maxScroll - 8);

    // approximate active index based on scroll position
    const children = Array.from(el.children) as HTMLElement[];
    if (children.length === 0) return;
    const center = el.scrollLeft + el.clientWidth / 2;
    let closest = 0;
    let closestDist = Infinity;
    children.forEach((child, i) => {
      const childCenter = child.offsetLeft + child.offsetWidth / 2;
      const dist = Math.abs(center - childCenter);
      if (dist < closestDist) {
        closestDist = dist;
        closest = i;
      }
    });
    setActiveIndex(closest);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [update]);

  const scrollByPage = (direction: "prev" | "next") => {
    const el = trackRef.current;
    if (!el) return;
    const amount = Math.round(el.clientWidth * 0.85);
    el.scrollBy({
      left: direction === "next" ? amount : -amount,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  };

  const scrollToIndex = (index: number) => {
    const el = trackRef.current;
    if (!el) return;
    const child = el.children[index] as HTMLElement | undefined;
    if (!child) return;
    const left = child.offsetLeft - (el.clientWidth - child.offsetWidth) / 2;
    el.scrollTo({ left, behavior: reduceMotion ? "auto" : "smooth" });
  };

  return (
    <div className="relative">
      <div className="mb-5 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => scrollByPage("prev")}
          disabled={!canPrev}
          aria-label="Depoimento anterior"
          className={cn(
            "inline-flex h-10 w-10 items-center justify-center rounded-full border transition-all duration-200",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-champagne focus-visible:ring-offset-2 focus-visible:ring-offset-lp-offwhite",
            canPrev
              ? "border-lp-charcoal/20 text-lp-charcoal hover:-translate-y-0.5 hover:border-lp-charcoal/40 hover:bg-lp-charcoal/[0.03] active:scale-95"
              : "cursor-not-allowed border-lp-charcoal/10 text-lp-charcoal/30"
          )}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => scrollByPage("next")}
          disabled={!canNext}
          aria-label="Próximo depoimento"
          className={cn(
            "inline-flex h-10 w-10 items-center justify-center rounded-full border transition-all duration-200",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-champagne focus-visible:ring-offset-2 focus-visible:ring-offset-lp-offwhite",
            canNext
              ? "border-lp-charcoal/20 text-lp-charcoal hover:-translate-y-0.5 hover:border-lp-charcoal/40 hover:bg-lp-charcoal/[0.03] active:scale-95"
              : "cursor-not-allowed border-lp-charcoal/10 text-lp-charcoal/30"
          )}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div
        ref={trackRef}
        className={cn(
          "flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 scroll-smooth",
          "[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          "cursor-grab active:cursor-grabbing"
        )}
        style={{ scrollPaddingLeft: "1px", scrollPaddingRight: "1px" }}
        aria-label="Depoimentos de clientes"
        role="region"
        tabIndex={0}
      >
        {items.map((item) => (
          <article
            key={item.name}
            className={cn(
              "group relative flex min-h-[260px] shrink-0 snap-start flex-col rounded-2xl border border-lp-line/70 bg-white p-6",
              "transition-all duration-300 hover:-translate-y-1 hover:border-lp-champagne/40 hover:shadow-lg",
              "motion-reduce:transform-none motion-reduce:transition-none",
              "w-[88%] sm:w-[calc(50%-8px)] lg:w-[calc(33.333%-11px)]"
            )}
          >
            <div className="flex items-start justify-between gap-4">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-lp-champagne/12 text-lp-champagne-ink">
                <Quote className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="flex items-center gap-0.5" aria-label={`${item.rating} de 5 estrelas`}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={cn(
                      "h-3.5 w-3.5",
                      i < item.rating
                        ? "fill-lp-champagne text-lp-champagne"
                        : "fill-transparent text-lp-charcoal/15"
                    )}
                    aria-hidden="true"
                  />
                ))}
              </div>
            </div>

            <blockquote className="mt-5 flex-1 text-[14px] leading-relaxed text-lp-charcoal/75">
              “{item.quote}”
            </blockquote>

            <footer className="mt-6 border-t border-lp-line/60 pt-4">
              <p className="text-[13px] font-semibold text-lp-charcoal">{item.name}</p>
              <p className="mt-0.5 text-[11px] text-lp-charcoal/55">{item.role}</p>
            </footer>
          </article>
        ))}
      </div>

      <div className="mt-5 flex items-center justify-center gap-2" aria-label="Posição do carrossel">
        {items.map((_, index) => (
          <button
            key={index}
            type="button"
            onClick={() => scrollToIndex(index)}
            aria-label={`Ir para depoimento ${index + 1}`}
            aria-current={index === activeIndex ? "true" : undefined}
            className={cn(
              "h-2 rounded-full transition-all duration-300",
              index === activeIndex
                ? "w-6 bg-lp-champagne-ink"
                : "w-2 bg-lp-charcoal/20 hover:bg-lp-charcoal/35"
            )}
          />
        ))}
      </div>
    </div>
  );
};

export default TestimonialsCarousel;
