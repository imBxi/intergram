// Sostituisce src/widget/style.js di Intergram.
// Stile coerente con il sito: vetro traslucido, verde brand, raggi del sito.
export const desktopWrapperStyle = {
    position: 'fixed',
    bottom: '20px',
    right: '20px',
    zIndex: 2147483647,
    borderRadius: '16px',
    background: 'var(--glass-bg, rgba(241, 245, 242, 0.85))',
    border: '1px solid var(--glass-border, rgba(0, 0, 0, 0.06))',
    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.08), 0 18px 40px rgba(15, 60, 35, 0.18)',
    backdropFilter: 'blur(30px) saturate(180%)',
    WebkitBackdropFilter: 'blur(30px) saturate(180%)',
    boxSizing: 'content-box',
    overflow: 'hidden'
};

export const desktopClosedWrapperStyleChat = {
    position: 'fixed',
    bottom: '0px',
    right: '0px',
    zIndex: 2147483647,
    minWidth: '400px',
    minHeight: '120px',
    borderRadius: '16px',
    background: 'var(--glass-bg, rgba(241, 245, 242, 0.85))',
    border: '1px solid var(--glass-border, rgba(0, 0, 0, 0.06))',
    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.08), 0 18px 40px rgba(15, 60, 35, 0.18)',
    boxSizing: 'content-box',
    overflow: 'hidden'
};

export const mobileClosedWrapperStyle = {
    position: 'fixed',
    bottom: '20px',
    right: '20px',
    zIndex: 2147483647,
    borderRadius: '50%',
    background: 'transparent',
    boxSizing: 'content-box'
};

export const mobileOpenWrapperStyle = {
    position: 'fixed',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 2147483647,
    width: '100%',
    height: '100%',
    background: 'var(--glass-bg, #f1f5f2)',
    overflowY: 'visible',
    boxSizing: 'content-box'
};

export const desktopTitleStyle = {
    height: '46px',
    fontSize: '15px',
    fontWeight: '600',
    letterSpacing: '0.2px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '0 4px 0 16px',
    fontFamily: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    color: '#fff',
    cursor: 'pointer',
    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.18)'
};

export const mobileTitleStyle = {
    height: '56px',
    width: '56px',
    cursor: 'pointer',
    borderRadius: '50%',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    border: '1px solid rgba(255, 255, 255, 0.25)',
    boxShadow: '0 10px 24px rgba(10, 155, 74, 0.35)'
};
