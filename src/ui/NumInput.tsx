import { useEffect, useRef, useState } from 'react';
import { num } from '../lib/format';

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: number;
  onValue: (v: number) => void;
};

/**
 * Number field that keeps what the user types (an empty field, "0,", "1.") while focused and only
 * reports parsable values, so clearing the field never leaves a stuck 0 in front of the new number.
 */
export function NumInput({ value, onValue, onFocus, onBlur, ...rest }: Props) {
  const [txt, setTxt] = useState(String(value));
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setTxt(String(value));
  }, [value]);
  return (
    <input
      {...rest}
      type="number"
      inputMode={rest.inputMode || 'decimal'}
      value={txt}
      onFocus={(e) => {
        editing.current = true;
        onFocus?.(e);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setTxt(raw);
        if (raw.trim() !== '' && Number.isFinite(parseFloat(raw.replace(',', '.')))) onValue(num(raw));
      }}
      onBlur={(e) => {
        editing.current = false;
        setTxt(String(value));
        onBlur?.(e);
      }}
    />
  );
}
