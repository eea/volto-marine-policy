import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import RecordCards from './RecordCards';

jest.mock('./Pagination', () => () => <div>Pagination</div>);
jest.mock('./PanelLoader', () => () => <div>Loading results</div>);

const columns = [
  { key: 'MeasureCode', label: 'Measure code' },
  { key: 'MeasureName', label: 'Measure name' },
  { key: 'MeasureCategory', label: 'Measure category' },
  { key: 'UpdateType', label: 'Update type' },
  { key: 'MeasureDescription', label: 'Measure description' },
];

const cell = (text) => ({ raw: text, text, tooltip: null, empty: !text });

const rows = [
  {
    MeasureCode: cell('ES-D10-M007'),
    MeasureName: cell('Reduce single-use plastics'),
    MeasureCategory: cell('Category 2'),
    UpdateType: cell('New measure'),
    MeasureDescription: cell(''),
  },
];

const renderCards = (props = {}) =>
  render(
    <RecordCards
      columns={columns}
      rows={rows}
      codeKey="MeasureCode"
      nameKey="MeasureName"
      chipKeys={['MeasureCategory', 'UpdateType']}
      pagination={{ page: 0, pageSize: 10, pageCount: 1, total: 1 }}
      onPage={() => {}}
      {...props}
    />,
  );

describe('RecordCards', () => {
  it('renders one card per row with code, name and chips', () => {
    renderCards();

    const card = screen.getByRole('button', { expanded: false });

    expect(card).toHaveTextContent('ES-D10-M007 - Reduce single-use plastics');
    expect(card).toHaveTextContent('Category 2');
    expect(card).toHaveTextContent('New measure');
  });

  it('shows the section title and the accent stripe when the meta says so', () => {
    renderCards({
      meta: {
        title: 'MEASURE',
        accent: { MeasureCategory: '#004B7F' },
        accentValues: { MeasureCategory: { 'Category 2': '#007B6C' } },
      },
    });

    expect(screen.getByText('MEASURE')).toBeInTheDocument();

    const card = screen.getByText('MEASURE').closest('article');

    expect(card).toHaveStyle({ '--msfd-card-accent': '#007B6C' });
  });

  it('renders multi valued cells as bullets in the expanded record', () => {
    renderCards({
      columns: [
        { key: 'MeasureCode', label: 'Measure code' },
        { key: 'MeasureName', label: 'Measure name' },
        { key: 'Measures', label: 'Measures' },
      ],
      rows: [
        {
          MeasureCode: cell('ES-D10-M007'),
          MeasureName: cell('Reduce single-use plastics'),
          Measures: {
            raw: 'a;b',
            text: 'a, b',
            items: ['a', 'b'],
            empty: false,
          },
        },
      ],
      chipKeys: [],
    });

    fireEvent.click(screen.getByRole('button', { expanded: false }));

    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('expands the card into a key/value table of the whole record', () => {
    renderCards();

    const header = screen.getByRole('button', { expanded: false });

    expect(screen.queryByText('Measure description')).not.toBeInTheDocument();

    fireEvent.click(header);

    expect(header).toHaveAttribute('aria-expanded', 'true');
    // every column of the result is a row of the detail table
    expect(screen.getByText('Measure code')).toBeInTheDocument();
    expect(screen.getByText('Measure name')).toBeInTheDocument();
    // empty values stay visible as an em dash
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('collapses the card again on a second click', () => {
    renderCards();

    const header = screen.getByRole('button', { expanded: false });

    fireEvent.click(header);
    fireEvent.click(header);

    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Measure code')).not.toBeInTheDocument();
  });

  it('skips empty chips', () => {
    renderCards();

    const card = screen.getByRole('button', { expanded: false });
    // the record has no UpdateType value, so only the category chip shows
    const chips = within(card).queryAllByText('Update type');

    expect(chips).toHaveLength(0);
  });

  it('shows the no-data state for an empty section', () => {
    renderCards({ rows: [] });

    expect(screen.getByText('No data reported')).toBeInTheDocument();
  });
});
