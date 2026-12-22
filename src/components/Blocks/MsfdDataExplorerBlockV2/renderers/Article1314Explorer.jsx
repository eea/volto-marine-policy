import React from 'react';
import { Icon, Message } from 'semantic-ui-react';
import { useHistory, useLocation } from 'react-router-dom';

import { fetchExplorer } from '../api';
import { readUrlState, writeUrlState } from '../urlState';
import { DEFAULT_PAGE_SIZE } from '../constants';
import FilterPanel from '../components/FilterPanel';
import ScopeControls from '../components/ScopeControls';
import RecordCards from '../components/RecordCards';
import SummaryInsights from '../components/SummaryInsights';
import { downloadCsv } from '../csv';

const FETCH_DEBOUNCE = 200;

// Colours for the record cards of the combined explorer. Both cues of a card
// (the leading stripe and the badge on the right) are painted with the colour
// that belongs to the record's state: the implementation status of a measure,
// the exception type of an exception. Colours come from the EEA Design System
// palette and are matched case-insensitively (see statusColor); a label the
// map does not know is hashed onto `statusPalette` instead, so a new reported
// value never renders colourless.
//
// Cards with the same state look the same, which is what makes the list
// scannable: "Not started" stands out from "Ongoing" the way it does in the
// mockup.
const MEASURE_STATUS_COLORS = {
  started: '#007B6C', // green-5
  ongoing: '#0079CF', // blue-3
  implemented: '#005248', // green-6
  'not started': '#B83230', // red-5
  withdrawn: '#5C1918', // red-6
  delayed: '#C35527', // yellow-6
};

const EXCEPTION_TYPE_COLORS = {
  'natural conditions': '#753AAD', // purple-4
  'natural causes': '#B83230', // red-5
  'force majeure': '#FDAF20', // yellow-4
  'overriding public interest': '#0079CF', // blue-3
  'disproportionate costs': '#C35527', // yellow-6
  'ms not responsible': '#004B7F', // blue-5
};

// Fallback palette for reported labels the maps above do not cover (statuses
// and exception types are free text, so the list is never complete). Use the
// full EEA palette; RecordCards selects a contrasting EEA greyscale text color.
const STATUS_PALETTE = [
  // Brown
  '#FFF6EC',
  '#FFEDD8',
  '#E7BC91',
  '#BC8A5F',
  '#8B5E34',
  '#603808',
  '#3D2201',
  // Purple
  '#EFEBF2',
  '#DFD6E7',
  '#BEADCE',
  '#9E84B6',
  '#753AAD',
  '#5C3285',
  '#3C096C',
  // Red
  '#FBEEF8',
  '#F6DDF0',
  '#E7B2C0',
  '#D78890',
  '#C65B59',
  '#B83230',
  '#5C1918',
  // Green
  '#C8FFF8',
  '#A0E5DC',
  '#78CAC0',
  '#50B0A4',
  '#289588',
  '#007B6C',
  '#005248',
  // Yellow
  '#FEF6CD',
  '#FBEC9B',
  '#FAD936',
  '#FAC50D',
  '#FDAF20',
  '#FF9933',
  '#C35527',
  // Blue
  '#A0D7FF',
  '#47B3FF',
  '#008FF5',
  '#0079CF',
  '#006BB8',
  '#004B7F',
  '#003052',
  // Blue-grey
  '#DAE8F4',
  '#ACCAE5',
  '#87A7C3',
  '#6989A5',
  '#4C677F',
  '#3D5265',
  '#2E3E4C',
  // Grey
  '#FFFFFF',
  '#F9F9F9',
  '#E6E7E8',
  '#BCBEC0',
  '#747678',
  '#323232',
  '#000000',
];

// The two halves of the combined explorer. Each one is a separate backend
// provider (article 13 = measures, article 14 = exceptions) served by the
// same `@msfd-explorer` endpoint; the page owns one shared filter selection
// and sends it to both. `codeKey`/`nameKey`/`chipKeys` name the columns of
// the record cards (see RecordCards); `statusKey` names the column whose
// value colours the card and is shown as its badge; `meta` tunes the card
// chrome per section (`title`: the card's category title, `statusColors`: the
// value -> colour map).
const SECTIONS = [
  {
    key: 'measures',
    article: '13',
    subject: 'Programmes of measures',
    icon: 'tasks',
    codeKey: 'MeasureCode',
    nameKey: 'MeasureName',
    // the implementation status is the state of a measure: it becomes the
    // card badge and colours the card. It is deliberately not a chip as well:
    // one value should not appear twice on the same card.
    statusKey: 'ImplementationStatus',
    // the chip row carries the values the badge does not:
    // "Category 2.b - New measure - D10 Marine litter"
    chipKeys: ['MeasureCategory', 'UpdateType', 'GEScomponent'],
    // the mockup carries the record kind as a small category title; there is
    // no per-record kind column, so it is a constant per section
    meta: {
      title: 'MEASURE',
      statusColors: MEASURE_STATUS_COLORS,
      statusPalette: STATUS_PALETTE,
    },
  },
  {
    key: 'exceptions',
    article: '14',
    subject: 'Exceptions',
    icon: 'warning sign',
    codeKey: 'Exception_code',
    nameKey: 'Exception_name',
    // the exception type is the state of an exception: it becomes the card
    // badge and colours the card. It is deliberately not a chip as well:
    // one value should not appear twice on the same card.
    statusKey: 'ExceptionType',
    // the chip row carries the values the badge does not:
    // "Art. 14(1)(e) - D6/D1 - GES expected 2034-2040"
    chipKeys: ['GEScomponent', 'GESachieved'],
    meta: {
      title: 'EXCEPTION',
      statusColors: EXCEPTION_TYPE_COLORS,
      statusPalette: STATUS_PALETTE,
    },
  },
];

const EMPTY_STATE = { columns: [], rows: [], pagination: null };

// Merges the filter payloads of both providers into one panel: the facets of
// article 13 first, then the facets article 14 declares that article 13 does
// not (the shared facets - country, region, descriptor, MRU - appear in both
// payloads and are taken from article 13; the option counts of the shared
// facets then describe the measures). FilterPanel groups the result into
// bands by the group each facet travels with.
export const mergeFilters = (measures, exceptions) => {
  const seen = new Set((measures || []).map((facet) => facet.name));

  return [
    ...(measures || []),
    ...(exceptions || []).filter((facet) => !seen.has(facet.name)),
  ];
};

// Union of the columns of both sections, article 13 first. Used for the CSV
// download, where one file carries both record types (a cell a section does
// not have stays empty).
export const mergeColumns = (measures, exceptions) => {
  const seen = new Set((measures || []).map((column) => column.key));

  return [
    ...(measures || []),
    ...(exceptions || []).filter((column) => !seen.has(column.key)),
  ];
};

// The record type control: two toggle buttons deciding which of the two
// sections is fetched and rendered. It is frontend state, not a backend
// facet - no single provider owns "record type" - and the last active
// section cannot be switched off. It shares the Filters panel lead row with
// the article and reporting period controls (see ScopeControls).
const RecordTypeToggles = ({ visible, onToggle }) => (
  <div className="msfd-field msfd-record-type">
    <span className="msfd-field-label">Record type</span>

    <div className="msfd-toggles">
      {SECTIONS.map((section) => (
        <button
          key={section.key}
          type="button"
          className={`msfd-toggle ${visible[section.key] ? 'is-selected' : ''}`}
          aria-pressed={Boolean(visible[section.key])}
          onClick={() => onToggle(section.key)}
        >
          <Icon name={section.icon} aria-hidden="true" />
          {section.subject}
        </button>
      ))}
    </div>
  </div>
);

// Combined Article 13 + 14 explorer: one Filters panel (the shared facets
// plus the article specific bands), one combined Summary & insights panel,
// then one card list per active section.
const Article1314Explorer = (props) => {
  const { editable, article = '13', cycle = '2024', onSelectCycle } = props;
  const history = useHistory();
  const location = useLocation();

  // Read the initial state from the URL exactly once.
  const initialRef = React.useRef(null);
  if (initialRef.current === null) {
    initialRef.current = readUrlState(location.search);
  }

  const [selections, setSelections] = React.useState(
    initialRef.current.selections,
  );
  const [pages, setPages] = React.useState({ measures: 0, exceptions: 0 });
  const [visible, setVisible] = React.useState({
    measures: true,
    exceptions: true,
  });

  const [filtersByArticle, setFiltersByArticle] = React.useState({
    measures: [],
    exceptions: [],
  });
  const [loadingFilters, setLoadingFilters] = React.useState(true);
  const [dataByArticle, setDataByArticle] = React.useState({});
  const [loadingByArticle, setLoadingByArticle] = React.useState({});
  const [error, setError] = React.useState(null);
  const [downloading, setDownloading] = React.useState(false);
  const [downloadNotice, setDownloadNotice] = React.useState(null);
  const [summary, setSummary] = React.useState(null);
  const [loadingSummary, setLoadingSummary] = React.useState(true);

  const selectionsKey = JSON.stringify(selections);

  // Articles 13 and 14 share this combined explorer, but each has its own
  // page. The page the user is on leads with its own section
  // (the measures on article-13, the exceptions on article-14), so switching
  // between the two entries visibly does something instead of re-rendering
  // an identical page.
  const orderedSections = React.useMemo(() => {
    const own = SECTIONS.filter((section) => section.article === article);
    const rest = SECTIONS.filter((section) => section.article !== article);

    return [...own, ...rest];
  }, [article]);

  const activeSections = orderedSections.filter(
    (section) => visible[section.key],
  );
  // The combined summary endpoint needs the active article ids to union the
  // cards and include only the corresponding charts. Sort them so changing
  // the page's section order does not cause an unnecessary request.
  const summaryArticlesKey = JSON.stringify(
    activeSections.map((section) => section.article).sort(),
  );

  // Keep each provider's facets, but only expose the facets belonging to the
  // record types that are currently visible. In particular, using an empty
  // payload for a hidden provider removes its article-specific facets while
  // retaining the shared facets from the remaining provider (and its counts).
  const filters = React.useMemo(
    () =>
      mergeFilters(
        visible.measures ? filtersByArticle.measures : [],
        visible.exceptions ? filtersByArticle.exceptions : [],
      ),
    [filtersByArticle, visible],
  );

  // Filters: both providers are asked so their facet sets are available when
  // a record type is switched back on. The visible payload is derived above;
  // this also makes a record-type change hide filters without waiting for a
  // new request.
  React.useEffect(() => {
    let cancelled = false;
    setLoadingFilters(true);

    const timer = setTimeout(() => {
      Promise.all(
        SECTIONS.map((section) =>
          fetchExplorer({
            article: section.article,
            cycle,
            view: 'filters',
            selections: JSON.parse(selectionsKey),
          }).then((response) => response.filters || []),
        ),
      )
        .then(([measures, exceptions]) => {
          if (!cancelled) setFiltersByArticle({ measures, exceptions });
        })
        .catch(() => {
          if (!cancelled) setFiltersByArticle({ measures: [], exceptions: [] });
        })
        .finally(() => {
          if (!cancelled) setLoadingFilters(false);
        });
    }, FETCH_DEBOUNCE);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cycle, selectionsKey]);

  // Summary & insights is one request for the combined explorer. The backend
  // receives the active record types and returns the union of the three cards
  // plus only the charts belonging to those record types. It follows filters,
  // but not pagination or the individual record-card pages.
  React.useEffect(() => {
    let cancelled = false;
    setLoadingSummary(true);

    const timer = setTimeout(() => {
      fetchExplorer({
        article: '13/14',
        cycle,
        view: 'summary',
        selections: {
          ...JSON.parse(selectionsKey),
          record_types: JSON.parse(summaryArticlesKey),
        },
      })
        .then((response) => {
          if (!cancelled) setSummary(response.summary || null);
        })
        .catch(() => {
          if (!cancelled) setSummary(null);
        })
        .finally(() => {
          if (!cancelled) setLoadingSummary(false);
        });
    }, FETCH_DEBOUNCE);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cycle, selectionsKey, summaryArticlesKey]);

  // Results: only the visible sections are fetched, one page each. Toggling
  // a section back on refetches it from page 0.
  React.useEffect(() => {
    let cancelled = false;

    if (!activeSections.length) return undefined;

    setLoadingByArticle((previous) => {
      const next = { ...previous };

      activeSections.forEach((section) => {
        next[section.article] = true;
      });

      return next;
    });
    setError(null);

    const timer = setTimeout(() => {
      Promise.all(
        activeSections.map((section) =>
          fetchExplorer({
            article: section.article,
            cycle,
            view: 'data',
            selections: JSON.parse(selectionsKey),
            page: pages[section.key],
            pageSize: DEFAULT_PAGE_SIZE,
          }).then((response) => ({
            article: section.article,
            response,
          })),
        ),
      )
        .then((responses) => {
          if (cancelled) return;

          setDataByArticle((previous) => {
            const next = { ...previous };

            responses.forEach(({ article, response }) => {
              next[article] = response;
            });

            return next;
          });
        })
        .catch(() => {
          if (cancelled) return;

          setError('Something went wrong.');
        })
        .finally(() => {
          if (cancelled) return;

          setLoadingByArticle((previous) => {
            const next = { ...previous };

            activeSections.forEach((section) => {
              next[section.article] = false;
            });

            return next;
          });
        });
    }, FETCH_DEBOUNCE);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cycle, selectionsKey, pages.measures, pages.exceptions, visible]);

  // Keep the shareable URL in sync with the selection (the per-section page
  // is not part of the URL).
  React.useEffect(() => {
    if (editable) return;

    writeUrlState(history, location, {
      selections: JSON.parse(selectionsKey),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionsKey, editable]);

  const handleToggleSection = React.useCallback((key) => {
    setVisible((previous) => {
      const next = { ...previous };

      if (next[key]) {
        // the last visible section stays on: an empty page helps nobody
        const othersOn = SECTIONS.some(
          (section) => section.key !== key && previous[section.key],
        );

        if (!othersOn) return previous;
      }

      next[key] = !next[key];

      return next;
    });
  }, []);

  const handleReplace = React.useCallback((name, values) => {
    setSelections((previous) => ({ ...previous, [name]: values }));
    setPages({ measures: 0, exceptions: 0 });
  }, []);

  const handleToggle = React.useCallback((name, value) => {
    setSelections((previous) => {
      const values = new Set(previous[name] || []);

      if (values.has(value)) values.delete(value);
      else values.add(value);

      return { ...previous, [name]: Array.from(values) };
    });
    setPages({ measures: 0, exceptions: 0 });
  }, []);

  const handleSelectAll = React.useCallback((name, values) => {
    setSelections((previous) => ({ ...previous, [name]: values }));
    setPages({ measures: 0, exceptions: 0 });
  }, []);

  const handleClearFacet = React.useCallback((name) => {
    setSelections((previous) => ({ ...previous, [name]: [] }));
    setPages({ measures: 0, exceptions: 0 });
  }, []);

  const handleInvert = React.useCallback((name, values) => {
    setSelections((previous) => {
      const selected = new Set(previous[name] || []);

      return {
        ...previous,
        [name]: values.filter((value) => !selected.has(value)),
      };
    });
    setPages({ measures: 0, exceptions: 0 });
  }, []);

  const handleReset = React.useCallback(() => {
    setSelections({});
    setPages({ measures: 0, exceptions: 0 });
  }, []);

  // One CSV for both sections: every row matching the current selection, on
  // every page, under the union of the two column sets.
  const handleDownload = () => {
    setDownloading(true);
    setDownloadNotice(null);

    Promise.all(
      activeSections.map((section) =>
        fetchExplorer({
          article: section.article,
          cycle,
          view: 'data',
          selections: JSON.parse(selectionsKey),
          all: true,
        }),
      ),
    )
      .then((responses) => {
        const columns = mergeColumns(
          ...responses.map((response) => response.columns),
        );
        const rows = responses.reduce(
          (all, response) => all.concat(response.rows || []),
          [],
        );

        downloadCsv(columns, rows, `article-13-14-${cycle}.csv`);

        const truncated = responses.some(
          (response) => response.pagination && response.pagination.truncated,
        );

        if (truncated) {
          setDownloadNotice(
            'Only part of the matching rows was exported. Narrow the filters ' +
              'to download the remaining rows.',
          );
        }
      })
      .catch(() => {
        setDownloadNotice(
          'The export could not be generated. Please try again.',
        );
      })
      .finally(() => setDownloading(false));
  };

  const hasRows = activeSections.some((section) => {
    const data = dataByArticle[section.article];

    return data && data.rows && data.rows.length;
  });
  const downloadDisabled = Boolean(downloading || !hasRows);

  return (
    <div className="msfd-explorer-content">
      <FilterPanel
        filters={filters}
        draft={selections}
        loading={loadingFilters}
        onToggle={handleToggle}
        onReplace={handleReplace}
        onSelectAll={handleSelectAll}
        onClearFacet={handleClearFacet}
        onInvert={handleInvert}
        onReset={handleReset}
        lead={
          <>
            <ScopeControls
              article={article}
              cycle={cycle}
              onSelectCycle={onSelectCycle}
            />

            <RecordTypeToggles
              visible={visible}
              onToggle={handleToggleSection}
            />
          </>
        }
      />

      <SummaryInsights summary={summary} loading={loadingSummary} />

      <section className="msfd-panel msfd-results">
        <div className="msfd-panel-header msfd-results-header is-actions-only">
          <div className="msfd-results-actions">
            <button
              type="button"
              className="msfd-download"
              disabled={downloadDisabled}
              onClick={handleDownload}
            >
              <Icon name="download" />
              Download results (CSV)
            </button>
          </div>
        </div>

        <div className="msfd-results-body msfd-panel-body">
          {downloadNotice ? <Message warning>{downloadNotice}</Message> : null}
          {error ? <Message negative>{error}</Message> : null}

          {activeSections.map((section) => {
            const data = dataByArticle[section.article] || EMPTY_STATE;
            const loading = Boolean(loadingByArticle[section.article]);
            const total = data.pagination ? data.pagination.total : null;

            return (
              <section
                className="msfd-record-section"
                key={section.key}
                aria-labelledby={`msfd-record-section-${section.key}`}
              >
                <h3
                  className="msfd-record-section-title"
                  id={`msfd-record-section-${section.key}`}
                >
                  {total != null
                    ? `${total} ${section.subject} found`
                    : section.subject}
                </h3>

                <RecordCards
                  columns={data.columns}
                  rows={data.rows}
                  codeKey={section.codeKey}
                  nameKey={section.nameKey}
                  chipKeys={section.chipKeys}
                  statusKey={section.statusKey}
                  meta={section.meta}
                  pagination={data.pagination}
                  onPage={(page) =>
                    setPages((previous) => ({
                      ...previous,
                      [section.key]: page,
                    }))
                  }
                  loading={loading}
                />
              </section>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default Article1314Explorer;
