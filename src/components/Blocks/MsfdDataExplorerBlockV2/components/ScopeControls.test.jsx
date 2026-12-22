import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';

import ScopeControls from './ScopeControls';

const renderControls = (props = {}, initialEntry = '/explorer/article-13') =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <ScopeControls
        article="programmes-of-measures-progress-of-pom"
        cycle="2024"
        onSelectCycle={jest.fn()}
        {...props}
      />
    </MemoryRouter>,
  );

// The selected option of a Semantic UI dropdown shows up twice in the DOM: in
// the closed control and in the (always rendered) menu. The closed control is
// what the user reads, so the tests look at that one.
const selectedText = (container) =>
  container.querySelector('.msfd-scope-period .text').textContent;

describe('ScopeControls', () => {
  it('shows the active article and the reporting period', () => {
    const { container } = renderControls();

    expect(screen.getByText('MSFD Articles')).toBeInTheDocument();
    // the combined 13/14 entry reads as one label
    expect(
      screen.getByText('Article 13 & 14 Programmes of Measures & Exceptions'),
    ).toBeInTheDocument();
    expect(screen.getByText('Reporting period')).toBeInTheDocument();
    expect(selectedText(container)).toBe('2024 reporting exercise');
  });

  it('offers the 2018 reporting period for Articles 13 and 14', () => {
    const { container } = renderControls({ cycle: '2018' });

    expect(selectedText(container)).toBe('2018 reporting exercise');
  });

  it('names the period after the article (cycle for Article 4)', () => {
    const { container } = renderControls({
      article: 'marine-units',
      cycle: '2018',
    });

    expect(screen.getByText('Reporting cycle')).toBeInTheDocument();
    expect(selectedText(container)).toBe('2018 - 2024');
  });

  it('keeps the article list collapsed until the control is opened', () => {
    renderControls();

    expect(
      screen.queryByRole('link', { name: /Marine Units/ }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: /Article 13 & 14 Programmes of Measures & Exceptions/,
      }),
    );

    expect(
      screen.getByRole('link', { name: /Marine Units/ }),
    ).toBeInTheDocument();
  });

  it('links each article to its sibling page', () => {
    renderControls();

    fireEvent.click(screen.getByRole('button', { name: /Article 13/ }));

    // the current page is <base>/article-13, so the links resolve next to it
    expect(screen.getByRole('link', { name: /Marine Units/ })).toHaveAttribute(
      'href',
      '/explorer/article-4',
    );
  });

  it('marks the page the user is on as the current one', () => {
    renderControls();

    fireEvent.click(screen.getByRole('button', { name: /Article 13/ }));

    expect(
      screen.getByRole('link', {
        name: /Programmes of Measures & Exceptions/,
      }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('closes the list after navigating to another article', () => {
    renderControls();

    fireEvent.click(screen.getByRole('button', { name: /Article 13/ }));
    fireEvent.click(screen.getByRole('link', { name: /Marine Units/ }));

    expect(
      screen.queryByRole('link', { name: /Marine Units/ }),
    ).not.toBeInTheDocument();
  });

  it('renders a static period as text instead of a dropdown', () => {
    const { container } = renderControls({
      article: 'competent-authorities',
      cycle: '2012',
    });

    expect(screen.getByText('Continous reporting')).toBeInTheDocument();
    expect(container.querySelector('.msfd-cycle-dropdown')).toBeNull();
  });

  it('reports a new period to the caller', () => {
    const onSelectCycle = jest.fn();
    const { container } = renderControls({
      article: 'determination-of-good-environmental-status',
      onSelectCycle,
    });

    fireEvent.click(
      container.querySelector('.msfd-scope-period .msfd-cycle-dropdown'),
    );
    fireEvent.click(
      screen.getByRole('option', { name: '2018 reporting exercise' }),
    );

    expect(onSelectCycle).toHaveBeenCalledWith('2018');
  });

  it('falls back to a neutral label for an unknown article', () => {
    renderControls({ article: 'unknown-article' });

    expect(screen.getByText('Select an article')).toBeInTheDocument();
  });
});
