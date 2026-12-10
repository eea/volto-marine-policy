import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Dropdown, Icon } from 'semantic-ui-react';

import { getPeriodConfig, MSFD_ARTICLES, articlePageHref } from '../constants';

// The closed article control shows the active entry, e.g.
// "Article 9 - Good Environmental Status"; the combined 13/14 entry reads
// "Article 13 & 14 Programmes of Measures & Exceptions".
const activeArticleLabel = (article) => {
  const active = MSFD_ARTICLES.find((item) => item.slug === article);

  if (!active) return 'Select an article';

  return `Article ${active.number.replace(' / ', ' & ')} ${
    active.number.includes('/') ? '' : '- '
  }${active.label}`;
};

// The two controls that scope the whole explorer: which article is open (each
// article is its own page) and which reporting period the data is taken from.
// They sit in the top band of the Filters panel, above the facet groups, so
// every control the user needs lives inside the panel; `Sidebar` keeps them
// for the legacy explorer, which has no Filters panel of its own.
//
// The article control is a collapsed list rather than a dropdown because each
// entry carries two rows of text (number over label) and the list is short
// enough to scan once opened. It renders as two `.msfd-field`s (no wrapper
// element) so FilterPanel can lay it out on the same lead row as the other
// controls - e.g. the record type toggles of the Article 13/14 explorer.
const ScopeControls = ({ article, cycle, onSelectCycle }) => {
  const [articlesOpen, setArticlesOpen] = React.useState(false);
  const location = useLocation();
  const period = getPeriodConfig(article);

  return (
    <>
      <div
        className={`msfd-field msfd-scope-articles${
          articlesOpen ? ' is-open' : ''
        }`}
      >
        <span className="msfd-field-label">MSFD Articles</span>

        <button
          type="button"
          className="msfd-scope-toggle"
          aria-expanded={articlesOpen}
          aria-controls="msfd-scope-articles-list"
          onClick={() => setArticlesOpen((open) => !open)}
        >
          <span className="msfd-scope-toggle-text">
            {activeArticleLabel(article)}
          </span>
          <Icon name="dropdown" />
        </button>

        {articlesOpen ? (
          <ul id="msfd-scope-articles-list" className="msfd-articles-list">
            {MSFD_ARTICLES.map((item) => {
              const active = item.slug === article;

              return (
                <li
                  key={item.slug}
                  className={`msfd-articles-item ${active ? 'is-active' : ''}`}
                >
                  <Link
                    className="msfd-articles-link"
                    to={articlePageHref(location.pathname, item.page)}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setArticlesOpen(false)}
                  >
                    <Icon
                      className="msfd-articles-icon"
                      name={active ? 'caret down' : 'caret right'}
                    />
                    <span className="msfd-articles-number">
                      Article {item.number}
                    </span>
                    <span className="msfd-articles-label">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      <div className="msfd-field msfd-scope-period">
        <span className="msfd-field-label">{period.heading}</span>

        {period.static ? (
          <p className="msfd-period-static">{period.static}</p>
        ) : (
          <Dropdown
            selection
            fluid
            className="msfd-cycle-dropdown"
            options={period.options}
            value={cycle}
            onChange={(event, data) => onSelectCycle(data.value)}
          />
        )}
      </div>
    </>
  );
};

export default ScopeControls;
