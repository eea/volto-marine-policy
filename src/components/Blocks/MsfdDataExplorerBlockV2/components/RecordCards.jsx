import React from 'react';
import { Icon } from 'semantic-ui-react';

import Pagination from './Pagination';
import PanelLoader from './PanelLoader';
import { statusColor, statusTextColor } from './statusColor';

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
// rendered as chips next to it. `statusKey` names the column that carries the
// record's state - the implementation status for a measure, the exception
// type for an exception: its value is shown as a coloured badge in the card
// header and also colours the leading accent stripe, so the two cues always
// agree (see statusColor).
//
// The section's `meta` tunes the card chrome: `meta.title` is the constant
// category title of the section ("MEASURE" / "EXCEPTION"),
// `meta.statusColors` maps reported status labels to colours (with
// `meta.statusPalette` as the fallback for labels the map does not know), and
// `meta.accentPalette` / `meta.accentOffset` pick a decorative rotating stripe
// for sections that have no status column at all.
// The expanded state is per card and lives in this component, so collapsing
// one card never touches the others.
const RecordCards = ({
  columns,
  rows,
  codeKey,
  nameKey,
  chipKeys,
  statusKey,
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
        // The status badge and the accent stripe share one colour, so the
        // stripe never says something the badge does not. The badge shows the
        // cell's display text (the backend shortens long reported phrases) and
        // keeps the reported value as its tooltip.
        const statusCell = statusKey ? row[statusKey] : null;
        const status = statusKey
          ? {
              text: cellText(statusCell),
              hint:
                (statusCell && statusCell.tooltip) ||
                (columns.find((item) => item.key === statusKey) || {}).label,
            }
          : null;
        const statusTint = status
          ? statusColor(
              status.text,
              (meta && meta.statusColors) || {},
              (meta && meta.statusPalette) || [],
            )
          : null;
        const statusTextTint = statusTint
          ? statusTextColor(statusTint) || '#FFFFFF'
          : null;
        // Sections without a status column fall back to a decorative stripe
        // rotating down the list, so neighbouring cards stay distinguishable.
        const palette = (meta && meta.accentPalette) || [];
        const accent =
          statusTint ||
          (palette.length
            ? palette[((meta.accentOffset || 0) + index) % palette.length]
            : null);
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

              {status && status.text ? (
                <span
                  className="msfd-record-card-status"
                  title={status.hint || undefined}
                  style={
                    statusTint
                      ? {
                          '--msfd-status-color': statusTint,
                          '--msfd-status-text-color': statusTextTint,
                        }
                      : undefined
                  }
                >
                  {status.text}
                </span>
              ) : null}

              <Icon
                name={isOpen ? 'chevron up' : 'chevron down'}
                aria-hidden="true"
              />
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
