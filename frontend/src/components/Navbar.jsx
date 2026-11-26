function Navbar({ employee, onLogout, title = 'My dashboard' }) {
    const initials = employee?.name
        ?.split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase() || 'E';

    return (
        <header className="topbar">
            <div className="topbar-heading">
                <span className="eyebrow">EMPLOYEE WORKSPACE</span>
                <h1>{title}</h1>
            </div>
            <div className="topbar-actions">
                <div className="profile-summary">
                    <span className="avatar">{initials}</span>
                    <span className="profile-copy">
                        <strong>{employee?.name || 'Employee'}</strong>
                        <span>{employee?.role || 'Team member'}</span>
                    </span>
                </div>
                <button className="text-button logout-button" onClick={onLogout} type="button">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M10 17l5-5-5-5M15 12H3m9-8h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6" />
                    </svg>
                    Sign out
                </button>
            </div>
        </header>
    );
}

export default Navbar;
