import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import Article1314 from './Article1314';

jest.mock('../LegacyView', () => () => <div>Legacy explorer</div>);
jest.mock('./Article1314Explorer', () => (props) => (
  <div data-testid="article-1314-explorer">Cycle: {props.cycle}</div>
));

describe('Article1314 renderer', () => {
  it('renders the React explorer for the 2024 period', () => {
    render(<Article1314 cycle="2024" />);

    expect(screen.getByTestId('article-1314-explorer')).toHaveTextContent(
      'Cycle: 2024',
    );
    expect(screen.queryByText('Legacy explorer')).not.toBeInTheDocument();
  });

  it('defaults to the 2024 period', () => {
    render(<Article1314 />);

    expect(screen.getByTestId('article-1314-explorer')).toHaveTextContent(
      'Cycle: 2024',
    );
  });

  it('renders the React explorer for the 2018 period', () => {
    render(<Article1314 cycle="2018" />);

    expect(screen.getByTestId('article-1314-explorer')).toHaveTextContent(
      'Cycle: 2018',
    );
    expect(screen.queryByText('Legacy explorer')).not.toBeInTheDocument();
  });

  it('falls back to the legacy explorer for unsupported periods', () => {
    render(<Article1314 cycle="2012" />);

    expect(screen.getByText('Legacy explorer')).toBeInTheDocument();
    expect(
      screen.queryByTestId('article-1314-explorer'),
    ).not.toBeInTheDocument();
  });
});
