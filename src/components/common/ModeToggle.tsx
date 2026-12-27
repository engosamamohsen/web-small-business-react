"use client";

// The header's sun / moon button (dark mode for visitors, src/lib/color-mode/color-mode.ts). Only drawn when the
// store owner turned dark mode on; then the page already follows the phone, and this button lets the visitor choose.
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { applyMode, currentMode, darkModeOn, pickMode, savedMode, type ColorMode } from "@/lib/color-mode/color-mode";

export default function ModeToggle() {
    const [on, setOn] = useState(false);
    const [mode, setMode] = useState<ColorMode>("light");

    useEffect(() => {
        if (!darkModeOn()) return;
        setOn(true);
        setMode(currentMode());
        // While the visitor hasn't chosen, the page keeps following the phone (e.g. it turns dark at sunset)
        const media = window.matchMedia?.("(prefers-color-scheme: dark)");
        if (!media?.addEventListener) return;
        const follow = (e: MediaQueryListEvent) => {
            if (savedMode()) return;
            const next = pickMode(null, e.matches);
            applyMode(next, false);
            setMode(next);
        };
        media.addEventListener("change", follow);
        return () => media.removeEventListener("change", follow);
    }, []);

    if (!on) return null;
    const dark = mode === "dark";
    const label = dark ? "الوضع الفاتح" : "الوضع الداكن";

    return (
        <button
            type="button"
            className="ct-header__icon ct-mode-toggle relative flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm transition hover:shadow-md"
            aria-label={label}
            aria-pressed={dark}
            title={label}
            onClick={() => {
                const next: ColorMode = dark ? "light" : "dark";
                applyMode(next, true);
                setMode(next);
            }}
        >
            {dark ? <Sun className="h-4 w-4 text-[var(--second-font-color)]" aria-hidden="true" /> : <Moon className="h-4 w-4 text-[var(--second-font-color)]" aria-hidden="true" />}
        </button>
    );
}
