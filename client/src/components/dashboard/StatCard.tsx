import { memo, useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';

interface Props {
  label:  string;
  value:  string | number;
  icon:   LucideIcon;
  accent: string;     // hex color
  index?: number;
  hint?:  string;
}

const useCountUp = (target: string | number, play: boolean) => {
  const [display, setDisplay] = useState<string | number>(typeof target === 'number' ? 0 : target);
  useEffect(() => {
    if (!play || typeof target !== 'number') { setDisplay(target); return; }
    let raf = 0;
    const start = performance.now();
    const dur = 700;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, play]);
  return display;
};

const StatCard = ({ label, value, icon: Icon, accent, index = 0, hint }: Props) => {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const display = useCountUp(value, inView);

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 10 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.35, delay: index * 0.05, ease: [0.22, 1, 0.36, 1] }}
      className="card card-interactive shadow-soft p-5"
    >
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-gray-500 text-[13px] font-medium mb-2">{label}</p>
          <p className="text-[1.75rem] leading-none font-bold text-gray-900 tabular-nums tracking-tight">{display}</p>
          {hint && <p className="text-gray-400 text-xs mt-2">{hint}</p>}
        </div>
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ backgroundColor: `${accent}14` }}
        >
          <Icon className="w-[18px] h-[18px]" style={{ color: accent }} strokeWidth={2} />
        </div>
      </div>
    </motion.div>
  );
};

export default memo(StatCard);
