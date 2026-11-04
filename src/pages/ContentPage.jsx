import { resolveContentPages } from '../../shared/contentPages.js';
import { useStore } from '../context/store';
import Accordion from '../components/Accordion.jsx';

export default function ContentPage({ slug, navigate }) {
  const { settings } = useStore();
  const pages = resolveContentPages(settings?.pages);
  const page = pages.find((p) => p.slug === slug && p.published !== false);

  const isFaq =
    slug === 'faq' ||
    slug?.includes('faq') ||
    page?.title?.toLowerCase().includes('frequently asked') ||
    page?.title?.toLowerCase().includes('faq');

  const parseFaqContent = (body = '') => {
    if (!body) return { intro: '', items: [] };
    const normalized = body.replace(/\r\n/g, '\n');
    const parts = normalized.split(/\n##\s+/);
    const hasIntro = !parts[0]?.startsWith('## ');
    const intro = hasIntro ? parts[0]?.trim() : '';
    const rawItems = hasIntro ? parts.slice(1) : [parts[0].replace(/^##\s+/, ''), ...parts.slice(1)];

    const items = rawItems.map((part, index) => {
      const firstNewline = part.indexOf('\n');
      if (firstNewline === -1) {
        return { id: `faq-item-${index}`, question: part.trim(), answer: '' };
      }
      const question = part.slice(0, firstNewline).trim();
      const answer = part.slice(firstNewline + 1).trim();
      return { id: `faq-item-${index}`, question, answer };
    });

    return { intro, items };
  };

  const { intro, items: faqItems } = isFaq && page?.body ? parseFaqContent(page.body) : { intro: '', items: [] };

  const renderEditorialContent = (body = '') => {
    if (!body) return null;
    const lines = body.replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim().length > 0);

    return lines.map((line, idx) => {
      if (line.startsWith('## ')) {
        return (
          <h2 key={idx} className="font-display text-2xl text-[var(--color-ink)] font-normal mt-10 mb-3 pt-4 border-t border-[var(--color-line)] first:border-t-0 first:pt-0 first:mt-4">
            {line.slice(3)}
          </h2>
        );
      }
      if (line.startsWith('- ')) {
        return (
          <li key={idx} className="ml-5 list-disc text-sm md:text-base text-[var(--color-muted)] leading-relaxed my-1.5">
            {line.slice(2)}
          </li>
        );
      }
      if (/^\d+\.\s/.test(line)) {
        return (
          <li key={idx} className="ml-5 list-decimal text-sm md:text-base text-[var(--color-muted)] leading-relaxed my-1.5">
            {line.replace(/^\d+\.\s/, '')}
          </li>
        );
      }
      return (
        <p key={idx} className="text-sm md:text-base text-[var(--color-muted)] leading-relaxed my-3.5">
          {line}
        </p>
      );
    });
  };

  return (
    <main id="main-content" className="reading-page">
      <aside>
        <a
          href="/"
          onClick={(e) => {
            if (navigate) {
              e.preventDefault();
              navigate({ page: 'home' });
            }
          }}
        >
          ← Back to Rangvanat
        </a>
        {pages
          .filter((p) => p.published !== false)
          .map((p) => (
            <a
              href={`/pages/${p.slug}`}
              key={p.slug}
              aria-current={p.slug === slug ? 'page' : undefined}
              onClick={(e) => {
                if (navigate) {
                  e.preventDefault();
                  navigate({ page: 'content', id: p.slug });
                }
              }}
            >
              {p.title}
            </a>
          ))}
      </aside>

      <article>
        <h1>{page?.title || (settings ? 'Page unavailable' : 'Loading…')}</h1>

        {isFaq && faqItems.length > 0 ? (
          <div className="space-y-6">
            {intro && (
              <p className="text-[var(--color-muted)] text-base md:text-lg leading-relaxed max-w-2xl mb-6">
                {intro}
              </p>
            )}
            <Accordion items={faqItems} allowMultiple={true} defaultOpenId="faq-item-0" />
          </div>
        ) : (
          renderEditorialContent(page?.body)
        )}

        {page && (
          <div className="pt-8 mt-8 border-t border-[var(--color-line)]">
            <a
              className="story-link"
              href="/contact"
              onClick={(e) => {
                if (navigate) {
                  e.preventDefault();
                  navigate({ page: 'contact' });
                }
              }}
            >
              Contact the studio ↗
            </a>
          </div>
        )}
      </article>
    </main>
  );
}
