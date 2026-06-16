import React from 'react';
import type { BreadcrumbSegment } from '../types';

export interface BreadcrumbProps {
  path: BreadcrumbSegment[];
  onNavigate: (folderId: string | null) => void;
}

const Breadcrumb: React.FC<BreadcrumbProps> = ({ path, onNavigate }) => {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        padding: '12px 16px',
        backgroundColor: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '8px',
        fontSize: '14px',
        overflowX: 'auto',
        whiteSpace: 'nowrap',
      }}
    >
      {/* Root (Class) segment */}
      <button
        onClick={() => onNavigate(null)}
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          padding: '4px 8px',
          borderRadius: '4px',
          color: '#3182ce',
          fontWeight: 500,
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          transition: 'background-color 0.15s',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = '#ebf8ff';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'transparent';
        }}
        title="Sınıf kökü"
      >
        <span style={{ fontSize: '16px' }}>🏠</span>
        <span>Sınıf Kökü</span>
      </button>

      {/* Path segments */}
      {path.map((segment, index) => {
        const isLast = index === path.length - 1;

        return (
          <React.Fragment key={segment.id}>
            {/* Separator */}
            <span
              style={{
                margin: '0 8px',
                color: '#cbd5e0',
                fontSize: '14px',
                userSelect: 'none',
              }}
            >
              /
            </span>

            {/* Segment */}
            {isLast ? (
              // Last segment - highlighted but not clickable
              <span
                style={{
                  padding: '4px 8px',
                  color: '#2d3748',
                  fontWeight: 600,
                  display: 'inline-block',
                  maxWidth: '200px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
                title={segment.name}
              >
                {segment.name}
              </span>
            ) : (
              // Intermediate segments - clickable
              <button
                onClick={() => onNavigate(segment.id)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '4px 8px',
                  borderRadius: '4px',
                  color: '#3182ce',
                  fontWeight: 500,
                  transition: 'background-color 0.15s',
                  maxWidth: '200px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#ebf8ff';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }}
                title={segment.name}
              >
                {segment.name}
              </button>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};

export default Breadcrumb;
