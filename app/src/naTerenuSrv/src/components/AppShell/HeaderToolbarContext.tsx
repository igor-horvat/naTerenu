import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

// The header "toolbox": a row of buttons that act on whatever screen is showing.
//
// The header itself stays generic — it renders whatever the active screen has
// published. Screens call useHeaderTools(...) and the buttons appear; when the
// screen unmounts they go away again. This keeps AppShell from having to know
// anything about individual screens, and keeps a screen's actions next to the
// state they operate on.

export interface HeaderTool {
    /** Stable identity — used as the React key and to detect real changes. */
    id: string;
    label: string;
    /** Single glyph shown before the label (and alone on narrow screens). */
    icon?: string;
    onClick: () => void;
    disabled?: boolean;
    /** Renders as the filled primary button. At most one per screen. */
    primary?: boolean;
    /** Tooltip / accessible name when the label is visually hidden. */
    title?: string;
}

interface HeaderContent {
    title: string;
    subtitle?: string;
    tools: HeaderTool[];
}

interface HeaderToolbarContextValue extends HeaderContent {
    setContent: (content: HeaderContent) => void;
    clearContent: () => void;
}

const HeaderToolbarContext = createContext<HeaderToolbarContextValue | undefined>(undefined);

export const HeaderToolbarProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [content, setContentState] = useState<HeaderContent>({ title: '', tools: [] });

    const setContent = useCallback((next: HeaderContent) => setContentState(next), []);
    const clearContent = useCallback(() => setContentState({ title: '', tools: [] }), []);

    const value = useMemo<HeaderToolbarContextValue>(() => ({
        ...content,
        setContent,
        clearContent,
    }), [content, setContent, clearContent]);

    return <HeaderToolbarContext.Provider value={value}>{children}</HeaderToolbarContext.Provider>;
};

export const useHeaderToolbar = (): HeaderToolbarContextValue => {
    const context = useContext(HeaderToolbarContext);
    if (context === undefined) {
        throw new Error('useHeaderToolbar must be used within a HeaderToolbarProvider');
    }
    return context;
};

/**
 * Publish this screen's header title and tool buttons.
 *
 * Call it unconditionally on every render with a fresh array — the handlers
 * usually close over current state, so they *must* be replaced each render or the
 * buttons would act on stale values. `deps` controls when the header is actually
 * re-published; list whatever the labels/disabled flags depend on.
 */
export const useHeaderTools = (
    title: string,
    tools: HeaderTool[],
    deps: unknown[] = [],
    subtitle?: string,
): void => {
    const { setContent, clearContent } = useHeaderToolbar();

    // The latest handlers, read at click time. This is what lets the header hold a
    // stable button list while still invoking up-to-date closures.
    const toolsRef = useRef(tools);
    toolsRef.current = tools;

    useEffect(() => {
        setContent({
            title,
            subtitle,
            tools: tools.map((tool) => ({
                ...tool,
                onClick: () => {
                    const live = toolsRef.current.find((t) => t.id === tool.id);
                    (live ?? tool).onClick();
                },
            })),
        });
        return clearContent;
        // `tools` is intentionally not a dependency: it is a new array every render.
        // Callers declare what actually matters via `deps`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [title, subtitle, setContent, clearContent, ...deps]);
};
