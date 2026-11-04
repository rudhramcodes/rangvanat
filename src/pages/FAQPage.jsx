import { CONTENT_PAGES } from '../../shared/contentPages.js';
import Accordion from '../components/Accordion.jsx';

export default function FAQPage({ navigate }) {
  const sections = CONTENT_PAGES.find((p) => p.slug === 'faq').body.split('\n## ').slice(1);
  const items = sections.map((section, idx) => {
    const [q, ...answer] = section.split('\n');
    return {
      id: `faq-page-${idx}`,
      question: q.trim(),
      answer: answer.join('\n').trim(),
    };
  });

  return (
    <main id="main-content" className="faq-layout">
      <header>
        <nav className="screen-breadcrumb" aria-label="Breadcrumb">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate({ page: 'home' });
            }}
          >
            Home
          </a>
          <span>/</span>
          <span>Help</span>
        </nav>
        <h1>
          A little
          <br />
          <em>clarity.</em>
        </h1>
        <p>
          Everything you need to know about your pieces, from finding the right fit to caring for them.
        </p>
        <button className="story-link" onClick={() => navigate({ page: 'contact' })}>
          Talk to our atelier ↗
        </button>
      </header>
      <div>
        <section className="faq-group">
          <h2>Shopping &amp; order help</h2>
          <Accordion items={items} allowMultiple={true} defaultOpenId="faq-page-0" />
        </section>
      </div>
    </main>
  );
}
