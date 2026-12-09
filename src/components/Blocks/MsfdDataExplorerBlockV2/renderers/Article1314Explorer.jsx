import React from 'react';
import { Icon, Message } from 'semantic-ui-react';
import { useHistory, useLocation } from 'react-router-dom';

import { fetchExplorer } from '../api';
import { readUrlState, writeUrlState } from '../urlState';
import { DEFAULT_PAGE_SIZE } from '../constants';
import FilterPanel from '../components/FilterPanel';
import RecordCards from '../components/RecordCards';
import { downloadCsv } from '../csv';

const FETCH_DEBOUNCE = 200;

// Card accent palette, from the EEA Design System palette tokens. The stripe
// is purely decorative: it does NOT encode any value (the EEA rule is to never
// convey information by colour alone), so it simply rotates down the list, the
// way the mockup shows it. A per-value map would break the moment a reported
// label changes (e.g. "Category 1.b (WFD)" -> "Category 1.b" in a later
// exercise), whereas a rotation cannot.
const ACCENTS = ['#004B7F', '#007B6C', '#FDAF20', '#B83230', '#753AAD'];

// The two halves of the combined explorer. Each one is a separate backend
// provider (article 13 = measures, article 14 = exceptions) served by the
// same `@msfd-explorer` endpoint; the page owns one shared filter selection
// and sends it to both. `codeKey`/`nameKey`/`chipKeys` name the columns of
// the record cards (see RecordCards); `meta` tunes the card chrome per
// section (`title`: the column rendered as the card's category title; the
// accent maps below pick the leading stripe colour).
const SECTIONS = [
  {
    key: 'measures',
    article: '13',
    subject: 'Programmes of measures',
    codeKey: 'MeasureCode',
    nameKey: 'MeasureName',
    // matches the mockup's chip row:
    // "Category 2.b - New measure - D10 Marine litter - Started"
    chipKeys: [
      'MeasureCategory',
      'UpdateType',
      'GEScomponent',
      'ImplementationStatus',
    ],
    // the mockup carries the record kind as a small category title; there is
    // no per-record kind column, so it is a constant per section
    meta: { title: 'MEASURE', accentPalette: ACCENTS, accentOffset: 0 },
  },
  {
    key: 'exceptions',
    article: '14',
    subject: 'Exceptions',
    codeKey: 'Exception_code',
    nameKey: 'Exception_name',
    // matches the mockup's chip row:
    // "Art. 14(1)(e) - D6/D1 - GES expected 2034-2040"
    chipKeys: ['ExceptionType', 'GEScomponent', 'GESachieved'],
    meta: { title: 'EXCEPTION', accentPalette: ACCENTS, accentOffset: 2 },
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
// section cannot be switched off.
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
          {section.subject}
        </button>
      ))}
    </div>
  </div>
);

// Combined Article 13 + 14 explorer: one Filters panel (the shared facets
// plus the article specific bands), then one card list per active section.
// There is no Summary & insights for this pair of articles yet.
const Article1314Explorer = (props) => {
  const { editable, sidebar, cycle = '2024', article = '13' } = props;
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

  const [filters, setFilters] = React.useState([]);
  const [loadingFilters, setLoadingFilters] = React.useState(true);
  const [dataByArticle, setDataByArticle] = React.useState({});
  const [loadingByArticle, setLoadingByArticle] = React.useState({});
  const [error, setError] = React.useState(null);
  const [downloading, setDownloading] = React.useState(false);
  const [downloadNotice, setDownloadNotice] = React.useState(null);

  const selectionsKey = JSON.stringify(selections);

  // Articles 13 and 14 share this combined explorer, but each has its own
  // page in the sidebar. The page the user is on leads with its own section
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

  // The results panel is named after the article whose page is open.
  const ownSection = SECTIONS.find((section) => section.article === article);
  const otherSection = SECTIONS.find((section) => section.article !== article);
  const resultsTitle =
    ownSection && otherSection
      ? `${ownSection.subject} and ${otherSection.subject.toLowerCase()}`
      : 'Measures and exceptions';

  // Filters: both providers are asked (the panel needs the whole facet set
  // regardless of which sections are visible) and the payloads are merged.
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
          if (!cancelled) setFilters(mergeFilters(measures, exceptions));
        })
        .catch(() => {
          if (!cancelled) setFilters([]);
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
      <div className="msfd-explorer-top">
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
            <RecordTypeToggles
              visible={visible}
              onToggle={handleToggleSection}
            />
          }
        />

        {sidebar}
      </div>

      <section className="msfd-panel msfd-results">
        <div className="msfd-panel-header msfd-results-header">
          <h2 className="msfd-panel-title">{resultsTitle}</h2>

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
