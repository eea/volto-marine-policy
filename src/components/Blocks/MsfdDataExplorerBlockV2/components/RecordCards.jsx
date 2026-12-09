import React from 'react';
import { Icon } from 'semantic-ui-react';

import Pagination from './Pagination';
import PanelLoader from './PanelLoader';

// One reported record (a measure or an exception) rendered as a card: the
// header shows `<code> - <name>` plus a few chip values, and expanding the
// card reveals the full record as a vertical key/value table. Used by the
// combined Article 13/14 explorer, where the result is a list of records
// rather than a wide data table.
//
// The card chrome follows the EEA Design System: sharp corners (0px radius),
// no shadows, hierarchy from borders and typography, chips on the supplementary
// background (#F9F9F9) with the deep blue-grey text (#3D5265).

// The text of a serialized cell, tolerating the multi valued cell shapes
// (`items` lists) the backend can emit.
const cellText = (cell) => {
  if (!cell) return '';
  if (cell.text != null && cell.text !== '') return cell.text;
  if (Array.isArray(cell.items) && cell.items.length) {
    return cell.items.join('; ');
  }

  return '';
};

// The expanded record: every column of the result as one label/value row.
// Multi valued cells render as a bulleted list (one item per packed token),
// everything else as plain text. Empty values stay visible as an em dash so
// the record shape is stable and a missing value reads as "not reported"
// rather than "broken".
const renderDetailValue = (cell) => {
  if (!cell || cell.empty) {
    return <span className="msfd-record-empty">—</span>;
  }

  if (Array.isArray(cell.items) && cell.items.length) {
    return (
      <ul className="msfd-record-detail-list">
        {cell.items.map((item, index) => (
          <li key={`${item}-${index}`}>{item}</li>
        ))}
      </ul>
    );
  }

  return cell.text;
};

const RecordDetail = ({ columns, row }) => (
  <table className="msfd-record-detail">
    <tbody>
      {columns.map((column) => (
        <tr key={column.key}>
          <th scope="row">{column.label}</th>
          <td>{renderDetailValue(row[column.key])}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

// A list of record cards with one pagination control for the whole section.
//
// `codeKey`/`nameKey` name the card header columns, `chipKeys` the columns
// rendered as chips next to it. The section's `meta` tunes the card chrome:
// `meta.title` is the constant category title of the section ("MEASURE" /
// "EXCEPTION"), `meta.accent[key]` a CSS color drawn as the card's leading
// accent stripe and `meta.accentValues[key]` overrides it per cell value.
// The expanded state is per card and lives in this component, so collapsing
// one card never touches the others.
const RecordCards = ({
  columns,
  rows,
  codeKey,
  nameKey,
  chipKeys,
  meta,
  pagination,
  onPage,
  loading,
}) => {
  const [expanded, setExpanded] = React.useState({});

  const handleToggle = (index) =>
    setExpanded((previous) => {
      const next = { ...previous };

      if (next[index]) delete next[index];
      else next[index] = true;

      return next;
    });

  if (loading && !(rows && rows.length)) return <PanelLoader />;

  if (!rows || !rows.length) {
    return <p className="msfd-no-data">No data reported</p>;
  }

  return (
    <div className="msfd-record-cards">
      {rows.map((row, index) => {
        const code = cellText(row[codeKey]);
        const name = cellText(row[nameKey]);
        const chips = (chipKeys || [])
          .map((key) => {
            const column = columns.find((item) => item.key === key);

            return column
              ? { key, label: column.label, text: cellText(row[key]) }
              : null;
          })
          .filter((chip) => chip && chip.text);
        // the accent stripe comes from the first chip column that declares
        // one; a section may vary it per value through meta.accentValues
        const accentColumn = (chipKeys || []).find(
          (key) =>
            meta &&
            meta.accent &&
            (meta.accent[key] ||
              (meta.accentValues &&
                meta.accentValues[key] &&
                meta.accentValues[key][cellText(row[key])])),
        );
        const accent = accentColumn
          ? (meta.accentValues &&
              meta.accentValues[accentColumn] &&
              meta.accentValues[accentColumn][cellText(row[accentColumn])]) ||
            meta.accent[accentColumn]
          : null;
        const title = (meta && meta.title) || null;
        const isOpen = Boolean(expanded[index]);

        return (
          <article
            className={`msfd-record-card${accent ? ' has-accent' : ''}`}
            key={`${code}-${index}`}
            style={accent ? { '--msfd-card-accent': accent } : undefined}
          >
            <button
              type="button"
              className="msfd-record-card-header"
              aria-expanded={isOpen}
              onClick={() => handleToggle(index)}
            >
              {title ? (
                <span className="msfd-record-card-title">{title}</span>
              ) : null}

              <span className="msfd-record-card-summary">
                <span className="msfd-record-card-heading">
                  {code && name ? `${code} - ${name}` : code || name}
                </span>

                {chips.length ? (
                  <span className="msfd-record-card-chips">
                    {chips.map((chip) => (
                      <span
                        className="msfd-chip"
                        key={chip.key}
                        title={chip.label}
                      >
                        <span className="msfd-chip-text">{chip.text}</span>
                      </span>
                    ))}
                  </span>
                ) : null}
              </span>

              <Icon name={isOpen ? 'chevron up' : 'chevron down'} aria-hidden />
            </button>

            {isOpen ? (
              <div className="msfd-record-card-body">
                <RecordDetail columns={columns} row={row} />
              </div>
            ) : null}
          </article>
        );
      })}

      {loading ? <PanelLoader overlay /> : null}

      <Pagination pagination={pagination} onPage={onPage} position="bottom" />
    </div>
  );
};

export default RecordCards;
