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

  it('shows the section title and rotates the accent stripe', () => {
    const palette = ['#004B7F', '#007B6C', '#FDAF20'];

    renderCards({ meta: { title: 'MEASURE', accentPalette: palette } });

    expect(screen.getAllByText('MEASURE')).toHaveLength(1);

    // the stripe is decorative and rotates from offset 0
    const cards = screen.getAllByRole('article');

    expect(cards[0]).toHaveAttribute(
      'style',
      expect.stringContaining('--msfd-card-accent: #004B7F'),
    );
  });

  it('rotates the accent stripe from the section offset', () => {
    const palette = ['#004B7F', '#007B6C', '#FDAF20'];

    renderCards({
      meta: { title: 'EXCEPTION', accentPalette: palette, accentOffset: 2 },
    });

    expect(screen.getAllByRole('article')[0]).toHaveAttribute(
      'style',
      expect.stringContaining('--msfd-card-accent: #FDAF20'),
    );
  });

  it('colours the card and its badge from the status column', () => {
    renderCards({
      columns: [
        ...columns,
        { key: 'ImplementationStatus', label: 'Implementation status' },
      ],
      rows: [{ ...rows[0], ImplementationStatus: cell('Started') }],
      statusKey: 'ImplementationStatus',
      meta: {
        title: 'MEASURE',
        statusColors: { started: '#007B6C' },
      },
    });

    const card = screen.getAllByRole('article')[0];

    // the stripe and the badge share the same colour
    expect(card).toHaveAttribute(
      'style',
      expect.stringContaining('--msfd-card-accent: #007B6C'),
    );

    const badge = screen.getByText('Started');

    expect(badge).toHaveClass('msfd-record-card-status');
    expect(badge).toHaveAttribute(
      'style',
      expect.stringContaining('--msfd-status-color: #007B6C'),
    );
    expect(badge).toHaveAttribute(
      'style',
      expect.stringContaining('--msfd-status-text-color: #FFFFFF'),
    );
  });

  it('falls back to the palette for an unmapped status label', () => {
    renderCards({
      columns: [...columns, { key: 'ExceptionType', label: 'Exception type' }],
      rows: [{ ...rows[0], ExceptionType: cell('Unheard of') }],
      statusKey: 'ExceptionType',
      meta: { statusColors: {}, statusPalette: ['#004B7F'] },
    });

    expect(screen.getByText('Unheard of')).toHaveAttribute(
      'style',
      expect.stringContaining('--msfd-status-color: #004B7F'),
    );
  });

  it('uses dark text on a light status badge', () => {
    renderCards({
      columns: [...columns, { key: 'ExceptionType', label: 'Exception type' }],
      rows: [{ ...rows[0], ExceptionType: cell('Unheard of') }],
      statusKey: 'ExceptionType',
      meta: { statusColors: {}, statusPalette: ['#FDAF20'] },
    });

    expect(screen.getByText('Unheard of')).toHaveAttribute(
      'style',
      expect.stringContaining('--msfd-status-text-color: #000000'),
    );
  });

  it('draws no badge when the status cell is empty', () => {
    renderCards({
      columns: [
        ...columns,
        { key: 'ImplementationStatus', label: 'Implementation status' },
      ],
      rows: [{ ...rows[0], ImplementationStatus: cell('') }],
      statusKey: 'ImplementationStatus',
      meta: { statusColors: { started: '#007B6C' } },
    });

    expect(
      document.querySelector('.msfd-record-card-status'),
    ).not.toBeInTheDocument();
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
