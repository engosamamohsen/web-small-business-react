"use client";

import { createContext, useContext, ReactNode, useState, useCallback, useEffect } from "react";
import { storeConfig } from "@/lib/store-config";
import { localCartCount, LOCAL_CART_EVENT } from "@/lib/cart/local-cart";

// ===== Types =====
export interface SettingsData {
    id?: number;
    name?: string;
    about_us?: string;
    phone?: string;
    whatsapp_phone?: string;
    logo?: string;
    main_color?: string;
    main_bg?: string;
    main_font_color?: string;
    facebook_link?: string;
    instagram_link?: string;
    tiktok_link?: string | null;
    tax?: number;
    service?: number;
    vat?: string;
    keywords?: string[];
    product_default_image?: string;
    full_address?: string;
    contact_email?: string;
    website_url?: string;
    shop_type?: string;
}

export interface SettingsContextType {
    settings: SettingsData | null;
    isLogin: boolean;
    cartCount: number;
    token?: string;
    setCartCount: (count: number) => void;
    incrementCartCount: () => void;
    decrementCartCount: () => void;
    setIsLogin: (value: boolean) => void;
}

// ===== Context =====
// Default context for isolated islands or missing provider
const defaultContext: SettingsContextType = {
    settings: null,
    isLogin: false,
    cartCount: 0,
    token: undefined,
    setCartCount: () => { },
    incrementCartCount: () => { },
    decrementCartCount: () => { },
    setIsLogin: () => { },
};

const SettingsContext = createContext<SettingsContextType>(defaultContext);

// ===== Provider =====
export function SettingsProvider({
    children,
    initialSettings,
    isLogin: initialIsLogin = false,
    cartCount: initialCartCount = 0,
    token,
}: {
    children: ReactNode;
    initialSettings: SettingsData | null;
    isLogin?: boolean;
    cartCount?: number;
    token?: string;
}) {
    const [cartCount, setCartCountState] = useState(initialCartCount);
    const [isLogin, setIsLogin] = useState(initialIsLogin);

    // BASIC plan: the badge reflects the localStorage cart, not the server's
    // cart_count. Sync on mount and on every local-cart mutation.
    useEffect(() => {
        if (!storeConfig.usesLocalCart) return;
        const sync = () => setCartCountState(localCartCount());
        sync();
        window.addEventListener(LOCAL_CART_EVENT, sync);
        return () => window.removeEventListener(LOCAL_CART_EVENT, sync);
    }, []);

    const setCartCount = useCallback((count: number) => {
        setCartCountState(count);
    }, []);

    const incrementCartCount = useCallback(() => {
        setCartCountState((prev) => prev + 1);
    }, []);

    const decrementCartCount = useCallback(() => {
        setCartCountState((prev) => Math.max(0, prev - 1));
    }, []);

    return (
        <SettingsContext.Provider
            value={{
                settings: initialSettings,
                isLogin,
                cartCount,
                token,
                setCartCount,
                incrementCartCount,
                decrementCartCount,
                setIsLogin,
            }}
        >
            {children}
        </SettingsContext.Provider>
    );
}

// ===== Hooks =====

/**
 * Get all settings context
 */
export function useSettings() {
    const context = useContext(SettingsContext);
    return context;
}

/**
 * Get just settings data
 */
export function useSettingsData() {
    const { settings } = useSettings();
    return settings;
}

/**
 * Get auth state and token
 */
export function useAuth() {
    const { isLogin, token, setIsLogin } = useSettings();
    return { isLogin, token, setIsLogin };
}

/**
 * Get cart count and actions
 */
export function useCart() {
    const { cartCount, setCartCount, incrementCartCount, decrementCartCount } = useSettings();
    return { cartCount, setCartCount, incrementCartCount, decrementCartCount };
}
