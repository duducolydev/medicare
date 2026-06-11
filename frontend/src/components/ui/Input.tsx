import React from 'react';
import Icon from './Icon';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?:   string;
  icon?:    string;
  suffix?:  React.ReactNode;
  error?:   string;
  hint?:    string;
  inputSize?: 'sm' | 'md' | 'lg';
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?:   string;
  error?:   string;
  hint?:    string;
  options:  { value: string; label: string }[];
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?:  string;
  rows?:  number;
}

const heights = { sm: 36, md: 44, lg: 52 };

export const Input: React.FC<InputProps> = ({ label, icon, suffix, error, hint, inputSize = 'md', style, ...props }) => (
  <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...style }}>
    {label && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>{label}</span>}
    <div style={{
      display: 'flex', alignItems: 'center',
      background: props.disabled ? 'var(--neutral-50)' : 'white',
      border: `1px solid ${error ? 'var(--danger-500)' : 'var(--neutral-200)'}`,
      borderRadius: 12, height: heights[inputSize], padding: '0 14px',
      transition: 'border-color 0.15s', boxShadow: 'var(--shadow-xs)',
    }}
      onFocus={e => (e.currentTarget.style.borderColor = error ? 'var(--danger-500)' : 'var(--primary-500)')}
      onBlur={e => (e.currentTarget.style.borderColor = error ? 'var(--danger-500)' : 'var(--neutral-200)')}
    >
      {icon && <Icon name={icon} size={16} color="var(--neutral-500)" style={{ marginRight: 8, flexShrink: 0 }}/>}
      <input
        style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', fontSize: 14, color: 'var(--neutral-800)', fontFamily: 'inherit', minWidth: 0 }}
        {...props}
      />
      {suffix && <div style={{ marginLeft: 8, color: 'var(--neutral-500)', fontSize: 13, flexShrink: 0 }}>{suffix}</div>}
    </div>
    {hint  && !error && <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{hint}</span>}
    {error && <span style={{ fontSize: 12, color: 'var(--danger-600)', display: 'flex', alignItems: 'center', gap: 4 }}>
      <Icon name="alert" size={12} color="var(--danger-500)"/>{error}
    </span>}
  </label>
);

export const Select: React.FC<SelectProps> = ({ label, error, hint, options, style, ...props }) => (
  <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...style as React.CSSProperties }}>
    {label && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>{label}</span>}
    <div style={{
      position: 'relative', background: 'white',
      border: `1px solid ${error ? 'var(--danger-500)' : 'var(--neutral-200)'}`,
      borderRadius: 12, height: 44, boxShadow: 'var(--shadow-xs)',
    }}>
      <select
        style={{ width: '100%', height: '100%', border: 'none', outline: 'none', background: 'transparent', fontSize: 14, color: 'var(--neutral-800)', fontFamily: 'inherit', padding: '0 36px 0 14px', appearance: 'none', cursor: 'pointer' }}
        {...props}
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <Icon name="chevron-down" size={16} color="var(--neutral-500)" style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}/>
    </div>
    {hint  && !error && <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{hint}</span>}
    {error && <span style={{ fontSize: 12, color: 'var(--danger-600)' }}>{error}</span>}
  </label>
);

export const Textarea: React.FC<TextareaProps> = ({ label, error, hint, rows = 3, style, ...props }) => (
  <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...style as React.CSSProperties }}>
    {label && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>{label}</span>}
    <textarea
      rows={rows}
      style={{ width: '100%', border: `1px solid ${error ? 'var(--danger-500)' : 'var(--neutral-200)'}`, borderRadius: 12, padding: '10px 14px', fontSize: 14, fontFamily: 'inherit', color: 'var(--neutral-800)', outline: 'none', resize: 'vertical', boxShadow: 'var(--shadow-xs)', boxSizing: 'border-box' }}
      {...props}
    />
    {hint  && !error && <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{hint}</span>}
    {error && <span style={{ fontSize: 12, color: 'var(--danger-600)' }}>{error}</span>}
  </label>
);

export default Input;
