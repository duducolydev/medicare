import React from 'react';

interface CardProps {
  children?: React.ReactNode;
  padding?: number | string;
  hoverable?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
  className?: string;
}

const Card: React.FC<CardProps> = ({ children, padding = 24, hoverable, onClick, style, className }) => (
  <div
    data-card="true"
    className={className}
    onClick={onClick}
    style={{
      background: 'white',
      borderRadius: 'var(--radius-lg)',
      border: '1px solid var(--neutral-200)',
      boxShadow: 'var(--shadow-xs)',
      padding,
      transition: 'all 0.2s ease',
      cursor: onClick || hoverable ? 'pointer' : 'default',
      ...style,
    }}
    onMouseEnter={hoverable || onClick ? (e) => {
      (e.currentTarget as HTMLDivElement).style.boxShadow = 'var(--shadow-md)';
      (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-2px)';
    } : undefined}
    onMouseLeave={hoverable || onClick ? (e) => {
      (e.currentTarget as HTMLDivElement).style.boxShadow = 'var(--shadow-xs)';
      (e.currentTarget as HTMLDivElement).style.transform = 'translateY(0)';
    } : undefined}
  >
    {children}
  </div>
);

export default Card;
