import React from 'react';
import LegacyView from '../LegacyView';
import Article1314Explorer from './Article1314Explorer';

// Reporting periods that have a dedicated backend provider and share the new
// React explorer. Only the 2024 exercise exists for this pair of articles.
const SUPPORTED_PERIODS = ['2024'];

// Article 13 + 14 dispatcher. Both article pages (Programmes of Measures and
// Exceptions) host the same combined explorer, which shows the measures and
// the exceptions of the 2024 exercise as two card lists driven by one shared
// filter panel.
const MsfdDataExplorerArticle1314 = (props) => {
  const cycle = props.cycle || '2024';

  if (SUPPORTED_PERIODS.includes(cycle)) {
    // `key` remounts the explorer when the period changes, so the URL-derived
    // initial state and the filter selections do not leak between periods.
    return <Article1314Explorer key={cycle} {...props} cycle={cycle} />;
  }

  return <LegacyView {...props} />;
};

export default MsfdDataExplorerArticle1314;
