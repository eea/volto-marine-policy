import Article4 from './Article4';
import Article7 from './Article7';
import Article9 from './Article9';
import Article1314 from './Article1314';
import Article193 from './Article193';

// Registry of per-article React renderers. Anything not listed here falls back
// to the legacy server rendered explorer (see View.jsx).
const RENDERERS = {
  'marine-units': Article4,
  'competent-authorities': Article7,
  'determination-of-good-environmental-status': Article9,
  // Articles 13 and 14 share one combined explorer page: both slugs resolve
  // to the same renderer, which shows the measures and the exceptions.
  'programmes-of-measures-progress-of-pom': Article1314,
  exceptions: Article1314,
  'datasets-used': Article193,
};

export const getRenderer = (articleSlug) => RENDERERS[articleSlug] || null;

export default RENDERERS;
