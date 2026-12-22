import {
  normalizeStatus,
  hashStatus,
  statusColor,
  statusTextColor,
} from './statusColor';

const COLORS = {
  started: '#007B6C',
  'natural causes': '#B83230',
};

const PALETTE = ['#004B7F', '#007B6C', '#FDAF20'];

describe('statusColor', () => {
  it('normalizes case and whitespace', () => {
    expect(normalizeStatus('  Natural   Causes ')).toBe('natural causes');
    expect(normalizeStatus(null)).toBe('');
    expect(normalizeStatus(undefined)).toBe('');
  });

  it('maps a known label to its declared colour, case insensitively', () => {
    expect(statusColor('Started', COLORS, PALETTE)).toBe('#007B6C');
    expect(statusColor('NATURAL CAUSES', COLORS, PALETTE)).toBe('#B83230');
  });

  it('matches the label inside a longer reported value', () => {
    expect(statusColor('Started (2023)', COLORS, PALETTE)).toBe('#007B6C');
    expect(statusColor('Art. 14(1)(b) - Natural causes', COLORS, PALETTE)).toBe(
      '#B83230',
    );
  });

  it('prefers the more specific label', () => {
    expect(
      statusColor(
        'Not started',
        { started: '#007B6C', 'not started': '#B83230' },
        PALETTE,
      ),
    ).toBe('#B83230');
  });

  it('hashes an unknown label onto the fallback palette deterministically', () => {
    const first = statusColor('Something new', COLORS, PALETTE);

    expect(PALETTE).toContain(first);
    expect(statusColor('something   NEW', COLORS, PALETTE)).toBe(first);
  });

  it('returns null for an empty label so no cue is drawn', () => {
    expect(statusColor('', COLORS, PALETTE)).toBeNull();
    expect(statusColor(null, COLORS, PALETTE)).toBeNull();
  });

  it('returns null when there is neither a map entry nor a palette', () => {
    expect(statusColor('Unknown', {}, [])).toBeNull();
  });

  it('chooses contrasting EEA greyscale text for status badge colors', () => {
    expect(statusTextColor('#004B7F')).toBe('#FFFFFF');
    expect(statusTextColor('#FDAF20')).toBe('#000000');
    expect(statusTextColor('#FFFFFF')).toBe('#000000');
    expect(statusTextColor('not-a-color')).toBeNull();
  });

  it('keeps the hash stable across calls (same label, same colour)', () => {
    expect(hashStatus('not started')).toBe(hashStatus('not started'));
    expect(hashStatus('not started')).toBeGreaterThanOrEqual(0);
  });
});
