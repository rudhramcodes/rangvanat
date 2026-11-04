import { useState } from 'react';
import { Plus } from 'lucide-react';

/**
 * Reusable luxury Accordion with smooth GPU-accelerated CSS Grid motion.
 *
 * @param {Array<{ id: string, question: string, answer: React.ReactNode | string }>} items
 * @param {boolean} [allowMultiple=true]
 * @param {string} [defaultOpenId]
 * @param {'sm' | 'md'} [size='md']
 * @param {string} [className='']
 */
export default function Accordion({
  items = [],
  allowMultiple = true,
  defaultOpenId = null,
  size = 'md',
  className = '',
}) {
  const [openIds, setOpenIds] = useState(() => {
    const set = new Set();
    if (defaultOpenId) set.add(defaultOpenId);
    return set;
  });

  const toggle = (id) => {
    setOpenIds((prev) => {
      const next = new Set(allowMultiple ? prev : []);
      if (prev.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  if (!items || items.length === 0) return null;

  const isSm = size === 'sm';

  return (
    <div className={`rv-accordion-wrapper divide-y divide-[var(--color-line)] border-y border-[var(--color-line)] ${className}`}>
      {items.map((item, index) => {
        const isOpen = openIds.has(item.id);
        const headerId = `accordion-header-${item.id}`;
        const panelId = `accordion-panel-${item.id}`;

        return (
          <div
            key={item.id || index}
            className={`rv-accordion-item transition-colors duration-300 ${
              isOpen ? 'bg-[var(--color-cream)]/35' : 'hover:bg-[var(--color-cream)]/20'
            }`}
          >
            <h3 className="m-0 p-0 text-inherit font-inherit">
              <button
                type="button"
                id={headerId}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
                className={`w-full flex items-center justify-between gap-4 text-left cursor-pointer group select-none transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-clay)] focus-visible:ring-offset-2 ${
                  isSm ? 'py-3.5 px-1 md:px-2' : 'py-5 md:py-6 px-3 md:px-4'
                }`}
              >
                <span
                  className={`transition-colors duration-200 pr-2 ${
                    isSm
                      ? 'text-sm font-semibold'
                      : 'text-base md:text-lg font-medium'
                  } ${
                    isOpen
                      ? 'text-[var(--color-clay)]'
                      : 'text-[var(--color-ink)] group-hover:text-[var(--color-clay)]'
                  }`}
                >
                  {item.question}
                </span>

                <span
                  className={`rounded-full flex items-center justify-center shrink-0 border transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isSm ? 'w-6 h-6' : 'w-8 h-8'
                  } ${
                    isOpen
                      ? 'border-[var(--color-clay)] text-[var(--color-clay)] bg-[var(--color-paper)] rotate-45 shadow-sm'
                      : 'border-[var(--color-line)] text-[var(--color-muted)] bg-[var(--color-paper)] group-hover:border-[var(--color-ink)] group-hover:text-[var(--color-ink)]'
                  }`}
                  aria-hidden="true"
                >
                  <Plus size={isSm ? 13 : 16} strokeWidth={2} />
                </span>
              </button>
            </h3>

            <div
              id={panelId}
              role="region"
              aria-labelledby={headerId}
              className="rv-accordion-content"
              style={{
                display: 'grid',
                gridTemplateRows: isOpen ? '1fr' : '0fr',
                transition: 'grid-template-rows 320ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <div
                className="rv-accordion-inner overflow-hidden min-h-0"
                style={{
                  opacity: isOpen ? 1 : 0,
                  transform: isOpen ? 'translateY(0)' : 'translateY(-6px)',
                  transition:
                    'opacity 260ms cubic-bezier(0.22, 1, 0.36, 1), transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <div
                  className={`pt-1 leading-relaxed text-[var(--color-muted)] space-y-2.5 ${
                    isSm ? 'pb-4 px-1 md:px-2 text-xs font-body' : 'pb-6 px-3 md:px-4 text-sm md:text-base'
                  }`}
                >
                  {typeof item.answer === 'string'
                    ? item.answer.split('\n\n').map((para, pIdx) => (
                        <p key={pIdx} className="m-0 leading-relaxed">
                          {para}
                        </p>
                      ))
                    : item.answer}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
