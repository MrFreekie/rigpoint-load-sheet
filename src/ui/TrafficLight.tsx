// Utilisation with its traffic light. Always a word and a percentage, never colour alone.

import type { Light } from '../engine/types';
import { formatPct, LIGHT_WORDS, lightClass } from './format';

interface Props {
  used: number;
  light: Light | null;
  large?: boolean;
  /** The data check fails: an OK or CHECK may be too low, so it is shown neutral and marked. */
  provisional?: boolean;
}

export function TrafficLight({ used, light, large, provisional = false }: Props) {
  return (
    <span className={`light light-${lightClass(light, provisional)}${large ? ' light-large' : ''}`}>
      <span className="light-dot" aria-hidden="true" />
      <span className="light-pct">{formatPct(used)}</span>
      {light ? <strong className="light-word">{LIGHT_WORDS[light]}</strong> : null}
      {/* Shown neutral rather than green or amber; the word is for screen readers. */}
      {provisional && light && light !== 'over' ? <span className="visually-hidden"> – provisional</span> : null}
    </span>
  );
}
