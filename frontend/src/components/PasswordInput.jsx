import { useState } from 'react';
import Icon from './Icon.jsx';

export default function PasswordInput({
  className = '',
  buttonClassName = '',
  ...props
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="pw-input-wrap">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        className={className ? `${className} pw-input-field` : 'pw-input-field'}
      />
      <button
        type="button"
        className={buttonClassName ? `pw-eye-btn ${buttonClassName}` : 'pw-eye-btn'}
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        title={visible ? 'Hide password' : 'Show password'}
      >
        <Icon name={visible ? 'eyeOff' : 'eye'} size={17} />
      </button>
    </div>
  );
}
