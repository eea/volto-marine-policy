import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import FacetDropdown from './FacetDropdown';

const options = [
  { value: 'fishing', label: 'Fishing', count: 12 },
  { value: 'pollution', label: 'Pollution', count: 8 },
  { value: 'climate', label: 'Climate change', count: 5 },
  { value: 'noise', label: 'Underwater noise', count: 3 },
  { value: 'hydro', label: 'Hydrological changes', count: 2 },
  { value: 'barrier', label: 'Physical barriers', count: 1 },
  { value: 'invasive', label: 'Invasive species', count: 1 },
  { value: 'litter', label: 'Marine litter', count: 1 },
];

const facet = {
  name: 'pressure',
  label: 'Pressure',
  type: 'dropdown',
  options,
};

const noop = () => {};

const renderFacet = (selected = [], props = {}) =>
  render(
    <FacetDropdown
      facet={facet}
      selected={selected}
      onToggle={noop}
      onClearFacet={noop}
      onSelectAll={noop}
      onInvert={noop}
      {...props}
    />,
  );

test('renders the panel inside the .msfd-multiselect wrapper', () => {
  // The panel's width comes from CSS pinning it to the wrapper's box
  // (left/right: 0, width auto), so it must stay a descendant of it.
  const { container } = renderFacet();

  fireEvent.click(screen.getByRole('button', { name: 'All' }));

  const wrapper = container.querySelector('.msfd-multiselect');

  expect(wrapper).toBeInTheDocument();
  expect(wrapper.querySelector('.msfd-multiselect-panel')).toBeInTheDocument();
  expect(screen.getByText('Invert')).toBeInTheDocument();
});

test('links the trigger to the panel with aria-expanded/aria-controls', () => {
  const { container } = renderFacet();
  const trigger = screen.getByRole('button', { name: 'All' });

  expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(trigger).toHaveAttribute('aria-controls', 'msfd-facet-pressure');

  fireEvent.click(trigger);

  expect(trigger).toHaveAttribute('aria-expanded', 'true');
  expect(container.querySelector('#msfd-facet-pressure')).toHaveClass(
    'msfd-multiselect-panel',
  );
});

test('Enter on a chip remove button does not toggle the panel', () => {
  const onToggle = jest.fn();
  const { container } = renderFacet(['fishing'], { onToggle });
  const remove = screen.getByLabelText('Remove Fishing');

  // The keydown bubbles to the trigger; the guard must keep it from
  // preventDefault-ing the button and opening the panel instead.
  fireEvent.keyDown(remove, { key: 'Enter' });

  expect(onToggle).not.toHaveBeenCalled();
  expect(container.querySelector('.msfd-multiselect-panel')).toBeNull();
});

test('the search input carries an accessible name', () => {
  renderFacet();

  fireEvent.click(screen.getByRole('button', { name: 'All' }));

  // Above SEARCH_THRESHOLD options, the quick-search input shows; a bare
  // placeholder is not an accessible name.
  expect(screen.getByLabelText('Quick search')).toBeInTheDocument();
});

test('Escape closes the panel and returns focus to the trigger', () => {
  renderFacet();
  const trigger = screen.getByRole('button', { name: 'All' });

  fireEvent.click(trigger);
  fireEvent.keyDown(document, { key: 'Escape' });

  expect(screen.queryByText('Invert')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});
