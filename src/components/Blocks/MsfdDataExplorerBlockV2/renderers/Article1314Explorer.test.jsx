import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';

import Article1314Explorer, {
  mergeColumns,
  mergeFilters,
} from './Article1314Explorer';
import { fetchExplorer } from '../api';

jest.mock('../api', () => ({ fetchExplorer: jest.fn() }));
// The Filters panel renders what it receives as `lead` - the scope controls
// (article and reporting period) and the record type toggles - so the tests
// can click them; the facet bands themselves are not under test.
jest.mock('../components/FilterPanel', () => ({ lead, filters }) => (
  <div data-testid="filters">
    {lead}
    <div data-testid="filter-names">
      {filters.map((facet) => facet.name).join(',')}
    </div>
  </div>
));
jest.mock('../components/RecordCards', () => ({ rows, codeKey }) => (
  <div data-testid="record-cards">
    {(rows || []).map((row) => row[codeKey].text).join(', ')}
  </div>
));
jest.mock('../components/PanelLoader', () => () => <div>Loading results</div>);
jest.mock('../components/SummaryInsights', () => ({ summary, loading }) => (
  <div data-testid="summary-insights">
    {loading ? (
      'Loading summary'
    ) : summary ? (
      <>
        {summary.cards.map((card) => (
          <span key={card.key}>
            {card.label}: {card.value}
          </span>
        ))}
        {summary.charts.map((chart) => (
          <div key={chart.key}>{chart.title}</div>
        ))}
      </>
    ) : null}
  </div>
));

const cell = (text) => ({ raw: text, text, tooltip: null, empty: !text });

const measuresResponse = {
  filters: [
    { name: 'member_states', label: 'Country', type: 'checkboxes' },
    { name: 'descriptor', label: 'Descriptor', type: 'checkboxes' },
    { name: 'mru', label: 'Marine reporting unit', type: 'text' },
    { name: 'ktm_typology', label: 'KTM / typology', type: 'checkboxes' },
    { name: 'measure_category', label: 'Measure category', type: 'checkboxes' },
  ],
  columns: [
    { key: 'MeasureCode', label: 'Measure code' },
    { key: 'MeasureName', label: 'Measure name' },
  ],
  rows: [
    {
      MeasureCode: cell('ES-D10-M007'),
      MeasureName: cell('Reduce single-use plastics'),
    },
  ],
  pagination: { page: 0, pageSize: 10, pageCount: 1, total: 1 },
};

const exceptionsResponse = {
  filters: [
    { name: 'member_states', label: 'Country', type: 'checkboxes' },
    { name: 'descriptor', label: 'Descriptor', type: 'checkboxes' },
    { name: 'mru', label: 'Marine reporting unit', type: 'text' },
    { name: 'exception_type', label: 'Exception type', type: 'checkboxes' },
  ],
  columns: [
    { key: 'Exception_code', label: 'Exception code' },
    { key: 'Exception_name', label: 'Exception name' },
  ],
  rows: [
    {
      Exception_code: cell('ES-E01-ABI'),
      Exception_name: cell('Delayed recovery of benthic habitats'),
    },
  ],
  pagination: { page: 0, pageSize: 10, pageCount: 1, total: 1 },
};

const renderExplorer = (props = {}) =>
  render(
    <MemoryRouter>
      <Article1314Explorer cycle="2024" editable {...props} />
    </MemoryRouter>,
  );

const summaryResponse = {
  summary: {
    cards: [
      { key: 'mru_count', label: 'Marine Reporting Units', value: 5 },
      { key: 'member_states', label: 'Member States', value: 2 },
      { key: 'regions', label: 'Regions / Subregions', value: 2 },
    ],
    charts: [
      { key: 'measure_category', title: 'Measures by category' },
      { key: 'implementation_status', title: 'Implementation status' },
      { key: 'update_type', title: 'Update type' },
      { key: 'source_policy', title: 'Source policy' },
      { key: 'exception_type', title: 'Exceptions by type' },
    ],
  },
};

const mockExplorerRequests = () => {
  fetchExplorer.mockImplementation(({ article, view }) => {
    if (view === 'filters') {
      return Promise.resolve(
        article === '13'
          ? { filters: measuresResponse.filters }
          : { filters: exceptionsResponse.filters },
      );
    }

    if (view === 'summary') return Promise.resolve(summaryResponse);

    return Promise.resolve(
      article === '13' ? measuresResponse : exceptionsResponse,
    );
  });
};

describe('Article1314Explorer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockExplorerRequests();
  });

  it('fetches both articles and renders the two sections', async () => {
    renderExplorer();

    expect(
      await screen.findByText('1 Programmes of measures found'),
    ).toBeInTheDocument();
    expect(screen.getByText('1 Exceptions found')).toBeInTheDocument();
    expect(screen.getAllByTestId('record-cards')).toHaveLength(2);
    expect(fetchExplorer).toHaveBeenCalledWith(
      expect.objectContaining({ article: '13', view: 'data' }),
    );
    expect(fetchExplorer).toHaveBeenCalledWith(
      expect.objectContaining({ article: '14', view: 'data' }),
    );
  });

  it('uses the selected reporting period for every request', async () => {
    renderExplorer({ cycle: '2018' });

    await screen.findByText('1 Programmes of measures found');

    expect(fetchExplorer).toHaveBeenCalledWith(
      expect.objectContaining({ article: '13', cycle: '2018' }),
    );
    expect(fetchExplorer).toHaveBeenCalledWith(
      expect.objectContaining({ article: '14', cycle: '2018' }),
    );
    expect(fetchExplorer).toHaveBeenCalledWith(
      expect.objectContaining({ article: '13/14', cycle: '2018' }),
    );
  });

  it('merges the filter payloads of both providers', async () => {
    renderExplorer();

    // the filter request is debounced, so wait for it rather than for the
    // (immediately rendered) panel
    await waitFor(() =>
      expect(fetchExplorer).toHaveBeenCalledWith(
        expect.objectContaining({ article: '13', view: 'filters' }),
      ),
    );
    expect(fetchExplorer).toHaveBeenCalledWith(
      expect.objectContaining({ article: '14', view: 'filters' }),
    );
  });

  it('mergeFilters keeps shared facets once and appends the new ones', () => {
    const merged = mergeFilters(
      [
        { name: 'member_states' },
        { name: 'descriptor' },
        { name: 'measure_category' },
      ],
      [{ name: 'member_states' }, { name: 'exception_type' }],
    );

    expect(merged.map((facet) => facet.name)).toEqual([
      'member_states',
      'descriptor',
      'measure_category',
      'exception_type',
    ]);
  });

  it('mergeColumns unions the column sets, article 13 first', () => {
    const merged = mergeColumns(
      [{ key: 'MeasureCode' }, { key: 'CountryCode' }],
      [{ key: 'CountryCode' }, { key: 'Exception_code' }],
    );

    expect(merged.map((column) => column.key)).toEqual([
      'MeasureCode',
      'CountryCode',
      'Exception_code',
    ]);
  });

  it('hides a section when its record type toggle is switched off', async () => {
    renderExplorer();

    await screen.findByText('1 Exceptions found');

    fireEvent.click(screen.getByRole('button', { name: 'Exceptions' }));

    expect(screen.queryByText('1 Exceptions found')).not.toBeInTheDocument();
    expect(
      screen.getByText('1 Programmes of measures found'),
    ).toBeInTheDocument();
  });

  it('hides Article 13 filters when measures are hidden', async () => {
    renderExplorer();

    await waitFor(() =>
      expect(screen.getByTestId('filter-names')).toHaveTextContent(
        'member_states,descriptor,mru,ktm_typology,measure_category,exception_type',
      ),
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Programmes of measures' }),
    );

    expect(screen.getByTestId('filter-names')).toHaveTextContent(
      'member_states,descriptor,mru,exception_type',
    );
    expect(screen.getByTestId('filter-names')).not.toHaveTextContent(
      'ktm_typology',
    );
    expect(screen.getByTestId('filter-names')).not.toHaveTextContent(
      'measure_category',
    );
  });

  it('hides Article 14 filters when exceptions are hidden', async () => {
    renderExplorer();

    await waitFor(() =>
      expect(screen.getByTestId('filter-names')).toHaveTextContent(
        'member_states,descriptor,mru,ktm_typology,measure_category,exception_type',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Exceptions' }));

    expect(screen.getByTestId('filter-names')).toHaveTextContent(
      'member_states,descriptor,mru,ktm_typology,measure_category',
    );
    expect(screen.getByTestId('filter-names')).not.toHaveTextContent(
      'exception_type',
    );
  });

  it('leads with the section of the page it is rendered on', async () => {
    renderExplorer({ article: '14' });

    await screen.findByText('1 Exceptions found');

    // article-14's page puts the exceptions first
    const headings = screen
      .getAllByRole('heading')
      .map((node) => node.textContent);

    expect(headings.indexOf('1 Exceptions found')).toBeLessThan(
      headings.indexOf('1 Programmes of measures found'),
    );
  });

  it('does not render a combined results title', async () => {
    renderExplorer();

    await screen.findByText('1 Programmes of measures found');

    expect(
      screen.queryByRole('heading', {
        name: 'Programmes of measures and exceptions',
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Measures and exceptions' }),
    ).not.toBeInTheDocument();
    // With no title left in the header, the download action is right-aligned.
    expect(
      screen
        .getByRole('button', { name: /Download results \(CSV\)/ })
        .closest('.msfd-results-header'),
    ).toHaveClass('is-actions-only');
  });

  it('keeps the last visible section on', async () => {
    renderExplorer();

    await screen.findByText('1 Exceptions found');

    fireEvent.click(screen.getByRole('button', { name: 'Exceptions' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Programmes of measures' }),
    );

    // the measures section could not be switched off: it is the last one
    expect(
      screen.getByText('1 Programmes of measures found'),
    ).toBeInTheDocument();
    expect(screen.queryByText('1 Exceptions found')).not.toBeInTheDocument();
  });

  it('fetches one combined summary and renders its cards and charts', async () => {
    renderExplorer();

    expect(
      await screen.findByText('Marine Reporting Units: 5'),
    ).toBeInTheDocument();
    expect(screen.getByText('Measures by category')).toBeInTheDocument();
    expect(screen.getByText('Exceptions by type')).toBeInTheDocument();
    expect(fetchExplorer).toHaveBeenCalledWith(
      expect.objectContaining({
        article: '13/14',
        view: 'summary',
        selections: expect.objectContaining({
          record_types: ['13', '14'],
        }),
      }),
    );
  });

  it('updates the summary request when the record type changes', async () => {
    renderExplorer();

    await screen.findByText('1 Exceptions found');
    fireEvent.click(screen.getByRole('button', { name: 'Exceptions' }));

    await waitFor(() =>
      expect(fetchExplorer).toHaveBeenCalledWith(
        expect.objectContaining({
          article: '13/14',
          view: 'summary',
          selections: expect.objectContaining({ record_types: ['13'] }),
        }),
      ),
    );
  });
});

describe('Article1314Explorer filters lead', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockExplorerRequests();
  });

  it('puts the article and period controls next to the record type toggles', async () => {
    renderExplorer({ article: 'programmes-of-measures-progress-of-pom' });

    await screen.findByText('1 Programmes of measures found');

    const lead = screen.getByTestId('filters');
    const measuresButton = screen.getByRole('button', {
      name: 'Programmes of measures',
    });
    const exceptionsButton = screen.getByRole('button', {
      name: 'Exceptions',
    });

    expect(lead).toContainElement(screen.getByText('MSFD Articles'));
    expect(lead).toContainElement(screen.getByText('Reporting period'));
    expect(lead).toContainElement(measuresButton);
    expect(lead).toContainElement(exceptionsButton);
    expect(measuresButton.querySelector('i.icon')).toHaveClass('tasks');
    expect(exceptionsButton.querySelector('i.icon')).toHaveClass('warning');
  });
});
