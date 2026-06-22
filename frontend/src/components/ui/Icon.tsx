import React from 'react';

interface IconProps {
  name: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: React.CSSProperties;
}

// Portage fidèle du prototype — paths SVG ligne/duotone
const paths: Record<string, React.ReactNode> = {
  'calendar':    <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></>,
  'home':        <><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 001 1h4v-6h4v6h4a1 1 0 001-1V9.5"/></>,
  'users':       <><circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6"/><path d="M16 4a3.5 3.5 0 010 7"/><path d="M22 20c0-3-2-5-5-5.5"/></>,
  'user':        <><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/></>,
  'user-circle': <><circle cx="12" cy="12" r="10"/><circle cx="12" cy="9" r="3"/><path d="M6 20.7C6.3 18 9 16 12 16s5.7 2 6 4.7"/></>,
  'stethoscope': <><path d="M6 3v6a4 4 0 008 0V3"/><path d="M10 14v3a4 4 0 008 0v-2"/><circle cx="18" cy="13" r="2"/><path d="M5 3h2M13 3h2"/></>,
  'pill':        <><rect x="2" y="9" width="20" height="6" rx="3" transform="rotate(-30 12 12)"/><path d="M8.5 7.5l7 7"/></>,
  'activity':    <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>,
  'chart-bar':   <><rect x="3" y="13" width="4" height="8" rx="1"/><rect x="10" y="8" width="4" height="13" rx="1"/><rect x="17" y="3" width="4" height="18" rx="1"/></>,
  'wallet':      <><path d="M3 7a2 2 0 012-2h12a2 2 0 012 2v2"/><path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2v-7H7a2 2 0 110-4"/><circle cx="17" cy="14" r="1.2" fill="currentColor"/></>,
  'video':       <><rect x="2" y="6" width="14" height="12" rx="2"/><path d="M22 8l-6 4 6 4z"/></>,
  'message':     <path d="M21 12c0 4.4-4 8-9 8a9.7 9.7 0 01-3.5-.6L3 21l1.6-4A7.7 7.7 0 013 12c0-4.4 4-8 9-8s9 3.6 9 8z"/>,
  'bell':        <><path d="M6 9a6 6 0 0112 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 19a2 2 0 004 0"/></>,
  'search':      <><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></>,
  'plus':        <path d="M12 5v14M5 12h14"/>,
  'check':       <path d="M5 12l5 5L20 7"/>,
  'check-circle':   <><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></>,
  'message-circle': <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>,
  'send':           <><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></>,
  'x':           <path d="M6 6l12 12M6 18L18 6"/>,
  'x-circle':    <><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/></>,
  'arrow-right': <path d="M5 12h14M13 5l7 7-7 7"/>,
  'arrow-left':  <path d="M19 12H5M11 5l-7 7 7 7"/>,
  'arrow-up-right': <path d="M7 17L17 7M8 7h9v9"/>,
  'chevron-down':   <path d="M6 9l6 6 6-6"/>,
  'chevron-up':     <path d="M18 15l-6-6-6 6"/>,
  'chevron-right':  <path d="M9 6l6 6-6 6"/>,
  'chevron-left':   <path d="M15 6l-6 6 6 6"/>,
  'menu':        <path d="M4 7h16M4 12h16M4 17h16"/>,
  'settings':    <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></>,
  'logout':      <><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/></>,
  'phone':       <path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3 19.5 19.5 0 01-6-6 19.8 19.8 0 01-3-8.7A2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .3 1.8.6 2.7a2 2 0 01-.5 2.1L8 9.6a16 16 0 006 6l1.1-1.1a2 2 0 012.1-.5c.9.3 1.8.5 2.7.6a2 2 0 011.7 2z"/>,
  'map-pin':     <><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></>,
  'mail':        <><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 6l10 7L22 6"/></>,
  'clock':       <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  'heart':       <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 000-7.78z"/>,
  'shield':      <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></>,
  'file':        <><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h6"/></>,
  'flask':       <><path d="M9 3v6L4 19a2 2 0 002 3h12a2 2 0 002-3l-5-10V3"/><path d="M8 3h8M7 14h10"/></>,
  'mic':         <><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></>,
  'mic-off':     <><path d="M9 9v3a3 3 0 005.1 2M15 11V6a3 3 0 00-5.7-1.3M5 11a7 7 0 0011 5.7M3 3l18 18M12 18v3"/></>,
  'eye':         <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>,
  'eye-off':     <><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19"/><path d="M1 1l22 22"/><path d="M14.12 14.12a3 3 0 01-4.24-4.24"/></>,
  'camera':      <><path d="M2 8a2 2 0 012-2h3l2-2h6l2 2h3a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2z"/><circle cx="12" cy="13" r="4"/></>,
  'download':    <><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/></>,
  'filter':      <path d="M3 4h18l-7 9v6l-4-2v-4z"/>,
  'more-h':      <><circle cx="5" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="19" cy="12" r="1.5" fill="currentColor"/></>,
  'more-v':      <><circle cx="12" cy="5" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="19" r="1.5" fill="currentColor"/></>,
  'edit':        <><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4z"/></>,
  'trash':       <><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></>,
  'alert':       <><path d="M10.3 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.7 3.86a2 2 0 00-3.4 0z"/><path d="M12 9v4M12 17h.01"/></>,
  'info':        <><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></>,
  'star':        <path d="M12 2l3.1 6.3L22 9.3l-5 4.9 1.2 6.8L12 17.8l-6.2 3.2L7 14.2 2 9.3l6.9-1z"/>,
  'globe':       <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/></>,
  'building':    <><rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 8h.01M15 8h.01M9 12h.01M15 12h.01M9 16h.01M15 16h.01M10 21v-3h4v3"/></>,
  'play':        <path d="M6 4l14 8-14 8z"/>,
  'dna':          <><path d="M5 3c5 4 5 10 0 14M19 3c-5 4-5 10 0 14"/><path d="M6.5 7h11M6.5 13h11"/></>,
  'id-card':      <><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="8" cy="12" r="2"/><path d="M13 10h6M13 14h4"/></>,
  'siren':        <><path d="M12 2v4M4.9 4.9l2.8 2.8M2 12h4M4.9 19.1l2.8-2.8"/><path d="M19.1 4.9l-2.8 2.8M22 12h-4M19.1 19.1l-2.8-2.8"/><rect x="8" y="14" width="8" height="4" rx="1"/><path d="M12 7v7"/></>,
  'dna-2':        <><path d="M2 15c6.667-6 13.333 0 20-6M2 9c6.667-6 13.333 0 20-6"/><path d="M5 10.5V9M8 7V5.5M11 8.5V7M14 6V4.5M17 7V5.5M7 15.5V14M10 13V11.5M13 14V12.5M16 12V10.5"/></>,
  'bandage':      <><path d="M10.5 7.5l-3 3 9 9 3-3-9-9z"/><path d="M7.5 10.5l9 9"/><path d="M3 18a3 3 0 003 3l2-2-5-5-2 2M21 6a3 3 0 00-3-3l-2 2 5 5 2-2"/><line x1="12" y1="12" x2="12.01" y2="12"/></>,
  'notes':        <><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></>,
  'copy':         <><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></>,
  'maximize':     <><path d="M8 3H5a2 2 0 00-2 2v3M21 8V5a2 2 0 00-2-2h-3M3 16v3a2 2 0 002 2h3M16 21h3a2 2 0 002-2v-3"/></>,
  'save':         <><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></>,
  'file-text':    <><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/></>,
  'layout':       <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></>,
  'box':          <><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/><path d="M3.27 6.96L12 12.01l8.73-5.05M12 22.08V12"/></>,
  'package':      <><path d="M16.5 9.4l-9-5.19M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/><path d="M3.27 6.96L12 12.01l8.73-5.05M12 22.08V12"/><line x1="12" y1="12" x2="12" y2="12.01"/></>,
  'scissors':    <><path d="M6 3l12 18M18 3 6 21"/><circle cx="5" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="19" cy="18" r="2"/></>,
  'coins':       <><circle cx="9" cy="15" r="6"/><path d="M9 9V3h12v12h-6M15 9a6 6 0 010 12"/></>,
  'truck':       <><path d="M1 3h15v13H1zM16 8h4l3 3v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></>,
  'map':         <><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></>,
  // Icônes départements médicaux
  'department-cardio':     <><path d="M12 21s-7-4.5-7-10a5 5 0 019-3 5 5 0 019 3c0 5.5-7 10-7 10z"/><path d="M3 12h4l1.5-3 3 6 1.5-3h8"/></>,
  'department-pediatric':  <><circle cx="12" cy="9" r="5"/><path d="M5 21v-2a4 4 0 014-4h6a4 4 0 014 4v2M9 9h.01M15 9h.01M9.5 11.5a3 3 0 005 0"/></>,
  'department-neuro':      <path d="M9 4a3 3 0 013 3 3 3 0 013-3 3 3 0 013 3v3a3 3 0 010 6v3a3 3 0 01-3 3 3 3 0 01-3-3 3 3 0 01-3 3 3 3 0 01-3-3v-3a3 3 0 010-6V7a3 3 0 013-3z"/>,
  'department-ortho':      <path d="M5 5l4 4-1 1 6 6 1-1 4 4-2 2-4-4 1-1-6-6-1 1-4-4z"/>,
  'department-gyno':       <><circle cx="12" cy="9" r="5"/><path d="M12 14v7M9 18h6"/></>,
  'department-general':    <><circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10"/></>,
};

const Icon: React.FC<IconProps> = ({ name, size = 20, color = 'currentColor', strokeWidth = 1.75, style }) => {
  const content = paths[name] ?? paths['info'];
  return (
    <svg
      width={size} height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0, ...style }}
    >
      {content}
    </svg>
  );
};

export default Icon;
