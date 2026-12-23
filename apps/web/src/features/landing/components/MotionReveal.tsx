import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import type { ReactNode } from "react";

type MotionRevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  /** Vertical offset in px for the reveal. */
  y?: number;
  as?: keyof typeof motion;
} & Omit<HTMLMotionProps<"div">, "children" | "className">;

/**
 * Scroll-reveal wrapper using framer-motion.
 * Reveals once when entering the viewport. Respects prefers-reduced-motion.
 */
export const MotionReveal = ({
  children,
  className,
  delay = 0,
  y = 20,
  ...props
}: MotionRevealProps) => {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { duration: 0.6, ease: [0.22, 1, 0.36, 1], delay }
      }
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
};

type MotionStaggerProps = {
  children: ReactNode;
  className?: string;
  stagger?: number;
  delay?: number;
  y?: number;
};

/**
 * Container that staggers the reveal of its direct MotionReveal/MotionItem children.
 */
export const MotionStagger = ({
  children,
  className,
  stagger = 0.1,
  delay = 0,
}: MotionStaggerProps) => {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.2 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: reduceMotion ? 0 : stagger,
            delayChildren: reduceMotion ? 0 : delay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const MotionItem = ({
  children,
  className,
  y = 20,
}: {
  children: ReactNode;
  className?: string;
  y?: number;
}) => {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      variants={{
        hidden: reduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export default MotionReveal;
