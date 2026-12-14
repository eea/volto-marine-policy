import React from 'react';
import { Message } from 'semantic-ui-react';
import { useHistory, useLocation } from 'react-router-dom';

import { getRenderer } from './renderers';
import LegacyView from './LegacyView';
import Sidebar from './components/Sidebar';
import {
  ARTICLE_SLUGS,
  getArticlePageClass,
  getDefaultCycle,
} from './constants';
import { readUrlState, writeUrlState } from './urlState';
import './styles.less';

// New data explorer block. The backend is a single generic endpoint; the
// frontend dispatches to a per-article renderer. Each article has its own page
// and its own block config. Articles without a renderer still fall back to the
// legacy explorer when their page is opened.
//
// The article and reporting period controls live inside the explorer itself
// (the Filters panel lead of a React renderer, the Sidebar of the legacy one),
// so the block view only resolves which article and cycle are active from the
// block data and the URL.
const MsfdDataExplorerBlockV2View = (props) => {
  const { editable, data = {} } = props;
  const history = useHistory();
  const location = useLocation();

  const urlState = readUrlState(location.search);
  const defaultArticle = data.article_select;
  // In edit mode the block data is the source of truth; in view mode a URL
  // override keeps old/shareable numeric links (e.g. ?msfd_article=4) working.
  const articleValue = editable
    ? defaultArticle
    : urlState.article || defaultArticle;
  const article = ARTICLE_SLUGS[articleValue] || articleValue;
  // The default reporting period depends on the article: A4 defaults to 2024,
  // A7 is always the 2012 reporting exercise.
  const cycle = urlState.cycle || getDefaultCycle(article);

  if (!article) {
    return editable ? <Message>Select article</Message> : null;
  }

  const handleSelectCycle = (value) => {
    writeUrlState(history, location, { cycle: value });
  };

  const Renderer = getRenderer(article);
  // The article also becomes a class on the block wrapper (e.g.
  // "msfd-explorer-v2 article-9"), so per-article tweaks can hook onto it.
  const wrapperClass = `msfd-explorer-v2 ${getArticlePageClass(
    article,
  )} cycle-${cycle}`;

  // React renderers render the article and period controls themselves, as the
  // lead of their Filters panel (see ScopeControls), so the block view only
  // hands them the state they need. The legacy explorer has no Filters panel:
  // it keeps the Sidebar component with those same controls.
  if (Renderer) {
    return (
      <div className={wrapperClass}>
        <Renderer
          {...props}
          article={article}
          cycle={cycle}
          onSelectCycle={handleSelectCycle}
        />
      </div>
    );
  }

  return (
    <div className={wrapperClass}>
      <div className="msfd-explorer-layout">
        <main className="msfd-explorer-main">
          <LegacyView {...props} data={{ ...data, article_select: article }} />
        </main>

        <Sidebar
          article={article}
          cycle={cycle}
          onSelectCycle={handleSelectCycle}
        />
      </div>
    </div>
  );
};

export default MsfdDataExplorerBlockV2View;
